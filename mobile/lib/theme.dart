import 'package:flutter/material.dart';

/// Identidad Vittoria CrossFit: azul marino profundo + amarillo de la marca (igual que la web).
class VColors {
  static const ink950 = Color(0xFF070B14); // fondo
  static const ink900 = Color(0xFF0B1120);
  static const ink850 = Color(0xFF0F1626); // tarjetas y superficie de gráficas
  static const ink800 = Color(0xFF151F33); // inputs / tarjeta elevada
  static const ink700 = Color(0xFF1F2A40); // bordes / cuadrícula
  static const ink600 = Color(0xFF2B3854); // ejes

  static const brand = Color(0xFFFFC21A);
  static const brand300 = Color(0xFFFFD65C);
  static const onBrand = Color(0xFF0B0B0B);

  static const textPrimary = Color(0xFFEEF2F8);
  static const textSecondary = Color(0xFF94A3B8);
  static const textMuted = Color(0xFF64748B);

  // Estados: siempre acompañados de icono + etiqueta, nunca solo color.
  static const good = Color(0xFF0AAC23);
  static const goodText = Color(0xFF53C556);
  static const warning = Color(0xFFFBB315);
  static const serious = Color(0xFFF18A59);
  static const critical = Color(0xFFDC3C3D);
  static const criticalText = Color(0xFFFCA5A5);
}

ThemeData buildTheme() {
  const scheme = ColorScheme.dark(
    primary: VColors.brand,
    onPrimary: VColors.onBrand,
    secondary: VColors.brand300,
    onSecondary: VColors.onBrand,
    surface: VColors.ink850,
    onSurface: VColors.textPrimary,
    error: VColors.critical,
    onError: Colors.white,
  );

  final base = ThemeData(useMaterial3: true, colorScheme: scheme, brightness: Brightness.dark);
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(12),
    borderSide: const BorderSide(color: VColors.ink700),
  );

  return base.copyWith(
    scaffoldBackgroundColor: VColors.ink950,
    appBarTheme: const AppBarTheme(
      backgroundColor: VColors.ink950,
      foregroundColor: VColors.textPrimary,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: 0.5, color: VColors.textPrimary),
    ),
    cardTheme: CardThemeData(
      color: VColors.ink850,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: Color(0x0FFFFFFF)),
      ),
    ),
    dividerTheme: const DividerThemeData(color: VColors.ink700, thickness: 1, space: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: VColors.ink800,
      border: border,
      enabledBorder: border,
      focusedBorder: border.copyWith(borderSide: const BorderSide(color: VColors.brand, width: 1.5)),
      errorBorder: border.copyWith(borderSide: const BorderSide(color: VColors.critical)),
      labelStyle: const TextStyle(color: VColors.textSecondary),
      hintStyle: const TextStyle(color: VColors.textMuted),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: VColors.brand,
        foregroundColor: VColors.onBrand,
        minimumSize: const Size(0, 48),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: VColors.textPrimary,
        minimumSize: const Size(0, 44),
        side: const BorderSide(color: VColors.ink600),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: VColors.brand)),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: VColors.ink900,
      indicatorColor: VColors.brand.withValues(alpha: 0.18),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontSize: 11,
          fontWeight: states.contains(WidgetState.selected) ? FontWeight.w700 : FontWeight.w500,
          color: states.contains(WidgetState.selected) ? VColors.brand : VColors.textSecondary,
        ),
      ),
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(color: states.contains(WidgetState.selected) ? VColors.brand : VColors.textSecondary),
      ),
    ),
    chipTheme: base.chipTheme.copyWith(
      backgroundColor: VColors.ink800,
      selectedColor: VColors.brand,
      side: const BorderSide(color: VColors.ink700),
      labelStyle: const TextStyle(color: VColors.textPrimary),
    ),
    snackBarTheme: const SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: VColors.ink800,
      contentTextStyle: TextStyle(color: VColors.textPrimary),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: VColors.brand),
  );
}
