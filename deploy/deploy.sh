#!/usr/bin/env bash
# Deploy/update STRAVA RUNNING PERFORMANCE PRO on Ubuntu (systemd + Apache2 reverse proxy).
# First time:  sudo bash deploy/deploy.sh setup run.domainanda.com
# Updates:     bash deploy/deploy.sh
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SERVICE=runpro
cd "$APP_DIR"

if [[ "${1:-}" == "setup" ]]; then
  DOMAIN="${2:?usage: deploy.sh setup <domain>}"
  apt-get update
  apt-get install -y postgresql apache2 certbot python3-certbot-apache curl
  if ! command -v node >/dev/null || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs
  fi
  DBPASS="$(openssl rand -hex 16)"
  sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='runpro'" | grep -q 1 || \
    sudo -u postgres psql -c "CREATE ROLE runpro LOGIN PASSWORD '$DBPASS'"
  sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='runpro'" | grep -q 1 || \
    sudo -u postgres createdb -O runpro runpro
  if [[ ! -f .env ]]; then
    cp .env.example .env
    sed -i "s#^APP_URL=.*#APP_URL=https://$DOMAIN#" .env
    sed -i "s#^DATABASE_URL=.*#DATABASE_URL=postgres://runpro:$DBPASS@127.0.0.1:5432/runpro#" .env
    sed -i "s#^SESSION_SECRET=.*#SESSION_SECRET=$(openssl rand -base64 32)#" .env
    sed -i "s#^TOKEN_ENCRYPTION_KEY=.*#TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32)#" .env
    sed -i "s#^CRON_SECRET=.*#CRON_SECRET=$(openssl rand -hex 24)#" .env
    sed -i "s#^STRAVA_WEBHOOK_VERIFY_TOKEN=.*#STRAVA_WEBHOOK_VERIFY_TOKEN=$(openssl rand -hex 12)#" .env
    chmod 600 .env
    echo ">> .env dibuat. Isi STRAVA_CLIENT_ID dan STRAVA_CLIENT_SECRET, lalu jalankan: bash deploy/deploy.sh"
  fi
  RUNUSER="${SUDO_USER:-$(whoami)}"
  sed "s#__APP_DIR__#$APP_DIR#g; s#__USER__#$RUNUSER#g" deploy/runpro.service > /etc/systemd/system/$SERVICE.service
  sed "s#__DOMAIN__#$DOMAIN#g" deploy/apache-runpro.conf > /etc/apache2/sites-available/runpro.conf
  a2enmod proxy proxy_http headers rewrite ssl >/dev/null
  a2ensite runpro >/dev/null && systemctl reload apache2
  certbot --apache -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect || \
    echo "!! certbot gagal — pastikan DNS $DOMAIN mengarah ke server ini, lalu jalankan ulang: certbot --apache -d $DOMAIN"
  CRON_SECRET_VAL="$(grep ^CRON_SECRET= .env | cut -d= -f2-)"
  echo "*/30 * * * * root curl -fsS -H 'Authorization: Bearer $CRON_SECRET_VAL' http://127.0.0.1:3000/api/cron/sync >/dev/null 2>&1" > /etc/cron.d/runpro
  chmod 600 /etc/cron.d/runpro
  chown -R "$RUNUSER" "$APP_DIR"
  systemctl daemon-reload && systemctl enable $SERVICE
  echo ">> Setup selesai. Lengkapi .env lalu jalankan: bash deploy/deploy.sh"
  exit 0
fi

grep -q '^STRAVA_CLIENT_ID=.\+' .env || { echo "!! STRAVA_CLIENT_ID kosong di .env"; exit 1; }
git pull --ff-only 2>/dev/null || true
npm ci
NEXT_TELEMETRY_DISABLED=1 npm run build
node --env-file=.env scripts/migrate.mjs
sudo systemctl restart $SERVICE
sleep 3
curl -fsS http://127.0.0.1:3000/api/health && echo " <- health OK"
echo ">> Deploy selesai: $(grep ^APP_URL= .env | cut -d= -f2-)"
