# Despliegue gratis: Render + Neon

Para usar el sistema sin depender de una computadora prendida y sin pagar:

| Pieza | Servicio | Plan |
|---|---|---|
| Web + API (un solo servicio, `Dockerfile` de la raíz) | [Render](https://render.com) | Free |
| Base de datos PostgreSQL | [Neon](https://neon.com) | Free |

No pongas tarjeta en ninguno de los dos. Sin tarjeta, al pasarse de un límite el servicio se pausa en vez de cobrar.

## Límites del plan gratis

- El servicio de Render **se duerme tras 15 minutos sin uso**. Quien entre después espera cerca de un minuto mientras despierta.
- Render da 750 horas al mes por cuenta. Alcanzan para un solo servicio prendido todo el mes.
- La base de Neon gratis tiene 0.5 a 1 GB. Las fotos y archivos subidos también se guardan ahí (`Storage__Provider=Database`), porque el disco de Render se borra cada vez que se duerme.
- Render bloquea el envío de correo en el plan gratis. Para recuperar una contraseña, el administrador la cambia desde **Usuarios y roles**.
- Las tareas automáticas (pagos vencidos, membresías, alertas) corren cada vez que el servicio despierta y cada 6 horas mientras está despierto.
- Render pide no usar el plan gratis para producción. Sirve para arrancar o probar; para operar en serio, ver [despliegue.md](despliegue.md).

## 1. Base de datos en Neon

1. Entra a <https://neon.com> y crea tu cuenta (puedes usar GitHub o Google).
2. Crea un proyecto: nombre `vittoria`, la versión de PostgreSQL que proponga, región **AWS US East 2 (Ohio)** (la misma que Render).
3. En el panel del proyecto, botón **Connect**: copia la cadena de conexión. Empieza con `postgresql://` y trae usuario y contraseña. **No la compartas.**

## 2. Sistema en Render

1. Entra a <https://render.com> y crea tu cuenta con **GitHub**.
2. **New → Blueprint**, conecta tu cuenta de GitHub y elige este repositorio. Render lee el archivo `render.yaml`.
3. Te pide `ConnectionStrings__Default`: pega la cadena de Neon. La clave de sesiones (`Jwt__Key`) la genera Render solo.
4. **Deploy Blueprint**. La primera compilación tarda de 10 a 15 minutos.
5. Cuando diga **Live**, tu dirección es `https://<nombre-del-servicio>.onrender.com`.

Cada vez que se sube un cambio a la rama `main`, Render vuelve a compilar y publicar solo.

## 3. Primer uso: crear el administrador

1. En Render abre el servicio → **Logs** y busca la línea `PRIMER USO: ... codigo: ABCD-EFGH`.
2. Abre `https://<tu-servicio>.onrender.com/setup`, escribe ese código, tus datos y tu contraseña.

El código cambia cada vez que el servicio arranca, mientras no exista un administrador: usa siempre el último de los logs.

## 4. App móvil

Compílala con la dirección fija, sin `SERVER_PICKER`:

```bash
flutter build apk --release --split-per-abi --dart-define=API_URL=https://<tu-servicio>.onrender.com
```
