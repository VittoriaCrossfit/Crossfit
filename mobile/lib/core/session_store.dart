import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../models/models.dart';

/// Guarda la sesión (tokens + usuario) cifrada en Keychain / Keystore.
class SessionStore {
  static const _key = 'vittoria_session';
  static const _serverKey = 'vittoria_server_url';
  // Servidor de compilación vigente cuando se eligió el otro. Si la app se reinstala con otro
  // servidor de compilación, la elección anterior ya no aplica.
  static const _serverBaseKey = 'vittoria_server_base';
  final FlutterSecureStorage _storage = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  /// Servidor elegido en el login (solo con SERVER_PICKER), si se eligió con este mismo [compiledUrl].
  Future<String?> readServerUrl({required String compiledUrl}) async {
    try {
      final base = await _storage.read(key: _serverBaseKey);
      if (base != compiledUrl) return null;
      return await _storage.read(key: _serverKey);
    } catch (_) {
      return null;
    }
  }

  Future<void> writeServerUrl(String? url, {required String compiledUrl}) async {
    if (url == null) {
      await _storage.delete(key: _serverKey);
      await _storage.delete(key: _serverBaseKey);
    } else {
      await _storage.write(key: _serverKey, value: url);
      await _storage.write(key: _serverBaseKey, value: compiledUrl);
    }
  }

  Future<AuthSession?> read() async {
    try {
      final raw = await _storage.read(key: _key);
      if (raw == null) return null;
      return AuthSession.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      // Datos corruptos o de una versión anterior: se descarta la sesión.
      await _storage.delete(key: _key);
      return null;
    }
  }

  Future<void> write(AuthSession? session) async {
    if (session == null) {
      await _storage.delete(key: _key);
    } else {
      await _storage.write(key: _key, value: jsonEncode(session.toJson()));
    }
  }
}
