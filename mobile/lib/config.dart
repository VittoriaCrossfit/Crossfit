import 'package:flutter/foundation.dart' show kDebugMode;

/// Configuración de la app. La URL de la API se define al compilar:
///   flutter run --dart-define=API_URL=https://api.tu-box.com
/// Por defecto apunta al backend local visto desde el emulador de Android (10.0.2.2).
class AppConfig {
  /// URL de la API fijada al compilar.
  static const String compiledApiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:5080');

  /// Versión de prueba (--dart-define=DEMO_BUILD=true): el login muestra las cuentas demo y permite
  /// cambiar el servidor sin reinstalar (útil con links temporales). Nunca en la versión de las tiendas.
  static const bool demoBuild = bool.fromEnvironment('DEMO_BUILD');

  /// Accesos rápidos a las cuentas demo: en la versión de prueba y al desarrollar.
  static bool get showDemoAccounts => demoBuild || kDebugMode;

  static const String appName = 'Vittoria CrossFit';
  static const String defaultPromoAsset = 'assets/promos/vittoria-flyer.jpg';
  static const String boxAddress = '134 C P° San Joaquín, Los Fresnos';
  static const String boxPhone = '462 346 6507';

  static String? _serverOverride;

  /// URL de la API en uso: la elegida en el login (solo versión de prueba) o la de compilación.
  static String get apiUrl => _serverOverride ?? compiledApiUrl;

  static bool get hasServerOverride => _serverOverride != null;

  /// Cambia el servidor en uso. `null`, vacío o igual al de compilación vuelve al de compilación.
  static void setServerOverride(String? url) {
    final v = normalizeServerUrl(url);
    _serverOverride = (v == null || v == normalizeServerUrl(compiledApiUrl)) ? null : v;
  }

  /// Limpia lo que escribe la persona: quita espacios y "/" finales y agrega https:// si falta.
  /// Devuelve null si no es una dirección http(s) válida.
  static String? normalizeServerUrl(String? url) {
    if (url == null) return null;
    var v = url.trim();
    if (v.isEmpty) return null;
    if (!v.startsWith('http://') && !v.startsWith('https://')) v = 'https://$v';
    while (v.endsWith('/')) {
      v = v.substring(0, v.length - 1);
    }
    final uri = Uri.tryParse(v);
    if (uri == null || uri.host.isEmpty) return null;
    return v;
  }

  /// Las rutas relativas ("/api/files/...", "/promos/...") se sirven desde la API;
  /// las absolutas (Azure Blob con SAS) se usan tal cual.
  static String? resolveUrl(String? url) {
    if (url == null || url.isEmpty) return null;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    final api = apiUrl;
    final base = api.endsWith('/') ? api.substring(0, api.length - 1) : api;
    return url.startsWith('/') ? '$base$url' : '$base/$url';
  }
}
