import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../models/models.dart';

/// Guarda la sesión (tokens + usuario) cifrada en Keychain / Keystore.
class SessionStore {
  static const _key = 'vittoria_session';
  static const _serverKey = 'vittoria_server_url';
  final FlutterSecureStorage _storage = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  /// Servidor elegido en el login (solo en la versión de prueba).
  Future<String?> readServerUrl() async {
    try {
      return await _storage.read(key: _serverKey);
    } catch (_) {
      return null;
    }
  }

  Future<void> writeServerUrl(String? url) async {
    if (url == null) {
      await _storage.delete(key: _serverKey);
    } else {
      await _storage.write(key: _serverKey, value: url);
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
