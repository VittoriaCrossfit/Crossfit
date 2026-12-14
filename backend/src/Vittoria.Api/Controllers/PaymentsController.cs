using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Payments;

namespace Vittoria.Api.Controllers;

/// <summary>Pagos: efectivo, transferencia y tarjeta (manual) + pago en línea con Stripe o Mercado Pago.</summary>
[ApiController]
[Route("api/payments")]
[Authorize]
public sealed class PaymentsController(AppDbContext db, IGymClock clock, MembershipService memberships,
    StripeGateway stripe, MercadoPagoGateway mercadoPago, AuditService audit) : ControllerBase
{
    public sealed record PaymentDto(Guid Id, Guid AthleteId, string AthleteName, Guid? MembershipId, decimal Amount, string Currency,
        PaymentMethod Method, string MethodLabel, PaymentStatus Status, string Concept, DateOnly? DueDate, DateTime? PaidAt,
        string? Reference, string? Notes, DateTime CreatedAt);

    public sealed record CreatePaymentRequest(
        Guid AthleteId,
        [Range(1, 1000000)] decimal Amount,
        PaymentMethod Method,
        PaymentStatus Status,
        [Required, MaxLength(200)] string Concept,
        DateOnly? DueDate,
        Guid? MembershipId,
        [MaxLength(120)] string? Reference,
        [MaxLength(1000)] string? Notes);

    public sealed record MarkPaidRequest(PaymentMethod? Method, [MaxLength(120)] string? Reference);
    public sealed record CheckoutRequest([Required] string Provider);
    public sealed record ProvidersDto(bool Stripe, bool MercadoPago);
    public sealed record PurchaseRequest(Guid PlanId, [Required] string Provider);
    public sealed record PurchaseResponse(Guid PaymentId, CheckoutSession Checkout);

    public sealed record MethodTotal(PaymentMethod Method, string Label, decimal Amount, int Count);
    public sealed record MonthRevenue(string Month, string Label, decimal Paid, decimal Pending);
    public sealed record PaymentSummaryDto(decimal PaidThisMonth, decimal PaidLastMonth, decimal PendingAmount, int PendingCount,
        decimal OverdueAmount, int OverdueCount, IReadOnlyList<MethodTotal> ByMethod, IReadOnlyList<MonthRevenue> Monthly);

    private static readonly string[] MonthNames = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

    [HttpGet]
    public async Task<Paged<PaymentDto>> List([FromQuery] Guid? athleteId, [FromQuery] PaymentStatus? status, [FromQuery] PaymentMethod? method,
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] string? search,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
    {
        if (!User.IsAthlete() && !User.IsInRole(Roles.Admin))
            throw new AppException(403, "Solo administración consulta los pagos.");
        var q = db.Payments.AsNoTracking().Include(p => p.Athlete).ThenInclude(a => a!.User).AsQueryable();
        if (User.IsAthlete() || athleteId is not null)
        {
            var id = User.ResolveAthleteId(athleteId);
            q = q.Where(p => p.AthleteId == id);
        }
        if (status is not null) q = q.Where(p => p.Status == status);
        if (method is not null) q = q.Where(p => p.Method == method);
        if (from is not null)
        {
            var start = from.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            q = q.Where(p => (p.PaidAt ?? p.CreatedAt) >= start);
        }
        if (to is not null)
        {
            var end = to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            q = q.Where(p => (p.PaidAt ?? p.CreatedAt) < end);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = $"%{search.Trim()}%";
            q = q.Where(p => EF.Functions.ILike(p.Athlete!.User!.FirstName + " " + p.Athlete.User.LastName, s)
                             || EF.Functions.ILike(p.Concept, s) || (p.Reference != null && EF.Functions.ILike(p.Reference, s)));
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var total = await q.CountAsync(ct);
        var rows = await q.OrderByDescending(p => p.PaidAt ?? p.CreatedAt).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new Paged<PaymentDto>(rows.Select(ToDto).ToList(), total, page, pageSize);
    }

    [HttpGet("summary"), Authorize(Roles = Roles.Admin)]
    public async Task<PaymentSummaryDto> Summary(CancellationToken ct)
    {
        var today = clock.Today;
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var firstMonth = monthStart.AddMonths(-11);
        var since = firstMonth.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        var paid = await db.Payments.AsNoTracking().Where(p => p.Status == PaymentStatus.Paid && p.PaidAt >= since)
            .Select(p => new { p.Amount, p.Method, PaidAt = p.PaidAt!.Value }).ToListAsync(ct);
        var open = await db.Payments.AsNoTracking().Where(p => p.Status == PaymentStatus.Pending || p.Status == PaymentStatus.Overdue)
            .Select(p => new { p.Amount, p.Status, p.DueDate, p.CreatedAt }).ToListAsync(ct);

        DateOnly LocalDate(DateTime utc) => DateOnly.FromDateTime(clock.ToLocal(utc));
        decimal PaidIn(DateOnly start, DateOnly endExclusive) =>
            paid.Where(p => LocalDate(p.PaidAt) >= start && LocalDate(p.PaidAt) < endExclusive).Sum(p => p.Amount);

        var monthly = Enumerable.Range(0, 12).Select(i =>
        {
            var ms = firstMonth.AddMonths(i);
            var me = ms.AddMonths(1);
            var pending = open.Where(o => (o.DueDate ?? DateOnly.FromDateTime(o.CreatedAt)) >= ms && (o.DueDate ?? DateOnly.FromDateTime(o.CreatedAt)) < me)
                .Sum(o => o.Amount);
            return new MonthRevenue($"{ms.Year}-{ms.Month:00}", $"{MonthNames[ms.Month - 1]} {ms.Year % 100:00}", PaidIn(ms, me), pending);
        }).ToList();

        var thisMonth = paid.Where(p => LocalDate(p.PaidAt) >= monthStart).ToList();
        var byMethod = thisMonth.GroupBy(p => p.Method)
            .Select(g => new MethodTotal(g.Key, Labels.Method(g.Key), g.Sum(p => p.Amount), g.Count()))
            .OrderByDescending(m => m.Amount).ToList();

        return new PaymentSummaryDto(
            thisMonth.Sum(p => p.Amount),
            PaidIn(monthStart.AddMonths(-1), monthStart),
            open.Where(o => o.Status == PaymentStatus.Pending).Sum(o => o.Amount),
            open.Count(o => o.Status == PaymentStatus.Pending),
            open.Where(o => o.Status == PaymentStatus.Overdue).Sum(o => o.Amount),
            open.Count(o => o.Status == PaymentStatus.Overdue),
            byMethod, monthly);
    }

    [HttpGet("providers")]
    public ProvidersDto Providers() => new(stripe.IsConfigured, mercadoPago.IsConfigured);

    /// <summary>Registro manual de un pago (efectivo, transferencia o tarjeta en terminal).</summary>
    [HttpPost, Authorize(Roles = Roles.Admin)]
    public async Task<PaymentDto> Create(CreatePaymentRequest request, CancellationToken ct)
    {
        if (!await db.Athletes.AnyAsync(a => a.Id == request.AthleteId, ct)) throw new AppException(404, "Atleta no encontrado.");
        if (request.Status == PaymentStatus.Cancelled) throw new AppException(400, "No se puede registrar un pago cancelado.");
        if (request.MembershipId is not null &&
            !await db.Memberships.AnyAsync(m => m.Id == request.MembershipId && m.AthleteId == request.AthleteId, ct))
            throw new AppException(400, "La membresía no pertenece al atleta.");

        var payment = new Payment
        {
            AthleteId = request.AthleteId,
            MembershipId = request.MembershipId,
            Amount = request.Amount,
            Method = request.Method,
            Status = request.Status == PaymentStatus.Paid ? PaymentStatus.Pending : request.Status,
            Concept = request.Concept.Trim(),
            DueDate = request.DueDate ?? clock.Today,
            Reference = request.Reference,
            Notes = request.Notes,
            RegisteredBy = User.UserId()
        };
        db.Payments.Add(payment);
        audit.Log("payment.create", "Payment", payment.Id, $"{payment.Amount} {payment.Method}");
        await db.SaveChangesAsync(ct);
        // Si se registró como pagado, se usa el flujo común (activa la membresía y notifica).
        if (request.Status == PaymentStatus.Paid) await memberships.MarkPaidAsync(payment, request.Method, request.Reference, null, ct);
        return await GetDtoAsync(payment.Id, ct);
    }

    [HttpPost("{id:guid}/mark-paid"), Authorize(Roles = Roles.Admin)]
    public async Task<PaymentDto> MarkPaid(Guid id, MarkPaidRequest request, CancellationToken ct)
    {
        var payment = await db.Payments.FirstOrDefaultAsync(p => p.Id == id, ct) ?? throw new AppException(404, "Pago no encontrado.");
        payment.RegisteredBy = User.UserId();
        audit.Log("payment.mark-paid", "Payment", id, request.Method?.ToString());
        await memberships.MarkPaidAsync(payment, request.Method, request.Reference, null, ct);
        return await GetDtoAsync(id, ct);
    }

    [HttpPost("{id:guid}/cancel"), Authorize(Roles = Roles.Admin)]
    public async Task<PaymentDto> Cancel(Guid id, CancellationToken ct)
    {
        var payment = await db.Payments.FirstOrDefaultAsync(p => p.Id == id, ct) ?? throw new AppException(404, "Pago no encontrado.");
        if (payment.Status == PaymentStatus.Paid) throw new AppException(400, "Un pago ya cobrado no se cancela; registra un reembolso por separado.");
        payment.Status = PaymentStatus.Cancelled;
        audit.Log("payment.cancel", "Payment", id);
        await db.SaveChangesAsync(ct);
        return await GetDtoAsync(id, ct);
    }

    /// <summary>Inicia el cobro en línea de un pago pendiente (Stripe Checkout o Mercado Pago Checkout Pro).</summary>
    [HttpPost("{id:guid}/checkout")]
    public async Task<CheckoutSession> Checkout(Guid id, CheckoutRequest request, CancellationToken ct)
    {
        var payment = await db.Payments.Include(p => p.Athlete).ThenInclude(a => a!.User).FirstOrDefaultAsync(p => p.Id == id, ct)
                      ?? throw new AppException(404, "Pago no encontrado.");
        if (!User.IsInRole(Roles.Admin) && !(User.IsAthlete() && payment.AthleteId == User.UserId()))
            throw new AppException(403, "No puedes pagar este concepto.");
        if (payment.Status is not (PaymentStatus.Pending or PaymentStatus.Overdue))
            throw new AppException(400, "Este pago no está pendiente.");
        return await StartCheckoutAsync(payment, request.Provider, ct);
    }

    /// <summary>El atleta compra o renueva su membresía en línea desde la app/web.</summary>
    [HttpPost("purchase"), Authorize(Roles = Roles.Athlete)]
    public async Task<PurchaseResponse> Purchase(PurchaseRequest request, CancellationToken ct)
    {
        var provider = ParseProvider(request.Provider);
        var me = User.UserId();
        var (_, payment) = await memberships.CreateAsync(me, request.PlanId, null, provider, false, null, me, ct);
        payment.Athlete = await db.Athletes.Include(a => a.User).FirstAsync(a => a.Id == me, ct);
        var checkout = await StartCheckoutAsync(payment, request.Provider, ct);
        return new PurchaseResponse(payment.Id, checkout);
    }

    private async Task<CheckoutSession> StartCheckoutAsync(Payment payment, string providerName, CancellationToken ct)
    {
        var provider = ParseProvider(providerName);
        var email = payment.Athlete?.User?.Email;
        var session = provider == PaymentMethod.Stripe
            ? await stripe.CreateCheckoutAsync(payment, $"Vittoria CrossFit · {payment.Concept}", email, ct)
            : await mercadoPago.CreatePreferenceAsync(payment, $"Vittoria CrossFit · {payment.Concept}", email, ct);
        payment.Method = provider;
        payment.ProviderId = session.SessionId;
        await db.SaveChangesAsync(ct);
        return session;
    }

    private PaymentMethod ParseProvider(string provider)
    {
        var p = provider.Trim().ToLowerInvariant().Replace(" ", "").Replace("_", "");
        if (p == "stripe")
            return stripe.IsConfigured ? PaymentMethod.Stripe : throw new AppException(400, "Stripe no está configurado en este box.");
        if (p == "mercadopago")
            return mercadoPago.IsConfigured ? PaymentMethod.MercadoPago : throw new AppException(400, "Mercado Pago no está configurado en este box.");
        throw new AppException(400, "Proveedor de pago no soportado (usa Stripe o MercadoPago).");
    }

    private async Task<PaymentDto> GetDtoAsync(Guid id, CancellationToken ct)
    {
        var p = await db.Payments.AsNoTracking().Include(x => x.Athlete).ThenInclude(a => a!.User).FirstAsync(x => x.Id == id, ct);
        return ToDto(p);
    }

    private static PaymentDto ToDto(Payment p) => new(p.Id, p.AthleteId, p.Athlete?.User?.FullName ?? "", p.MembershipId, p.Amount,
        p.Currency, p.Method, Labels.Method(p.Method), p.Status, p.Concept, p.DueDate, p.PaidAt, p.Reference, p.Notes, p.CreatedAt);
}

/// <summary>Webhooks de los proveedores de pago (sin autenticación JWT; se validan por firma).</summary>
[ApiController]
[Route("api/webhooks")]
[AllowAnonymous]
public sealed class WebhooksController(StripeGateway stripe, MercadoPagoGateway mercadoPago, MembershipService memberships,
    ILogger<WebhooksController> logger) : ControllerBase
{
    [HttpPost("stripe")]
    public async Task<IActionResult> Stripe(CancellationToken ct)
    {
        using var reader = new StreamReader(Request.Body);
        var payload = await reader.ReadToEndAsync(ct);
        if (!stripe.VerifySignature(payload, Request.Headers["Stripe-Signature"].ToString()))
        {
            logger.LogWarning("Webhook de Stripe con firma inválida");
            return BadRequest();
        }

        using var doc = JsonDocument.Parse(payload);
        var root = doc.RootElement;
        var type = root.GetProperty("type").GetString();
        if (type is "checkout.session.completed" or "checkout.session.async_payment_succeeded")
        {
            var obj = root.GetProperty("data").GetProperty("object");
            var paid = obj.TryGetProperty("payment_status", out var ps) && ps.GetString() == "paid";
            if (paid && obj.TryGetProperty("metadata", out var meta) && meta.TryGetProperty("payment_id", out var pid)
                && Guid.TryParse(pid.GetString(), out var paymentId))
            {
                var sessionId = obj.TryGetProperty("id", out var sid) ? sid.GetString() : null;
                var found = await memberships.MarkPaidByIdAsync(paymentId, PaymentMethod.Stripe, sessionId, ct);
                logger.LogInformation("Stripe: pago {PaymentId} confirmado (encontrado: {Found})", paymentId, found);
            }
        }
        return Ok();
    }

    /// <summary>Notificaciones de Mercado Pago (formato webhook "payment" e IPN "topic=payment").</summary>
    [HttpPost("mercadopago")]
    public async Task<IActionResult> MercadoPago([FromQuery(Name = "data.id")] string? dataIdQuery, [FromQuery] string? id,
        [FromQuery] string? type, [FromQuery] string? topic, CancellationToken ct)
    {
        string? kind = type ?? topic;
        string? paymentId = dataIdQuery ?? id;

        if (Request.ContentLength is > 0)
        {
            try
            {
                using var doc = await JsonDocument.ParseAsync(Request.Body, cancellationToken: ct);
                var root = doc.RootElement;
                if (root.TryGetProperty("type", out var t)) kind ??= t.GetString();
                if (root.TryGetProperty("data", out var data) && data.TryGetProperty("id", out var did))
                    paymentId ??= did.ValueKind == JsonValueKind.Number ? did.GetRawText() : did.GetString();
            }
            catch (JsonException) { /* cuerpo vacío o no JSON */ }
        }

        if (kind != "payment" || string.IsNullOrWhiteSpace(paymentId)) return Ok();
        if (!mercadoPago.VerifySignature(Request.Headers["x-signature"].ToString(), Request.Headers["x-request-id"].ToString(), paymentId))
        {
            logger.LogWarning("Webhook de Mercado Pago con firma inválida");
            return BadRequest();
        }

        // El estado real se consulta siempre a la API de Mercado Pago (no se confía en el cuerpo recibido).
        var info = await mercadoPago.GetPaymentAsync(paymentId, ct);
        if (info is { Status: "approved" } && Guid.TryParse(info.ExternalReference, out var ourPaymentId))
        {
            var found = await memberships.MarkPaidByIdAsync(ourPaymentId, PaymentMethod.MercadoPago, info.Id, ct);
            logger.LogInformation("Mercado Pago: pago {PaymentId} aprobado (encontrado: {Found})", ourPaymentId, found);
        }
        return Ok();
    }
}
