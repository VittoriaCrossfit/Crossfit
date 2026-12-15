import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config.dart';
import '../core/session_store.dart';
import '../state/auth_controller.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/promo_banner.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;
  bool _busy = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      await context.read<AuthController>().login(_email.text, _password.text);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _forgot() async {
    final controller = TextEditingController(text: _email.text);
    final email = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: VColors.ink850,
        title: const Text('Recuperar contraseña'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('Te enviaremos un enlace para crear una contraseña nueva.', style: TextStyle(color: VColors.textSecondary)),
          const SizedBox(height: 14),
          TextField(controller: controller, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Correo')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, controller.text.trim()), child: const Text('Enviar')),
        ],
      ),
    );
    // El controlador no se libera aquí: el diálogo aún se está cerrando (animación) y lo usa.
    if (email == null || email.isEmpty || !mounted) return;
    try {
      final msg = await context.read<AuthController>().forgotPassword(email);
      if (mounted) showSuccess(context, msg);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  /// Solo en la versión de prueba: apuntar la app a otro servidor (p. ej. un link temporal nuevo).
  Future<void> _changeServer() async {
    final controller = TextEditingController(text: AppConfig.apiUrl);
    String? error;
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialog) => AlertDialog(
          backgroundColor: VColors.ink850,
          title: const Text('Servidor'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text('Pega la dirección del sistema, por ejemplo https://algo.trycloudflare.com',
                style: TextStyle(color: VColors.textSecondary)),
            const SizedBox(height: 14),
            TextField(
              controller: controller,
              keyboardType: TextInputType.url,
              autocorrect: false,
              decoration: InputDecoration(labelText: 'Dirección', errorText: error),
            ),
          ]),
          actions: [
            if (AppConfig.hasServerOverride)
              TextButton(onPressed: () => Navigator.pop(ctx, ''), child: const Text('Usar la original')),
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancelar')),
            FilledButton(
              onPressed: () {
                final v = AppConfig.normalizeServerUrl(controller.text);
                if (v == null) {
                  setDialog(() => error = 'Escribe una dirección válida');
                } else {
                  Navigator.pop(ctx, v);
                }
              },
              child: const Text('Guardar'),
            ),
          ],
        ),
      ),
    );
    if (result == null || !mounted) return;
    AppConfig.setServerOverride(result.isEmpty ? null : result);
    await SessionStore().writeServerUrl(AppConfig.hasServerOverride ? AppConfig.apiUrl : null);
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
          children: [
            const Row(children: [
              LogoMark(size: 40),
              SizedBox(width: 10),
              Text('VITTORIA CROSSFIT', style: TextStyle(fontWeight: FontWeight.w900, letterSpacing: 1.4, fontSize: 18)),
            ]),
            const SizedBox(height: 18),
            const PromoBanner(height: 220),
            const SizedBox(height: 22),
            RichText(
              text: const TextSpan(
                style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: 0.4),
                children: [TextSpan(text: 'ENTRENA. MIDE. '), TextSpan(text: 'PROGRESA.', style: TextStyle(color: VColors.brand))],
              ),
            ),
            const SizedBox(height: 4),
            const Text('Inicia sesión con la cuenta que te dio el box.', style: TextStyle(color: VColors.textSecondary)),
            const SizedBox(height: 20),
            Form(
              key: _form,
              child: AutofillGroup(
                child: Column(children: [
                  TextFormField(
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    autofillHints: const [AutofillHints.email],
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(labelText: 'Correo', prefixIcon: Icon(Icons.mail_outline)),
                    validator: (v) => (v == null || !v.contains('@')) ? 'Escribe un correo válido' : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _password,
                    obscureText: _obscure,
                    autofillHints: const [AutofillHints.password],
                    textInputAction: TextInputAction.done,
                    onFieldSubmitted: (_) => _submit(),
                    decoration: InputDecoration(
                      labelText: 'Contraseña',
                      prefixIcon: const Icon(Icons.lock_outline),
                      suffixIcon: IconButton(
                        tooltip: _obscure ? 'Mostrar contraseña' : 'Ocultar contraseña',
                        icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                        onPressed: () => setState(() => _obscure = !_obscure),
                      ),
                    ),
                    validator: (v) => (v == null || v.isEmpty) ? 'Escribe tu contraseña' : null,
                  ),
                ]),
              ),
            ),
            Align(alignment: Alignment.centerRight, child: TextButton(onPressed: _forgot, child: const Text('¿Olvidaste tu contraseña?'))),
            const SizedBox(height: 4),
            FilledButton(
              onPressed: _busy ? null : _submit,
              child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand)) : const Text('Entrar'),
            ),
            if (AppConfig.showDemoAccounts) ...[
              const SizedBox(height: 22),
              const Text('Cuentas demo (versión de prueba)', style: TextStyle(fontSize: 12, color: VColors.textMuted)),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final name in const ['carlos', 'mariana', 'luis', 'sofia'])
                  ActionChip(
                    label: Text('$name@vittoria.test'),
                    onPressed: () {
                      _email.text = '$name@vittoria.test';
                      _password.text = 'Vittoria2026!';
                    },
                  ),
              ]),
            ],
            const SizedBox(height: 28),
            const Row(children: [
              Icon(Icons.place_outlined, size: 16, color: VColors.brand),
              SizedBox(width: 6),
              Expanded(child: Text(AppConfig.boxAddress, style: TextStyle(fontSize: 12, color: VColors.textSecondary))),
            ]),
            const SizedBox(height: 6),
            const Row(children: [
              Icon(Icons.phone_outlined, size: 16, color: VColors.brand),
              SizedBox(width: 6),
              Text(AppConfig.boxPhone, style: TextStyle(fontSize: 12, color: VColors.textSecondary)),
            ]),
            if (AppConfig.demoBuild) ...[
              const SizedBox(height: 18),
              InkWell(
                onTap: _changeServer,
                borderRadius: BorderRadius.circular(8),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Row(children: [
                    const Icon(Icons.dns_outlined, size: 16, color: VColors.textMuted),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text('Servidor: ${AppConfig.apiUrl}',
                          maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
                    ),
                    const Text('Cambiar', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: VColors.brand)),
                  ]),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
