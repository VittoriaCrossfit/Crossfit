import 'dart:async';

import 'package:flutter/foundation.dart';

import '../core/api_client.dart';
import '../models/models.dart';
import '../services/push_service.dart';

enum AuthStatus { loading, signedOut, signedIn }

/// Estado de la sesión: login, cierre de sesión, cambio de contraseña y datos del usuario.
class AuthController extends ChangeNotifier {
  AuthController(this.api, this.push) {
    api.onSessionExpired = _onExpired;
  }

  final ApiClient api;
  final PushService push;
  AuthStatus status = AuthStatus.loading;

  AppUser? get user => api.session?.user;

  Future<void> init() async {
    final s = await api.restore();
    if (s != null && !s.user.isAthlete) {
      await api.setSession(null);
    }
    status = api.session == null ? AuthStatus.signedOut : AuthStatus.signedIn;
    notifyListeners();
    if (status == AuthStatus.signedIn) {
      unawaited(push.register(api));
      unawaited(refreshMe().catchError((_) {}));
    }
  }

  Future<void> login(String email, String password) async {
    final data = await api.request('POST', '/api/auth/login', body: {'email': email.trim(), 'password': password}, auth: false);
    final session = AuthSession.fromJson(data as Json);
    if (!session.user.isAthlete) {
      // La app móvil es para atletas: se revoca la sesión recién creada.
      try {
        await api.request('POST', '/api/auth/logout', body: {'refreshToken': session.refreshToken}, auth: false);
      } catch (_) {}
      throw ApiException(403, 'Esta app es para atletas. Entra al panel web con tu cuenta de personal del box.');
    }
    await api.setSession(session);
    status = AuthStatus.signedIn;
    notifyListeners();
    unawaited(push.register(api));
  }

  Future<String> forgotPassword(String email) async {
    final data = await api.request('POST', '/api/auth/forgot-password', body: {'email': email.trim()}, auth: false);
    return (data is Map && data['message'] is String) ? data['message'] as String : 'Si el correo existe, te enviamos un enlace para restablecer tu contraseña.';
  }

  Future<void> logout() async {
    final s = api.session;
    await push.unregister(api);
    if (s != null) {
      try {
        await api.request('POST', '/api/auth/logout', body: {'refreshToken': s.refreshToken}, auth: false);
      } catch (_) {
        // La sesión local se cierra de todos modos.
      }
    }
    await api.setSession(null);
    status = AuthStatus.signedOut;
    notifyListeners();
  }

  Future<void> refreshMe() async {
    final me = AppUser.fromJson(await api.get('/api/auth/me') as Json);
    final s = api.session;
    if (s != null) {
      await api.setSession(s.copyWith(user: me));
      notifyListeners();
    }
  }

  Future<void> changePassword(String current, String next) async {
    final data = await api.post('/api/auth/change-password', {'currentPassword': current, 'newPassword': next});
    await api.setSession(AuthSession.fromJson(data as Json));
    notifyListeners();
  }

  void _onExpired() {
    status = AuthStatus.signedOut;
    notifyListeners();
  }
}
