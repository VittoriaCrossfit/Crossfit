using System.Security.Cryptography;
using System.Text;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Sas;
using Microsoft.Extensions.Options;
using Npgsql;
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

/// <summary>Almacenamientos que sirve la propia API en /api/files con URL firmada (Local y Database).</summary>
public interface ISignedFileStore
{
    bool IsValidSignature(string key, long exp, string? signature);
    Task<StoredFile?> OpenAsync(string key, CancellationToken ct);
}

public sealed record StoredFile(Stream Content, string ContentType);

/// <summary>Firma HMAC de las URLs de /api/files (equivalente a SAS de Azure).</summary>
internal sealed class UrlSigner(string? signingKey, string fallbackKey)
{
    private readonly byte[] _key = Encoding.UTF8.GetBytes(string.IsNullOrWhiteSpace(signingKey) ? fallbackKey : signingKey);

    public string ReadUrl(string key, TimeSpan? ttl)
    {
        // La expiración se redondea a la hora para que el navegador pueda cachear la imagen.
        var expiresAt = DateTimeOffset.UtcNow.Add(ttl ?? TimeSpan.FromHours(12)).ToUnixTimeSeconds();
        var exp = (expiresAt / 3600 + 1) * 3600;
        return $"/api/files/{key}?exp={exp}&sig={Sign(key, exp)}";
    }

    public bool IsValid(string key, long exp, string? signature)
    {
        if (string.IsNullOrEmpty(signature) || exp < DateTimeOffset.UtcNow.ToUnixTimeSeconds()) return false;
        var expected = Encoding.ASCII.GetBytes(Sign(key, exp));
        var actual = Encoding.ASCII.GetBytes(signature);
        return CryptographicOperations.FixedTimeEquals(expected, actual);
    }

    private string Sign(string key, long exp) =>
        Convert.ToHexString(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes($"{key}|{exp}"))).ToLowerInvariant();
}

public static class FileContentTypes
{
    private static readonly Dictionary<string, string> Map = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".webp"] = "image/webp",
        [".pdf"] = "application/pdf",
        [".doc"] = "application/msword",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    };

    /// <summary>Tipo según la extensión de la key (nunca el que mandó el cliente, para no servir HTML).</summary>
    public static string FromKey(string key) => Map.GetValueOrDefault(Path.GetExtension(key), "application/octet-stream");
}

/// <summary>Disco local + URLs firmadas con HMAC. Ideal para desarrollo o un servidor con disco propio.</summary>
public sealed class LocalFileStorage : IFileStorage, ISignedFileStore
{
    private readonly string _root;
    private readonly UrlSigner _signer;

    public LocalFileStorage(IOptions<StorageOptions> options, IOptions<JwtOptions> jwt, IWebHostEnvironment env)
    {
        var o = options.Value;
        var root = Path.IsPathRooted(o.LocalRootPath) ? o.LocalRootPath : Path.Combine(env.ContentRootPath, o.LocalRootPath);
        _root = Path.GetFullPath(root);
        Directory.CreateDirectory(_root);
        _signer = new UrlSigner(o.SigningKey, jwt.Value.Key);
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

    public string GetReadUrl(string key, TimeSpan? ttl = null) => _signer.ReadUrl(key, ttl);

    public Task DeleteAsync(string key, CancellationToken ct)
    {
        var path = ResolvePath(key);
        if (File.Exists(path)) File.Delete(path);
        return Task.CompletedTask;
    }

    public bool IsValidSignature(string key, long exp, string? signature) => _signer.IsValid(key, exp, signature);

    public Task<StoredFile?> OpenAsync(string key, CancellationToken ct)
    {
        var path = ResolvePath(key);
        if (!File.Exists(path)) return Task.FromResult<StoredFile?>(null);
        Stream stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 64 * 1024, useAsync: true);
        return Task.FromResult<StoredFile?>(new StoredFile(stream, FileContentTypes.FromKey(key)));
    }

    public string ResolvePath(string key)
    {
        var full = Path.GetFullPath(Path.Combine(_root, key.Replace('/', Path.DirectorySeparatorChar)));
        if (!full.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new AppException(400, "Ruta de archivo inválida.");
        return full;
    }

    internal static string BuildKey(string folder, string fileName)
    {
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        if (ext.Length > 8 || ext.Any(c => !char.IsLetterOrDigit(c) && c != '.')) ext = "";
        var now = DateTime.UtcNow;
        return $"{folder}/{now:yyyy}/{now:MM}/{Guid.NewGuid():N}{ext}";
    }
}

/// <summary>
/// Archivos guardados en la misma base PostgreSQL (tabla stored_files). Pensado para servidores sin disco
/// permanente (p. ej. el plan gratis de Render, que borra el disco al dormirse o reiniciarse).
/// </summary>
public sealed class DatabaseFileStorage : IFileStorage, ISignedFileStore, IDisposable
{
    private const string CreateTableSql = """
        CREATE TABLE IF NOT EXISTS stored_files (
            key           varchar(300) PRIMARY KEY,
            content_type  varchar(150) NOT NULL,
            size_bytes    bigint       NOT NULL,
            data          bytea        NOT NULL,
            created_at    timestamptz  NOT NULL DEFAULT now()
        )
        """;

    private readonly NpgsqlDataSource _db;
    private readonly UrlSigner _signer;
    private readonly SemaphoreSlim _init = new(1, 1);
    private bool _ready;

    public DatabaseFileStorage(IConfiguration config, IOptions<StorageOptions> options, IOptions<JwtOptions> jwt)
    {
        var cs = config.GetConnectionString("Default") ?? throw new InvalidOperationException("Falta ConnectionStrings:Default.");
        _db = NpgsqlDataSource.Create(PostgresConnection.Normalize(cs));
        _signer = new UrlSigner(options.Value.SigningKey, jwt.Value.Key);
    }

    public async Task<string> SaveAsync(Stream content, string fileName, string contentType, string folder, CancellationToken ct)
    {
        await EnsureTableAsync(ct);
        var key = LocalFileStorage.BuildKey(folder, fileName);
        using var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, ct);
        await using var cmd = _db.CreateCommand(
            "INSERT INTO stored_files (key, content_type, size_bytes, data) VALUES (@key, @type, @size, @data)");
        cmd.Parameters.AddWithValue("key", key);
        cmd.Parameters.AddWithValue("type", string.IsNullOrWhiteSpace(contentType) ? "application/octet-stream" : contentType);
        cmd.Parameters.AddWithValue("size", buffer.Length);
        cmd.Parameters.AddWithValue("data", buffer.ToArray());
        await cmd.ExecuteNonQueryAsync(ct);
        return key;
    }

    public string GetReadUrl(string key, TimeSpan? ttl = null) => _signer.ReadUrl(key, ttl);

    public async Task DeleteAsync(string key, CancellationToken ct)
    {
        await EnsureTableAsync(ct);
        await using var cmd = _db.CreateCommand("DELETE FROM stored_files WHERE key = @key");
        cmd.Parameters.AddWithValue("key", key);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public bool IsValidSignature(string key, long exp, string? signature) => _signer.IsValid(key, exp, signature);

    public async Task<StoredFile?> OpenAsync(string key, CancellationToken ct)
    {
        await EnsureTableAsync(ct);
        await using var cmd = _db.CreateCommand("SELECT data FROM stored_files WHERE key = @key");
        cmd.Parameters.AddWithValue("key", key);
        if (await cmd.ExecuteScalarAsync(ct) is not byte[] data) return null;
        return new StoredFile(new MemoryStream(data, writable: false), FileContentTypes.FromKey(key));
    }

    public void Dispose()
    {
        _db.Dispose();
        _init.Dispose();
    }

    private async Task EnsureTableAsync(CancellationToken ct)
    {
        if (_ready) return;
        await _init.WaitAsync(ct);
        try
        {
            if (_ready) return;
            await using var cmd = _db.CreateCommand(CreateTableSql);
            await cmd.ExecuteNonQueryAsync(ct);
            _ready = true;
        }
        finally
        {
            _init.Release();
        }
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
