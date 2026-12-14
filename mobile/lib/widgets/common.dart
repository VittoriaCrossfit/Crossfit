import 'package:flutter/material.dart';

import '../config.dart';
import '../core/api_client.dart';
import '../theme.dart';

// ---------------------------------------------------------------- Mensajes
void showError(BuildContext context, Object error) {
  final text = error is ApiException ? error.message : 'Ocurrió un error inesperado.';
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Row(children: [
        const Icon(Icons.error_outline, color: VColors.criticalText, size: 20),
        const SizedBox(width: 10),
        Expanded(child: Text(text)),
      ]),
    ),
  );
}

void showSuccess(BuildContext context, String text) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Row(children: [
        const Icon(Icons.check_circle, color: VColors.goodText, size: 20),
        const SizedBox(width: 10),
        Expanded(child: Text(text)),
      ]),
    ),
  );
}

// ---------------------------------------------------------------- Carga asíncrona
/// Carga datos con estado de carga/error, pull-to-refresh y recarga manual.
class AsyncView<T> extends StatefulWidget {
  const AsyncView({super.key, required this.load, required this.builder});

  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;

  @override
  State<AsyncView<T>> createState() => _AsyncViewState<T>();
}

class _AsyncViewState<T> extends State<AsyncView<T>> {
  late T _data;
  bool _hasData = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    try {
      final d = await widget.load();
      if (!mounted) return;
      setState(() {
        _data = d;
        _hasData = true;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e);
      if (_hasData) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_hasData && _error != null) {
      return ErrorView(error: _error!, onRetry: () {
        setState(() => _error = null);
        _reload();
      });
    }
    if (!_hasData) return const LoadingView();
    return widget.builder(context, _data, _reload);
  }
}

class LoadingView extends StatelessWidget {
  const LoadingView({super.key, this.text = 'Cargando…'});
  final String text;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const CircularProgressIndicator(),
            const SizedBox(height: 14),
            Text(text, style: const TextStyle(color: VColors.textSecondary)),
          ]),
        ),
      );
}

class ErrorView extends StatelessWidget {
  const ErrorView({super.key, required this.error, required this.onRetry});
  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.wifi_off_rounded, size: 40, color: VColors.textMuted),
            const SizedBox(height: 12),
            Text(error is ApiException ? (error as ApiException).message : 'No se pudo cargar la información.',
                textAlign: TextAlign.center, style: const TextStyle(color: VColors.textSecondary)),
            const SizedBox(height: 16),
            OutlinedButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh), label: const Text('Reintentar')),
          ]),
        ),
      );
}

class EmptyView extends StatelessWidget {
  const EmptyView({super.key, required this.title, this.text, this.icon = Icons.inbox_outlined, this.action});
  final String title;
  final String? text;
  final IconData icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 28),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.05), borderRadius: BorderRadius.circular(16)),
            child: Icon(icon, color: VColors.textSecondary),
          ),
          const SizedBox(height: 10),
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w600, color: VColors.textPrimary)),
          if (text != null) ...[
            const SizedBox(height: 4),
            Text(text!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
          ],
          if (action != null) ...[const SizedBox(height: 12), action!],
        ]),
      );
}

// ---------------------------------------------------------------- Tarjetas
class SectionCard extends StatelessWidget {
  const SectionCard({super.key, this.title, this.subtitle, this.action, this.icon, required this.child, this.padding = const EdgeInsets.fromLTRB(16, 4, 16, 16)});
  final String? title;
  final String? subtitle;
  final Widget? action;
  final IconData? icon;
  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (title != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 8, 8),
            child: Row(children: [
              if (icon != null) ...[
                Container(
                  padding: const EdgeInsets.all(7),
                  decoration: BoxDecoration(color: VColors.brand.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
                  child: Icon(icon, size: 16, color: VColors.brand),
                ),
                const SizedBox(width: 10),
              ],
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title!, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: VColors.textPrimary)),
                  if (subtitle != null) Text(subtitle!, style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
                ]),
              ),
              if (action != null) action!,
            ]),
          ),
        Padding(padding: padding, child: child),
      ]),
    );
  }
}

/// Indicador: etiqueta · valor · variación opcional (signo + icono + color según si subir es bueno).
class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, this.unit, this.icon, this.delta, this.upIsGood = true, this.hint});
  final String label;
  final String value;
  final String? unit;
  final IconData? icon;
  final double? delta;
  final bool upIsGood;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    final d = delta;
    final good = (d == null || d == 0) ? null : (d > 0) == upIsGood;
    final color = good == null ? VColors.textSecondary : (good ? VColors.goodText : VColors.criticalText);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Row(children: [
            Expanded(child: Text(label, style: const TextStyle(fontSize: 12, color: VColors.textSecondary), maxLines: 1, overflow: TextOverflow.ellipsis)),
            if (icon != null) Icon(icon, size: 16, color: VColors.textMuted),
          ]),
          const SizedBox(height: 6),
          Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
            Flexible(child: Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: Colors.white), overflow: TextOverflow.ellipsis)),
            if (unit != null) ...[const SizedBox(width: 4), Text(unit!, style: const TextStyle(fontSize: 12, color: VColors.textSecondary))],
          ]),
          if (d != null || hint != null) ...[
            const SizedBox(height: 4),
            Row(children: [
              if (d != null) ...[
                Icon(d == 0 ? Icons.remove : (d > 0 ? Icons.north_east : Icons.south_east), size: 13, color: color),
                Text('${d > 0 ? '+' : (d < 0 ? '−' : '')}${d.abs().toStringAsFixed(1)}', style: TextStyle(fontSize: 11, color: color, fontWeight: FontWeight.w600)),
                const SizedBox(width: 6),
              ],
              if (hint != null) Flexible(child: Text(hint!, style: const TextStyle(fontSize: 11, color: VColors.textMuted), overflow: TextOverflow.ellipsis)),
            ]),
          ],
        ]),
      ),
    );
  }
}

/// Barra de progreso (ocupación de clase, días de membresía).
class Meter extends StatelessWidget {
  const Meter({super.key, required this.value, required this.max, this.color = VColors.brand});
  final num value;
  final num max;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final pct = max > 0 ? (value / max).clamp(0, 1).toDouble() : 0.0;
    return ClipRRect(
      borderRadius: BorderRadius.circular(99),
      child: LinearProgressIndicator(value: pct, minHeight: 7, color: color, backgroundColor: color.withValues(alpha: 0.18)),
    );
  }
}

enum Tone { neutral, brand, good, warning, critical, info }

/// Etiqueta de estado: siempre icono + texto (nunca solo color).
class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label, this.tone = Tone.neutral, this.icon});
  final String label;
  final Tone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final (Color fg, Color bg) = switch (tone) {
      Tone.brand => (VColors.brand, VColors.brand.withValues(alpha: 0.12)),
      Tone.good => (VColors.goodText, VColors.good.withValues(alpha: 0.12)),
      Tone.warning => (VColors.warning, VColors.warning.withValues(alpha: 0.12)),
      Tone.critical => (VColors.criticalText, VColors.critical.withValues(alpha: 0.15)),
      Tone.info => (const Color(0xFF7DD3FC), const Color(0x1A38BDF8)),
      Tone.neutral => (VColors.textSecondary, Colors.white.withValues(alpha: 0.06)),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99), border: Border.all(color: fg.withValues(alpha: 0.35))),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 12, color: fg), const SizedBox(width: 4)],
        Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg)),
      ]),
    );
  }
}

class UserAvatar extends StatelessWidget {
  const UserAvatar({super.key, required this.name, this.url, this.size = 44});
  final String name;
  final String? url;
  final double size;

  String get _initials => name.split(' ').where((p) => p.isNotEmpty).take(2).map((p) => p[0].toUpperCase()).join();

  @override
  Widget build(BuildContext context) {
    final src = AppConfig.resolveUrl(url);
    final fallback = Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: LinearGradient(colors: [VColors.brand.withValues(alpha: 0.35), VColors.brand.withValues(alpha: 0.06)]),
        border: Border.all(color: Colors.white12, width: 2),
      ),
      child: Text(_initials, style: TextStyle(color: VColors.brand, fontWeight: FontWeight.w700, fontSize: size * 0.36)),
    );
    if (src == null) return fallback;
    return ClipOval(
      child: Image.network(src, width: size, height: size, fit: BoxFit.cover, errorBuilder: (_, __, ___) => fallback),
    );
  }
}

/// Logo: cuadro amarillo con la "V" negra (igual que la web).
class LogoMark extends StatelessWidget {
  const LogoMark({super.key, this.size = 36});
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: VColors.brand, borderRadius: BorderRadius.circular(size * 0.26)),
        child: Text('V', style: TextStyle(color: VColors.onBrand, fontWeight: FontWeight.w900, fontSize: size * 0.6, height: 1)),
      );
}

/// Pizarrón del WOD (texto como en la pizarra del box).
class Whiteboard extends StatelessWidget {
  const Whiteboard({super.key, required this.text, this.maxLines});
  final String text;
  final int? maxLines;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: const Color(0xFF0A0F1A),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: VColors.ink700),
        ),
        child: Text(
          text,
          maxLines: maxLines,
          overflow: maxLines == null ? null : TextOverflow.fade,
          style: const TextStyle(fontFamily: 'monospace', fontSize: 14, height: 1.45, color: VColors.textPrimary),
        ),
      );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.action});
  final String text;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(2, 18, 2, 10),
        child: Row(children: [
          Expanded(child: Text(text.toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.1, fontSize: 13, color: VColors.textPrimary))),
          if (action != null) action!,
        ]),
      );
}
