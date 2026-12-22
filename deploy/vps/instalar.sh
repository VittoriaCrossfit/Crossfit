#!/bin/bash
# Instala Vittoria CrossFit en un VPS con Ubuntu 22.04 o 24.04 recién creado. Se corre como root:
#
#   curl -fsSL https://raw.githubusercontent.com/VittoriaCrossfit/Crossfit/main/deploy/vps/instalar.sh -o instalar.sh
#   bash instalar.sh tudominio.com
#
# Sin dominio (bash instalar.sh) usa <ip>.sslip.io, que también tiene HTTPS.
# Se puede volver a correr: no borra datos ni cambia las contraseñas ya creadas.
set -euo pipefail

REPO="${REPO:-https://github.com/VittoriaCrossfit/Crossfit.git}"
DIR=/opt/vittoria
DOMINIO="${1:-}"

paso() { echo; echo "== $* =="; }

[ "$(id -u)" -eq 0 ] || { echo "Córrelo como root (o con sudo)."; exit 1; }

paso "1/7 Herramientas (Docker, git, firewall)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl openssl ufw cron >/dev/null
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true

paso "2/7 Memoria de respaldo (swap) para compilar en servidores chicos"
if [ -z "$(swapon --show --noheadings)" ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

paso "3/7 Código del sistema"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  git clone --depth 1 "$REPO" "$DIR"
fi
cd "$DIR/deploy/vps"

paso "4/7 Configuración (.env)"
if [ ! -f .env ]; then
  if [ -z "$DOMINIO" ]; then
    IP="$(curl -fsS --max-time 10 https://api.ipify.org || hostname -I | awk '{print $1}')"
    DOMINIO="${IP//./-}.sslip.io"
    echo "Sin dominio: se usará $DOMINIO"
  fi
  umask 077
  cat > .env <<EOF
DOMINIO=$DOMINIO
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_KEY=$(openssl rand -hex 48)
EOF
  echo "Creado $DIR/deploy/vps/.env (contraseñas aleatorias; no lo compartas)."
else
  echo "Ya existe .env: se conserva."
fi
DOMINIO="$(grep '^DOMINIO=' .env | cut -d= -f2-)"

paso "5/7 Firewall (solo SSH, HTTP y HTTPS)"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null

paso "6/7 Respaldo diario de la base (3:00 a.m., guarda 14 días)"
echo "0 3 * * * root bash $DIR/deploy/vps/respaldar.sh >> /var/log/vittoria-respaldo.log 2>&1" > /etc/cron.d/vittoria-respaldo
chmod 644 /etc/cron.d/vittoria-respaldo

paso "7/7 Compilando y arrancando (la primera vez tarda de 10 a 20 minutos)"
docker compose up -d --build

echo
echo "Esperando a que el sistema arranque..."
CODIGO=""
for _ in $(seq 1 60); do
  LOGS="$(docker compose logs app 2>/dev/null || true)"
  CODIGO="$(echo "$LOGS" | grep -o 'codigo: [A-Z2-9]\{4\}-[A-Z2-9]\{4\}' | tail -1 | cut -d' ' -f2 || true)"
  if [ -n "$CODIGO" ] || echo "$LOGS" | grep -q 'Now listening'; then break; fi
  sleep 5
done

echo
echo "============================================================"
echo " Vittoria CrossFit instalado: https://$DOMINIO"
if [ -n "$CODIGO" ]; then
  echo
  echo " PRIMER USO: abre https://$DOMINIO/setup"
  echo " y escribe este código: $CODIGO"
fi
echo
echo " Si el navegador marca error de certificado, espera unos minutos:"
echo " el dominio debe apuntar a la IP de este servidor."
echo "============================================================"
