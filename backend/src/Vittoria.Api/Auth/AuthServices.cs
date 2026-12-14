using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Auth;

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string storedHash);
}

/// <summary>
/// PBKDF2-SHA256 con 100,000 iteraciones y sal aleatoria de 16 bytes.
/// Formato: PBKDF2-SHA256$iteraciones$salBase64$hashBase64
/// </summary>
public sealed class Pbkdf2PasswordHasher : IPasswordHasher
{
    private const string Prefix = "PBKDF2-SHA256";
    private const int Iterations = 100_000;
    private const int SaltSize = 16;
    private const int KeySize = 32;

    public string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(SaltSize);
        var key = Rfc2898DeriveBytes.Pbkdf2(password, salt, Iterations, HashAlgorithmName.SHA256, KeySize);
        return string.Join('$', Prefix, Iterations.ToString(), Convert.ToBase64String(salt), Convert.ToBase64String(key));
    }

    public bool Verify(string password, string storedHash)
    {
        var parts = storedHash.Split('$');
        if (parts.Length != 4 || parts[0] != Prefix || !int.TryParse(parts[1], out var iterations) || iterations < 1)
            return false;
        byte[] salt, expected;
        try
        {
            salt = Convert.FromBase64String(parts[2]);
            expected = Convert.FromBase64String(parts[3]);
        }
        catch (FormatException)
        {
            return false;
        }
        var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, iterations, HashAlgorithmName.SHA256, expected.Length);
        return CryptographicOperations.FixedTimeEquals(actual, expected);
    }
}

public static class TokenHelpers
{
    /// <summary>Token aleatorio seguro, apto para URL.</summary>
    public static string RandomToken(int bytes = 48) =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(bytes)).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    /// <summary>En la base solo se guarda el hash SHA-256 de los tokens.</summary>
    public static string Sha256(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
}

public sealed record UserDto(
    Guid Id, string Email, string FirstName, string LastName, string FullName, UserRole Role,
    string? Phone, bool IsActive, Guid? BranchId, string? AvatarUrl, DateTime CreatedAt, DateTime? LastLoginAt)
{
    public static UserDto From(User u, IFileStorage storage) => new(
        u.Id, u.Email, u.FirstName, u.LastName, u.FullName, u.Role, u.Phone, u.IsActive, u.BranchId,
        u.AvatarKey is null ? null : storage.GetReadUrl(u.AvatarKey), u.CreatedAt, u.LastLoginAt);
}

public sealed record AuthResponse(string AccessToken, string RefreshToken, DateTime ExpiresAt, UserDto User);

public interface ITokenService
{
    Task<AuthResponse> IssueAsync(User user, CancellationToken ct);
    Task<AuthResponse?> RefreshAsync(string refreshToken, CancellationToken ct);
    Task RevokeAsync(string refreshToken, CancellationToken ct);
    Task RevokeAllAsync(Guid userId, CancellationToken ct);
}

public sealed class TokenService(AppDbContext db, IOptions<JwtOptions> options, IFileStorage storage) : ITokenService
{
    private readonly JwtOptions _jwt = options.Value;

    public async Task<AuthResponse> IssueAsync(User user, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var expires = now.AddMinutes(_jwt.AccessTokenMinutes);
        var claims = new List<Claim>
        {
            new("sub", user.Id.ToString()),
            new("email", user.Email),
            new("name", user.FullName),
            new("role", user.Role.ToString()),
            new("jti", Guid.NewGuid().ToString("N"))
        };

        var descriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            Issuer = _jwt.Issuer,
            Audience = _jwt.Audience,
            IssuedAt = now,
            NotBefore = now,
            Expires = expires,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwt.Key)), SecurityAlgorithms.HmacSha256)
        };
        var accessToken = new JsonWebTokenHandler().CreateToken(descriptor);

        var refreshToken = TokenHelpers.RandomToken();
        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = TokenHelpers.Sha256(refreshToken),
            ExpiresAt = now.AddDays(_jwt.RefreshTokenDays)
        });
        await db.SaveChangesAsync(ct);

        return new AuthResponse(accessToken, refreshToken, expires, UserDto.From(user, storage));
    }

    public async Task<AuthResponse?> RefreshAsync(string refreshToken, CancellationToken ct)
    {
        var hash = TokenHelpers.Sha256(refreshToken);
        var stored = await db.RefreshTokens.Include(r => r.User).FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
        if (stored?.User is null) return null;

        if (stored.RevokedAt is not null)
        {
            // Reutilización de un token ya rotado: posible robo. Se cierran todas las sesiones.
            await RevokeAllAsync(stored.UserId, ct);
            return null;
        }
        if (stored.ExpiresAt < DateTime.UtcNow || !stored.User.IsActive || stored.User.DeletedAt is not null)
            return null;

        stored.RevokedAt = DateTime.UtcNow;
        return await IssueAsync(stored.User, ct);
    }

    public async Task RevokeAsync(string refreshToken, CancellationToken ct)
    {
        var hash = TokenHelpers.Sha256(refreshToken);
        await db.RefreshTokens.Where(r => r.TokenHash == hash && r.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.RevokedAt, (DateTime?)DateTime.UtcNow), ct);
    }

    public async Task RevokeAllAsync(Guid userId, CancellationToken ct)
    {
        await db.RefreshTokens.Where(r => r.UserId == userId && r.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.RevokedAt, (DateTime?)DateTime.UtcNow), ct);
    }
}
