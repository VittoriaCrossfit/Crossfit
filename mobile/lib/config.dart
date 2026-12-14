/// Configuración de la app. La URL de la API se define al compilar:
///   flutter run --dart-define=API_URL=https://api.tu-box.com
/// Por defecto apunta al backend local visto desde el emulador de Android (10.0.2.2).
class AppConfig {
  static const String apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:5080');
  static const String appName = 'Vittoria CrossFit';
  static const String defaultPromoAsset = 'assets/promos/vittoria-flyer.jpg';
  static const String boxAddress = '134 C P° San Joaquín, Los Fresnos';
  static const String boxPhone = '462 346 6507';

  /// Las rutas relativas ("/api/files/...", "/promos/...") se sirven desde la API;
  /// las absolutas (Azure Blob con SAS) se usan tal cual.
  static String? resolveUrl(String? url) {
    if (url == null || url.isEmpty) return null;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    final base = apiUrl.endsWith('/') ? apiUrl.substring(0, apiUrl.length - 1) : apiUrl;
    return url.startsWith('/') ? '$base$url' : '$base/$url';
  }
}
