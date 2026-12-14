import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../core/labels.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/charts.dart';
import '../widgets/common.dart';
import '../widgets/domain.dart';
import '../widgets/promo_banner.dart';
import 'home_shell.dart';
import 'membership_screen.dart';
import 'notifications_screen.dart';
import 'progress_screen.dart';
import 'prs_screen.dart';
import 'wod_detail_screen.dart';

class DashboardScreen extends StatelessWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return AsyncView<AthleteDashboard>(
      load: () => api.getObject('/api/dashboard/athlete', AthleteDashboard.fromJson),
      builder: (context, d, reload) => Scaffold(
        appBar: AppBar(
          title: Text('${Fmt.greeting()}, ${d.firstName}'),
          actions: [
            IconButton(
              tooltip: 'Notificaciones',
              onPressed: () async {
                await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const NotificationsScreen()));
                await reload();
              },
              icon: Badge(
                isLabelVisible: d.unreadNotifications > 0,
                label: Text('${d.unreadNotifications}'),
                backgroundColor: VColors.brand,
                textColor: VColors.onBrand,
                child: const Icon(Icons.notifications_outlined),
              ),
            ),
          ],
        ),
        body: RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
            children: [
              _Header(d: d),
              const SizedBox(height: 14),
              const PromoBanner(),
              SectionTitle('WOD de hoy', action: TextButton(onPressed: () => HomeShell.goTo(context, HomeShell.tabWod), child: const Text('Ver semana'))),
              if (d.todayWods.isEmpty)
                const Card(child: EmptyView(icon: Icons.fitness_center, title: 'El coach aún no publica el WOD de hoy.'))
              else
                for (final w in d.todayWods)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: WodCard(
                      name: w.name,
                      type: w.type,
                      description: w.description,
                      scoreType: w.scoreType,
                      timeCap: w.timeCapMinutes,
                      level: w.level,
                      myScore: w.myScore,
                      maxLines: 6,
                      onTap: () async {
                        await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => WodDetailScreen(wodId: w.id)));
                        await reload();
                      },
                    ),
                  ),
              const SectionTitle('Próxima clase'),
              _NextClassCard(next: d.nextClass),
              const SectionTitle('Mi membresía'),
              _MembershipCard(m: d.membership, onChanged: reload),
              const SectionTitle('Asistencia'),
              _AttendanceGrid(a: d.attendance),
              const SizedBox(height: 12),
              SectionCard(
                title: 'Asistencias por semana',
                subtitle: 'Últimas ${d.attendance.weekly.length} semanas',
                child: ColumnBarChart(
                  points: [for (final w in d.attendance.weekly) ChartPoint(w.label, w.count.toDouble())],
                  unit: ' asistencias',
                ),
              ),
              if (d.body != null) ...[
                SectionTitle('Composición corporal',
                    action: TextButton(onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const ProgressScreen())), child: const Text('Ver evolución'))),
                _BodyGrid(b: d.body!),
              ],
              SectionTitle('Últimos PRs',
                  action: TextButton(onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const PrsScreen())), child: const Text('Ver todos'))),
              Card(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                  child: d.latestPrs.isEmpty
                      ? const EmptyView(icon: Icons.emoji_events_outlined, title: 'Aún no tienes PRs registrados.', text: 'Registra tus levantamientos en Más → Mis PRs.')
                      : Column(children: [
                          for (final p in d.latestPrs) PrRow(exercise: p.exercise, value: p.value, unit: p.unit, reps: p.reps, previousValue: p.previousValue, date: p.achievedOn),
                        ]),
                ),
              ),
              if (d.lastHarvard != null) ...[
                const SectionTitle('Condición cardiovascular'),
                SectionCard(
                  title: 'Test de Harvard',
                  subtitle: Fmt.date(d.lastHarvard!.date),
                  icon: Icons.monitor_heart_outlined,
                  child: Row(children: [
                    Text(Fmt.number(d.lastHarvard!.result), style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: Colors.white)),
                    const SizedBox(width: 10),
                    StatusChip(
                      label: d.lastHarvard!.classificationLabel.isEmpty ? Labels.of(Labels.harvard, d.lastHarvard!.classification) : d.lastHarvard!.classificationLabel,
                      tone: harvardTone(d.lastHarvard!.classification),
                      icon: Icons.favorite,
                    ),
                  ]),
                ),
              ],
              if (d.highlights.isNotEmpty) ...[
                const SectionTitle('Logros y avisos'),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                    child: Column(children: [
                      for (final h in d.highlights) AlertTile(title: h.title, message: h.message, severity: h.severity, createdAt: h.createdAt),
                    ]),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.d});
  final AthleteDashboard d;

  @override
  Widget build(BuildContext context) {
    return Row(children: [
      UserAvatar(name: d.fullName, url: d.avatarUrl, size: 52),
      const SizedBox(width: 12),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(d.fullName, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16, color: Colors.white)),
          const SizedBox(height: 4),
          Row(children: [
            StatusChip(label: d.levelLabel, tone: Tone.brand, icon: Icons.bolt),
            if (d.attendance.streakWeeks > 1) ...[
              const SizedBox(width: 6),
              StatusChip(label: 'Racha de ${d.attendance.streakWeeks} semanas', tone: Tone.good, icon: Icons.local_fire_department),
            ],
          ]),
          if (d.goal != null) ...[
            const SizedBox(height: 4),
            Text('Objetivo: ${d.goal}', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
          ],
        ]),
      ),
    ]);
  }
}

class _NextClassCard extends StatelessWidget {
  const _NextClassCard({required this.next});
  final NextClass? next;

  @override
  Widget build(BuildContext context) {
    final n = next;
    if (n == null) {
      return Card(
        child: EmptyView(
          icon: Icons.event_available,
          title: 'No tienes clases reservadas.',
          action: FilledButton(onPressed: () => HomeShell.goTo(context, HomeShell.tabClasses), child: const Text('Reservar clase')),
        ),
      );
    }
    final waiting = n.status == 'Pending';
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        leading: Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(color: VColors.brand.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(12)),
          child: const Icon(Icons.event, color: VColors.brand),
        ),
        title: Text('${n.name} · ${Fmt.time(n.startTime)}', style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text('${Fmt.dateLong(n.date)}${n.coachName != null ? '\nCoach ${n.coachName}' : ''}', style: const TextStyle(color: VColors.textSecondary)),
        isThreeLine: n.coachName != null,
        trailing: StatusChip(
          label: waiting ? 'Lista de espera${n.waitlistPosition != null ? ' #${n.waitlistPosition}' : ''}' : 'Confirmada',
          tone: waiting ? Tone.warning : Tone.good,
          icon: waiting ? Icons.hourglass_top : Icons.check,
        ),
        onTap: () => HomeShell.goTo(context, HomeShell.tabClasses),
      ),
    );
  }
}

class _MembershipCard extends StatelessWidget {
  const _MembershipCard({required this.m, required this.onChanged});
  final MembershipBrief? m;
  final Future<void> Function() onChanged;

  @override
  Widget build(BuildContext context) {
    Future<void> open() async {
      await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const MembershipScreen()));
      await onChanged();
    }

    final ms = m;
    if (ms == null) {
      return Card(
        child: EmptyView(
          icon: Icons.card_membership,
          title: 'No tienes una membresía activa.',
          text: 'Elige un plan y págalo en línea o en recepción.',
          action: FilledButton(onPressed: open, child: const Text('Ver planes')),
        ),
      );
    }
    final soon = ms.daysLeft <= 7;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: open,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text(ms.plan.toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: Colors.white))),
              StatusChip(
                label: Labels.of(Labels.membershipStatus, ms.status),
                tone: ms.status == 'Active' ? Tone.good : Tone.warning,
                icon: ms.status == 'Active' ? Icons.verified : Icons.schedule,
              ),
            ]),
            const SizedBox(height: 4),
            Text('Vigente hasta ${Fmt.date(ms.endDate)}', style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
            const SizedBox(height: 12),
            Meter(value: ms.daysLeft, max: 30, color: soon ? VColors.warning : VColors.brand),
            const SizedBox(height: 6),
            Row(children: [
              Text('${ms.daysLeft} días restantes', style: TextStyle(fontSize: 12, color: soon ? VColors.warning : VColors.textSecondary)),
              const Spacer(),
              if (soon) const Text('Renovar →', style: TextStyle(fontWeight: FontWeight.w700, color: VColors.brand)),
            ]),
          ]),
        ),
      ),
    );
  }
}

class _AttendanceGrid extends StatelessWidget {
  const _AttendanceGrid({required this.a});
  final AttendanceStats a;

  @override
  Widget build(BuildContext context) {
    final tiles = [
      StatTile(label: 'Esta semana', value: '${a.week}', icon: Icons.today),
      StatTile(label: 'Este mes', value: '${a.month}', icon: Icons.calendar_month),
      StatTile(label: 'Este año', value: '${a.year}', icon: Icons.event_repeat),
      StatTile(label: 'Promedio semanal', value: Fmt.number(a.averagePerWeek), icon: Icons.insights, hint: a.lastAttendance != null ? 'última: ${Fmt.dateShort(a.lastAttendance)}' : null),
    ];
    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 10,
      crossAxisSpacing: 10,
      childAspectRatio: 1.75,
      children: tiles,
    );
  }
}

class _BodyGrid extends StatelessWidget {
  const _BodyGrid({required this.b});
  final BodyBrief b;

  @override
  Widget build(BuildContext context) {
    return GridView.count(
      crossAxisCount: 3,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 10,
      crossAxisSpacing: 10,
      childAspectRatio: 0.95,
      children: [
        StatTile(label: 'Peso', value: Fmt.number(b.weightKg), unit: 'kg', delta: b.weightDelta, upIsGood: false),
        StatTile(label: 'Grasa', value: Fmt.number(b.bodyFatPct), unit: '%', delta: b.bodyFatDelta, upIsGood: false),
        StatTile(label: 'Músculo', value: Fmt.number(b.muscleMassKg), unit: 'kg', delta: b.muscleDelta),
      ],
    );
  }
}
