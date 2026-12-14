using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using System.ComponentModel.DataAnnotations;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Controllers;

/// <summary>
/// Promociones / propaganda del box (p. ej. el flyer de Vittoria CrossFit) que se muestran
/// en el login, en los dashboards y en la app móvil.
/// </summary>
[ApiController]
[Route("api/promotions")]
[Authorize]
public sealed class PromotionsController(AppDbContext db, IGymClock clock, IFileStorage storage, IOptions<StorageOptions> storageOptions,
    AuditService audit) : ControllerBase
{
    public sealed record PromotionDto(Guid Id, string Title, string? Description, string? ImageUrl, string? LinkUrl,
        PromotionAudience Audience, DateOnly? StartDate, DateOnly? EndDate, bool IsActive, int SortOrder);

    public sealed class SavePromotionForm
    {
        [Required, MaxLength(150)] public string Title { get; set; } = "";
        [MaxLength(4000)] public string? Description { get; set; }
        [MaxLength(500)] public string? LinkUrl { get; set; }
        /// <summary>Ruta pública fija (p. ej. /promos/vittoria-flyer.jpg) si no se sube archivo.</summary>
        [MaxLength(500)] public string? ImageUrl { get; set; }
        public PromotionAudience Audience { get; set; } = PromotionAudience.All;
        public DateOnly? StartDate { get; set; }
        public DateOnly? EndDate { get; set; }
        public bool IsActive { get; set; } = true;
        public int SortOrder { get; set; }
        public IFormFile? Image { get; set; }
    }

    /// <summary>Promociones vigentes. Sin sesión solo se devuelven las públicas (pantalla de login / sitio).</summary>
    [HttpGet("active"), AllowAnonymous]
    public async Task<List<PromotionDto>> Active(CancellationToken ct)
    {
        var today = clock.Today;
        var signedIn = User.Identity?.IsAuthenticated == true;
        var q = db.Promotions.AsNoTracking().Where(p => p.IsActive
            && (p.StartDate == null || p.StartDate <= today) && (p.EndDate == null || p.EndDate >= today));
        // Con sesión: "All" y "Athletes" (el personal ve también las públicas para revisarlas).
        if (!signedIn)
            q = q.Where(p => p.Audience == PromotionAudience.All || p.Audience == PromotionAudience.Public);
        else if (!User.IsStaff())
            q = q.Where(p => p.Audience == PromotionAudience.All || p.Audience == PromotionAudience.Athletes);
        var rows = await q.OrderBy(p => p.SortOrder).ThenByDescending(p => p.CreatedAt).ToListAsync(ct);
        return rows.Select(ToDto).ToList();
    }

    [HttpGet, Authorize(Roles = Roles.Admin)]
    public async Task<List<PromotionDto>> List(CancellationToken ct)
    {
        var rows = await db.Promotions.AsNoTracking().OrderBy(p => p.SortOrder).ThenByDescending(p => p.CreatedAt).ToListAsync(ct);
        return rows.Select(ToDto).ToList();
    }

    [HttpPost, Authorize(Roles = Roles.Admin)]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<PromotionDto> Create([FromForm] SavePromotionForm form, CancellationToken ct)
    {
        var promo = new Promotion();
        await ApplyAsync(promo, form, ct);
        if (promo.ImageKey is null && string.IsNullOrWhiteSpace(promo.ImageUrl))
            throw new AppException(400, "Sube una imagen para la promoción.");
        db.Promotions.Add(promo);
        audit.Log("promotion.create", "Promotion", promo.Id, promo.Title);
        await db.SaveChangesAsync(ct);
        return ToDto(promo);
    }

    [HttpPut("{id:guid}"), Authorize(Roles = Roles.Admin)]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<PromotionDto> Update(Guid id, [FromForm] SavePromotionForm form, CancellationToken ct)
    {
        var promo = await db.Promotions.FirstOrDefaultAsync(p => p.Id == id, ct) ?? throw new AppException(404, "Promoción no encontrada.");
        var oldKey = promo.ImageKey;
        await ApplyAsync(promo, form, ct);
        audit.Log("promotion.update", "Promotion", id, promo.Title);
        await db.SaveChangesAsync(ct);
        if (oldKey is not null && oldKey != promo.ImageKey) await storage.DeleteAsync(oldKey, ct);
        return ToDto(promo);
    }

    [HttpDelete("{id:guid}"), Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var promo = await db.Promotions.FirstOrDefaultAsync(p => p.Id == id, ct) ?? throw new AppException(404, "Promoción no encontrada.");
        db.Promotions.Remove(promo);
        audit.Log("promotion.delete", "Promotion", id, promo.Title);
        await db.SaveChangesAsync(ct);
        if (promo.ImageKey is not null) await storage.DeleteAsync(promo.ImageKey, ct);
        return NoContent();
    }

    private async Task ApplyAsync(Promotion p, SavePromotionForm f, CancellationToken ct)
    {
        if (f.EndDate is not null && f.StartDate is not null && f.EndDate < f.StartDate)
            throw new AppException(400, "La fecha final debe ser posterior a la inicial.");
        if (!string.IsNullOrWhiteSpace(f.LinkUrl) && !IsSafeLink(f.LinkUrl))
            throw new AppException(400, "El enlace debe empezar con https://, http://, tel:, mailto: o ser una ruta del sitio (/...).");
        if (!string.IsNullOrWhiteSpace(f.ImageUrl) && !(f.ImageUrl.StartsWith('/') || f.ImageUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase)))
            throw new AppException(400, "La imagen debe ser una ruta del sitio (/promos/...) o una URL https.");

        p.Title = f.Title.Trim();
        p.Description = f.Description;
        p.LinkUrl = string.IsNullOrWhiteSpace(f.LinkUrl) ? null : f.LinkUrl.Trim();
        p.Audience = f.Audience;
        p.StartDate = f.StartDate;
        p.EndDate = f.EndDate;
        p.IsActive = f.IsActive;
        p.SortOrder = f.SortOrder;

        if (f.Image is not null)
        {
            UploadRules.EnsureImage(f.Image, storageOptions.Value.MaxUploadMb);
            await using var stream = f.Image.OpenReadStream();
            p.ImageKey = await storage.SaveAsync(stream, f.Image.FileName, f.Image.ContentType, "promotions", ct);
            p.ImageUrl = null;
        }
        else if (!string.IsNullOrWhiteSpace(f.ImageUrl))
        {
            p.ImageUrl = f.ImageUrl.Trim();
            p.ImageKey = null;
        }
    }

    private static bool IsSafeLink(string url)
    {
        var u = url.Trim();
        return u.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || u.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
            || u.StartsWith("tel:", StringComparison.OrdinalIgnoreCase) || u.StartsWith("mailto:", StringComparison.OrdinalIgnoreCase)
            || u.StartsWith('/');
    }

    private PromotionDto ToDto(Promotion p) => new(p.Id, p.Title, p.Description,
        p.ImageKey is not null ? storage.GetReadUrl(p.ImageKey) : p.ImageUrl,
        p.LinkUrl, p.Audience, p.StartDate, p.EndDate, p.IsActive, p.SortOrder);
}

/// <summary>Sirve los archivos del almacenamiento local mediante URL firmada (equivalente a SAS de Azure).</summary>
[ApiController]
[Route("api/files")]
[AllowAnonymous]
public sealed class FilesController(IFileStorage storage) : ControllerBase
{
    private static readonly Dictionary<string, string> ContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".webp"] = "image/webp",
        [".pdf"] = "application/pdf",
        [".doc"] = "application/msword",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    };

    [HttpGet("{**key}")]
    public IActionResult Get(string key, [FromQuery] long exp, [FromQuery] string? sig)
    {
        if (storage is not LocalFileStorage local) return NotFound();
        if (!local.IsValidSignature(key, exp, sig)) return StatusCode(StatusCodes.Status403Forbidden);
        var path = local.ResolvePath(key);
        if (!System.IO.File.Exists(path)) return NotFound();
        var contentType = ContentTypes.GetValueOrDefault(Path.GetExtension(path), "application/octet-stream");
        Response.Headers.CacheControl = "private, max-age=3600";
        return PhysicalFile(path, contentType, enableRangeProcessing: true);
    }
}
