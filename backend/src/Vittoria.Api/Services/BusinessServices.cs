using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Services;

/// <summary>Clases concretas, reservaciones y lista de espera.</summary>
public sealed class ClassService(AppDbContext db, IGymClock clock, IOptions<AppOptions> appOptions,
    MembershipService memberships, NotificationService notifications)
{
    /// <summary>
    /// Genera (idempotente) las clases concretas a partir de los horarios activos para el rango indicado.
    /// </summary>
    public async Task EnsureSessionsAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        if (to < from) return;
        await db.Database.ExecuteSqlInterpolatedAsync($@"
INSERT INTO class_sessions (id, schedule_id, branch_id, name, date, start_time, end_time, capacity, coach_id, status, created_at)
SELECT gen_random_uuid(), s.id, s.branch_id, s.name, d::date, s.start_time, s.end_time, s.capacity, s.coach_id, 'Scheduled', now()
FROM class_schedules s
CROSS JOIN generate_series({from}::timestamp, {to}::timestamp, interval '1 day') AS d
WHERE s.is_active AND EXTRACT(DOW FROM d)::int = s.day_of_week
ON CONFLICT (schedule_id, date) DO NOTHING", ct);
    }

    public async Task<Reservation> ReserveAsync(Guid sessionId, Guid athleteId, bool byStaff, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Bloquea la clase para que dos reservaciones simultáneas no excedan el cupo.
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM class_sessions WHERE id = {sessionId} FOR UPDATE", ct);

        var session = await db.ClassSessions.FirstOrDefaultAsync(s => s.Id == sessionId, ct)
                      ?? throw new AppException(404, "Clase no encontrada.");
        if (session.Status == SessionStatus.Cancelled)
            throw new AppException(409, "La clase fue cancelada.");
        if (session.Date.ToDateTime(session.StartTime) <= clock.LocalNow)
            throw new AppException(400, "La clase ya comenzó o terminó.");

        var athlete = await db.Athletes.Include(a => a.User).FirstOrDefaultAsync(a => a.Id == athleteId, ct)
                      ?? throw new AppException(404, "Atleta no encontrado.");
        if (athlete.User is null || !athlete.User.IsActive || athlete.User.DeletedAt is not null)
            throw new AppException(400, "El atleta está inactivo.");

        if (!byStaff && appOptions.Value.RequireMembershipToBook &&
            !await memberships.HasActiveMembershipAsync(athleteId, session.Date, ct))
            throw new AppException(403, "Necesitas una membresía activa para reservar clases.");

        var already = await db.Reservations.AnyAsync(r => r.SessionId == sessionId && r.AthleteId == athleteId && r.Status != ReservationStatus.Cancelled, ct);
        if (already) throw new AppException(409, "Ya tienes una reservación en esta clase.");

        var confirmed = await db.Reservations.CountAsync(r => r.SessionId == sessionId && r.Status == ReservationStatus.Confirmed, ct);
        var reservation = new Reservation { SessionId = sessionId, AthleteId = athleteId };
        if (confirmed < session.Capacity)
        {
            reservation.Status = ReservationStatus.Confirmed;
        }
        else
        {
            var lastPosition = await db.Reservations
                .Where(r => r.SessionId == sessionId && r.Status == ReservationStatus.Pending)
                .MaxAsync(r => r.WaitlistPosition, ct) ?? 0;
            reservation.Status = ReservationStatus.Pending;
            reservation.WaitlistPosition = lastPosition + 1;
        }
        db.Reservations.Add(reservation);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        reservation.Session = session;
        return reservation;
    }

    /// <summary>Cancela y, si liberó un lugar confirmado, promueve al primero de la lista de espera.</summary>
    public async Task<Reservation> CancelReservationAsync(Guid reservationId, Guid requesterId, bool byStaff, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var reservation = await db.Reservations.Include(r => r.Session).FirstOrDefaultAsync(r => r.Id == reservationId, ct)
                          ?? throw new AppException(404, "Reservación no encontrada.");
        if (!byStaff && reservation.AthleteId != requesterId)
            throw new AppException(403, "No puedes cancelar reservaciones de otros atletas.");
        if (reservation.Status == ReservationStatus.Cancelled)
            return reservation;

        var session = reservation.Session!;
        if (!byStaff && session.Date.ToDateTime(session.StartTime) <= clock.LocalNow)
            throw new AppException(400, "La clase ya comenzó; no es posible cancelar.");

        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM class_sessions WHERE id = {session.Id} FOR UPDATE", ct);

        var wasConfirmed = reservation.Status == ReservationStatus.Confirmed;
        var now = DateTime.UtcNow;
        reservation.Status = ReservationStatus.Cancelled;
        reservation.WaitlistPosition = null;
        reservation.CancelledAt = now;
        reservation.UpdatedAt = now;

        var waitlist = await db.Reservations
            .Where(r => r.SessionId == session.Id && r.Status == ReservationStatus.Pending && r.Id != reservation.Id)
            .OrderBy(r => r.WaitlistPosition).ThenBy(r => r.CreatedAt)
            .ToListAsync(ct);

        Reservation? promoted = null;
        if (wasConfirmed && waitlist.Count > 0 && session.Status == SessionStatus.Scheduled)
        {
            promoted = waitlist[0];
            promoted.Status = ReservationStatus.Confirmed;
            promoted.WaitlistPosition = null;
            promoted.UpdatedAt = now;
            waitlist.RemoveAt(0);
        }
        for (var i = 0; i < waitlist.Count; i++)
            waitlist[i].WaitlistPosition = i + 1;

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        if (promoted is not null)
        {
            await notifications.NotifyAsync(promoted.AthleteId, "¡Tienes lugar en clase!",
                $"Se liberó un lugar: tu reservación del {session.Date:dd/MM} a las {session.StartTime:HH\\:mm} está confirmada.",
                "Reservation", "/classes", ct);
        }
        return reservation;
    }

    public async Task CancelSessionAsync(Guid sessionId, CancellationToken ct)
    {
        var session = await db.ClassSessions.Include(s => s.Reservations).FirstOrDefaultAsync(s => s.Id == sessionId, ct)
                      ?? throw new AppException(404, "Clase no encontrada.");
        if (session.Status == SessionStatus.Cancelled) return;
        session.Status = SessionStatus.Cancelled;
        var now = DateTime.UtcNow;
        var affected = session.Reservations.Where(r => r.Status != ReservationStatus.Cancelled).ToList();
        foreach (var r in affected)
        {
            r.Status = ReservationStatus.Cancelled;
            r.WaitlistPosition = null;
            r.CancelledAt = now;
            r.UpdatedAt = now;
        }
        await db.SaveChangesAsync(ct);
        await notifications.NotifyAsync(affected.Select(r => r.AthleteId), "Clase cancelada",
            $"La clase del {session.Date:dd/MM} a las {session.StartTime:HH\\:mm} fue cancelada. Reserva otro horario.",
            "Reservation", "/classes", ct);
    }
}

/// <summary>Membresías, pagos y actualización automática de estados.</summary>
public sealed class MembershipService(AppDbContext db, IGymClock clock, NotificationService notifications)
{
    public Task<bool> HasActiveMembershipAsync(Guid athleteId, DateOnly date, CancellationToken ct) =>
        db.Memberships.AnyAsync(m => m.AthleteId == athleteId && m.Status == MembershipStatus.Active
                                     && m.StartDate <= date && m.EndDate >= date, ct);

    public async Task<(Membership Membership, Payment Payment)> CreateAsync(Guid athleteId, Guid planId, DateOnly? startDate,
        PaymentMethod method, bool markAsPaid, string? reference, Guid? createdBy, CancellationToken ct)
    {
        var plan = await db.MembershipPlans.FirstOrDefaultAsync(p => p.Id == planId, ct)
                   ?? throw new AppException(404, "Plan no encontrado.");
        if (!plan.IsActive) throw new AppException(400, "El plan no está disponible.");
        if (!await db.Athletes.AnyAsync(a => a.Id == athleteId, ct))
            throw new AppException(404, "Atleta no encontrado.");

        var today = clock.Today;
        // Si ya tiene una membresía vigente, la nueva inicia al día siguiente de que termine (renovación).
        var lastEnd = await db.Memberships
            .Where(m => m.AthleteId == athleteId && (m.Status == MembershipStatus.Active || m.Status == MembershipStatus.PendingPayment))
            .MaxAsync(m => (DateOnly?)m.EndDate, ct);
        var start = startDate ?? (lastEnd is not null && lastEnd.Value >= today ? lastEnd.Value.AddDays(1) : today);
        var end = start.AddMonths(plan.DurationMonths).AddDays(-1);

        var membership = new Membership
        {
            AthleteId = athleteId,
            PlanId = plan.Id,
            StartDate = start,
            EndDate = end,
            Price = plan.Price,
            Status = markAsPaid ? MembershipStatus.Active : MembershipStatus.PendingPayment,
            CreatedBy = createdBy
        };
        var payment = new Payment
        {
            AthleteId = athleteId,
            MembershipId = membership.Id,
            Amount = plan.Price,
            Currency = plan.Currency,
            Method = method,
            Status = markAsPaid ? PaymentStatus.Paid : PaymentStatus.Pending,
            Concept = $"Membresía {plan.Name} ({start:dd/MM/yyyy} - {end:dd/MM/yyyy})",
            DueDate = start,
            PaidAt = markAsPaid ? DateTime.UtcNow : null,
            Reference = reference,
            RegisteredBy = createdBy
        };
        db.Memberships.Add(membership);
        db.Payments.Add(payment);
        await db.SaveChangesAsync(ct);
        membership.Plan = plan;
        return (membership, payment);
    }

    public async Task MarkPaidAsync(Payment payment, PaymentMethod? method, string? reference, string? providerId, CancellationToken ct)
    {
        if (payment.Status == PaymentStatus.Paid) return;
        if (payment.Status == PaymentStatus.Cancelled) throw new AppException(400, "El pago está cancelado.");
        payment.Status = PaymentStatus.Paid;
        payment.PaidAt = DateTime.UtcNow;
        if (method is not null) payment.Method = method.Value;
        if (!string.IsNullOrWhiteSpace(reference)) payment.Reference = reference;
        if (!string.IsNullOrWhiteSpace(providerId)) payment.ProviderId = providerId;

        if (payment.MembershipId is not null)
        {
            var membership = await db.Memberships.FirstOrDefaultAsync(m => m.Id == payment.MembershipId, ct);
            if (membership is not null && membership.Status is MembershipStatus.PendingPayment or MembershipStatus.Expired
                && membership.EndDate >= clock.Today)
                membership.Status = MembershipStatus.Active;
        }
        await db.SaveChangesAsync(ct);
        await notifications.NotifyAsync(payment.AthleteId, "Pago recibido",
            $"Registramos tu pago de ${payment.Amount:N2} {payment.Currency}. ¡Gracias!", "Payment", "/payments", ct);
    }

    /// <summary>Usado por los webhooks de Stripe / Mercado Pago.</summary>
    public async Task<bool> MarkPaidByIdAsync(Guid paymentId, PaymentMethod method, string? providerId, CancellationToken ct)
    {
        var payment = await db.Payments.FirstOrDefaultAsync(p => p.Id == paymentId, ct);
        if (payment is null) return false;
        await MarkPaidAsync(payment, method, null, providerId, ct);
        return true;
    }

    /// <summary>Pendiente → Vencido y Activa → Vencida según la fecha. Se ejecuta en el job diario.</summary>
    public async Task<(int OverduePayments, int ExpiredMemberships)> RefreshStatusesAsync(CancellationToken ct)
    {
        var today = clock.Today;
        var overdue = await db.Payments
            .Where(p => p.Status == PaymentStatus.Pending && p.DueDate != null && p.DueDate < today)
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, PaymentStatus.Overdue), ct);
        var expired = await db.Memberships
            .Where(m => (m.Status == MembershipStatus.Active || m.Status == MembershipStatus.PendingPayment) && m.EndDate < today)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.Status, MembershipStatus.Expired), ct);
        return (overdue, expired);
    }
}
