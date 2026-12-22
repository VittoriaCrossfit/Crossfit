import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../config.dart';
import '../models/models.dart';
import 'session_store.dart';

class ApiException implements Exception {
  ApiException(this.status, this.message);
  final int status;
  final String message;

  @override
  String toString() => message;
}

/// Cliente HTTP de la API de Vittoria: agrega el JWT, renueva el token con el
/// refresh token (rotación) y traduce los errores ProblemDetails a mensajes en español.
class ApiClient {
  ApiClient(this._store);

  final SessionStore _store;
  final http.Client _http = http.Client();
  AuthSession? _session;
  Future<AuthSession?>? _refreshing;

  /// Se invoca cuando la sesión expira y no se pudo renovar (la app vuelve al login).
  void Function()? onSessionExpired;

  AuthSession? get session => _session;

  Future<AuthSession?> restore() async {
    _session = await _store.read();
    return _session;
  }

  Future<void> setSession(AuthSession? s) async {
    _session = s;
    await _store.write(s);
  }

  Uri _uri(String path) {
    final base = AppConfig.apiUrl.endsWith('/') ? AppConfig.apiUrl.substring(0, AppConfig.apiUrl.length - 1) : AppConfig.apiUrl;
    return Uri.parse('$base$path');
  }

  Future<AuthSession?> _refresh() {
    final current = _session;
    if (current == null) return Future.value(null);
    return _refreshing ??= () async {
      try {
        final res = await _http
            .post(_uri('/api/auth/refresh'),
                headers: {'Content-Type': 'application/json', 'Accept': 'application/json'},
                body: jsonEncode({'refreshToken': current.refreshToken}))
            .timeout(_timeout);
        if (res.statusCode != 200) {
          await setSession(null);
          return null;
        }
        final next = AuthSession.fromJson(jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>);
        await setSession(next);
        return next;
      } catch (_) {
        return null;
      } finally {
        _refreshing = null;
      }
    }();
  }

  Future<http.Response> _send(String method, String path, Object? body, String? token) {
    final headers = <String, String>{'Accept': 'application/json'};
    if (token != null) headers['Authorization'] = 'Bearer $token';
    final encoded = body == null ? null : jsonEncode(body);
    if (encoded != null) headers['Content-Type'] = 'application/json';
    final uri = _uri(path);
    final Future<http.Response> f = switch (method) {
      'GET' => _http.get(uri, headers: headers),
      'POST' => _http.post(uri, headers: headers, body: encoded ?? '{}'),
      'PUT' => _http.put(uri, headers: headers, body: encoded ?? '{}'),
      'DELETE' => _http.delete(uri, headers: headers),
      _ => throw ArgumentError('Método no soportado: $method'),
    };
    return f.timeout(_timeout);
  }

  // Generoso: un servidor gratis que se durmió tarda cerca de un minuto en despertar.
  static const _timeout = Duration(seconds: 75);

  /// Petición genérica. Devuelve el JSON decodificado (o null si la respuesta viene vacía).
  Future<dynamic> request(String method, String path, {Object? body, bool auth = true}) async {
    var current = auth ? _session : null;
    if (current != null && current.expiresAt.difference(DateTime.now()).inSeconds < 30) {
      current = await _refresh();
    }

    http.Response res;
    try {
      res = await _send(method, path, body, current?.accessToken);
      if (res.statusCode == 401 && auth && current != null) {
        final renewed = await _refresh();
        if (renewed != null) {
          res = await _send(method, path, body, renewed.accessToken);
        }
        if (res.statusCode == 401) {
          await setSession(null);
          onSessionExpired?.call();
          throw ApiException(401, 'Tu sesión expiró. Inicia sesión de nuevo.');
        }
      }
    } on ApiException {
      rethrow;
    } on TimeoutException {
      throw ApiException(0, 'El servidor tardó en responder; puede estar despertando. Intenta de nuevo en un momento.');
    } on SocketException {
      throw ApiException(0, 'No se pudo conectar con el servidor. Revisa tu conexión.');
    } on http.ClientException {
      throw ApiException(0, 'No se pudo conectar con el servidor. Revisa tu conexión.');
    }

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw ApiException(res.statusCode, _errorMessage(res));
    }
    if (res.statusCode == 204 || res.bodyBytes.isEmpty) return null;
    return jsonDecode(utf8.decode(res.bodyBytes));
  }

  Future<dynamic> get(String path) => request('GET', path);
  Future<dynamic> post(String path, [Object? body]) => request('POST', path, body: body ?? const {});
  Future<dynamic> put(String path, [Object? body]) => request('PUT', path, body: body ?? const {});
  Future<dynamic> delete(String path) => request('DELETE', path);

  /// Sube un archivo como multipart/form-data (fotos de progreso, avatar). [fields] son los campos de texto.
  Future<dynamic> upload(String path, {required String fileField, required String filePath, Map<String, String> fields = const {}}) async {
    Future<http.Response> send(String? token) async {
      final req = http.MultipartRequest('POST', _uri(path))
        ..headers['Accept'] = 'application/json'
        ..fields.addAll(fields)
        ..files.add(await http.MultipartFile.fromPath(fileField, filePath));
      if (token != null) req.headers['Authorization'] = 'Bearer $token';
      return http.Response.fromStream(await _http.send(req).timeout(const Duration(seconds: 90)));
    }

    var current = _session;
    if (current != null && current.expiresAt.difference(DateTime.now()).inSeconds < 30) current = await _refresh();
    http.Response res;
    try {
      res = await send(current?.accessToken);
      if (res.statusCode == 401 && current != null) {
        final renewed = await _refresh();
        if (renewed == null) {
          await setSession(null);
          onSessionExpired?.call();
          throw ApiException(401, 'Tu sesión expiró. Inicia sesión de nuevo.');
        }
        res = await send(renewed.accessToken);
      }
    } on ApiException {
      rethrow;
    } on TimeoutException {
      throw ApiException(0, 'La subida tardó demasiado. Revisa tu conexión e intenta de nuevo.');
    } on SocketException {
      throw ApiException(0, 'No se pudo conectar con el servidor. Revisa tu conexión.');
    } on http.ClientException {
      throw ApiException(0, 'No se pudo conectar con el servidor. Revisa tu conexión.');
    }
    if (res.statusCode == 413) throw ApiException(413, 'La imagen es demasiado grande.');
    if (res.statusCode < 200 || res.statusCode >= 300) throw ApiException(res.statusCode, _errorMessage(res));
    if (res.bodyBytes.isEmpty) return null;
    return jsonDecode(utf8.decode(res.bodyBytes));
  }

  /// Lista JSON → modelos.
  Future<List<T>> getList<T>(String path, T Function(Map<String, dynamic>) parse) async {
    final data = await get(path);
    if (data is! List) return <T>[];
    return data.map((e) => parse(e as Map<String, dynamic>)).toList();
  }

  Future<T> getObject<T>(String path, T Function(Map<String, dynamic>) parse) async {
    final data = await get(path);
    return parse(data as Map<String, dynamic>);
  }

  String _errorMessage(http.Response res) {
    if (res.statusCode == 429) return 'Demasiados intentos. Espera un minuto e intenta de nuevo.';
    try {
      final data = jsonDecode(utf8.decode(res.bodyBytes));
      if (data is Map<String, dynamic>) {
        final errors = data['errors'];
        if (errors is Map && errors.isNotEmpty) {
          final first = errors.values.first;
          if (first is List && first.isNotEmpty) return first.first.toString();
        }
        final detail = data['detail'] ?? data['title'];
        if (detail is String && detail.isNotEmpty) return detail;
      }
    } catch (_) {
      // Respuesta sin JSON.
    }
    return switch (res.statusCode) {
      403 => 'No tienes permiso para realizar esta acción.',
      404 => 'No encontrado.',
      >= 500 => 'Ocurrió un error en el servidor. Intenta más tarde.',
      _ => 'Error ${res.statusCode}',
    };
  }

  /// Construye un query string ignorando valores nulos o vacíos.
  static String qs(Map<String, Object?> params) {
    final parts = params.entries
        .where((e) => e.value != null && e.value.toString().isNotEmpty)
        .map((e) => '${Uri.encodeQueryComponent(e.key)}=${Uri.encodeQueryComponent(e.value.toString())}');
    return parts.isEmpty ? '' : '?${parts.join('&')}';
  }
}
