using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Controllers;

/// <summary>Fotos de progreso (frente, perfil izquierdo, perfil derecho, espalda) agrupadas por fecha.</summary>
[ApiController]
[Route("api/photos")]
[Authorize]
public sealed class PhotosController(AppDbContext db, IGymClock clock, IFileStorage storage, IOptions<StorageOptions> storageOptions) : ControllerBase
{
    public sealed record PhotoDto(Guid Id, PhotoAngle Angle, string Url, DateTime CreatedAt);
    public sealed record PhotoSetDto(DateOnly Date, IReadOnlyList<PhotoDto> Photos);

    public sealed class UploadPhotoForm
    {
        public Guid? AthleteId { get; set; }
        public DateOnly? Date { get; set; }
        public PhotoAngle Angle { get; set; }
        public IFormFile? File { get; set; }
    }

    [HttpGet]
    public async Task<List<PhotoSetDto>> List([FromQuery] Guid? athleteId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var rows = await db.ProgressPhotos.AsNoTracking().Where(p => p.AthleteId == id)
            .OrderByDescending(p => p.PhotoDate).ThenBy(p => p.Angle).ToListAsync(ct);
        return rows.GroupBy(p => p.PhotoDate)
            .Select(g => new PhotoSetDto(g.Key, g.Select(p => new PhotoDto(p.Id, p.Angle, storage.GetReadUrl(p.FileKey), p.CreatedAt)).ToList()))
            .ToList();
    }

    /// <summary>Sube (o reemplaza) la foto de un ángulo en una fecha. Atleta (propias), nutrióloga o administración.</summary>
    [HttpPost]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<PhotoDto> Upload([FromForm] UploadPhotoForm form, CancellationToken ct)
    {
        if (User.IsInRole(Roles.Coach) && !User.IsInRole(Roles.Admin))
            throw new AppException(403, "Las fotos de progreso las gestiona la nutrióloga o el propio atleta.");
        var athleteId = User.ResolveAthleteId(form.AthleteId);
        if (!await db.Athletes.AnyAsync(a => a.Id == athleteId, ct)) throw new AppException(404, "Atleta no encontrado.");
        UploadRules.EnsureImage(form.File, storageOptions.Value.MaxUploadMb);
        var date = form.Date ?? clock.Today;
        if (date > clock.Today) throw new AppException(400, "La fecha no puede ser futura.");

        string key;
        await using (var stream = form.File!.OpenReadStream())
            key = await storage.SaveAsync(stream, form.File.FileName, form.File.ContentType, $"photos/{athleteId:N}", ct);

        var photo = await db.ProgressPhotos.FirstOrDefaultAsync(p => p.AthleteId == athleteId && p.PhotoDate == date && p.Angle == form.Angle, ct);
        string? oldKey = null;
        if (photo is null)
        {
            photo = new ProgressPhoto { AthleteId = athleteId, PhotoDate = date, Angle = form.Angle };
            db.ProgressPhotos.Add(photo);
        }
        else
        {
            oldKey = photo.FileKey;
        }
        photo.FileKey = key;
        photo.UploadedBy = User.UserId();
        await db.SaveChangesAsync(ct);
        if (oldKey is not null) await storage.DeleteAsync(oldKey, ct);

        return new PhotoDto(photo.Id, photo.Angle, storage.GetReadUrl(photo.FileKey), photo.CreatedAt);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var photo = await db.ProgressPhotos.FirstOrDefaultAsync(p => p.Id == id, ct) ?? throw new AppException(404, "Foto no encontrada.");
        var allowed = User.IsInRole(Roles.Admin) || User.IsInRole(Roles.Nutritionist) || (User.IsAthlete() && photo.AthleteId == User.UserId());
        if (!allowed) throw new AppException(403, "No puedes eliminar esta foto.");
        db.ProgressPhotos.Remove(photo);
        await db.SaveChangesAsync(ct);
        await storage.DeleteAsync(photo.FileKey, ct);
        return NoContent();
    }
}
