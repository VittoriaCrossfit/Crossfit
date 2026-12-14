import 'package:intl/intl.dart';

/// Formatos en español de México (requiere initializeDateFormatting('es_MX') en main).
class Fmt {
  static const _locale = 'es_MX';

  static DateTime? parseDate(String? iso) {
    if (iso == null || iso.isEmpty) return null;
    final p = iso.split('T').first.split('-');
    if (p.length != 3) return null;
    return DateTime(int.parse(p[0]), int.parse(p[1]), int.parse(p[2]));
  }

  static String isoDate(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  static String todayIso() => isoDate(DateTime.now());

  /// "8 dic 2026"
  static String date(String? iso) {
    final d = parseDate(iso);
    return d == null ? '—' : DateFormat('d MMM y', _locale).format(d).replaceAll('.', '');
  }

  /// "8 dic"
  static String dateShort(String? iso) {
    final d = parseDate(iso);
    return d == null ? '—' : DateFormat('d MMM', _locale).format(d).replaceAll('.', '');
  }

  /// "Martes 8 de diciembre"
  static String dateLong(String? iso) {
    final d = parseDate(iso);
    if (d == null) return '—';
    final s = DateFormat("EEEE d 'de' MMMM", _locale).format(d);
    return s[0].toUpperCase() + s.substring(1);
  }

  /// "Mar"
  static String weekdayShort(DateTime d) {
    final s = DateFormat('EEE', _locale).format(d).replaceAll('.', '');
    return s[0].toUpperCase() + s.substring(1);
  }

  static String dateTime(DateTime? d) => d == null ? '—' : DateFormat('d MMM, HH:mm', _locale).format(d).replaceAll('.', '');

  /// "07:00:00" → "7:00 am"
  static String time(String? t) {
    if (t == null || t.isEmpty) return '—';
    final parts = t.split(':');
    final h = int.tryParse(parts[0]) ?? 0;
    final m = parts.length > 1 ? parts[1] : '00';
    final suffix = h >= 12 ? 'pm' : 'am';
    final h12 = h % 12 == 0 ? 12 : h % 12;
    return '$h12:$m $suffix';
  }

  static String money(num? n, [String currency = 'MXN']) {
    if (n == null) return '—';
    final digits = n % 1 == 0 ? 0 : 2;
    return NumberFormat.currency(locale: _locale, symbol: r'$', decimalDigits: digits).format(n);
  }

  static String number(num? n, {int digits = 1}) {
    if (n == null) return '—';
    final f = NumberFormat.decimalPattern(_locale)
      ..minimumFractionDigits = 0
      ..maximumFractionDigits = digits;
    return f.format(n);
  }

  /// "+1.2" / "−0.8" (con signo menos tipográfico)
  static String signed(num? n, {int digits = 1, String unit = ''}) {
    if (n == null) return '—';
    final sign = n > 0 ? '+' : (n < 0 ? '−' : '');
    return '$sign${number(n.abs(), digits: digits)}$unit';
  }

  static String clock(int? seconds) {
    if (seconds == null) return '—';
    final h = seconds ~/ 3600;
    final m = (seconds % 3600) ~/ 60;
    final s = seconds % 60;
    final mm = m.toString().padLeft(2, '0');
    final ss = s.toString().padLeft(2, '0');
    return h > 0 ? '$h:$mm:$ss' : '$m:$ss';
  }

  /// "12:34" o "1:02:03" → segundos
  static int? parseClock(String text) {
    final parts = text.trim().split(':').map(int.tryParse).toList();
    if (parts.isEmpty || parts.any((p) => p == null)) return null;
    final p = parts.cast<int>();
    return switch (p.length) {
      1 => p[0] * 60,
      2 => p[0] * 60 + p[1],
      3 => p[0] * 3600 + p[1] * 60 + p[2],
      _ => null,
    };
  }

  static String timeAgo(DateTime d) {
    final diff = DateTime.now().difference(d);
    if (diff.inMinutes < 1) return 'hace un momento';
    if (diff.inHours < 1) return 'hace ${diff.inMinutes} min';
    if (diff.inDays < 1) return 'hace ${diff.inHours} h';
    if (diff.inDays == 1) return 'ayer';
    return 'hace ${diff.inDays} días';
  }

  static String prValue(double value, String unit, [int? reps]) {
    if (unit == 'kg') return '${number(value)} kg${reps != null && reps > 1 ? ' × $reps' : ''}';
    return '${number(value, digits: 0)} reps';
  }

  static String greeting() {
    final h = DateTime.now().hour;
    if (h < 12) return 'Buenos días';
    if (h < 19) return 'Buenas tardes';
    return 'Buenas noches';
  }
}
