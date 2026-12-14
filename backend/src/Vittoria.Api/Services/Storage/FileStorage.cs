using System.Security.Cryptography;
using System.Text;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Sas;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;

namespace Vittoria.Api.Services.Storage;

/// <summary>
/// Almacenamiento de archivos (fotos de progreso, dietas, imágenes de promociones).
/// En la base se guarda solo la "key"; la URL de lectura es temporal y firmada.
/// </summary>
public interface IFileStorage
{
    Task<string> SaveAsync(Stream content, string fileName, string contentType, string folder, CancellationToken ct);
    string GetReadUrl(string key, TimeSpan? ttl = null);
    Task DeleteAsync(string key, CancellationToken ct);
}

/// <summary>Disco local + URLs firmadas con HMAC (equivalente a SAS de Azure). Ideal para desarrollo.</summary>
public sealed class LocalFileStorage : IFileStorage
{
    private readonly string _root;
    private readonly byte[] _signingKey;

    public LocalFileStorage(IOptions<StorageOptions> options, IOptions<JwtOptions> jwt, IWebHostEnvironment env)
    {
        var o = options.Value;
        var root = Path.IsPathRooted(o.LocalRootPath) ? o.LocalRootPath : Path.Combine(env.ContentRootPath, o.LocalRootPath);
        _root = Path.GetFullPath(root);
        Directory.CreateDirectory(_root);
        _signingKey = Encoding.UTF8.GetBytes(string.IsNullOrWhiteSpace(o.SigningKey) ? jwt.Value.Key : o.SigningKey);
    }

    public async Task<string> SaveAsync(Stream content, string fileName, string contentType, string folder, CancellationToken ct)
    {
        var key = BuildKey(folder, fileName);
        var path = ResolvePath(key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await using var file = File.Create(path);
        await content.CopyToAsync(file, ct);
        return key;
    }

    public string GetReadUrl(string key, TimeSpan? ttl = null)
    {
        // La expiración se redondea a la hora para que el navegador pueda cachear la imagen.
        var expiresAt = DateTimeOffset.UtcNow.Add(ttl ?? TimeSpan.FromHours(12)).ToUnixTimeSeconds();
        var exp = (expiresAt / 3600 + 1) * 3600;
        return $"/api/files/{key}?exp={exp}&sig={Sign(key, exp)}";
    }

    public Task DeleteAsync(string key, CancellationToken ct)
    {
        var path = ResolvePath(key);
        if (File.Exists(path)) File.Delete(path);
        return Task.CompletedTask;
    }

    public bool IsValidSignature(string key, long exp, string? signature)
    {
        if (string.IsNullOrEmpty(signature) || exp < DateTimeOffset.UtcNow.ToUnixTimeSeconds()) return false;
        var expected = Encoding.ASCII.GetBytes(Sign(key, exp));
        var actual = Encoding.ASCII.GetBytes(signature);
        return CryptographicOperations.FixedTimeEquals(expected, actual);
    }

    public string ResolvePath(string key)
    {
        var full = Path.GetFullPath(Path.Combine(_root, key.Replace('/', Path.DirectorySeparatorChar)));
        if (!full.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new AppException(400, "Ruta de archivo inválida.");
        return full;
    }

    private string Sign(string key, long exp) =>
        Convert.ToHexString(HMACSHA256.HashData(_signingKey, Encoding.UTF8.GetBytes($"{key}|{exp}"))).ToLowerInvariant();

    internal static string BuildKey(string folder, string fileName)
    {
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        if (ext.Length > 8 || ext.Any(c => !char.IsLetterOrDigit(c) && c != '.')) ext = "";
        var now = DateTime.UtcNow;
        return $"{folder}/{now:yyyy}/{now:MM}/{Guid.NewGuid():N}{ext}";
    }
}

/// <summary>Azure Blob Storage con contenedor privado y URLs SAS de solo lectura.</summary>
public sealed class AzureBlobFileStorage : IFileStorage
{
    private readonly BlobContainerClient _container;

    public AzureBlobFileStorage(IOptions<StorageOptions> options)
    {
        var o = options.Value;
        if (string.IsNullOrWhiteSpace(o.AzureConnectionString))
            throw new InvalidOperationException("Configura Storage:AzureConnectionString para usar Azure Blob Storage.");
        _container = new BlobContainerClient(o.AzureConnectionString, o.AzureContainer);
        _container.CreateIfNotExists(PublicAccessType.None);
    }

    public async Task<string> SaveAsync(Stream content, string fileName, string contentType, string folder, CancellationToken ct)
    {
        var key = LocalFileStorage.BuildKey(folder, fileName);
        var blob = _container.GetBlobClient(key);
        await blob.UploadAsync(content, new BlobUploadOptions { HttpHeaders = new BlobHttpHeaders { ContentType = contentType } }, ct);
        return key;
    }

    public string GetReadUrl(string key, TimeSpan? ttl = null)
    {
        var blob = _container.GetBlobClient(key);
        var expiresAt = DateTimeOffset.UtcNow.Add(ttl ?? TimeSpan.FromHours(12));
        return blob.GenerateSasUri(BlobSasPermissions.Read, expiresAt).ToString();
    }

    public async Task DeleteAsync(string key, CancellationToken ct) =>
        await _container.GetBlobClient(key).DeleteIfExistsAsync(cancellationToken: ct);
}
