# Guía de uso por rol

El panel web (`app.<tu-dominio>`) es para todos los roles. Cada quien ve solo el menú de su rol. Los atletas también tienen la app móvil, con las mismas funciones del atleta y además el escáner de QR.

## Para todos

- **Entrar**: correo y contraseña. "¿Olvidaste tu contraseña?" manda un enlace al correo que vence en poco tiempo y sirve una sola vez.
- **Perfil y contraseña**: menú de tu nombre (arriba a la derecha) → Mi perfil. Al cambiar la contraseña se cierran tus sesiones en los demás dispositivos.
- **Notificaciones**: campana arriba a la derecha. Avisan de PRs, lugar liberado en clase, clases canceladas, pagos recibidos, alertas, etc.

---

## Administrador

Menú: General · Atletas · Entrenamiento · Salud · Negocio · Sistema.

### Puesta en marcha (una vez)

1. **Configuración → Sucursales**: datos del box y **QR de entrada**. Imprímelo y pégalo en recepción; los atletas lo escanean con la app para registrar su asistencia. Generar un QR nuevo invalida el anterior (útil si circula una foto del QR).
2. **Configuración → Horarios**: clases de la semana (día, hora, cupo, coach). El sistema crea las clases concretas de los próximos 14 días automáticamente.
3. **Membresías → Planes**: precios y beneficios de los planes mensual, trimestral y anual.
4. **Usuarios y roles → Nuevo usuario**: cuentas de coaches y nutrióloga. El sistema genera una contraseña temporal; se muestra una sola vez y se puede mandar por correo.
5. **Configuración → Promociones**: imágenes que rotan en el inicio de la web y la app. Sin promociones activas se muestra el flyer de Vittoria.

### Día a día

| Tarea | Dónde |
|---|---|
| Inscribir a un atleta (crea su cuenta y su ficha) | Atletas → Nuevo atleta |
| Vender o renovar una membresía | Membresías → Membresías. Si la membresía sigue vigente, la renovación empieza al terminar la actual |
| Registrar un pago en efectivo, transferencia o tarjeta | Pagos → marcar como pagado. La membresía se activa sola |
| Cobrar en línea | Pagos → generar enlace (Stripe o Mercado Pago) → **Enviar por WhatsApp** |
| Ver pagos pendientes y vencidos | Pagos (filtros por estado); también en el Dashboard |
| Check-in en recepción | Kiosco check-in (cámara de la computadora o tableta) o Asistencia → manual |
| Cambiar roles, desactivar cuentas o restablecer contraseñas | Usuarios y roles |
| Revisar quién hizo qué | Configuración → Bitácora |

Las alertas de **membresía por vencer** y **pago vencido** llegan a "Alertas IA" y a la campana.

---

## Coach

Menú: General · Atletas · Entrenamiento.

| Tarea | Dónde |
|---|---|
| Programar el WOD (tipo, puntaje, time cap, nivel, ejercicio ligado para PRs) | WODs. Solo los WODs **publicados** los ven los atletas |
| Pedir una propuesta de WOD a la IA (nivel, objetivo, duración, equipo) | Generador de WOD (IA) → editar → guardar como WOD |
| Ver el leaderboard RX / Scaled o capturar el resultado de un atleta | WODs → abrir el WOD |
| Registrar Harvard o repeticiones máximas | Pruebas físicas |
| Ver la tabla de PRs y porcentajes | PRs |
| Ficha completa de un atleta | Atletas → nombre: Resumen, Datos y salud, Resultados, PRs, Pruebas físicas, Nutrición, Asistencia, QR y Análisis IA |
| Lista de clases, reservas y lista de espera | Clases |
| Pasar lista | Kiosco check-in o Asistencia |

Revisa **Alertas IA** cada semana: inasistencias, baja frecuencia, pérdida de masa muscular y progresos de fuerza. Marca cada alerta como resuelta cuando la atiendas.

---

## Nutrióloga

Menú: General · Atletas · Nutrición (Evaluaciones y dietas).

| Tarea | Dónde |
|---|---|
| Nueva evaluación (peso, % grasa, músculo, visceral, agua, hueso, metabolismo basal, medidas). El IMC se calcula solo | Evaluaciones y dietas → atleta → **Evaluaciones** |
| Comparar dos evaluaciones | … → **Comparar** |
| Fotos de progreso (frente, perfiles y espalda) y comparación antes/después | … → **Fotos**. El atleta también las sube desde la web o la app |
| Asignar el plan de alimentación (PDF o imagen) | … → **Plan de alimentación** |
| Observaciones de seguimiento | … → **Observaciones** |
| Análisis de nutrición con IA | Atletas → nombre → Análisis IA |

El **Dashboard** marca a los atletas que llevan más de 30 días sin evaluación (`App:BodyEvaluationEveryDays`). Las alertas de aumento de grasa, cambio fuerte de peso y pérdida de músculo te llegan a ti.

---

## Atleta

En la web (menú: Mi box · Mi progreso · Mi cuenta) y en la app móvil (pestañas: Inicio · WOD · Clases · Check-in · Más).

| Quiero… | Web | App |
|---|---|---|
| Ver el WOD de hoy | WOD del día | WOD |
| Registrar mi resultado (RX o Scaled) | WOD del día → abrir | WOD → abrir → Registrar mi resultado |
| Reservar o cancelar una clase | Reservar clase | Clases. Si está llena, quedas en lista de espera y te avisan cuando haya lugar |
| Registrar mi asistencia | Mi QR y asistencia (muestra tu QR en recepción) | Check-in → escanear el QR de la entrada, o mostrar tu QR |
| Registrar un levantamiento y ver si es PR | Mis PRs | Más → Mis PRs |
| Ver mi evolución (peso, grasa, músculo, Harvard) | Evolución física · Pruebas físicas | Más → Mi evolución / Mi nutrición |
| Subir fotos de progreso | Evolución física → Fotos → Subir fotos | Más → Mi nutrición → botón de cámara |
| Ver mis logros y el análisis de IA | Logros e insights | Más → Logros y análisis |
| Pagar o renovar en línea | Membresía · Mis pagos | Más → Membresía / Pagos |
| Actualizar teléfono, contacto de emergencia o datos médicos | Mi perfil | Más → Mi perfil |

Cuando un resultado o levantamiento supera tu récord, el sistema lo marca como **PR nuevo**, te muestra cuánto mejoraste y te manda una notificación.
