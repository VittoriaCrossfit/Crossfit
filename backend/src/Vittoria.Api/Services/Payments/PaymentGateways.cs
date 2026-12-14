using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Services.Payments;

public sealed record CheckoutSession(string Provider, string SessionId, string Url);

/// <summary>Stripe Checkout vía API REST (sin SDK) + verificación de firma de webhooks.</summary>
public sealed class StripeGateway(IHttpClientFactory httpFactory, IOptions<StripeOptions> options, IOptions<AppOptions> app)
{
    public bool IsConfigured => !string.IsNullOrWhiteSpace(options.Value.SecretKey);

    public async Task<CheckoutSession> CreateCheckoutAsync(Payment payment, string description, string? customerEmail, CancellationToken ct)
    {
        if (!IsConfigured) throw new AppException(400, "Stripe no está configurado.");
        var web = app.Value.WebUrl.TrimEnd('/');
        var form = new Dictionary<string, string>
        {
            ["mode"] = "payment",
            ["success_url"] = $"{web}/payments?checkout=success&payment={payment.Id}",
            ["cancel_url"] = $"{web}/payments?checkout=cancel&payment={payment.Id}",
            ["client_reference_id"] = payment.Id.ToString(),
            ["metadata[payment_id]"] = payment.Id.ToString(),
            ["line_items[0][quantity]"] = "1",
            ["line_items[0][price_data][currency]"] = payment.Currency.ToLowerInvariant(),
            ["line_items[0][price_data][unit_amount]"] = ((long)Math.Round(payment.Amount * 100m)).ToString(CultureInfo.InvariantCulture),
            ["line_items[0][price_data][product_data][name]"] = description
        };
        if (!string.IsNullOrWhiteSpace(customerEmail)) form["customer_email"] = customerEmail;

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.stripe.com/v1/checkout/sessions")
        {
            Content = new FormUrlEncodedContent(form)
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.SecretKey);
        using var response = await httpFactory.CreateClient().SendAsync(request, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
            throw new AppException(502, "No se pudo iniciar el pago con Stripe. Intenta más tarde.");
        using var doc = JsonDocument.Parse(body);
        return new CheckoutSession("Stripe", doc.RootElement.GetProperty("id").GetString()!, doc.RootElement.GetProperty("url").GetString()!);
    }

    /// <summary>Valida el encabezado Stripe-Signature (HMAC-SHA256 de "timestamp.payload").</summary>
    public bool VerifySignature(string payload, string? signatureHeader, int toleranceSeconds = 300)
    {
        var secret = options.Value.WebhookSecret;
        if (string.IsNullOrEmpty(secret) || string.IsNullOrEmpty(signatureHeader)) return false;

        string? timestamp = null;
        var signatures = new List<string>();
        foreach (var part in signatureHeader.Split(','))
        {
            var kv = part.Split('=', 2);
            if (kv.Length != 2) continue;
            if (kv[0].Trim() == "t") timestamp = kv[1].Trim();
            else if (kv[0].Trim() == "v1") signatures.Add(kv[1].Trim());
        }
        if (timestamp is null || !long.TryParse(timestamp, out var ts)) return false;
        if (Math.Abs(DateTimeOffset.UtcNow.ToUnixTimeSeconds() - ts) > toleranceSeconds) return false;

        var expected = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{timestamp}.{payload}"))).ToLowerInvariant();
        var expectedBytes = Encoding.ASCII.GetBytes(expected);
        return signatures.Any(s => CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(s), expectedBytes));
    }
}

public sealed record MercadoPagoPaymentInfo(string Id, string Status, string? ExternalReference, decimal Amount);

/// <summary>Mercado Pago Checkout Pro (preferencias) + consulta del pago notificado.</summary>
public sealed class MercadoPagoGateway(IHttpClientFactory httpFactory, IOptions<MercadoPagoOptions> options, IOptions<AppOptions> app)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public bool IsConfigured => !string.IsNullOrWhiteSpace(options.Value.AccessToken);

    public async Task<CheckoutSession> CreatePreferenceAsync(Payment payment, string title, string? payerEmail, CancellationToken ct)
    {
        if (!IsConfigured) throw new AppException(400, "Mercado Pago no está configurado.");
        var web = app.Value.WebUrl.TrimEnd('/');
        var api = app.Value.PublicApiUrl.TrimEnd('/');
        var body = new
        {
            items = new[] { new { title, quantity = 1, unit_price = payment.Amount, currency_id = payment.Currency } },
            external_reference = payment.Id.ToString(),
            back_urls = new
            {
                success = $"{web}/payments?checkout=success&payment={payment.Id}",
                failure = $"{web}/payments?checkout=cancel&payment={payment.Id}",
                pending = $"{web}/payments?checkout=pending&payment={payment.Id}"
            },
            auto_return = "approved",
            notification_url = $"{api}/api/webhooks/mercadopago",
            payer = payerEmail is null ? null : new { email = payerEmail }
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.mercadopago.com/checkout/preferences")
        {
            Content = JsonContent.Create(body, options: Json)
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.AccessToken);
        using var response = await httpFactory.CreateClient().SendAsync(request, ct);
        var text = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
            throw new AppException(502, "No se pudo iniciar el pago con Mercado Pago. Intenta más tarde.");
        using var doc = JsonDocument.Parse(text);
        return new CheckoutSession("MercadoPago", doc.RootElement.GetProperty("id").GetString()!, doc.RootElement.GetProperty("init_point").GetString()!);
    }

    public async Task<MercadoPagoPaymentInfo?> GetPaymentAsync(string paymentId, CancellationToken ct)
    {
        if (!IsConfigured) return null;
        using var request = new HttpRequestMessage(HttpMethod.Get, $"https://api.mercadopago.com/v1/payments/{Uri.EscapeDataString(paymentId)}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.AccessToken);
        using var response = await httpFactory.CreateClient().SendAsync(request, ct);
        if (!response.IsSuccessStatusCode) return null;
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
        var root = doc.RootElement;
        return new MercadoPagoPaymentInfo(
            paymentId,
            root.TryGetProperty("status", out var s) ? s.GetString() ?? "" : "",
            root.TryGetProperty("external_reference", out var e) && e.ValueKind == JsonValueKind.String ? e.GetString() : null,
            root.TryGetProperty("transaction_amount", out var a) && a.ValueKind == JsonValueKind.Number ? a.GetDecimal() : 0m);
    }

    /// <summary>
    /// Valida x-signature (ts=...,v1=...) con el manifiesto "id:{data.id};request-id:{x-request-id};ts:{ts};".
    /// Si no hay secreto configurado se acepta, porque el estado real siempre se consulta a la API de Mercado Pago.
    /// </summary>
    public bool VerifySignature(string? signatureHeader, string? requestId, string dataId)
    {
        var secret = options.Value.WebhookSecret;
        if (string.IsNullOrEmpty(secret)) return true;
        if (string.IsNullOrEmpty(signatureHeader)) return false;
        string? ts = null, v1 = null;
        foreach (var part in signatureHeader.Split(','))
        {
            var kv = part.Split('=', 2);
            if (kv.Length != 2) continue;
            if (kv[0].Trim() == "ts") ts = kv[1].Trim();
            if (kv[0].Trim() == "v1") v1 = kv[1].Trim();
        }
        if (ts is null || v1 is null) return false;
        var manifest = $"id:{dataId.ToLowerInvariant()};request-id:{requestId};ts:{ts};";
        var expected = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(manifest))).ToLowerInvariant();
        return CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(expected), Encoding.ASCII.GetBytes(v1));
    }
}
