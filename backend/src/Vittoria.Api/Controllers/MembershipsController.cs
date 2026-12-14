using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;

namespace Vittoria.Api.Controllers;

/// <summary>Planes de membresía (mensual, trimestral, anual). La lista activa es pública para la página de precios.</summary>
[ApiController]
[Route("api/plans")]
[Authorize]
public sealed class PlansController(AppDbContext db, AuditService audit) : ControllerBase
{
    public sealed record PlanDto(Guid Id, string Name, MembershipPeriod Period, int DurationMonths, decimal Price, string Currency,
        bool IncludesNutrition, string? Description, IReadOnlyList<string> Benefits, bool IsActive, int SortOrder, decimal MonthlyEquivalent);

    public sealed record SavePlanRequest(
        [Required, MaxLength(80)] string Name,
        MembershipPeriod Period,
        [Range(1, 36)] int DurationMonths,
        [Range(0, 1000000)] decimal Price,
        [MaxLength(3)] string? Currency,
        bool IncludesNutrition,
        [MaxLength(1000)] string? Description,
        List<string>? Benefits,
        bool IsActive = true,
        int SortOrder = 0);

    [HttpGet, AllowAnonymous]
    public async Task<List<PlanDto>> List([FromQuery] bool all = false, CancellationToken ct = default)
    {
        var q = db.MembershipPlans.AsNoTracking();
        if (!(all && User.IsInRole(Roles.Admin))) q = q.Where(p => p.IsActive);
        var rows = await q.OrderBy(p => p.SortOrder).ThenBy(p => p.Price).ToListAsync(ct);
        return rows.Select(ToDto).ToList();
    }

    [HttpPost, Authorize(Roles = Roles.Admin)]
    public async Task<PlanDto> Create(SavePlanRequest request, CancellationToken ct)
    {
        var plan = new MembershipPlan();
        Apply(plan, request);
        db.MembershipPlans.Add(plan);
        audit.Log("plan.create", "MembershipPlan", plan.Id, plan.Name);
        await db.SaveChangesAsync(ct);
        return ToDto(plan);
    }

    [HttpPut("{id:guid}"), Authorize(Roles = Roles.Admin)]
    public async Task<PlanDto> Update(Guid id, SavePlanRequest request, CancellationToken ct)
    {
        var plan = await db.MembershipPlans.FirstOrDefaultAsync(p => p.Id == id, ct) ?? throw new AppException(404, "Plan no encontrado.");
        Apply(plan, request);
        audit.Log("plan.update", "MembershipPlan", id, plan.Name);
        await db.SaveChangesAsync(ct);
        return ToDto(plan);
    }

    [HttpDelete("{id:guid}"), Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var plan = await db.MembershipPlans.FirstOrDefaultAsync(p => p.Id == id, ct) ?? throw new AppException(404, "Plan no encontrado.");
        if (await db.Memberships.AnyAsync(m => m.PlanId == id, ct)) plan.IsActive = false; // conserva el historial
        else db.MembershipPlans.Remove(plan);
        audit.Log("plan.delete", "MembershipPlan", id, plan.Name);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static void Apply(MembershipPlan p, SavePlanRequest r)
    {
        p.Name = r.Name.Trim();
        p.Period = r.Period;
        p.DurationMonths = r.DurationMonths;
        p.Price = r.Price;
        p.Currency = string.IsNullOrWhiteSpace(r.Currency) ? "MXN" : r.Currency.Trim().ToUpperInvariant();
        p.IncludesNutrition = r.IncludesNutrition;
        p.Description = r.Description;
        p.Benefits = (r.Benefits ?? []).Where(b => !string.IsNullOrWhiteSpace(b)).Select(b => b.Trim()).Take(20).ToList();
        p.IsActive = r.IsActive;
        p.SortOrder = r.SortOrder;
    }

    internal static PlanDto ToDto(MembershipPlan p) => new(p.Id, p.Name, p.Period, p.DurationMonths, p.Price, p.Currency,
        p.IncludesNutrition, p.Description, p.Benefits, p.IsActive, p.SortOrder,
        Math.Round(p.Price / Math.Max(1, p.DurationMonths), 2));
}

/// <summary>Membresías de los atletas.</summary>
[ApiController]
[Route("api/memberships")]
[Authorize]
public sealed class MembershipsController(AppDbContext db, IGymClock clock, MembershipService memberships,
    AthleteMetricsService metrics, AuditService audit) : ControllerBase
{
    public sealed record MembershipDto(Guid Id, Guid AthleteId, string AthleteName, Guid PlanId, string PlanName, MembershipPeriod Period,
        DateOnly StartDate, DateOnly EndDate, MembershipStatus Status, decimal Price, int DaysLeft, bool IncludesNutrition, DateTime CreatedAt);

    public sealed record CreateMembershipRequest(
        Guid AthleteId,
        Guid PlanId,
        DateOnly? StartDate,
        PaymentMethod Method = PaymentMethod.Cash,
        bool MarkAsPaid = true,
        [MaxLength(120)] string? Reference = null);

    public sealed record CreateMembershipResponse(MembershipDto Membership, Guid PaymentId);

    [HttpGet]
    public async Task<Paged<MembershipDto>> List([FromQuery] Guid? athleteId, [FromQuery] MembershipStatus? status,
        [FromQuery] string? search, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
    {
        if (!User.IsAthlete() && !User.IsInRole(Roles.Admin) && athleteId is null)
            throw new AppException(403, "Solo administración puede ver todas las membresías.");
        var q = db.Memberships.AsNoTracking().Include(m => m.Plan).Include(m => m.Athlete).ThenInclude(a => a!.User).AsQueryable();
        if (User.IsAthlete() || athleteId is not null)
        {
            var id = User.ResolveAthleteId(athleteId);
            q = q.Where(m => m.AthleteId == id);
        }
        if (status is not null) q = q.Where(m => m.Status == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = $"%{search.Trim()}%";
            q = q.Where(m => EF.Functions.ILike(m.Athlete!.User!.FirstName + " " + m.Athlete.User.LastName, s));
        }
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var total = await q.CountAsync(ct);
        var rows = await q.OrderByDescending(m => m.EndDate).ThenByDescending(m => m.CreatedAt)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new Paged<MembershipDto>(rows.Select(ToDto).ToList(), total, page, pageSize);
    }

    [HttpGet("current")]
    public async Task<MembershipBrief?> Current([FromQuery] Guid? athleteId, CancellationToken ct) =>
        await metrics.GetCurrentMembershipAsync(User.ResolveAthleteId(athleteId), ct);

    /// <summary>Alta o renovación de membresía (genera su pago). Si ya tiene una vigente, inicia al terminar la actual.</summary>
    [HttpPost, Authorize(Roles = Roles.Admin)]
    public async Task<CreateMembershipResponse> Create(CreateMembershipRequest request, CancellationToken ct)
    {
        if (request.Method is PaymentMethod.Stripe or PaymentMethod.MercadoPago && request.MarkAsPaid)
            throw new AppException(400, "Los pagos en línea se confirman automáticamente; registra el alta sin marcar como pagado.");
        var (membership, payment) = await memberships.CreateAsync(request.AthleteId, request.PlanId, request.StartDate,
            request.Method, request.MarkAsPaid, request.Reference, User.UserId(), ct);
        audit.Log("membership.create", "Membership", membership.Id, $"{membership.StartDate:yyyy-MM-dd}..{membership.EndDate:yyyy-MM-dd}");
        await db.SaveChangesAsync(ct);
        return new CreateMembershipResponse(await GetDtoAsync(membership.Id, ct), payment.Id);
    }

    [HttpPost("{id:guid}/cancel"), Authorize(Roles = Roles.Admin)]
    public async Task<MembershipDto> Cancel(Guid id, CancellationToken ct)
    {
        var m = await db.Memberships.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new AppException(404, "Membresía no encontrada.");
        m.Status = MembershipStatus.Cancelled;
        // Los pagos pendientes de esta membresía ya no se cobran.
        await db.Payments.Where(p => p.MembershipId == id && (p.Status == PaymentStatus.Pending || p.Status == PaymentStatus.Overdue))
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, PaymentStatus.Cancelled), ct);
        audit.Log("membership.cancel", "Membership", id);
        await db.SaveChangesAsync(ct);
        return await GetDtoAsync(id, ct);
    }

    private async Task<MembershipDto> GetDtoAsync(Guid id, CancellationToken ct)
    {
        var m = await db.Memberships.AsNoTracking().Include(x => x.Plan).Include(x => x.Athlete).ThenInclude(a => a!.User)
            .FirstAsync(x => x.Id == id, ct);
        return ToDto(m);
    }

    private MembershipDto ToDto(Membership m) => new(m.Id, m.AthleteId, m.Athlete?.User?.FullName ?? "", m.PlanId, m.Plan?.Name ?? "",
        m.Plan?.Period ?? MembershipPeriod.Monthly, m.StartDate, m.EndDate, m.Status, m.Price,
        Math.Max(0, m.EndDate.DayNumber - clock.Today.DayNumber), m.Plan?.IncludesNutrition ?? false, m.CreatedAt);
}
