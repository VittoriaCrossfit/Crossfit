#!/bin/bash
# Arranque del contenedor único (Dockerfile de la raíz): primero la API, luego la web.
# Si cualquiera de las dos se cae, el contenedor termina para que la plataforma lo reinicie.
set -u

# La API solo escucha dentro del contenedor; la web la expone en /api.
export ASPNETCORE_URLS=http://127.0.0.1:5080
# Render da la dirección pública del servicio: se usa para enlaces de correo y el regreso de los pagos.
if [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
  export App__WebUrl="${App__WebUrl:-$RENDER_EXTERNAL_URL}"
  export App__PublicApiUrl="${App__PublicApiUrl:-$RENDER_EXTERNAL_URL}"
fi

cd /app/api
dotnet Vittoria.Api.dll &
api_pid=$!

# Espera a que la API acepte conexiones (la primera vez crea las tablas) antes de abrir la web.
for _ in $(seq 1 120); do
  if (echo > /dev/tcp/127.0.0.1/5080) 2>/dev/null; then break; fi
  if ! kill -0 "$api_pid" 2>/dev/null; then echo "La API se detuvo al arrancar." >&2; exit 1; fi
  sleep 1
done

cd /app/web
HOSTNAME=0.0.0.0 node server.js &
web_pid=$!

trap 'kill -TERM "$api_pid" "$web_pid" 2>/dev/null; wait' TERM INT
wait -n "$api_pid" "$web_pid"
echo "Un proceso terminó; se apaga el contenedor." >&2
kill -TERM "$api_pid" "$web_pid" 2>/dev/null
wait
exit 1
