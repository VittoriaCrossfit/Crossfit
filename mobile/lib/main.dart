import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import 'config.dart';
import 'core/api_client.dart';
import 'core/session_store.dart';
import 'screens/home_shell.dart';
import 'screens/login_screen.dart';
import 'services/push_service.dart';
import 'state/auth_controller.dart';
import 'theme.dart';
import 'widgets/common.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  Intl.defaultLocale = 'es_MX';
  await initializeDateFormatting('es_MX');
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);

  final messengerKey = GlobalKey<ScaffoldMessengerState>();
  final store = SessionStore();
  if (AppConfig.serverPicker) {
    AppConfig.setServerOverride(await store.readServerUrl(compiledUrl: AppConfig.compiledApiUrl));
  }
  final api = ApiClient(store);
  final push = PushService(messengerKey);
  await push.init();
  final auth = AuthController(api, push);

  runApp(
    MultiProvider(
      providers: [
        Provider<ApiClient>.value(value: api),
        Provider<PushService>.value(value: push),
        ChangeNotifierProvider<AuthController>.value(value: auth),
      ],
      child: VittoriaApp(messengerKey: messengerKey),
    ),
  );
  await auth.init();
}

class VittoriaApp extends StatelessWidget {
  const VittoriaApp({super.key, required this.messengerKey});
  final GlobalKey<ScaffoldMessengerState> messengerKey;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: AppConfig.appName,
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      scaffoldMessengerKey: messengerKey,
      locale: const Locale('es', 'MX'),
      supportedLocales: const [Locale('es', 'MX'), Locale('es')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: const _Root(),
    );
  }
}

/// Decide entre login y la app según el estado de la sesión.
class _Root extends StatelessWidget {
  const _Root();

  @override
  Widget build(BuildContext context) {
    final status = context.select<AuthController, AuthStatus>((a) => a.status);
    return switch (status) {
      AuthStatus.loading => const Scaffold(body: Center(child: LogoMark(size: 64))),
      AuthStatus.signedOut => const LoginScreen(),
      AuthStatus.signedIn => const HomeShell(),
    };
  }
}
