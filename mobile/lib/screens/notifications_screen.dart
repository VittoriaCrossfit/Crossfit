import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'classes_screen.dart';
import 'insights_screen.dart';
import 'membership_screen.dart';
import 'nutrition_screen.dart';
import 'payments_screen.dart';
import 'progress_screen.dart';
import 'prs_screen.dart';
import 'wod_detail_screen.dart';
import 'wods_screen.dart';

/// Pantalla de la app que corresponde al enlace de una notificación (las rutas son las del panel web).
/// Solo se aceptan rutas internas conocidas; cualquier otra se ignora.
Widget? screenForLink(String? link) {
  if (link == null || !link.startsWith('/')) return null;
  final path = link.split('?').first;
  final wod = RegExp(r'^/wods/([0-9a-fA-F-]{36})$').firstMatch(path);
  if (wod != null) return WodDetailScreen(wodId: wod.group(1)!);
  return switch (path) {
    '/wods' => const WodsScreen(),
    '/classes' => const ClassesScreen(),
    '/prs' => const PrsScreen(),
    '/payments' => const PaymentsScreen(),
    '/memberships' => const MembershipScreen(),
    '/alerts' => const InsightsScreen(),
    '/nutrition' => const NutritionScreen(),
    '/progress' || '/tests' => const ProgressScreen(),
    _ => null,
  };
}

IconData _iconFor(String type) => switch (type) {
      'PR' => Icons.emoji_events_outlined,
      'Payment' => Icons.receipt_long_outlined,
      'Reservation' => Icons.event_outlined,
      'Nutrition' => Icons.restaurant_menu,
      'Test' => Icons.monitor_heart_outlined,
      'Alert' => Icons.warning_amber_rounded,
      'Broadcast' => Icons.campaign_outlined,
      _ => Icons.notifications_outlined,
    };

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  int _version = 0;
  int _unread = 0;

  Future<void> _readAll() async {
    try {
      await context.read<ApiClient>().post('/api/notifications/read-all');
      if (mounted) setState(() => _version++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _open(NotificationItem n) async {
    final api = context.read<ApiClient>();
    if (!n.isRead) {
      try {
        await api.post('/api/notifications/${n.id}/read');
      } catch (_) {
        // No es crítico: quedará sin leer y se puede marcar después.
      }
    }
    if (!mounted) return;
    final screen = screenForLink(n.link);
    if (screen != null) await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    if (mounted) setState(() => _version++);
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notificaciones'),
        actions: [if (_unread > 0) TextButton(onPressed: _readAll, child: const Text('Marcar leídas'))],
      ),
      body: AsyncView<List<NotificationItem>>(
        key: ValueKey(_version),
        load: () async {
          final data = (await api.get('/api/notifications?take=100')) as Json;
          final unread = (data['unread'] as num? ?? 0).toInt();
          if (mounted && unread != _unread) setState(() => _unread = unread);
          return (data['items'] as List? ?? const []).map((e) => NotificationItem.fromJson(e as Json)).toList();
        },
        builder: (context, items, reload) => RefreshIndicator(
          onRefresh: reload,
          child: items.isEmpty
              ? ListView(children: const [SizedBox(height: 60), EmptyView(icon: Icons.notifications_none, title: 'No tienes notificaciones.')])
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 24),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (_, i) {
                    final n = items[i];
                    return Card(
                      margin: EdgeInsets.zero,
                      color: n.isRead ? VColors.ink900 : VColors.ink850,
                      child: ListTile(
                        contentPadding: const EdgeInsets.fromLTRB(14, 8, 12, 8),
                        leading: Icon(_iconFor(n.type), color: n.isRead ? VColors.textMuted : VColors.brand),
                        title: Text(n.title, style: TextStyle(fontWeight: n.isRead ? FontWeight.w500 : FontWeight.w700)),
                        subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          const SizedBox(height: 2),
                          Text(n.body, style: const TextStyle(color: VColors.textSecondary)),
                          const SizedBox(height: 4),
                          Text(Fmt.timeAgo(n.createdAt), style: const TextStyle(fontSize: 11, color: VColors.textMuted)),
                        ]),
                        trailing: n.isRead
                            ? null
                            : Semantics(
                                label: 'Sin leer',
                                child: Container(width: 9, height: 9, decoration: const BoxDecoration(color: VColors.brand, shape: BoxShape.circle)),
                              ),
                        onTap: () => _open(n),
                      ),
                    );
                  },
                ),
        ),
      ),
    );
  }
}
