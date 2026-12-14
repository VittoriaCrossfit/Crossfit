import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config.dart';
import '../core/api_client.dart';
import '../core/format.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'progress_screen.dart';

class _NutritionData {
  _NutritionData(this.evaluations, this.diets, this.notes, this.photos);
  final List<Evaluation> evaluations;
  final List<Diet> diets;
  final List<NutritionNote> notes;
  final List<PhotoSet> photos;
}

const _angles = ['Front', 'LeftProfile', 'RightProfile', 'Back'];
const _angleLabels = {'Front': 'Frente', 'LeftProfile': 'Perfil izq.', 'RightProfile': 'Perfil der.', 'Back': 'Espalda'};

/// Mi nutrición: última evaluación, plan de alimentación, observaciones de la nutrióloga y fotos de progreso.
class NutritionScreen extends StatefulWidget {
  const NutritionScreen({super.key});

  @override
  State<NutritionScreen> createState() => _NutritionScreenState();
}

class _NutritionScreenState extends State<NutritionScreen> {
  int _version = 0;
  bool _uploading = false;

  Future<void> _addPhoto() async {
    final angle = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: VColors.ink850,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Padding(padding: EdgeInsets.all(16), child: Text('¿Qué foto vas a subir?', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16))),
          for (final a in _angles) ListTile(leading: const Icon(Icons.photo_camera_outlined), title: Text(_angleLabels[a]!), onTap: () => Navigator.pop(ctx, a)),
          const SizedBox(height: 8),
        ]),
      ),
    );
    if (angle == null || !mounted) return;
    final source = await _pickSource(context);
    if (source == null) return;
    final file = await ImagePicker().pickImage(source: source, maxWidth: 1600, imageQuality: 85);
    if (file == null || !mounted) return;
    setState(() => _uploading = true);
    try {
      await context.read<ApiClient>().upload('/api/photos', fileField: 'File', filePath: file.path, fields: {'Angle': angle, 'Date': Fmt.todayIso()});
      if (!mounted) return;
      showSuccess(context, 'Foto guardada. Solo tú, tu nutrióloga y la administración pueden verla.');
      setState(() => _version++);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(title: const Text('Mi nutrición')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _uploading ? null : _addPhoto,
        icon: _uploading ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand)) : const Icon(Icons.add_a_photo_outlined),
        label: const Text('Foto de progreso'),
      ),
      body: AsyncView<_NutritionData>(
        key: ValueKey(_version),
        load: () async {
          final r = await Future.wait([
            api.getList('/api/nutrition/evaluations', Evaluation.fromJson),
            api.getList('/api/nutrition/diets', Diet.fromJson),
            api.getList('/api/nutrition/notes', NutritionNote.fromJson),
            api.getList('/api/photos', PhotoSet.fromJson),
          ]);
          return _NutritionData(r[0] as List<Evaluation>, r[1] as List<Diet>, r[2] as List<NutritionNote>, r[3] as List<PhotoSet>);
        },
        builder: (context, d, reload) {
          final evals = [...d.evaluations]..sort((a, b) => b.date.compareTo(a.date));
          final last = evals.isEmpty ? null : evals.first;
          final diets = [...d.diets]..sort((a, b) => (b.isActive ? 1 : 0).compareTo(a.isActive ? 1 : 0));
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
              children: [
                SectionTitle('Última evaluación',
                    action: TextButton(onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const ProgressScreen())), child: const Text('Ver evolución'))),
                if (last == null)
                  const Card(child: EmptyView(icon: Icons.monitor_weight_outlined, title: 'Aún no tienes evaluaciones.', text: 'Agenda tu consulta con la nutrióloga en recepción.'))
                else
                  _EvaluationCard(e: last),
                const SectionTitle('Plan de alimentación'),
                if (diets.isEmpty)
                  const Card(child: EmptyView(icon: Icons.restaurant_menu, title: 'Aún no tienes un plan asignado.'))
                else
                  for (final diet in diets) _DietTile(diet: diet),
                if (d.notes.isNotEmpty) ...[
                  const SectionTitle('Observaciones'),
                  Card(
                    child: Column(children: [
                      for (var i = 0; i < d.notes.length && i < 10; i++) ...[
                        if (i > 0) const Divider(height: 1, color: VColors.ink700),
                        ListTile(
                          title: Text(d.notes[i].note, style: const TextStyle(fontSize: 14)),
                          subtitle: Text([Fmt.date(d.notes[i].date), if (d.notes[i].authorName != null) d.notes[i].authorName!].join(' · '),
                              style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
                        ),
                      ],
                    ]),
                  ),
                ],
                const SectionTitle('Fotos de progreso'),
                if (d.photos.isEmpty)
                  const Card(
                    child: EmptyView(
                      icon: Icons.photo_library_outlined,
                      title: 'Aún no tienes fotos de progreso.',
                      text: 'Tómalas con la misma luz y postura cada mes para comparar mejor.',
                    ),
                  )
                else
                  for (final set in d.photos) _PhotoSetCard(set: set),
              ],
            ),
          );
        },
      ),
    );
  }
}

Future<ImageSource?> _pickSource(BuildContext context) => showModalBottomSheet<ImageSource>(
      context: context,
      backgroundColor: VColors.ink850,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(leading: const Icon(Icons.photo_camera_outlined), title: const Text('Tomar foto'), onTap: () => Navigator.pop(ctx, ImageSource.camera)),
          ListTile(leading: const Icon(Icons.photo_library_outlined), title: const Text('Elegir de la galería'), onTap: () => Navigator.pop(ctx, ImageSource.gallery)),
          const SizedBox(height: 8),
        ]),
      ),
    );

/// Reutilizado por el perfil para cambiar la foto.
Future<ImageSource?> pickImageSource(BuildContext context) => _pickSource(context);

class _EvaluationCard extends StatelessWidget {
  const _EvaluationCard({required this.e});
  final Evaluation e;

  @override
  Widget build(BuildContext context) {
    final rows = <(String, String?)>[
      ('IMC', e.bmi == null ? null : '${Fmt.number(e.bmi)}${e.bmiCategory != null ? ' · ${e.bmiCategory}' : ''}'),
      ('Grasa visceral', e.visceralFat == null ? null : Fmt.number(e.visceralFat)),
      ('Agua corporal', e.bodyWaterPct == null ? null : '${Fmt.number(e.bodyWaterPct)} %'),
      ('Metabolismo basal', e.basalKcal == null ? null : '${Fmt.number(e.basalKcal, digits: 0)} kcal'),
      ('Cintura', e.waistCm == null ? null : '${Fmt.number(e.waistCm)} cm'),
      ('Cadera', e.hipCm == null ? null : '${Fmt.number(e.hipCm)} cm'),
    ].where((r) => r.$2 != null).toList();
    return Column(children: [
      Row(children: [
        Expanded(child: StatTile(label: 'Peso', value: Fmt.number(e.weightKg), unit: 'kg', delta: e.weightDelta, upIsGood: false)),
        const SizedBox(width: 8),
        Expanded(child: StatTile(label: 'Grasa', value: Fmt.number(e.bodyFatPct), unit: '%', delta: e.bodyFatDelta, upIsGood: false)),
        const SizedBox(width: 8),
        Expanded(child: StatTile(label: 'Músculo', value: Fmt.number(e.muscleMassKg), unit: 'kg', delta: e.muscleDelta)),
      ]),
      const SizedBox(height: 8),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${Fmt.dateLong(e.date)}${e.nutritionistName != null ? ' · ${e.nutritionistName}' : ''}', style: const TextStyle(fontSize: 12, color: VColors.textSecondary)),
            const Text('Variación respecto a la evaluación anterior', style: TextStyle(fontSize: 11, color: VColors.textMuted)),
            if (rows.isNotEmpty) const SizedBox(height: 8),
            for (final r in rows)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(children: [
                  Expanded(child: Text(r.$1, style: const TextStyle(color: VColors.textSecondary))),
                  Text(r.$2!, style: const TextStyle(fontWeight: FontWeight.w600)),
                ]),
              ),
            if (e.observations != null && e.observations!.trim().isNotEmpty) ...[
              const SizedBox(height: 10),
              Text(e.observations!, style: const TextStyle(fontSize: 13, color: VColors.textPrimary)),
            ],
          ]),
        ),
      ),
    ]);
  }
}

class _DietTile extends StatelessWidget {
  const _DietTile({required this.diet});
  final Diet diet;

  @override
  Widget build(BuildContext context) {
    final url = AppConfig.resolveUrl(diet.fileUrl);
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        contentPadding: const EdgeInsets.fromLTRB(16, 8, 12, 8),
        leading: Icon(Icons.restaurant_menu, color: diet.isActive ? VColors.brand : VColors.textMuted),
        title: Text(diet.title, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (diet.description != null) Text(diet.description!, style: const TextStyle(color: VColors.textSecondary)),
          const SizedBox(height: 4),
          Row(children: [
            StatusChip(label: diet.isActive ? 'Vigente' : 'Anterior', tone: diet.isActive ? Tone.good : Tone.neutral, icon: diet.isActive ? Icons.check : Icons.history),
            const SizedBox(width: 8),
            Flexible(child: Text('Desde ${Fmt.date(diet.startDate)}', style: const TextStyle(fontSize: 11, color: VColors.textMuted))),
          ]),
        ]),
        trailing: url == null
            ? null
            : IconButton(
                tooltip: 'Abrir ${diet.fileName ?? 'plan'}',
                icon: const Icon(Icons.open_in_new),
                onPressed: () => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication),
              ),
      ),
    );
  }
}

class _PhotoSetCard extends StatelessWidget {
  const _PhotoSetCard({required this.set});
  final PhotoSet set;

  @override
  Widget build(BuildContext context) {
    final byAngle = {for (final p in set.photos) p.angle: p};
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(Fmt.dateLong(set.date), style: const TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 8),
          Row(children: [
            for (final a in _angles)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 3),
                  child: Column(children: [
                    AspectRatio(
                      aspectRatio: 3 / 4,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: byAngle[a] == null
                            ? Container(color: VColors.ink800, child: const Icon(Icons.person_outline, color: VColors.ink600))
                            : GestureDetector(
                                onTap: () => _viewPhoto(context, byAngle[a]!.url, '${_angleLabels[a]} · ${Fmt.date(set.date)}'),
                                child: Image.network(
                                  AppConfig.resolveUrl(byAngle[a]!.url)!,
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, __, ___) => Container(color: VColors.ink800, child: const Icon(Icons.broken_image_outlined, color: VColors.textMuted)),
                                ),
                              ),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(_angleLabels[a]!, style: const TextStyle(fontSize: 10, color: VColors.textSecondary)),
                  ]),
                ),
              ),
          ]),
        ]),
      ),
    );
  }

  void _viewPhoto(BuildContext context, String url, String title) {
    Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (_) => Scaffold(
          backgroundColor: Colors.black,
          appBar: AppBar(backgroundColor: Colors.black, title: Text(title)),
          body: Center(child: InteractiveViewer(child: Image.network(AppConfig.resolveUrl(url)!, fit: BoxFit.contain))),
        ),
      ),
    );
  }
}
