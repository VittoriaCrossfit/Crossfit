#!/bin/bash
# Respaldo de la base de datos (incluye fotos y archivos subidos) en /opt/vittoria/respaldos.
# Guarda los últimos 14. Lo corre el cron todos los días; también se puede correr a mano.
set -euo pipefail
cd "$(dirname "$0")"

DEST=/opt/vittoria/respaldos
mkdir -p "$DEST"
chmod 700 "$DEST"
ARCHIVO="$DEST/vittoria-$(date +%F-%H%M).sql.gz"

docker compose exec -T db pg_dump -U vittoria -d vittoria | gzip > "$ARCHIVO"
ls -1t "$DEST"/vittoria-*.sql.gz | tail -n +15 | xargs -r rm -f
echo "$(date '+%F %T') respaldo listo: $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))"
