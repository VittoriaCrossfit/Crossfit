import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/labels.dart';
import '../models/models.dart';
import '../theme.dart';
import 'common.dart';

// ---------------------------------------------------------------- Test de Harvard
Tone harvardTone(String c) => switch (c) {
      'Excellent' || 'Good' => Tone.good,
      'Average' => Tone.info,
      'LowAverage' => Tone.warning,
      _ => Tone.critical,
    };

// ---------------------------------------------------------------- Severidad de alertas
Tone severityTone(String s) => switch (s) {
      'Positive' => Tone.good,
      'Warning' => Tone.warning,
      'Critical' => Tone.critical,
      _ => Tone.info,
    };

IconData severityIcon(String s) => switch (s) {
      'Positive' => Icons.emoji_events_outlined,
      'Warning' => Icons.warning_amber_rounded,
      'Critical' => Icons.error_outline,
      _ => Icons.info_outline,
    };

class AlertTile extends StatelessWidget {
  const AlertTile({super.key, required this.title, required this.message, required this.severity, required this.createdAt});
  final String title;
  final String message;
  final String severity;
  final DateTime createdAt;

  @override
  Widget build(BuildContext context) {
    final tone = severityTone(severity);
    final color = switch (tone) {
      Tone.good => VColors.goodText,
      Tone.warning => VColors.warning,
      Tone.critical => VColors.criticalText,
      _ => const Color(0xFF7DD3FC),
    };
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(severityIcon(severity), color: color, size: 22),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontWeight: FontWeight.w600, color: VColors.textPrimary)),
            const SizedBox(height: 2),
            Text(message, style: const TextStyle(fontSize: 13, color: VColors.textSecondary)),
            const SizedBox(height: 6),
            Row(children: [
              StatusChip(label: Labels.of(Labels.severity, severity), tone: tone, icon: severityIcon(severity)),
              const SizedBox(width: 8),
              Text(Fmt.timeAgo(createdAt), style: const TextStyle(fontSize: 11, color: VColors.textMuted)),
            ]),
          ]),
        ),
      ]),
    );
  }
}

// ---------------------------------------------------------------- WOD
class WodCard extends StatelessWidget {
  const WodCard({super.key, required this.name, required this.type, required this.description, required this.scoreType, this.timeCap, this.level, this.myScore, this.resultsCount, this.onTap, this.maxLines = 8});

  final String name;
  final String type;
  final String description;
  final String scoreType;
  final int? timeCap;
  final String? level;
  final String? myScore;
  final int? resultsCount;
  final VoidCallback? onTap;
  final int? maxLines;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(
                child: Text(name.toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17, letterSpacing: 0.6, color: Colors.white)),
              ),
              StatusChip(label: Labels.of(Labels.wodType, type), tone: Tone.brand),
            ]),
            const SizedBox(height: 6),
            Wrap(spacing: 10, runSpacing: 4, children: [
              _meta(Icons.scoreboard_outlined, Labels.of(Labels.scoreType, scoreType)),
              if (timeCap != null) _meta(Icons.timer_outlined, 'Time cap $timeCap min'),
              if (level != null && level != 'All') _meta(Icons.signal_cellular_alt, Labels.of(Labels.wodLevel, level)),
              if (resultsCount != null) _meta(Icons.groups_outlined, '$resultsCount resultados'),
            ]),
            const SizedBox(height: 10),
            Whiteboard(text: description, maxLines: maxLines),
            if (myScore != null) ...[
              const SizedBox(height: 10),
              Row(children: [
                const Icon(Icons.check_circle, size: 18, color: VColors.goodText),
                const SizedBox(width: 6),
                Text('Tu resultado: $myScore', style: const TextStyle(fontWeight: FontWeight.w600, color: VColors.textPrimary)),
              ]),
            ] else if (onTap != null && scoreType != 'None') ...[
              const SizedBox(height: 10),
              const Row(children: [
                Icon(Icons.edit_note, size: 18, color: VColors.brand),
                SizedBox(width: 6),
                Text('Toca para registrar tu resultado', style: TextStyle(color: VColors.brand, fontWeight: FontWeight.w600)),
              ]),
            ],
          ]),
        ),
      ),
    );
  }

  Widget _meta(IconData icon, String text) => Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 14, color: VColors.textMuted),
        const SizedBox(width: 4),
        Text(text, style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
      ]);
}

// ---------------------------------------------------------------- PRs
class PrRow extends StatelessWidget {
  const PrRow({super.key, required this.exercise, required this.value, required this.unit, this.reps, this.previousValue, required this.date});
  final String exercise;
  final double value;
  final String unit;
  final int? reps;
  final double? previousValue;
  final String date;

  @override
  Widget build(BuildContext context) {
    final diff = previousValue == null ? null : value - previousValue!;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(children: [
        Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(color: VColors.brand.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
          child: const Icon(Icons.emoji_events, size: 18, color: VColors.brand),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(exercise, style: const TextStyle(fontWeight: FontWeight.w600, color: VColors.textPrimary)),
            Text(Fmt.date(date), style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
          ]),
        ),
        Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text(Fmt.prValue(value, unit, reps), style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.white)),
          if (diff != null && diff > 0)
            Text('▲ ${Fmt.number(diff)} ${unit == 'kg' ? 'kg' : 'reps'}', style: const TextStyle(fontSize: 11, color: VColors.goodText)),
        ]),
      ]),
    );
  }
}

/// Diálogo de celebración cuando el sistema detecta un nuevo PR.
Future<void> showNewPrDialog(BuildContext context, NewPrInfo pr) {
  return showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: VColors.ink850,
      icon: const Icon(Icons.emoji_events, color: VColors.brand, size: 48),
      title: const Text('¡NUEVO PR!', textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w900, letterSpacing: 1.2)),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        Text(pr.exercise, style: const TextStyle(fontSize: 16, color: VColors.textPrimary)),
        const SizedBox(height: 6),
        Text(Fmt.prValue(pr.value, pr.unit, pr.reps), style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: VColors.brand)),
        if (pr.previousValue != null)
          Text('Antes: ${Fmt.prValue(pr.previousValue!, pr.unit, pr.reps)}', style: const TextStyle(color: VColors.textSecondary)),
      ]),
      actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('¡Vamos!'))],
    ),
  );
}
