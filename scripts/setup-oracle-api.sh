#!/usr/bin/env bash
set -euo pipefail

# Setup script for Mauze Tahfeez Oracle API Server (Ubuntu/Debian on OCI)
# Usage on Oracle VPS: bash setup-oracle-api.sh

APP_DIR="${APP_DIR:-$HOME/mauze-api}"
DOMAIN="${ORACLE_DOMAIN:-137-23-60-182.sslip.io}"
API_PORT="${ORACLE_API_PORT:-4000}"

echo "=== 1. Opening UFW / iptables ports 80 & 443 ==="
if command -v ufw >/dev/null 2>&1; then
  sudo ufw allow 80/tcp || true
  sudo ufw allow 443/tcp || true
fi
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT || true
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT || true
if command -v netfilter-persistent >/dev/null 2>&1; then
  sudo netfilter-persistent save || true
fi

echo "=== 2. Installing Node.js 20+, PM2, Nginx, Certbot ==="
sudo apt-get update -y
sudo apt-get install -y nginx certbot python3-certbot-nginx curl
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
if ! command -v pm2 >/dev/null 2>&1; then
  sudo npm install -g pm2
fi

echo "=== 3. Installing dependencies & Prisma Client ==="
mkdir -p "$APP_DIR"
cd "$APP_DIR"
npm install --omit=dev
npx prisma generate

echo "=== 4. Configuring Nginx Reverse Proxy ($DOMAIN -> 127.0.0.1:$API_PORT) ==="
sudo tee /etc/nginx/sites-available/mauze-api >/dev/null <<EOF
server {
    listen 80;
    server_name $DOMAIN;

    client_max_body_size 30M;

    location / {
        proxy_pass http://127.0.0.1:$API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/mauze-api /etc/nginx/sites-enabled/mauze-api
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx

echo "=== 5. Issuing Free Let's Encrypt HTTPS Certificate ==="
sudo certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect

echo "=== 6. Starting Oracle API Server & WhatsApp Bot 24/7 with PM2 ==="
pm2 delete mauze-oracle-api >/dev/null 2>&1 || true
pm2 delete mauze-whatsapp-bot >/dev/null 2>&1 || true
if [ -f ecosystem.config.cjs ]; then
  pm2 start ecosystem.config.cjs
else
  pm2 start server/oracle-api-server.js --name mauze-oracle-api
  pm2 start scripts/mauze-whatsapp-bot.js --name mauze-whatsapp-bot --node-args="--max-old-space-size=1024"
fi
pm2 save
pm2 startup || true

echo "=== DONE! Test: curl https://$DOMAIN/health ==="
