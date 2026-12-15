import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/charts.dart';
import '../widgets/common.dart';
import '../widgets/domain.dart';

class _PrsData {
  _PrsData(this.prs, this.exercises);
  final List<CurrentPr> prs;
  final List<Exercise> exercises;
}

Future<_PrsData> _loadPrs(ApiClient api) async {
  final r = await Future.wait([
    api.getList('/api/prs', CurrentPr.fromJson),
    api.getList('/api/exercises', Exercise.fromJson),
  ]);
  return _PrsData(r[0] as List<CurrentPr>, r[1] as List<Exercise>);
}

/// Abre el formulario para registrar un levantamiento; si hubo PR muestra la celebración.
/// Devuelve true si se guardó algo.
Future<bool> openLogLift(BuildContext context, List<Exercise> exercises, {int? exerciseId}) async {
  final saved = await showModalBottomSheet<Object>(
    context: context,
    isScrollControlled: true,
    backgroundColor: VColors.ink850,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
    builder: (_) => _LogLiftSheet(exercises: exercises, exerciseId: exerciseId),
  );
  if (saved == null) return false;
  if (saved is NewPrInfo && context.mounted) {
    await showNewPrDialog(context, saved);
  } else if (context.mounted) {
    showSuccess(context, 'Levantamiento registrado.');
  }
  return true;
}

String _mainValue(CurrentPr p) {
  if (!p.isKg) return p.maxReps == null ? '—' : '${p.maxReps} reps';
  if (p.oneRepMax != null) return '${Fmt.number(p.oneRepMax)} kg';
  if (p.estimatedOneRepMax != null) return '≈ ${Fmt.number(p.estimatedOneRepMax)} kg';
  return '—';
}

// ---------------------------------------------------------------- Lista de PRs
class PrsScreen extends StatefulWidget {
  const PrsScreen({super.key});

  @override
  State<PrsScreen> createState() => _PrsScreenState();
}

class _PrsScreenState extends State<PrsScreen> {
  int _version = 0;
  List<Exercise> _exercises = const [];

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(title: const Text('Mis PRs')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _exercises.isEmpty
            ? null
            : () async {
                if (await openLogLift(context, _exercises)) setState(() => _version++);
              },
        icon: const Icon(Icons.add),
        label: const Text('Registrar'),
      ),
      body: AsyncView<_PrsData>(
        key: ValueKey(_version),
        load: () async {
          final d = await _loadPrs(api);
          if (mounted) setState(() => _exercises = d.exercises);
          return d;
        },
        builder: (context, d, reload) {
          final strength = d.prs.where((p) => p.isKg).toList();
          final gym = d.prs.where((p) => !p.isKg).toList();
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
              children: [
                if (d.prs.isEmpty)
                  const Padding(
                    padding: EdgeInsets.only(top: 40),
                    child: EmptyView(
                      icon: Icons.emoji_events_outlined,
                      title: 'Aún no tienes PRs.',
                      text: 'Registra tus levantamientos y el sistema detectará tus récords automáticamente.',
                    ),
                  ),
                if (strength.isNotEmpty) ...[
                  const SectionTitle('Fuerza (kg)'),
                  _PrGroup(prs: strength, onOpen: (p) => _open(p, d.exercises)),
                ],
                if (gym.isNotEmpty) ...[
                  const SectionTitle('Gimnasia (repeticiones)'),
                  _PrGroup(prs: gym, onOpen: (p) => _open(p, d.exercises)),
                ],
              ],
            ),
          );
        },
      ),
    );
  }

  Future<void> _open(CurrentPr p, List<Exercise> exercises) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => PrDetailScreen(exerciseId: p.exerciseId, title: p.exercise, exercises: exercises)));
    if (mounted) setState(() => _version++);
  }
}

class _PrGroup extends StatelessWidget {
  const _PrGroup({required this.prs, required this.onOpen});
  final List<CurrentPr> prs;
  final void Function(CurrentPr) onOpen;

  @override
  Widget build(BuildContext context) => Card(
        child: Column(children: [
          for (var i = 0; i < prs.length; i++) ...[
            if (i > 0) const Divider(height: 1, color: VColors.ink700),
            ListTile(
              title: Text(prs[i].exercise, style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text(
                prs[i].isKg && prs[i].oneRepMax == null && prs[i].estimatedOneRepMax != null
                    ? '1RM estimado · ${Fmt.date(prs[i].lastAchievedOn)}'
                    : 'Último PR · ${Fmt.date(prs[i].lastAchievedOn)}',
                style: const TextStyle(fontSize: 12, color: VColors.textSecondary),
              ),
              trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                Text(_mainValue(prs[i]), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: Colors.white)),
                const SizedBox(width: 4),
                const Icon(Icons.chevron_right, color: VColors.textMuted),
              ]),
              onTap: () => onOpen(prs[i]),
            ),
          ],
        ]),
      );
}

// ---------------------------------------------------------------- Detalle de un ejercicio
class _DetailData {
  _DetailData(this.current, this.history, this.logs);
  final CurrentPr? current;
  final List<PrHistoryItem> history;
  final List<LogEntry> logs;
}

class PrDetailScreen extends StatefulWidget {
  const PrDetailScreen({super.key, required this.exerciseId, required this.title, required this.exercises});
  final int exerciseId;
  final String title;
  final List<Exercise> exercises;

  @override
  State<PrDetailScreen> createState() => _PrDetailScreenState();
}

class _PrDetailScreenState extends State<PrDetailScreen> {
  int _version = 0;

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    final id = widget.exerciseId;
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () async {
          if (await openLogLift(context, widget.exercises, exerciseId: id)) setState(() => _version++);
        },
        icon: const Icon(Icons.add),
        label: const Text('Registrar'),
      ),
      body: AsyncView<_DetailData>(
        key: ValueKey(_version),
        load: () async {
          final r = await Future.wait([
            api.getList('/api/prs', CurrentPr.fromJson),
            api.getList('/api/prs/history?exerciseId=$id', PrHistoryItem.fromJson),
            api.getList('/api/prs/logs?exerciseId=$id', LogEntry.fromJson),
          ]);
          final current = (r[0] as List<CurrentPr>).where((p) => p.exerciseId == id).toList();
          return _DetailData(current.isEmpty ? null : current.first, r[1] as List<PrHistoryItem>, r[2] as List<LogEntry>);
        },
        builder: (context, d, reload) {
          final p = d.current;
          final isKg = p?.isKg ?? widget.exercises.where((e) => e.id == id).any((e) => e.isKg);
          final base = p == null ? null : (p.oneRepMax ?? p.estimatedOneRepMax);
          // La gráfica usa una sola serie comparable: 1RM (kg) o máximo de repeticiones.
          final chartItems = d.history.where((h) => !isKg || h.reps == null || h.reps == 1).toList().reversed.toList();
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
              children: [
                if (p == null)
                  const Card(child: EmptyView(icon: Icons.emoji_events_outlined, title: 'Aún no tienes PR en este ejercicio.', text: 'Registra tu primer levantamiento.'))
                else
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(isKg ? (p.oneRepMax != null ? '1RM' : '1RM estimado') : 'Máximo de repeticiones', style: const TextStyle(color: VColors.textSecondary)),
                        const SizedBox(height: 2),
                        Text(_mainValue(p), style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w900, color: VColors.brand)),
                        if (isKg && p.oneRepMax != null && p.estimatedOneRepMax != null && p.estimatedOneRepMax! > p.oneRepMax!)
                          Text('1RM estimado por tus series: ${Fmt.number(p.estimatedOneRepMax)} kg', style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
                        if (p.repMaxes.isNotEmpty) ...[
                          const SizedBox(height: 12),
                          Wrap(spacing: 8, runSpacing: 8, children: [
                            for (final rm in p.repMaxes)
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                decoration: BoxDecoration(color: VColors.ink800, borderRadius: BorderRadius.circular(10), border: Border.all(color: VColors.ink700)),
                                child: Column(children: [
                                  Text('${rm.reps}RM', style: const TextStyle(fontSize: 11, color: VColors.textSecondary)),
                                  Text('${Fmt.number(rm.value)} kg', style: const TextStyle(fontWeight: FontWeight.w700)),
                                ]),
                              ),
                          ]),
                        ],
                      ]),
                    ),
                  ),
                if (chartItems.length >= 2) ...[
                  const SectionTitle('Progresión'),
                  SectionCard(
                    title: isKg ? '1RM a lo largo del tiempo' : 'Máximo de repeticiones',
                    child: TrendLineChart(
                      points: [for (final h in chartItems) ChartPoint(Fmt.dateShort(h.achievedOn), h.value)],
                      unit: isKg ? ' kg' : ' reps',
                    ),
                  ),
                ],
                if (isKg && base != null) ...[
                  const SectionTitle('Tabla de porcentajes'),
                  _PercentTable(base: base),
                ],
                if (d.history.isNotEmpty) ...[
                  const SectionTitle('Historial de PRs'),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                      child: Column(children: [
                        for (final h in d.history)
                          PrRow(
                            exercise: h.unit == 'kg' && h.reps != null ? '${h.reps}RM · ${h.source == 'WodResult' ? 'en WOD' : 'registro'}' : (h.source == 'WodResult' ? 'En WOD' : 'Registro'),
                            value: h.value,
                            unit: h.unit,
                            previousValue: h.previousValue,
                            date: h.achievedOn,
                          ),
                      ]),
                    ),
                  ),
                ],
                if (d.logs.isNotEmpty) ...[
                  const SectionTitle('Mis registros'),
                  Card(
                    child: Column(children: [
                      for (var i = 0; i < d.logs.length; i++) ...[
                        if (i > 0) const Divider(height: 1, color: VColors.ink700),
                        ListTile(
                          dense: true,
                          title: Text(
                            d.logs[i].weightKg != null ? '${d.logs[i].reps} × ${Fmt.number(d.logs[i].weightKg)} kg' : '${d.logs[i].reps} reps',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          subtitle: Text(
                            [Fmt.date(d.logs[i].performedOn), if (d.logs[i].notes != null) d.logs[i].notes!].join(' · '),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: VColors.textSecondary),
                          ),
                          trailing: d.logs[i].estimatedOneRepMax == null
                              ? null
                              : Text('≈1RM ${Fmt.number(d.logs[i].estimatedOneRepMax)}', style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
                        ),
                      ],
                    ]),
                  ),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Porcentajes del 1RM redondeados a 0.5 kg (lo que se carga en la barra).
class _PercentTable extends StatelessWidget {
  const _PercentTable({required this.base});
  final double base;

  @override
  Widget build(BuildContext context) {
    const pcts = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50];
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        child: Column(children: [
          for (final pct in pcts)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(children: [
                SizedBox(width: 52, child: Text('$pct %', style: const TextStyle(color: VColors.textSecondary, fontFeatures: [FontFeature.tabularFigures()]))),
                Expanded(child: Meter(value: pct, max: 100, color: pct >= 90 ? VColors.brand : VColors.brand.withValues(alpha: 0.6))),
                SizedBox(
                  width: 76,
                  child: Text(
                    '${Fmt.number((base * pct / 100 * 2).round() / 2)} kg',
                    textAlign: TextAlign.right,
                    style: const TextStyle(fontWeight: FontWeight.w700, fontFeatures: [FontFeature.tabularFigures()]),
                  ),
                ),
              ]),
            ),
        ]),
      ),
    );
  }
}

// ---------------------------------------------------------------- Registrar levantamiento
class _LogLiftSheet extends StatefulWidget {
  const _LogLiftSheet({required this.exercises, this.exerciseId});
  final List<Exercise> exercises;
  final int? exerciseId;

  @override
  State<_LogLiftSheet> createState() => _LogLiftSheetState();
}

class _LogLiftSheetState extends State<_LogLiftSheet> {
  late int? _exerciseId = widget.exerciseId ?? (widget.exercises.isEmpty ? null : widget.exercises.first.id);
  final _reps = TextEditingController(text: '1');
  final _weight = TextEditingController();
  final _notes = TextEditingController();
  DateTime _date = DateUtils.dateOnly(DateTime.now());
  bool _busy = false;
  String? _error;

  Exercise? get _exercise => widget.exercises.where((e) => e.id == _exerciseId).firstOrNull;

  @override
  void dispose() {
    _reps.dispose();
    _weight.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: _date, firstDate: DateTime(now.year - 5), lastDate: now, locale: const Locale('es', 'MX'));
    if (d != null) setState(() => _date = d);
  }

  Future<void> _save() async {
    final ex = _exercise;
    final reps = int.tryParse(_reps.text.trim());
    final weight = double.tryParse(_weight.text.trim().replaceAll(',', '.'));
    String? error;
    if (ex == null) {
      error = 'Elige un ejercicio.';
    } else if (reps == null || reps < 1 || reps > 1000) {
      error = 'Escribe las repeticiones (1 a 1000).';
    } else if (ex.isKg && (weight == null || weight <= 0 || weight > 1000)) {
      error = 'Escribe el peso levantado en kg.';
    }
    if (error != null) {
      setState(() => _error = error);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await context.read<ApiClient>().post('/api/prs/log', {
        'exerciseId': ex!.id,
        'reps': reps,
        'weightKg': ex.isKg ? weight : null,
        'date': Fmt.isoDate(_date),
        'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
      }) as Json;
      if (!mounted) return;
      Navigator.pop<Object>(context, NewPrInfo.maybe(res['newPr']) ?? true);
    } catch (e) {
      if (mounted) setState(() => _error = e is ApiException ? e.message : 'No se pudo guardar.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ex = _exercise;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: VColors.ink600, borderRadius: BorderRadius.circular(9)))),
          const SizedBox(height: 14),
          const Text('Registrar levantamiento', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          const Text('Si superas tu marca, el sistema lo registra como PR.', style: TextStyle(fontSize: 12, color: VColors.textSecondary)),
          const SizedBox(height: 16),
          DropdownButtonFormField<int>(
            initialValue: _exerciseId,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Ejercicio'),
            items: [for (final e in widget.exercises) DropdownMenuItem(value: e.id, child: Text('${e.name} (${e.isKg ? 'kg' : 'reps'})'))],
            onChanged: (v) => setState(() => _exerciseId = v),
          ),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(
              child: TextField(controller: _reps, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Repeticiones')),
            ),
            if (ex?.isKg ?? true) ...[
              const SizedBox(width: 10),
              Expanded(
                child: TextField(
                  controller: _weight,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(labelText: 'Peso', suffixText: 'kg'),
                ),
              ),
            ],
          ]),
          const SizedBox(height: 12),
          OutlinedButton.icon(onPressed: _pickDate, icon: const Icon(Icons.calendar_today, size: 18), label: Text('Fecha: ${Fmt.date(Fmt.isoDate(_date))}')),
          const SizedBox(height: 12),
          TextField(controller: _notes, maxLength: 500, decoration: const InputDecoration(labelText: 'Notas (opcional)')),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: VColors.criticalText))),
          FilledButton(
            onPressed: _busy ? null : _save,
            child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand)) : const Text('Guardar'),
          ),
        ]),
      ),
    );
  }
}
