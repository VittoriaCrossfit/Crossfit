import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../theme.dart';

/// Punto de una serie: etiqueta del eje X + valor.
class ChartPoint {
  const ChartPoint(this.label, this.value);
  final String label;
  final double value;
}

typedef ValueFormat = String Function(double v);

String _defaultFormat(double v) => v % 1 == 0 ? v.toStringAsFixed(0) : v.toStringAsFixed(1);

// Reglas de diseño (iguales a la web): una sola serie en amarillo de marca sobre la superficie
// de la tarjeta; líneas de 2 px, puntos de 4 px con anillo de 2 px del color de la superficie;
// relleno al 10 %; barras con esquinas superiores de 4 px; cuadrícula y ejes discretos; nunca doble eje.
const _surface = VColors.ink850;
const _grid = VColors.ink700;
const _axis = VColors.ink600;
const _labelStyle = TextStyle(fontSize: 10, color: VColors.textSecondary, fontFeatures: [FontFeature.tabularFigures()]);

({double min, double max}) _range(List<ChartPoint> points, {required bool zeroBased}) {
  final values = points.map((p) => p.value);
  var lo = values.reduce(math.min);
  var hi = values.reduce(math.max);
  if (zeroBased) lo = math.min(0, lo);
  if (lo == hi) {
    lo = zeroBased ? 0 : lo - 1;
    hi = hi + 1;
  }
  final pad = (hi - lo) * 0.12;
  return (min: zeroBased ? lo : lo - pad, max: hi + pad);
}

Widget _bottomTitle(List<ChartPoint> points, double value) {
  final i = value.round();
  if (i < 0 || i >= points.length || (value - i).abs() > 0.01) return const SizedBox.shrink();
  // Con muchas etiquetas se muestran algunas para evitar que se encimen.
  final step = (points.length / 6).ceil();
  if (i % step != 0 && i != points.length - 1) return const SizedBox.shrink();
  return Padding(padding: const EdgeInsets.only(top: 6), child: Text(points[i].label, style: _labelStyle));
}

FlTitlesData _titles(List<ChartPoint> points, ValueFormat format) => FlTitlesData(
      topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
      rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
      leftTitles: AxisTitles(
        sideTitles: SideTitles(
          showTitles: true,
          reservedSize: 40,
          getTitlesWidget: (value, meta) {
            if (value == meta.max || value == meta.min) return const SizedBox.shrink();
            return Padding(padding: const EdgeInsets.only(right: 6), child: Text(format(value), style: _labelStyle, textAlign: TextAlign.right));
          },
        ),
      ),
      bottomTitles: AxisTitles(
        sideTitles: SideTitles(showTitles: true, interval: 1, reservedSize: 24, getTitlesWidget: (value, meta) => _bottomTitle(points, value)),
      ),
    );

/// Tendencia en el tiempo (peso, % de grasa, PR…).
class TrendLineChart extends StatelessWidget {
  const TrendLineChart({super.key, required this.points, this.format = _defaultFormat, this.height = 200, this.zeroBased = false, this.unit = ''});

  final List<ChartPoint> points;
  final ValueFormat format;
  final double height;
  final bool zeroBased;
  final String unit;

  @override
  Widget build(BuildContext context) {
    if (points.isEmpty) return SizedBox(height: height, child: const Center(child: Text('Sin datos aún', style: TextStyle(color: VColors.textMuted))));
    final r = _range(points, zeroBased: zeroBased);
    return SizedBox(
      height: height,
      child: Semantics(
        label: 'Gráfica de tendencia. Último valor ${format(points.last.value)}$unit',
        child: LineChart(
          LineChartData(
            minX: 0,
            maxX: math.max(1, points.length - 1).toDouble(),
            minY: r.min,
            maxY: r.max,
            gridData: FlGridData(show: true, drawVerticalLine: false, getDrawingHorizontalLine: (_) => const FlLine(color: _grid, strokeWidth: 1)),
            borderData: FlBorderData(show: true, border: const Border(bottom: BorderSide(color: _axis))),
            titlesData: _titles(points, format),
            lineTouchData: LineTouchData(
              touchTooltipData: LineTouchTooltipData(
                getTooltipColor: (_) => VColors.ink800,
                getTooltipItems: (spots) => spots
                    .map((s) => LineTooltipItem(
                          '${points[s.x.round()].label}\n',
                          const TextStyle(fontSize: 11, color: VColors.textSecondary),
                          children: [TextSpan(text: '${format(s.y)}$unit', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: VColors.textPrimary))],
                        ))
                    .toList(),
              ),
            ),
            lineBarsData: [
              LineChartBarData(
                spots: [for (var i = 0; i < points.length; i++) FlSpot(i.toDouble(), points[i].value)],
                isCurved: false,
                color: VColors.brand,
                barWidth: 2,
                dotData: FlDotData(
                  show: points.length <= 24,
                  getDotPainter: (spot, percent, bar, index) => FlDotCirclePainter(radius: 4, color: VColors.brand, strokeWidth: 2, strokeColor: _surface),
                ),
                belowBarData: BarAreaData(show: true, color: VColors.brand.withValues(alpha: 0.10)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Columnas (asistencias por semana o por mes).
class ColumnBarChart extends StatelessWidget {
  const ColumnBarChart({super.key, required this.points, this.format = _defaultFormat, this.height = 180, this.unit = ''});

  final List<ChartPoint> points;
  final ValueFormat format;
  final double height;
  final String unit;

  @override
  Widget build(BuildContext context) {
    if (points.isEmpty) return SizedBox(height: height, child: const Center(child: Text('Sin datos aún', style: TextStyle(color: VColors.textMuted))));
    final maxV = points.map((p) => p.value).reduce(math.max);
    final top = maxV <= 0 ? 1.0 : maxV * 1.18;
    final width = math.min(24.0, math.max(6.0, 220 / points.length));
    return SizedBox(
      height: height,
      child: Semantics(
        label: 'Gráfica de columnas. Máximo ${format(maxV)}$unit',
        child: BarChart(
          BarChartData(
            minY: 0,
            maxY: top,
            alignment: BarChartAlignment.spaceAround,
            gridData: FlGridData(show: true, drawVerticalLine: false, getDrawingHorizontalLine: (_) => const FlLine(color: _grid, strokeWidth: 1)),
            borderData: FlBorderData(show: true, border: const Border(bottom: BorderSide(color: _axis))),
            titlesData: _titles(points, format),
            barTouchData: BarTouchData(
              touchTooltipData: BarTouchTooltipData(
                getTooltipColor: (_) => VColors.ink800,
                getTooltipItem: (group, groupIndex, rod, rodIndex) => BarTooltipItem(
                  '${points[group.x].label}\n',
                  const TextStyle(fontSize: 11, color: VColors.textSecondary),
                  children: [TextSpan(text: '${format(rod.toY)}$unit', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: VColors.textPrimary))],
                ),
              ),
            ),
            barGroups: [
              for (var i = 0; i < points.length; i++)
                BarChartGroupData(x: i, barRods: [
                  BarChartRodData(
                    toY: points[i].value,
                    color: VColors.brand,
                    width: width,
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                  ),
                ]),
            ],
          ),
        ),
      ),
    );
  }
}

/// Mini tendencia con valor actual y cambio (para composición corporal, PRs, etc.).
class MiniTrendCard extends StatelessWidget {
  const MiniTrendCard({super.key, required this.title, required this.points, this.unit = '', this.format = _defaultFormat, this.lowerIsBetter = false});

  final String title;
  final List<ChartPoint> points;
  final String unit;
  final ValueFormat format;

  /// true: bajar es bueno (grasa) · false: subir es bueno (músculo) · null: neutro (peso, depende del objetivo).
  final bool? lowerIsBetter;

  @override
  Widget build(BuildContext context) {
    final current = points.isEmpty ? null : points.last.value;
    final change = points.length >= 2 ? points.last.value - points.first.value : null;
    final good = (change == null || change.abs() < 0.05 || lowerIsBetter == null) ? null : (change < 0) == lowerIsBetter;
    final color = good == null ? VColors.textSecondary : (good ? VColors.goodText : VColors.criticalText);
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
          const SizedBox(height: 4),
          Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
            Text(current == null ? '—' : format(current), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: Colors.white)),
            if (unit.isNotEmpty) Text(' $unit', style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
            const Spacer(),
            if (change != null)
              Row(children: [
                Icon(change.abs() < 0.05 ? Icons.remove : (change > 0 ? Icons.north_east : Icons.south_east), size: 14, color: color),
                Text('${change > 0 ? '+' : (change < 0 ? '−' : '')}${format(change.abs())}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: color)),
              ]),
          ]),
          if (change != null) Text('desde ${points.first.label}', style: const TextStyle(fontSize: 10, color: VColors.textMuted)),
          const SizedBox(height: 8),
          TrendLineChart(points: points, format: format, unit: unit.isEmpty ? '' : ' $unit', height: 130),
        ]),
      ),
    );
  }
}
