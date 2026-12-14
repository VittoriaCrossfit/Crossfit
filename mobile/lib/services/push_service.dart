import 'dart:async';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';

import '../core/api_client.dart';

/// Notificaciones push con Firebase Cloud Messaging.
/// Es opcional: si el proyecto no tiene configuración de Firebase (google-services.json /
/// GoogleService-Info.plist), la inicialización falla en silencio y la app funciona sin push.
class PushService {
  PushService(this.messengerKey);

  final GlobalKey<ScaffoldMessengerState> messengerKey;
  bool _ready = false;
  String? _token;
  StreamSubscription<String>? _refreshSub;
  StreamSubscription<RemoteMessage>? _messageSub;

  bool get isAvailable => _ready;

  Future<void> init() async {
    try {
      await Firebase.initializeApp();
      _ready = true;
      _messageSub = FirebaseMessaging.onMessage.listen(_onForegroundMessage);
    } catch (_) {
      _ready = false;
    }
  }

  void _onForegroundMessage(RemoteMessage message) {
    final n = message.notification;
    if (n == null) return;
    messengerKey.currentState?.showSnackBar(
      SnackBar(
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(n.title ?? 'Vittoria CrossFit', style: const TextStyle(fontWeight: FontWeight.w700)),
            if ((n.body ?? '').isNotEmpty) Text(n.body!),
          ],
        ),
        duration: const Duration(seconds: 5),
      ),
    );
  }

  String get _platform => Platform.isIOS ? 'ios' : 'android';

  /// Pide permiso y registra el token del dispositivo en la API (después del login).
  Future<void> register(ApiClient api) async {
    if (!_ready) return;
    try {
      final settings = await FirebaseMessaging.instance.requestPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;
      _token = await FirebaseMessaging.instance.getToken();
      if (_token == null) return;
      await api.post('/api/notifications/device-tokens', {'token': _token, 'platform': _platform});
      await _refreshSub?.cancel();
      _refreshSub = FirebaseMessaging.instance.onTokenRefresh.listen((t) async {
        _token = t;
        try {
          await api.post('/api/notifications/device-tokens', {'token': t, 'platform': _platform});
        } catch (_) {
          // Se reintentará en el próximo inicio de sesión.
        }
      });
    } catch (_) {
      // Sin push en este dispositivo; no bloquea la app.
    }
  }

  /// Da de baja el token al cerrar sesión para no enviar avisos a un teléfono ajeno.
  Future<void> unregister(ApiClient api) async {
    await _refreshSub?.cancel();
    _refreshSub = null;
    final token = _token;
    if (!_ready || token == null) return;
    try {
      await api.delete('/api/notifications/device-tokens?token=${Uri.encodeQueryComponent(token)}');
    } catch (_) {
      // Si falla, el backend descarta tokens inválidos cuando FCM los rechaza.
    }
    _token = null;
  }

  Future<void> dispose() async {
    await _refreshSub?.cancel();
    await _messageSub?.cancel();
  }
}
