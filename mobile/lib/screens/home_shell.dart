import 'package:flutter/material.dart';

import 'checkin_screen.dart';
import 'classes_screen.dart';
import 'dashboard_screen.dart';
import 'more_screen.dart';
import 'wods_screen.dart';

/// Navegación principal del atleta (5 pestañas). Cada pestaña conserva su estado.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  /// Permite que otras pantallas cambien de pestaña (p. ej. "Reservar clase" desde Inicio).
  static void goTo(BuildContext context, int index) => context.findAncestorStateOfType<_HomeShellState>()?._select(index);

  static const tabHome = 0;
  static const tabWod = 1;
  static const tabClasses = 2;
  static const tabCheckIn = 3;
  static const tabMore = 4;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;
  final _visited = <int>{0};

  void _select(int i) => setState(() {
        _index = i;
        _visited.add(i);
      });

  Widget _tab(int i) {
    // Las pestañas se construyen hasta que se visitan por primera vez (menos peticiones al abrir).
    if (!_visited.contains(i)) return const SizedBox.shrink();
    return switch (i) {
      0 => const DashboardScreen(),
      1 => const WodsScreen(),
      2 => const ClassesScreen(),
      3 => const CheckInScreen(),
      _ => const MoreScreen(),
    };
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _index, children: [for (var i = 0; i < 5; i++) _tab(i)]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: _select,
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Inicio'),
          NavigationDestination(icon: Icon(Icons.fitness_center_outlined), selectedIcon: Icon(Icons.fitness_center), label: 'WOD'),
          NavigationDestination(icon: Icon(Icons.event_outlined), selectedIcon: Icon(Icons.event), label: 'Clases'),
          NavigationDestination(icon: Icon(Icons.qr_code_2_outlined), selectedIcon: Icon(Icons.qr_code_2), label: 'Check-in'),
          NavigationDestination(icon: Icon(Icons.menu), selectedIcon: Icon(Icons.menu_open), label: 'Más'),
        ],
      ),
    );
  }
}
