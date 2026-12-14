import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../core/labels.dart';
import '../models/models.dart';
import '../state/auth_controller.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'nutrition_screen.dart';

/// Mi perfil: foto, datos de contacto, contacto de emergencia, información médica y contraseña.
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  int _version = 0;
  bool _uploading = false;

  void _reload() => setState(() => _version++);

  Future<void> _changeAvatar(AthleteProfile p) async {
    final source = await pickImageSource(context);
    if (source == null) return;
    final file = await ImagePicker().pickImage(source: source, maxWidth: 800, imageQuality: 85);
    if (file == null || !mounted) return;
    setState(() => _uploading = true);
    try {
      await context.read<ApiClient>().upload('/api/athletes/${p.id}/avatar', fileField: 'file', filePath: file.path);
      if (!mounted) return;
      await context.read<AuthController>().refreshMe();
      if (!mounted) return;
      showSuccess(context, 'Foto actualizada.');
      _reload();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _open(Widget sheet) async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: VColors.ink850,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (_) => sheet,
    );
    if (saved == true && mounted) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(title: const Text('Mi perfil')),
      body: AsyncView<AthleteProfile>(
        key: ValueKey(_version),
        load: () => api.getObject('/api/athletes/me', AthleteProfile.fromJson),
        builder: (context, p, reload) {
          final m = p.medical;
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
              children: [
                Center(
                  child: Stack(children: [
                    UserAvatar(name: p.fullName, url: p.avatarUrl, size: 96),
                    Positioned(
                      right: 0,
                      bottom: 0,
                      child: Material(
                        color: VColors.brand,
                        shape: const CircleBorder(),
                        child: IconButton(
                          tooltip: 'Cambiar foto',
                          onPressed: _uploading ? null : () => _changeAvatar(p),
                          icon: _uploading
                              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand))
                              : const Icon(Icons.photo_camera, color: VColors.onBrand, size: 20),
                        ),
                      ),
                    ),
                  ]),
                ),
                const SizedBox(height: 12),
                Center(child: Text(p.fullName, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Colors.white))),
                Center(child: Text(p.email, style: const TextStyle(color: VColors.textSecondary))),
                const SizedBox(height: 8),
                Center(
                  child: Wrap(spacing: 6, children: [
                    StatusChip(label: Labels.of(Labels.level, p.level), tone: Tone.brand, icon: Icons.bolt),
                    StatusChip(label: 'Desde ${Fmt.date(p.joinedOn)}', icon: Icons.calendar_today),
                  ]),
                ),
                SectionTitle('Mis datos', action: TextButton(onPressed: () => _open(_ContactSheet(p: p)), child: const Text('Editar'))),
                _InfoCard(rows: [
                  ('Teléfono', p.phone),
                  ('Edad', p.age == null ? null : '${p.age} años'),
                  ('Estatura', p.heightCm == null ? null : '${Fmt.number(p.heightCm, digits: 0)} cm'),
                  ('Tipo de sangre', p.bloodType),
                  ('Objetivo', p.goal),
                  ('Coach', p.coachName),
                  ('Nutrióloga', p.nutritionistName),
                ]),
                SectionTitle('Contacto de emergencia', action: TextButton(onPressed: () => _open(_ContactSheet(p: p)), child: const Text('Editar'))),
                _InfoCard(rows: [
                  ('Nombre', p.emergencyContactName),
                  ('Teléfono', p.emergencyContactPhone),
                  ('Parentesco', p.emergencyContactRelation),
                ]),
                SectionTitle('Información médica', action: TextButton(onPressed: () => _open(_MedicalSheet(p: p)), child: const Text('Editar'))),
                _InfoCard(rows: [
                  ('Lesiones', m?.injuries),
                  ('Restricciones físicas', m?.physicalRestrictions),
                  ('Alergias', m?.allergies),
                  ('Medicamentos', m?.medications),
                  ('Observaciones', m?.observations),
                ]),
                const Padding(
                  padding: EdgeInsets.only(top: 6),
                  child: Text('Tu coach y tu nutrióloga ven esta información para cuidar tu entrenamiento.', style: TextStyle(fontSize: 11, color: VColors.textMuted)),
                ),
                const SectionTitle('Seguridad'),
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.lock_outline, color: VColors.brand),
                    title: const Text('Cambiar contraseña'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => _open(const _PasswordSheet()),
                  ),
                ),
                const SizedBox(height: 8),
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.restaurant_menu, color: VColors.brand),
                    title: const Text('Mi nutrición'),
                    subtitle: const Text('Evaluaciones, plan y fotos de progreso', style: TextStyle(fontSize: 12, color: VColors.textSecondary)),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const NutritionScreen())),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _InfoCard extends StatelessWidget {
  const _InfoCard({required this.rows});
  final List<(String, String?)> rows;

  @override
  Widget build(BuildContext context) => Card(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          child: Column(children: [
            for (final r in rows)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 5),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  SizedBox(width: 130, child: Text(r.$1, style: const TextStyle(color: VColors.textSecondary))),
                  Expanded(
                    child: Text(
                      (r.$2 == null || r.$2!.trim().isEmpty) ? '—' : r.$2!,
                      style: TextStyle(color: (r.$2 == null || r.$2!.trim().isEmpty) ? VColors.textMuted : VColors.textPrimary),
                    ),
                  ),
                ]),
              ),
          ]),
        ),
      );
}

/// Base de las hojas de edición: título, campos, error y botón Guardar.
class _SheetFrame extends StatelessWidget {
  const _SheetFrame({required this.title, required this.children, required this.busy, required this.error, required this.onSave});
  final String title;
  final List<Widget> children;
  final bool busy;
  final String? error;
  final VoidCallback onSave;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(20, 16, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
        child: SingleChildScrollView(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
            Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: VColors.ink600, borderRadius: BorderRadius.circular(9)))),
            const SizedBox(height: 14),
            Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
            const SizedBox(height: 14),
            for (final c in children) Padding(padding: const EdgeInsets.only(bottom: 12), child: c),
            if (error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(error!, style: const TextStyle(color: VColors.criticalText))),
            FilledButton(
              onPressed: busy ? null : onSave,
              child: busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand)) : const Text('Guardar'),
            ),
          ]),
        ),
      );
}

class _ContactSheet extends StatefulWidget {
  const _ContactSheet({required this.p});
  final AthleteProfile p;

  @override
  State<_ContactSheet> createState() => _ContactSheetState();
}

class _ContactSheetState extends State<_ContactSheet> {
  late final _phone = TextEditingController(text: widget.p.phone ?? '');
  late final _goal = TextEditingController(text: widget.p.goal ?? '');
  late final _ecName = TextEditingController(text: widget.p.emergencyContactName ?? '');
  late final _ecPhone = TextEditingController(text: widget.p.emergencyContactPhone ?? '');
  late final _ecRelation = TextEditingController(text: widget.p.emergencyContactRelation ?? '');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_phone, _goal, _ecName, _ecPhone, _ecRelation]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      // Se envían cadenas vacías como "" para poder borrar un dato; la API las guarda tal cual.
      await context.read<ApiClient>().put(
            '/api/athletes/${widget.p.id}',
            widget.p.toUpdateJson(
              phone: _phone.text.trim(),
              goal: _goal.text.trim(),
              emergencyContactName: _ecName.text.trim(),
              emergencyContactPhone: _ecPhone.text.trim(),
              emergencyContactRelation: _ecRelation.text.trim(),
            ),
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = e is ApiException ? e.message : 'No se pudo guardar.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => _SheetFrame(
        title: 'Editar mis datos',
        busy: _busy,
        error: _error,
        onSave: _save,
        children: [
          TextField(controller: _phone, keyboardType: TextInputType.phone, maxLength: 30, decoration: const InputDecoration(labelText: 'Teléfono')),
          TextField(controller: _goal, maxLength: 300, maxLines: 2, decoration: const InputDecoration(labelText: 'Mi objetivo', hintText: 'Ej. bajar 5 kg, mi primer muscle-up…')),
          const Text('Contacto de emergencia', style: TextStyle(fontWeight: FontWeight.w600)),
          TextField(controller: _ecName, maxLength: 150, decoration: const InputDecoration(labelText: 'Nombre')),
          TextField(controller: _ecPhone, keyboardType: TextInputType.phone, maxLength: 30, decoration: const InputDecoration(labelText: 'Teléfono')),
          TextField(controller: _ecRelation, maxLength: 60, decoration: const InputDecoration(labelText: 'Parentesco')),
        ],
      );
}

class _MedicalSheet extends StatefulWidget {
  const _MedicalSheet({required this.p});
  final AthleteProfile p;

  @override
  State<_MedicalSheet> createState() => _MedicalSheetState();
}

class _MedicalSheetState extends State<_MedicalSheet> {
  late final _injuries = TextEditingController(text: widget.p.medical?.injuries ?? '');
  late final _restrictions = TextEditingController(text: widget.p.medical?.physicalRestrictions ?? '');
  late final _allergies = TextEditingController(text: widget.p.medical?.allergies ?? '');
  late final _medications = TextEditingController(text: widget.p.medical?.medications ?? '');
  late final _observations = TextEditingController(text: widget.p.medical?.observations ?? '');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_injuries, _restrictions, _allergies, _medications, _observations]) {
      c.dispose();
    }
    super.dispose();
  }

  String? _v(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<ApiClient>().put('/api/athletes/${widget.p.id}/medical', {
        'injuries': _v(_injuries),
        'physicalRestrictions': _v(_restrictions),
        'allergies': _v(_allergies),
        'medications': _v(_medications),
        'observations': _v(_observations),
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = e is ApiException ? e.message : 'No se pudo guardar.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => _SheetFrame(
        title: 'Información médica',
        busy: _busy,
        error: _error,
        onSave: _save,
        children: [
          TextField(controller: _injuries, maxLength: 2000, maxLines: 3, minLines: 1, decoration: const InputDecoration(labelText: 'Lesiones (actuales o pasadas)')),
          TextField(controller: _restrictions, maxLength: 2000, maxLines: 3, minLines: 1, decoration: const InputDecoration(labelText: 'Restricciones físicas')),
          TextField(controller: _allergies, maxLength: 1000, maxLines: 2, minLines: 1, decoration: const InputDecoration(labelText: 'Alergias')),
          TextField(controller: _medications, maxLength: 1000, maxLines: 2, minLines: 1, decoration: const InputDecoration(labelText: 'Medicamentos')),
          TextField(controller: _observations, maxLength: 2000, maxLines: 3, minLines: 1, decoration: const InputDecoration(labelText: 'Observaciones')),
        ],
      );
}

class _PasswordSheet extends StatefulWidget {
  const _PasswordSheet();

  @override
  State<_PasswordSheet> createState() => _PasswordSheetState();
}

class _PasswordSheetState extends State<_PasswordSheet> {
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final next = _next.text;
    String? error;
    if (_current.text.isEmpty) {
      error = 'Escribe tu contraseña actual.';
    } else if (next.length < 8 || !next.contains(RegExp(r'[A-Za-zÁÉÍÓÚáéíóúÑñ]')) || !next.contains(RegExp(r'\d'))) {
      error = 'La nueva contraseña debe tener al menos 8 caracteres, con letras y números.';
    } else if (next != _confirm.text) {
      error = 'Las contraseñas no coinciden.';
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
      await context.read<AuthController>().changePassword(_current.text, next);
      if (!mounted) return;
      Navigator.pop(context, false);
      showSuccess(context, 'Contraseña actualizada. Se cerró la sesión en tus otros dispositivos.');
    } catch (e) {
      if (mounted) setState(() => _error = e is ApiException ? e.message : 'No se pudo cambiar la contraseña.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => _SheetFrame(
        title: 'Cambiar contraseña',
        busy: _busy,
        error: _error,
        onSave: _save,
        children: [
          TextField(controller: _current, obscureText: true, autofillHints: const [AutofillHints.password], decoration: const InputDecoration(labelText: 'Contraseña actual')),
          TextField(controller: _next, obscureText: true, autofillHints: const [AutofillHints.newPassword], decoration: const InputDecoration(labelText: 'Nueva contraseña', helperText: 'Mínimo 8 caracteres, con letras y números')),
          TextField(controller: _confirm, obscureText: true, decoration: const InputDecoration(labelText: 'Confirmar nueva contraseña')),
        ],
      );
}
