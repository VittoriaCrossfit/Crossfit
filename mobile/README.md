# Vittoria CrossFit · App del atleta (Flutter)

App móvil para **atletas** (Android e iOS). El personal del box (administración, coaches y nutrióloga) usa el panel web.

| Pestaña / sección | Qué hace |
|---|---|
| **Inicio** | WOD del día, próxima clase, membresía, asistencia, composición corporal, últimos PRs, Harvard, logros y el flyer/promociones del box |
| **WOD** | WODs de la semana, registro de resultado (For Time, AMRAP, carga, repeticiones) RX/Scaled, leaderboard y aviso de **nuevo PR** |
| **Clases** | Horario de 7 días, reservar, lista de espera, cancelar y "Mis reservas" |
| **Check-in** | Mi QR personal (lo escanea recepción) y escaneo del QR de la entrada (auto check-in) + estadísticas de asistencia |
| **Más** | Mis PRs (registro de levantamientos, tabla de %), Mi evolución, Mi nutrición (evaluaciones, plan, fotos de progreso), Logros y análisis con IA, Membresía (compra en línea), Pagos, Notificaciones y Perfil |

Solo pueden iniciar sesión cuentas con rol **Atleta**; si entra una cuenta del personal, la app la rechaza y revoca la sesión.

---

## 1. Requisitos

- Flutter **3.50 o superior** (Dart 3.14+): <https://docs.flutter.dev/get-started/install>
- Java **17 o superior** y el SDK de Android (Android Studio los instala) y/o Xcode (iOS, solo en Mac)
- El backend corriendo (ver el README principal). Por defecto la API escucha en `http://localhost:5080`.

## 2. Carpetas de Android e iOS

Las carpetas nativas `android/` e `ios/` ya vienen incluidas (con permisos, nombre e ícono de Vittoria). Solo descarga las dependencias:

```bash
cd mobile
flutter pub get
```

Notas para compilar en Windows:

- Clona el proyecto en una carpeta con ruta **corta** (por ejemplo `C:\dev\vittoria`). Con rutas muy largas la compilación falla con "Could not write file".
- El primer `flutter build apk` descarga el NDK de Android. Si ves "sdkmanager did not install NDK", instálalo desde Android Studio → SDK Manager → SDK Tools → NDK (Side by side) **28.2.13676358**.

## 3. Permisos

Ya están configurados: **cámara** (escanear el QR de la entrada y tomar fotos de progreso), **galería** (fotos de progreso y foto de perfil), internet y abrir el navegador y el teléfono.

**Solo para desarrollo con la API en `http://`** (sin HTTPS) en Android: en `android/app/src/debug/AndroidManifest.xml` agrega dentro de `<manifest>`:

```xml
<application android:usesCleartextTraffic="true" />
```

En producción la API debe servirse con HTTPS y no hace falta.

En iOS, solo para desarrollo con la API en la red local por `http://`, agrega en `ios/Runner/Info.plist`:

```xml
<key>NSAppTransportSecurity</key>
<dict>
  <key>NSAllowsLocalNetworking</key>
  <true/>
</dict>
```

## 4. Ejecutar

La URL de la API se pasa al compilar con `--dart-define=API_URL=...`:

| Dónde corre la app | Valor de `API_URL` |
|---|---|
| Emulador de Android | `http://10.0.2.2:5080` (es el valor por defecto) |
| Simulador de iOS | `http://localhost:5080` |
| Teléfono físico en la misma red Wi-Fi | `http://IP-DE-TU-PC:5080` (ej. `http://192.168.1.50:5080`) |
| Producción | `https://api.tu-dominio.com` |

```bash
flutter run --dart-define=API_URL=http://10.0.2.2:5080
```

Con un teléfono físico, el backend debe escuchar en todas las interfaces: `ASPNETCORE_URLS=http://0.0.0.0:5080`.

### Versión de prueba (APK para enseñar el sistema)

Agrega `--dart-define=DEMO_BUILD=true` para una versión de prueba: el login muestra accesos rápidos a las cuentas demo y un renglón **"Servidor: … · Cambiar"** para apuntar la app a otra dirección sin reinstalarla (útil con links temporales, por ejemplo un túnel de Cloudflare hacia la web, que reenvía `/api` a la API).

```bash
flutter build apk --release --split-per-abi --dart-define=API_URL=https://tu-link --dart-define=DEMO_BUILD=true
```

No uses `DEMO_BUILD` en la versión que publiques en las tiendas.

**Cuentas demo** (contraseña `Vittoria2026!`): `carlos@vittoria.test`, `mariana@vittoria.test`, `luis@vittoria.test`, `sofia@vittoria.test`, `diego@vittoria.test`, `valeria@vittoria.test`, `jorge@vittoria.test`, `paola@vittoria.test`. En modo desarrollo la pantalla de inicio de sesión muestra accesos rápidos a algunas de ellas.

## 5. Notificaciones push (opcional)

Sin Firebase la app funciona igual; solo no recibe push (las notificaciones siguen apareciendo dentro de la app).

1. Crea un proyecto en <https://console.firebase.google.com> y agrega las apps Android (`mx.vittoria.vittoria_athlete`) e iOS.
2. Coloca `google-services.json` en `android/app/` y `GoogleService-Info.plist` en `ios/Runner/` (con Xcode, para que quede dentro del target). La forma más sencilla es `dart pub global activate flutterfire_cli` y luego `flutterfire configure`, que también registra el plugin de Gradle.
3. En iOS activa *Push Notifications* y *Background Modes → Remote notifications* en Xcode y sube tu llave APNs a Firebase.
4. En el backend configura `Firebase__CredentialsPath` con la ruta al JSON de una cuenta de servicio de Firebase (Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada). Ver el README principal.

La app registra el token del dispositivo al iniciar sesión y lo da de baja al cerrar sesión.

## 6. Pagos en línea

"Pagar en línea" abre el checkout de **Stripe** o **Mercado Pago** en el navegador del teléfono. Al volver a la app, las pantallas de Membresía y Pagos se recargan solas; la membresía se activa cuando llega el webhook de la pasarela al backend. Si el box no tiene pasarelas configuradas, la app indica que se pague en recepción.

## 7. Pruebas y análisis

```bash
flutter analyze
flutter test
```

## 8. Publicar

```bash
# Android (App Bundle para Google Play)
flutter build appbundle --release --dart-define=API_URL=https://api.tu-dominio.com

# iOS (luego se sube con Xcode / Transporter)
flutter build ipa --release --dart-define=API_URL=https://api.tu-dominio.com
```

Antes de publicar en Android configura la firma (`android/key.properties`); ver <https://docs.flutter.dev/deployment/android>.

## Estructura

```
lib/
  main.dart                 arranque, tema, idioma es-MX y enrutado por sesión
  config.dart               API_URL, datos del box, flyer por defecto
  theme.dart                colores Vittoria (azul marino + amarillo)
  core/                     cliente HTTP (JWT + refresh), sesión segura, formatos, etiquetas
  models/models.dart        modelos de la API
  state/auth_controller.dart
  services/push_service.dart
  widgets/                  componentes, gráficas, flyer/promociones, checkout
  screens/                  pantallas
assets/promos/              flyer de Vittoria (respaldo sin conexión)
test/                       pruebas unitarias
```
