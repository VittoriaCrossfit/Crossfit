import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../core/labels.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// Horario de clases de los próximos 7 días, reservas, lista de espera y "Mis reservas".
class ClassesScreen extends StatelessWidget {
  const ClassesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Clases'),
          bottom: const TabBar(
            indicatorColor: VColors.brand,
            labelColor: VColors.brand,
            unselectedLabelColor: VColors.textSecondary,
            tabs: [Tab(text: 'Horario'), Tab(text: 'Mis reservas')],
          ),
        ),
        body: const TabBarView(children: [_Schedule(), _MyReservations()]),
      ),
    );
  }
}

Future<bool> _confirmCancel(BuildContext context, String what) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: VColors.ink850,
      title: const Text('Cancelar reserva'),
      content: Text('¿Cancelar tu lugar en $what? Si hay lista de espera, tu lugar pasa a la siguiente persona.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('No')),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: VColors.critical, foregroundColor: Colors.white),
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Sí, cancelar'),
        ),
      ],
    ),
  );
  return ok ?? false;
}

// ---------------------------------------------------------------- Horario
class _Schedule extends StatefulWidget {
  const _Schedule();

  @override
  State<_Schedule> createState() => _ScheduleState();
}

// Sin keep-alive a propósito: al volver de "Mis reservas" el horario se recarga y refleja las cancelaciones.
class _ScheduleState extends State<_Schedule> {
  final _today = DateUtils.dateOnly(DateTime.now());
  late String _selected = Fmt.isoDate(_today);
  final _busy = <String>{};
  int _version = 0;

  Future<void> _reserve(ClassSession s) async {
    setState(() => _busy.add(s.id));
    try {
      final r = Reservation.fromJson(await context.read<ApiClient>().post('/api/classes/${s.id}/reserve', const {}) as Json);
      if (!mounted) return;
      showSuccess(
        context,
        r.status == 'Pending'
            ? 'La clase está llena: quedaste en lista de espera${r.waitlistPosition != null ? ' (#${r.waitlistPosition})' : ''}. Te avisamos si se libera un lugar.'
            : 'Reservaste ${s.name} · ${Fmt.time(s.startTime)}.',
      );
      setState(() => _version++);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy.remove(s.id));
    }
  }

  Future<void> _cancel(ClassSession s) async {
    final res = s.myReservation;
    if (res == null) return;
    if (!await _confirmCancel(context, '${s.name} (${Fmt.dateShort(s.date)}, ${Fmt.time(s.startTime)})')) return;
    if (!mounted) return;
    setState(() => _busy.add(s.id));
    try {
      await context.read<ApiClient>().post('/api/reservations/${res.id}/cancel');
      if (!mounted) return;
      showSuccess(context, 'Reserva cancelada.');
      setState(() => _version++);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy.remove(s.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    final days = [for (var i = 0; i < 7; i++) _today.add(Duration(days: i))];
    final to = Fmt.isoDate(days.last);
    return Column(children: [
      SizedBox(
        height: 74,
        child: ListView.separated(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
          scrollDirection: Axis.horizontal,
          itemCount: days.length,
          separatorBuilder: (_, __) => const SizedBox(width: 8),
          itemBuilder: (_, i) {
            final iso = Fmt.isoDate(days[i]);
            final sel = iso == _selected;
            return Semantics(
              selected: sel,
              button: true,
              label: Fmt.dateLong(iso),
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: () => setState(() => _selected = iso),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  width: 52,
                  decoration: BoxDecoration(
                    color: sel ? VColors.brand : VColors.ink850,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: sel ? VColors.brand : VColors.ink700),
                  ),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(i == 0 ? 'Hoy' : Fmt.weekdayShort(days[i]), style: TextStyle(fontSize: 11, color: sel ? VColors.onBrand : VColors.textSecondary)),
                    Text('${days[i].day}', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: sel ? VColors.onBrand : Colors.white)),
                  ]),
                ),
              ),
            );
          },
        ),
      ),
      Expanded(
        child: AsyncView<List<ClassSession>>(
          key: ValueKey(_version),
          load: () => api.getList('/api/classes${ApiClient.qs({'from': Fmt.isoDate(_today), 'to': to})}', ClassSession.fromJson),
          builder: (context, all, reload) {
            final list = all.where((s) => s.date == _selected).toList()..sort((a, b) => a.startTime.compareTo(b.startTime));
            return RefreshIndicator(
              onRefresh: reload,
              child: list.isEmpty
                  ? ListView(children: const [SizedBox(height: 40), EmptyView(icon: Icons.event_busy, title: 'No hay clases programadas este día.')])
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                      itemCount: list.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 10),
                      itemBuilder: (_, i) => _SessionCard(
                        s: list[i],
                        busy: _busy.contains(list[i].id),
                        onReserve: () => _reserve(list[i]),
                        onCancel: () => _cancel(list[i]),
                      ),
                    ),
            );
          },
        ),
      ),
    ]);
  }
}

class _SessionCard extends StatelessWidget {
  const _SessionCard({required this.s, required this.busy, required this.onReserve, required this.onCancel});
  final ClassSession s;
  final bool busy;
  final VoidCallback onReserve;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    final cancelled = s.status == 'Cancelled';
    final mine = s.hasActiveReservation ? s.myReservation : null;
    final spots = (s.capacity - s.confirmed).clamp(0, s.capacity);

    Widget status;
    if (cancelled) {
      status = const StatusChip(label: 'Clase cancelada', tone: Tone.critical, icon: Icons.block);
    } else if (mine?.status == 'Confirmed') {
      status = const StatusChip(label: 'Reservada', tone: Tone.good, icon: Icons.check);
    } else if (mine?.status == 'Pending') {
      status = StatusChip(label: 'Lista de espera${mine!.waitlistPosition != null ? ' #${mine.waitlistPosition}' : ''}', tone: Tone.warning, icon: Icons.hourglass_top);
    } else if (s.isFull) {
      status = const StatusChip(label: 'Llena', tone: Tone.warning, icon: Icons.group);
    } else {
      status = StatusChip(label: '$spots ${spots == 1 ? 'lugar' : 'lugares'}', tone: Tone.neutral, icon: Icons.event_seat);
    }

    Widget? action;
    if (!cancelled && !s.isPast) {
      if (busy) {
        action = const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5));
      } else if (mine != null) {
        action = OutlinedButton(onPressed: onCancel, child: Text(mine.status == 'Pending' ? 'Salir de la lista' : 'Cancelar'));
      } else {
        action = FilledButton(onPressed: onReserve, child: Text(s.isFull ? 'Lista de espera' : 'Reservar'));
      }
    }

    return Opacity(
      opacity: s.isPast || cancelled ? 0.55 : 1,
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(Fmt.time(s.startTime), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Colors.white)),
                Text('a ${Fmt.time(s.endTime)}', style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
              ]),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(s.name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: VColors.textPrimary)),
                  const SizedBox(height: 2),
                  Text(
                    [if (s.coachName != null) 'Coach ${s.coachName}', if (s.branchName.isNotEmpty) s.branchName].join(' · '),
                    style: const TextStyle(fontSize: 12, color: VColors.textSecondary),
                  ),
                ]),
              ),
              status,
            ]),
            const SizedBox(height: 12),
            Meter(value: s.confirmed, max: s.capacity, color: s.isFull ? VColors.warning : VColors.brand),
            const SizedBox(height: 6),
            Row(children: [
              Text('${s.confirmed}/${s.capacity} confirmados${s.waitlist > 0 ? ' · ${s.waitlist} en espera' : ''}',
                  style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
              const Spacer(),
              if (action != null) action,
            ]),
          ]),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- Mis reservas
class _MyReservations extends StatefulWidget {
  const _MyReservations();

  @override
  State<_MyReservations> createState() => _MyReservationsState();
}

class _MyReservationsState extends State<_MyReservations> {
  int _version = 0;

  Future<void> _cancel(Reservation r) async {
    if (!await _confirmCancel(context, '${r.className} (${Fmt.dateShort(r.date)}, ${Fmt.time(r.startTime)})')) return;
    if (!mounted) return;
    try {
      await context.read<ApiClient>().post('/api/reservations/${r.id}/cancel');
      if (!mounted) return;
      showSuccess(context, 'Reserva cancelada.');
      setState(() => _version++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return AsyncView<List<Reservation>>(
      key: ValueKey(_version),
      load: () => api.getList('/api/reservations?upcoming=true', Reservation.fromJson),
      builder: (context, list, reload) {
        final active = list.where((r) => r.status != 'Cancelled').toList();
        return RefreshIndicator(
          onRefresh: reload,
          child: active.isEmpty
              ? ListView(children: const [
                  SizedBox(height: 40),
                  EmptyView(icon: Icons.event_available, title: 'No tienes reservas próximas.', text: 'Reserva desde la pestaña Horario.'),
                ])
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                  itemCount: active.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final r = active[i];
                    final waiting = r.status == 'Pending';
                    return Card(
                      child: ListTile(
                        contentPadding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
                        title: Text('${r.className} · ${Fmt.time(r.startTime)}', style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                            Text(Fmt.dateLong(r.date), style: const TextStyle(color: VColors.textSecondary)),
                            StatusChip(
                              label: waiting ? 'En espera${r.waitlistPosition != null ? ' #${r.waitlistPosition}' : ''}' : Labels.of(Labels.reservationStatus, r.status),
                              tone: waiting ? Tone.warning : Tone.good,
                              icon: waiting ? Icons.hourglass_top : Icons.check,
                            ),
                          ]),
                        ),
                        trailing: IconButton(tooltip: 'Cancelar reserva', icon: const Icon(Icons.close), onPressed: () => _cancel(r)),
                      ),
                    );
                  },
                ),
        );
      },
    );
  }
}
