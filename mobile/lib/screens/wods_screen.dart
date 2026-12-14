import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/domain.dart';
import 'wod_detail_screen.dart';

class WodsScreen extends StatefulWidget {
  const WodsScreen({super.key});

  @override
  State<WodsScreen> createState() => _WodsScreenState();
}

class _WodsScreenState extends State<WodsScreen> {
  late DateTime _weekStart;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    _weekStart = today.subtract(Duration(days: today.weekday - 1)); // lunes
  }

  void _shift(int weeks) => setState(() => _weekStart = _weekStart.add(Duration(days: 7 * weeks)));

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    final end = _weekStart.add(const Duration(days: 6));
    final todayIso = Fmt.todayIso();
    return Scaffold(
      appBar: AppBar(title: const Text('WODs')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(8, 0, 8, 6),
          child: Row(children: [
            IconButton(tooltip: 'Semana anterior', onPressed: () => _shift(-1), icon: const Icon(Icons.chevron_left)),
            Expanded(
              child: Text(
                'Semana del ${Fmt.dateShort(Fmt.isoDate(_weekStart))} al ${Fmt.dateShort(Fmt.isoDate(end))}',
                textAlign: TextAlign.center,
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
            ),
            IconButton(tooltip: 'Semana siguiente', onPressed: () => _shift(1), icon: const Icon(Icons.chevron_right)),
          ]),
        ),
        Expanded(
          child: AsyncView<List<Wod>>(
            key: ValueKey(_weekStart),
            load: () => api.getList('/api/wods${ApiClient.qs({'from': Fmt.isoDate(_weekStart), 'to': Fmt.isoDate(end)})}', Wod.fromJson),
            builder: (context, wods, reload) {
              final days = [for (var i = 0; i < 7; i++) _weekStart.add(Duration(days: i))];
              return RefreshIndicator(
                onRefresh: reload,
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                  children: [
                    for (final day in days) ..._dayWidgets(context, day, wods, todayIso, reload),
                  ],
                ),
              );
            },
          ),
        ),
      ]),
    );
  }

  List<Widget> _dayWidgets(BuildContext context, DateTime day, List<Wod> wods, String todayIso, Future<void> Function() reload) {
    final iso = Fmt.isoDate(day);
    final list = wods.where((w) => w.date == iso).toList();
    final isToday = iso == todayIso;
    return [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(2, 16, 2, 8),
                          child: Row(children: [
                            Text(Fmt.dateLong(iso), style: TextStyle(fontWeight: FontWeight.w700, color: isToday ? VColors.brand : VColors.textPrimary)),
                            if (isToday) ...[const SizedBox(width: 8), const StatusChip(label: 'Hoy', tone: Tone.brand)],
                          ]),
                        ),
                        if (list.isEmpty)
                          const Padding(
                            padding: EdgeInsets.only(left: 2, bottom: 4),
                            child: Text('Sin WOD publicado', style: TextStyle(color: VColors.textMuted, fontSize: 13)),
                          )
                        else
                          for (final w in list)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 10),
                              child: WodCard(
                                name: w.name,
                                type: w.type,
                                description: w.description,
                                scoreType: w.scoreType,
                                timeCap: w.timeCapMinutes,
                                level: w.level,
                                myScore: w.myResult?.score,
                                resultsCount: w.resultsCount,
                                maxLines: 5,
                                onTap: () async {
                                  await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => WodDetailScreen(wodId: w.id)));
                                  await reload();
                                },
                              ),
                            ),
    ];
  }
}
