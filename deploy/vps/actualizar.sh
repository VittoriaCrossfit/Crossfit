#!/bin/bash
# Instala la última versión de GitHub. Antes hace un respaldo; los datos no se tocan.
#   bash /opt/vittoria/deploy/vps/actualizar.sh
set -euo pipefail
cd "$(dirname "$0")"

bash ./respaldar.sh
git -C ../.. pull --ff-only
docker compose up -d --build
docker image prune -f >/dev/null
echo "Actualizado."
