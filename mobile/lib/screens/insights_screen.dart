import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/domain.dart';

/// Logros y avisos del motor de alertas + análisis de rendimiento/nutrición con IA.
class InsightsScreen extends StatelessWidget {
  const InsightsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Logros y análisis'),
          bottom: const TabBar(
            indicatorColor: VColors.brand,
            labelColor: VColors.brand,
            unselectedLabelColor: VColors.textSecondary,
            tabs: [Tab(text: 'Análisis con IA'), Tab(text: 'Logros y avisos')],
          ),
        ),
        body: const TabBarView(children: [_Analysis(), _Alerts()]),
      ),
    );
  }
}

// ---------------------------------------------------------------- Análisis
class _Analysis extends StatefulWidget {
  const _Analysis();

  @override
  State<_Analysis> createState() => _AnalysisState();
}

class _AnalysisState extends State<_Analysis> {
  String _kind = 'Performance';
  bool _refresh = false;
  int _version = 0;

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
      children: [
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'Performance', label: Text('Rendimiento'), icon: Icon(Icons.bolt)),
            ButtonSegment(value: 'Nutrition', label: Text('Nutrición'), icon: Icon(Icons.restaurant)),
          ],
          selected: {_kind},
          onSelectionChanged: (s) => setState(() {
            _kind = s.first;
            _refresh = false;
          }),
        ),
        const SizedBox(height: 12),
        AsyncView<AiAnalysis>(
          key: ValueKey('$_kind-$_version'),
          load: () => api.getObject('/api/ai/analysis${ApiClient.qs({'kind': _kind, 'refresh': _refresh ? 'true' : null})}', AiAnalysis.fromJson),
          builder: (context, a, reload) => _AnalysisCard(
            a: a,
            onRegenerate: () => setState(() {
              _refresh = true;
              _version++;
            }),
          ),
        ),
        const SizedBox(height: 10),
        const Text(
          'El análisis es orientativo y se basa en tus registros del box. Coméntalo con tu coach o tu nutrióloga antes de hacer cambios importantes.',
          style: TextStyle(fontSize: 11, color: VColors.textMuted),
        ),
      ],
    );
  }
}

class _AnalysisCard extends StatelessWidget {
  const _AnalysisCard({required this.a, required this.onRegenerate});
  final AiAnalysis a;
  final VoidCallback onRegenerate;

  @override
  Widget build(BuildContext context) {
    final (Tone tone, IconData icon, String label) = switch (a.riskLevel) {
      'alto' => (Tone.critical, Icons.error_outline, 'Atención alta'),
      'medio' => (Tone.warning, Icons.warning_amber_rounded, 'Atención media'),
      _ => (Tone.good, Icons.check_circle_outline, 'Vas bien'),
    };
    final ai = a.source.toLowerCase().contains('openai');
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            StatusChip(label: label, tone: tone, icon: icon),
            const Spacer(),
            StatusChip(label: ai ? 'Azure OpenAI' : 'Análisis automático', tone: Tone.info, icon: Icons.auto_awesome),
          ]),
          const SizedBox(height: 12),
          Text(a.summary, style: const TextStyle(fontSize: 15, height: 1.4, color: VColors.textPrimary)),
          if (a.highlights.isNotEmpty) ...[
            const SizedBox(height: 14),
            const Text('Lo que vemos', style: TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            for (final h in a.highlights) _Bullet(icon: Icons.insights, text: h),
          ],
          if (a.recommendations.isNotEmpty) ...[
            const SizedBox(height: 14),
            const Text('Recomendaciones', style: TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            for (final r in a.recommendations) _Bullet(icon: Icons.arrow_forward, text: r, color: VColors.brand),
          ],
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: Text('Generado ${Fmt.timeAgo(a.generatedAt)}', style: const TextStyle(fontSize: 11, color: VColors.textMuted))),
            TextButton.icon(onPressed: onRegenerate, icon: const Icon(Icons.refresh, size: 18), label: const Text('Actualizar')),
          ]),
        ]),
      ),
    );
  }
}

class _Bullet extends StatelessWidget {
  const _Bullet({required this.icon, required this.text, this.color = VColors.textSecondary});
  final IconData icon;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 2), child: Icon(icon, size: 15, color: color)),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 13, height: 1.35, color: VColors.textPrimary))),
        ]),
      );
}

// ---------------------------------------------------------------- Logros y avisos
class _Alerts extends StatefulWidget {
  const _Alerts();

  @override
  State<_Alerts> createState() => _AlertsState();
}

class _AlertsState extends State<_Alerts> {
  final int _version = 0;

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return AsyncView<List<AlertBrief>>(
      key: ValueKey(_version),
      load: () async {
        final list = await api.getList('/api/ai/alerts?status=all&take=100', AlertBrief.fromJson);
        // Al abrir la sección se marcan como vistas.
        if (list.any((a) => !a.isRead)) {
          try {
            await api.post('/api/ai/alerts/read-all');
          } catch (_) {}
        }
        return list;
      },
      builder: (context, list, reload) {
        final achievements = list.where((a) => a.severity == 'Positive').toList();
        final others = list.where((a) => a.severity != 'Positive').toList();
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
            children: [
              if (list.isEmpty)
                const Padding(
                  padding: EdgeInsets.only(top: 40),
                  child: EmptyView(icon: Icons.emoji_events_outlined, title: 'Aún no hay logros ni avisos.', text: 'Sigue entrenando: aquí verás tus rachas, PRs y recordatorios.'),
                ),
              if (achievements.isNotEmpty) ...[
                const SectionTitle('Logros'),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                    child: Column(children: [
                      for (final a in achievements) AlertTile(title: a.title, message: a.message, severity: a.severity, createdAt: a.createdAt),
                    ]),
                  ),
                ),
              ],
              if (others.isNotEmpty) ...[
                const SectionTitle('Avisos'),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                    child: Column(children: [
                      for (final a in others) AlertTile(title: a.title, message: a.message, severity: a.severity, createdAt: a.createdAt),
                    ]),
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}
