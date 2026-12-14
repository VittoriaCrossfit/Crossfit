import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../core/labels.dart';
import '../models/models.dart';
import '../state/auth_controller.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/domain.dart';

class _WodData {
  _WodData(this.wod, this.results);
  final Wod wod;
  final List<WodResult> results;
}

class WodDetailScreen extends StatelessWidget {
  const WodDetailScreen({super.key, required this.wodId});
  final String wodId;

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    Future<_WodData> load() async {
      final r = await Future.wait([
        api.getObject('/api/wods/$wodId', Wod.fromJson),
        api.getList('/api/wods/$wodId/results', WodResult.fromJson),
      ]);
      return _WodData(r[0] as Wod, r[1] as List<WodResult>);
    }

    return Scaffold(
      appBar: AppBar(title: const Text('WOD')),
      body: AsyncView<_WodData>(
        load: load,
        builder: (context, data, reload) => _WodBody(data: data, reload: reload),
      ),
    );
  }
}

class _WodBody extends StatefulWidget {
  const _WodBody({required this.data, required this.reload});
  final _WodData data;
  final Future<void> Function() reload;

  @override
  State<_WodBody> createState() => _WodBodyState();
}

class _WodBodyState extends State<_WodBody> {
  String _division = 'RX';

  Future<void> _openResultForm() async {
    // La hoja devuelve true (guardado) o el NewPrInfo si el resultado fue un PR.
    final saved = await showModalBottomSheet<Object>(
      context: context,
      isScrollControlled: true,
      backgroundColor: VColors.ink850,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (_) => _ResultForm(wod: widget.data.wod),
    );
    if (saved == null) return;
    await widget.reload();
    if (saved is NewPrInfo && mounted) await showNewPrDialog(context, saved);
  }

  @override
  Widget build(BuildContext context) {
    final wod = widget.data.wod;
    final me = context.read<AuthController>().user?.id;
    final canRegister = wod.scoreType != 'None' && (Fmt.parseDate(wod.date)?.isAfter(DateTime.now()) ?? false) == false;
    final board = widget.data.results.where((r) => r.division == _division).toList();

    return RefreshIndicator(
      onRefresh: widget.reload,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          Text(Fmt.dateLong(wod.date), style: const TextStyle(color: VColors.textSecondary)),
          const SizedBox(height: 4),
          Text(wod.name.toUpperCase(), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900, letterSpacing: 0.6, color: Colors.white)),
          const SizedBox(height: 8),
          Wrap(spacing: 6, runSpacing: 6, children: [
            StatusChip(label: Labels.of(Labels.wodType, wod.type), tone: Tone.brand),
            StatusChip(label: Labels.of(Labels.scoreType, wod.scoreType), icon: Icons.scoreboard_outlined),
            if (wod.timeCapMinutes != null) StatusChip(label: 'Time cap ${wod.timeCapMinutes} min', icon: Icons.timer_outlined),
            if (wod.level != 'All') StatusChip(label: Labels.of(Labels.wodLevel, wod.level), icon: Icons.signal_cellular_alt),
            if (wod.exerciseName != null) StatusChip(label: wod.exerciseName!, icon: Icons.fitness_center, tone: Tone.info),
            if (wod.aiGenerated) const StatusChip(label: 'Diseñado con IA', icon: Icons.auto_awesome, tone: Tone.info),
          ]),
          const SizedBox(height: 14),
          Whiteboard(text: wod.description),
          const SizedBox(height: 16),
          if (wod.myResult != null)
            SectionCard(
              title: 'Tu resultado',
              icon: Icons.check_circle_outline,
              action: canRegister ? TextButton(onPressed: _openResultForm, child: const Text('Editar')) : null,
              child: Row(children: [
                Text(wod.myResult!.score, style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Colors.white)),
                const SizedBox(width: 10),
                StatusChip(label: wod.myResult!.division, tone: wod.myResult!.division == 'RX' ? Tone.brand : Tone.neutral),
                if (wod.myResult!.rank != null) ...[const SizedBox(width: 8), StatusChip(label: 'Lugar #${wod.myResult!.rank}', icon: Icons.leaderboard)],
              ]),
            )
          else if (canRegister)
            FilledButton.icon(onPressed: _openResultForm, icon: const Icon(Icons.edit_note), label: const Text('Registrar mi resultado'))
          else if (wod.scoreType != 'None')
            const Card(child: EmptyView(icon: Icons.lock_clock, title: 'Podrás registrar tu resultado el día del WOD.')),
          const SectionTitle('Leaderboard'),
          SegmentedButton<String>(
            segments: [
              ButtonSegment(value: 'RX', label: Text('RX (${widget.data.results.where((r) => r.division == 'RX').length})')),
              ButtonSegment(value: 'Scaled', label: Text('Scaled (${widget.data.results.where((r) => r.division == 'Scaled').length})')),
            ],
            selected: {_division},
            onSelectionChanged: (s) => setState(() => _division = s.first),
          ),
          const SizedBox(height: 10),
          Card(
            child: board.isEmpty
                ? const EmptyView(icon: Icons.leaderboard_outlined, title: 'Aún no hay resultados en esta división.')
                : Column(children: [
                    for (var i = 0; i < board.length; i++)
                      ListTile(
                        leading: CircleAvatar(
                          radius: 15,
                          backgroundColor: i < 3 ? VColors.brand : VColors.ink800,
                          child: Text('${board[i].rank ?? i + 1}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: i < 3 ? VColors.onBrand : VColors.textPrimary)),
                        ),
                        title: Text(
                          board[i].athleteName,
                          style: TextStyle(fontWeight: board[i].athleteId == me ? FontWeight.w800 : FontWeight.w500, color: board[i].athleteId == me ? VColors.brand : VColors.textPrimary),
                        ),
                        subtitle: board[i].notes == null ? null : Text(board[i].notes!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
                        trailing: Text(board[i].score, style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.white, fontFeatures: [FontFeature.tabularFigures()])),
                      ),
                  ]),
          ),
        ],
      ),
    );
  }
}

class _ResultForm extends StatefulWidget {
  const _ResultForm({required this.wod});
  final Wod wod;

  @override
  State<_ResultForm> createState() => _ResultFormState();
}

class _ResultFormState extends State<_ResultForm> {
  late final _time = TextEditingController(text: widget.wod.myResult?.timeSeconds != null ? Fmt.clock(widget.wod.myResult!.timeSeconds) : '');
  late final _rounds = TextEditingController(text: widget.wod.myResult?.rounds?.toString() ?? '');
  late final _reps = TextEditingController(text: widget.wod.myResult?.reps?.toString() ?? '');
  late final _weight = TextEditingController(text: widget.wod.myResult?.weightKg != null ? Fmt.number(widget.wod.myResult!.weightKg).replaceAll(',', '') : '');
  late final _notes = TextEditingController(text: widget.wod.myResult?.notes ?? '');
  late String _division = widget.wod.myResult?.division ?? 'RX';
  late bool _capped = widget.wod.scoreType == 'ForTime' && widget.wod.myResult != null && widget.wod.myResult!.timeSeconds == null;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_time, _rounds, _reps, _weight, _notes]) {
      c.dispose();
    }
    super.dispose();
  }

  int? _int(TextEditingController c) => int.tryParse(c.text.trim());
  double? _double(TextEditingController c) => double.tryParse(c.text.trim().replaceAll(',', '.'));

  Future<void> _save() async {
    final type = widget.wod.scoreType;
    int? timeSeconds;
    double? weight;
    int? rounds;
    int? reps;
    String? error;
    switch (type) {
      case 'ForTime':
        if (_capped) {
          reps = _int(_reps);
          if (reps == null || reps <= 0) error = 'Escribe las repeticiones que completaste.';
        } else {
          timeSeconds = Fmt.parseClock(_time.text);
          if (timeSeconds == null || timeSeconds <= 0) error = 'Escribe tu tiempo como mm:ss (ej. 12:45).';
        }
      case 'Amrap':
        rounds = _int(_rounds);
        reps = _int(_reps) ?? 0;
        if (rounds == null) error = 'Escribe las rondas completadas.';
      case 'Load':
        weight = _double(_weight);
        if (weight == null || weight <= 0) error = 'Escribe el peso en kg.';
      case 'Reps':
        reps = _int(_reps);
        if (reps == null) error = 'Escribe tus repeticiones.';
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
      final api = context.read<ApiClient>();
      final res = await api.post('/api/wods/${widget.wod.id}/results', {
        'timeSeconds': timeSeconds,
        'weightKg': weight,
        'rounds': rounds,
        'reps': reps,
        'division': _division,
        'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
      }) as Json;
      final newPr = NewPrInfo.maybe(res['newPr']);
      if (!mounted) return;
      Navigator.pop<Object>(context, newPr ?? true);
      return;
    } catch (e) {
      if (mounted) setState(() => _error = e is ApiException ? e.message : 'No se pudo guardar.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final type = widget.wod.scoreType;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: VColors.ink600, borderRadius: BorderRadius.circular(9)))),
          const SizedBox(height: 14),
          Text('Registrar resultado · ${widget.wod.name}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          Text(Labels.of(Labels.scoreType, type), style: const TextStyle(color: VColors.textSecondary)),
          const SizedBox(height: 16),
          if (type == 'ForTime') ...[
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: _capped,
              onChanged: (v) => setState(() => _capped = v),
              title: const Text('No terminé en el time cap'),
              subtitle: const Text('Registra las repeticiones completadas', style: TextStyle(fontSize: 12)),
            ),
            if (_capped)
              TextField(controller: _reps, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Repeticiones completadas'))
            else
              TextField(controller: _time, keyboardType: TextInputType.datetime, decoration: const InputDecoration(labelText: 'Tiempo (mm:ss)', hintText: '12:45')),
          ],
          if (type == 'Amrap')
            Row(children: [
              Expanded(child: TextField(controller: _rounds, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Rondas'))),
              const SizedBox(width: 10),
              Expanded(child: TextField(controller: _reps, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Reps extra'))),
            ]),
          if (type == 'Load') TextField(controller: _weight, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Peso (kg)', suffixText: 'kg')),
          if (type == 'Reps') TextField(controller: _reps, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Repeticiones')),
          const SizedBox(height: 14),
          SegmentedButton<String>(
            segments: const [ButtonSegment(value: 'RX', label: Text('RX')), ButtonSegment(value: 'Scaled', label: Text('Scaled'))],
            selected: {_division},
            onSelectionChanged: (s) => setState(() => _division = s.first),
          ),
          const SizedBox(height: 12),
          TextField(controller: _notes, maxLength: 1000, maxLines: 2, decoration: const InputDecoration(labelText: 'Notas (opcional)', hintText: 'Escalamientos, sensaciones…')),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: VColors.criticalText))),
          FilledButton(
            onPressed: _busy ? null : _save,
            child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand)) : const Text('Guardar resultado'),
          ),
        ]),
      ),
    );
  }
}
