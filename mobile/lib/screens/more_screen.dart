import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config.dart';
import '../state/auth_controller.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'insights_screen.dart';
import 'membership_screen.dart';
import 'notifications_screen.dart';
import 'nutrition_screen.dart';
import 'payments_screen.dart';
import 'profile_screen.dart';
import 'progress_screen.dart';
import 'prs_screen.dart';

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  void _go(BuildContext context, Widget screen) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));

  Future<void> _logout(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: VColors.ink850,
        title: const Text('Cerrar sesión'),
        content: const Text('¿Quieres cerrar sesión en este teléfono? Dejarás de recibir notificaciones aquí.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Cerrar sesión')),
        ],
      ),
    );
    if (ok == true && context.mounted) await context.read<AuthController>().logout();
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    return Scaffold(
      appBar: AppBar(title: const Text('Más')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
        children: [
          if (user != null)
            Card(
              child: ListTile(
                contentPadding: const EdgeInsets.all(14),
                leading: UserAvatar(name: user.fullName, url: user.avatarUrl, size: 52),
                title: Text(user.fullName, style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(user.email, style: const TextStyle(color: VColors.textSecondary)),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _go(context, const ProfileScreen()),
              ),
            ),
          const SectionTitle('Mi entrenamiento'),
          _Group(children: [
            _Item(icon: Icons.emoji_events_outlined, title: 'Mis PRs', subtitle: 'Récords personales y levantamientos', onTap: () => _go(context, const PrsScreen())),
            _Item(icon: Icons.show_chart, title: 'Mi evolución', subtitle: 'Peso, composición, Harvard y máximas repeticiones', onTap: () => _go(context, const ProgressScreen())),
            _Item(icon: Icons.restaurant_menu, title: 'Mi nutrición', subtitle: 'Evaluaciones, plan de alimentación y fotos de progreso', onTap: () => _go(context, const NutritionScreen())),
            _Item(icon: Icons.auto_awesome_outlined, title: 'Logros y análisis', subtitle: 'Avisos del box y análisis con IA', onTap: () => _go(context, const InsightsScreen())),
          ]),
          const SectionTitle('Mi cuenta'),
          _Group(children: [
            _Item(icon: Icons.card_membership_outlined, title: 'Membresía', subtitle: 'Plan actual y renovación', onTap: () => _go(context, const MembershipScreen())),
            _Item(icon: Icons.receipt_long_outlined, title: 'Pagos', subtitle: 'Historial y pagos pendientes', onTap: () => _go(context, const PaymentsScreen())),
            _Item(icon: Icons.notifications_outlined, title: 'Notificaciones', onTap: () => _go(context, const NotificationsScreen())),
            _Item(icon: Icons.person_outline, title: 'Mi perfil', subtitle: 'Datos, información médica y contraseña', onTap: () => _go(context, const ProfileScreen())),
          ]),
          const SectionTitle('Vittoria CrossFit'),
          _Group(children: [
            _Item(
              icon: Icons.phone_outlined,
              title: 'Llamar al box',
              subtitle: AppConfig.boxPhone,
              onTap: () => launchUrl(Uri(scheme: 'tel', path: AppConfig.boxPhone.replaceAll(' ', ''))),
            ),
            _Item(
              icon: Icons.place_outlined,
              title: 'Cómo llegar',
              subtitle: AppConfig.boxAddress,
              onTap: () => launchUrl(
                Uri.https('www.google.com', '/maps/search/', {'api': '1', 'query': 'Vittoria CrossFit ${AppConfig.boxAddress}'}),
                mode: LaunchMode.externalApplication,
              ),
            ),
          ]),
          const SizedBox(height: 20),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(foregroundColor: VColors.criticalText, side: const BorderSide(color: VColors.ink600)),
            onPressed: () => _logout(context),
            icon: const Icon(Icons.logout),
            label: const Text('Cerrar sesión'),
          ),
          const SizedBox(height: 16),
          const Center(child: Text('${AppConfig.appName} · app del atleta', style: TextStyle(fontSize: 11, color: VColors.textMuted))),
        ],
      ),
    );
  }
}

class _Group extends StatelessWidget {
  const _Group({required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Card(
        child: Column(children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const Divider(height: 1, indent: 60, color: VColors.ink700),
            children[i],
          ],
        ]),
      );
}

class _Item extends StatelessWidget {
  const _Item({required this.icon, required this.title, this.subtitle, required this.onTap});
  final IconData icon;
  final String title;
  final String? subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => ListTile(
        leading: Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(color: VColors.brand.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
          child: Icon(icon, size: 20, color: VColors.brand),
        ),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: subtitle == null ? null : Text(subtitle!, style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
        trailing: const Icon(Icons.chevron_right, color: VColors.textMuted),
        onTap: onTap,
      );
}
