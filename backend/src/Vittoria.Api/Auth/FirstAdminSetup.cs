using System.Security.Cryptography;
using System.Text;

namespace Vittoria.Api.Auth;

/// <summary>
/// Primer uso del sistema. Mientras no exista ningún administrador, la API genera al arrancar un código
/// de un solo uso y lo escribe en su registro (consola o logs del servidor). Con ese código se crea el
/// administrador desde la web (/setup). Así solo quien tiene acceso al servidor puede crearlo.
/// </summary>
public sealed class FirstAdminSetup
{
    // Sin caracteres que se confunden (0/O, 1/I/L).
    private const string Alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private readonly object _gate = new();
    private string? _code;

    /// <summary>Evita que dos peticiones simultáneas creen dos administradores.</summary>
    public SemaphoreSlim Lock { get; } = new(1, 1);

    /// <summary>Genera un código nuevo (formato ABCD-EFGH) y reemplaza el anterior.</summary>
    public string NewCode()
    {
        var chars = new char[8];
        for (var i = 0; i < chars.Length; i++)
            chars[i] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];
        var code = $"{new string(chars, 0, 4)}-{new string(chars, 4, 4)}";
        lock (_gate) _code = code;
        return code;
    }

    /// <summary>Compara sin distinguir mayúsculas, espacios ni guiones, en tiempo constante.</summary>
    public bool Matches(string? candidate)
    {
        string? expected;
        lock (_gate) expected = _code;
        if (expected is null || string.IsNullOrWhiteSpace(candidate)) return false;
        var a = Encoding.UTF8.GetBytes(Normalize(expected));
        var b = Encoding.UTF8.GetBytes(Normalize(candidate));
        return CryptographicOperations.FixedTimeEquals(a, b);
    }

    public void Clear()
    {
        lock (_gate) _code = null;
    }

    private static string Normalize(string value) =>
        new(value.Where(c => !char.IsWhiteSpace(c) && c != '-').Select(char.ToUpperInvariant).ToArray());
}
