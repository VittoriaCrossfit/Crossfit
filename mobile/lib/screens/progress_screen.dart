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

class _ProgressData {
  _ProgressData(this.weight, this.harvard, this.maxReps);
  final List<WeightPoint> weight;
  final List<HarvardTest> harvard;
  final List<MaxRepSummary> maxReps;
}

/// Si una sección no está disponible para el atleta (403/404) se muestra vacía en lugar de fallar toda la pantalla.
Future<List<T>> _orEmpty<T>(Future<List<T>> f) async {
  try {
    return await f;
  } on ApiException catch (e) {
    if (e.status == 403 || e.status == 404) return <T>[];
    rethrow;
  }
}

/// Evolución física: composición corporal (gráficas separadas, nunca doble eje), Harvard y máximas repeticiones.
class ProgressScreen extends StatelessWidget {
  const ProgressScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(title: const Text('Mi evolución')),
      body: AsyncView<_ProgressData>(
        load: () async {
          final r = await Future.wait([
            _orEmpty(api.getList('/api/nutrition/weight-history?months=12', WeightPoint.fromJson)),
            _orEmpty(api.getList('/api/tests/harvard', HarvardTest.fromJson)),
            _orEmpty(api.getList('/api/tests/max-reps/summary', MaxRepSummary.fromJson)),
          ]);
          return _ProgressData(r[0] as List<WeightPoint>, r[1] as List<HarvardTest>, r[2] as List<MaxRepSummary>);
        },
        builder: (context, d, reload) {
          final weight = [...d.weight]..sort((a, b) => a.date.compareTo(b.date));
          final fat = weight.where((w) => w.bodyFatPct != null).toList();
          final muscle = weight.where((w) => w.muscleMassKg != null).toList();
          final harvard = [...d.harvard]..sort((a, b) => a.testDate.compareTo(b.testDate));
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
              children: [
                const SectionTitle('Composición corporal'),
                if (weight.isEmpty)
                  const Card(
                    child: EmptyView(
                      icon: Icons.monitor_weight_outlined,
                      title: 'Aún no tienes evaluaciones de composición corporal.',
                      text: 'Tu nutrióloga las registra en cada consulta.',
                    ),
                  )
                else ...[
                  _gap(MiniTrendCard(
                    title: 'Peso',
                    unit: 'kg',
                    lowerIsBetter: null,
                    points: [for (final w in weight) ChartPoint(Fmt.dateShort(w.date), w.weightKg)],
                  )),
                  if (fat.isNotEmpty)
                    _gap(MiniTrendCard(
                      title: 'Grasa corporal',
                      unit: '%',
                      lowerIsBetter: true,
                      points: [for (final w in fat) ChartPoint(Fmt.dateShort(w.date), w.bodyFatPct!)],
                    )),
                  if (muscle.isNotEmpty)
                    _gap(MiniTrendCard(
                      title: 'Masa muscular',
                      unit: 'kg',
                      lowerIsBetter: false,
                      points: [for (final w in muscle) ChartPoint(Fmt.dateShort(w.date), w.muscleMassKg!)],
                    )),
                ],
                const SectionTitle('Test de Harvard'),
                if (harvard.isEmpty)
                  const Card(child: EmptyView(icon: Icons.monitor_heart_outlined, title: 'Aún no tienes pruebas de Harvard.', text: 'Tu coach las aplica periódicamente.'))
                else
                  SectionCard(
                    title: 'Índice de condición física',
                    subtitle: 'Más alto = mejor recuperación cardiovascular',
                    action: StatusChip(
                      label: harvard.last.classificationLabel.isEmpty ? Labels.of(Labels.harvard, harvard.last.classification) : harvard.last.classificationLabel,
                      tone: harvardTone(harvard.last.classification),
                      icon: Icons.favorite,
                    ),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(Fmt.number(harvard.last.result), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Colors.white)),
                      Text('Última prueba: ${Fmt.date(harvard.last.testDate)}', style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
                      const SizedBox(height: 10),
                      if (harvard.length >= 2)
                        TrendLineChart(points: [for (final h in harvard) ChartPoint(Fmt.dateShort(h.testDate), h.result)], height: 170),
                      const SizedBox(height: 6),
                      for (final h in harvard.reversed.take(5))
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          child: Row(children: [
                            Expanded(child: Text(Fmt.date(h.testDate), style: const TextStyle(color: VColors.textSecondary))),
                            Text(Fmt.number(h.result), style: const TextStyle(fontWeight: FontWeight.w700)),
                            const SizedBox(width: 10),
                            StatusChip(
                              label: h.classificationLabel.isEmpty ? Labels.of(Labels.harvard, h.classification) : h.classificationLabel,
                              tone: harvardTone(h.classification),
                            ),
                          ]),
                        ),
                    ]),
                  ),
                const SectionTitle('Máximas repeticiones'),
                if (d.maxReps.isEmpty)
                  const Card(child: EmptyView(icon: Icons.repeat, title: 'Aún no tienes pruebas de máximas repeticiones.'))
                else
                  Card(
                    child: Column(children: [
                      for (var i = 0; i < d.maxReps.length; i++) ...[
                        if (i > 0) const Divider(height: 1, color: VColors.ink700),
                        _MaxRepRow(m: d.maxReps[i]),
                      ],
                    ]),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

Widget _gap(Widget child) => Padding(padding: const EdgeInsets.only(bottom: 10), child: child);

class _MaxRepRow extends StatelessWidget {
  const _MaxRepRow({required this.m});
  final MaxRepSummary m;

  @override
  Widget build(BuildContext context) {
    final diff = (m.last != null && m.previous != null) ? m.last! - m.previous! : null;
    final color = diff == null || diff == 0 ? VColors.textSecondary : (diff > 0 ? VColors.goodText : VColors.criticalText);
    return ListTile(
      title: Text(m.exerciseLabel.isEmpty ? m.exercise : m.exerciseLabel, style: const TextStyle(fontWeight: FontWeight.w600)),
      subtitle: Text(
        'Mejor: ${m.best ?? '—'}${m.bestDate != null ? ' (${Fmt.dateShort(m.bestDate)})' : ''} · ${m.tests} ${m.tests == 1 ? 'prueba' : 'pruebas'}',
        style: const TextStyle(fontSize: 12, color: VColors.textSecondary),
      ),
      trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
        Text('${m.last ?? '—'} reps', style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white)),
        if (diff != null)
          Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(diff == 0 ? Icons.remove : (diff > 0 ? Icons.north_east : Icons.south_east), size: 12, color: color),
            Text(' ${Fmt.signed(diff, digits: 0)} vs anterior', style: TextStyle(fontSize: 11, color: color)),
          ]),
      ]),
    );
  }
}
