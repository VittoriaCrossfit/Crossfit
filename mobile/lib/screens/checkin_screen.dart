import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:provider/provider.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/charts.dart';
import '../widgets/common.dart';

class _CheckInData {
  _CheckInData(this.profile, this.stats);
  final AthleteProfile profile;
  final AttendanceStats stats;
}

/// Dos formas de registrar asistencia:
///  1) Mostrar mi QR personal en recepción (lo escanea el personal desde el panel web).
///  2) Escanear con la cámara el QR de la entrada del box (auto check-in).
class CheckInScreen extends StatefulWidget {
  const CheckInScreen({super.key});

  @override
  State<CheckInScreen> createState() => _CheckInScreenState();
}

class _CheckInScreenState extends State<CheckInScreen> {
  int _version = 0;
  bool _sending = false;

  Future<void> _scan() async {
    final code = await Navigator.push<String>(context, MaterialPageRoute(builder: (_) => const _ScannerScreen()));
    if (code == null || !mounted) return;
    setState(() => _sending = true);
    try {
      final res = CheckInResult.fromJson(await context.read<ApiClient>().post('/api/attendance/check-in/self', {'code': code}) as Json);
      if (!mounted) return;
      await _showResult(res);
      setState(() => _version++);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _showResult(CheckInResult r) {
    final (IconData icon, Color color, String title) = !r.membershipOk
        ? (Icons.warning_amber_rounded, VColors.warning, 'Asistencia registrada')
        : r.alreadyRegistered
            ? (Icons.info_outline, const Color(0xFF7DD3FC), 'Ya estabas registrado')
            : (Icons.check_circle, VColors.goodText, '¡Check-in listo!');
    return showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: VColors.ink850,
        icon: Icon(icon, color: color, size: 48),
        title: Text(title, textAlign: TextAlign.center),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(r.message, textAlign: TextAlign.center, style: const TextStyle(color: VColors.textSecondary)),
          if (r.className != null) ...[
            const SizedBox(height: 8),
            Text('Clase: ${r.className}', style: const TextStyle(fontWeight: FontWeight.w600)),
          ],
          if (r.membership != null) ...[
            const SizedBox(height: 8),
            Text('${r.membership!.plan} · vence ${Fmt.date(r.membership!.endDate)}', style: const TextStyle(fontSize: 12, color: VColors.textMuted)),
          ],
        ]),
        actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('Listo'))],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(title: const Text('Check-in')),
      body: AsyncView<_CheckInData>(
        key: ValueKey(_version),
        load: () async {
          final r = await Future.wait([
            api.getObject('/api/athletes/me', AthleteProfile.fromJson),
            api.getObject('/api/attendance/stats', AttendanceStats.fromJson),
          ]);
          return _CheckInData(r[0] as AthleteProfile, r[1] as AttendanceStats);
        },
        builder: (context, d, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
            children: [
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Column(children: [
                    const Text('Mi código de acceso', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                    const SizedBox(height: 4),
                    const Text('Muéstralo en recepción para registrar tu asistencia.', textAlign: TextAlign.center, style: TextStyle(fontSize: 12, color: VColors.textSecondary)),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
                      child: d.profile.checkInCode.isEmpty
                          ? const SizedBox(width: 200, height: 200, child: Center(child: Text('Sin código', style: TextStyle(color: Colors.black54))))
                          : Semantics(
                              label: 'Código QR personal de ${d.profile.fullName}',
                              child: QrImageView(
                                data: d.profile.checkInCode,
                                version: QrVersions.auto,
                                size: 200,
                                backgroundColor: Colors.white,
                                eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: Color(0xFF0B0B0B)),
                                dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: Color(0xFF0B0B0B)),
                              ),
                            ),
                    ),
                    const SizedBox(height: 12),
                    Text(d.profile.fullName, style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.white)),
                    const SizedBox(height: 16),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        onPressed: _sending ? null : _scan,
                        icon: _sending
                            ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: VColors.onBrand))
                            : const Icon(Icons.qr_code_scanner),
                        label: const Text('Escanear QR de la entrada'),
                      ),
                    ),
                  ]),
                ),
              ),
              const SectionTitle('Mi asistencia'),
              Row(children: [
                Expanded(child: StatTile(label: 'Semana', value: '${d.stats.week}', icon: Icons.today)),
                const SizedBox(width: 10),
                Expanded(child: StatTile(label: 'Mes', value: '${d.stats.month}', icon: Icons.calendar_month)),
                const SizedBox(width: 10),
                Expanded(child: StatTile(label: 'Año', value: '${d.stats.year}', icon: Icons.event_repeat)),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(
                  child: StatTile(
                    label: 'Racha',
                    value: '${d.stats.streakWeeks}',
                    unit: d.stats.streakWeeks == 1 ? 'semana' : 'semanas',
                    icon: Icons.local_fire_department,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: StatTile(
                    label: 'Promedio',
                    value: Fmt.number(d.stats.averagePerWeek),
                    unit: 'por semana',
                    icon: Icons.insights,
                    hint: d.stats.lastAttendance != null ? 'última: ${Fmt.dateShort(d.stats.lastAttendance)}' : null,
                  ),
                ),
              ]),
              const SizedBox(height: 12),
              SectionCard(
                title: 'Asistencias por semana',
                subtitle: 'Últimas ${d.stats.weekly.length} semanas',
                child: ColumnBarChart(points: [for (final w in d.stats.weekly) ChartPoint(w.label, w.count.toDouble())], unit: ' asistencias'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Lector de QR a pantalla completa. Devuelve el texto del primer QR del box que detecta.
class _ScannerScreen extends StatefulWidget {
  const _ScannerScreen();

  @override
  State<_ScannerScreen> createState() => _ScannerScreenState();
}

class _ScannerScreenState extends State<_ScannerScreen> {
  final _controller = MobileScannerController(detectionSpeed: DetectionSpeed.noDuplicates, formats: const [BarcodeFormat.qrCode]);
  bool _done = false;
  String? _hint;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _onDetect(BarcodeCapture capture) {
    if (_done) return;
    for (final b in capture.barcodes) {
      final value = b.rawValue;
      if (value == null) continue;
      // El QR de la entrada tiene el formato VCF-CHECKIN:{sucursal}:{secreto}.
      if (value.startsWith('VCF-CHECKIN:')) {
        _done = true;
        Navigator.pop(context, value);
        return;
      }
      setState(() => _hint = 'Ese no es el QR de la entrada del box. Busca el código impreso en recepción.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        title: const Text('Escanear QR de la entrada'),
        actions: [
          IconButton(tooltip: 'Linterna', onPressed: () => _controller.toggleTorch(), icon: const Icon(Icons.flashlight_on_outlined)),
        ],
      ),
      body: Stack(children: [
        MobileScanner(
          controller: _controller,
          onDetect: _onDetect,
          errorBuilder: (context, error, child) => Center(
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.no_photography_outlined, size: 44, color: VColors.textMuted),
                const SizedBox(height: 12),
                Text(
                  error.errorCode == MobileScannerErrorCode.permissionDenied
                      ? 'Permite el acceso a la cámara en los ajustes del teléfono para escanear el QR.'
                      : 'No se pudo abrir la cámara.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: VColors.textSecondary),
                ),
              ]),
            ),
          ),
        ),
        // Marco guía
        Center(
          child: Container(
            width: 250,
            height: 250,
            decoration: BoxDecoration(border: Border.all(color: VColors.brand, width: 3), borderRadius: BorderRadius.circular(20)),
          ),
        ),
        Positioned(
          left: 24,
          right: 24,
          bottom: 40,
          child: Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.7), borderRadius: BorderRadius.circular(14)),
            child: Text(
              _hint ?? 'Apunta al código QR que está en la entrada del box.',
              textAlign: TextAlign.center,
              style: TextStyle(color: _hint == null ? Colors.white : VColors.warning),
            ),
          ),
        ),
      ]),
    );
  }
}
