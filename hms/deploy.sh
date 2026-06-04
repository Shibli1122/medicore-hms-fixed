#!/usr/bin/env bash
# =============================================================================
# MediCore HMS — Ubuntu Deployment Script
# Tested on Ubuntu 22.04 LTS
# Run as a non-root user with sudo access:  bash deploy.sh
# =============================================================================
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'
info()  { echo -e "${CYAN}[INFO]${NC}  $*"; }
ok()    { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $*"; }
die()   { echo -e "${RED}[FAIL]${NC}  $*"; exit 1; }

# ── 0. Preflight ─────────────────────────────────────────────────────────────
[[ $EUID -eq 0 ]] && die "Do NOT run this script as root. Run as a normal user with sudo access."

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
info "Project root: $PROJECT_DIR"

# ── 1. System packages ────────────────────────────────────────────────────────
info "Updating apt and installing dependencies..."
sudo apt-get update -q
sudo apt-get install -y -q \
    curl wget gnupg2 ca-certificates lsb-release \
    postgresql postgresql-contrib \
    python3 python3-pip python3-venv \
    nginx \
    git build-essential

# ── 2. Node.js 20 LTS ─────────────────────────────────────────────────────────
if ! command -v node &>/dev/null || [[ $(node -v | cut -d. -f1 | tr -d 'v') -lt 18 ]]; then
    info "Installing Node.js 20 LTS..."
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
fi
ok "Node: $(node -v) | npm: $(npm -v)"

# ── 3. PM2 (process manager) ──────────────────────────────────────────────────
if ! command -v pm2 &>/dev/null; then
    info "Installing PM2..."
    sudo npm install -g pm2
fi
ok "PM2: $(pm2 -v)"

# ── 4. PostgreSQL setup ───────────────────────────────────────────────────────
info "Configuring PostgreSQL..."
sudo systemctl enable --now postgresql

# Prompt for DB password
echo ""
echo -e "${YELLOW}─────────────────────────────────────────────────────${NC}"
echo -e "${YELLOW}  Set your PostgreSQL password for user 'postgres':${NC}"
echo -e "${YELLOW}─────────────────────────────────────────────────────${NC}"
read -s -r -p "  DB password: " DB_PASS
echo ""
read -s -r -p "  Confirm password: " DB_PASS2
echo ""
[[ "$DB_PASS" == "$DB_PASS2" ]] || die "Passwords do not match."

sudo -u postgres psql -c "ALTER USER postgres WITH PASSWORD '$DB_PASS';" 2>/dev/null || true
sudo -u postgres psql -c "CREATE DATABASE hospital_db;" 2>/dev/null || warn "Database 'hospital_db' may already exist — skipping."
sudo -u postgres psql -d hospital_db -f "$PROJECT_DIR/schema.sql"
ok "Database schema applied."

# ── 5. Generate JWT secret ────────────────────────────────────────────────────
JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")

# ── 6. Write .env files ───────────────────────────────────────────────────────
info "Writing .env files..."

SERVER_IP=$(hostname -I | awk '{print $1}')

cat > "$PROJECT_DIR/backend-node/.env" <<EOF
NODE_PORT=5000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=hospital_db
DB_USER=postgres
DB_PASSWORD=${DB_PASS}
JWT_SECRET=${JWT_SECRET}
FRONTEND_URL=http://${SERVER_IP}
PYTHON_API_URL=http://localhost:8000
EOF

cat > "$PROJECT_DIR/backend-python/.env" <<EOF
PYTHON_PORT=8000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=hospital_db
DB_USER=postgres
DB_PASSWORD=${DB_PASS}
NODE_API_URL=http://localhost:5000
FRONTEND_URL=http://${SERVER_IP}
EOF

ok ".env files written."

# ── 7. Node backend ───────────────────────────────────────────────────────────
info "Installing Node.js dependencies..."
cd "$PROJECT_DIR/backend-node"
npm install --production
ok "Node dependencies installed."

# ── 8. Python backend ─────────────────────────────────────────────────────────
info "Creating Python virtualenv and installing dependencies..."
cd "$PROJECT_DIR/backend-python"
python3 -m venv venv
source venv/bin/activate
pip install --quiet --upgrade pip
pip install --quiet -r requirements.txt
deactivate
ok "Python dependencies installed."

# ── 9. React frontend build ───────────────────────────────────────────────────
info "Installing frontend dependencies and building..."
cd "$PROJECT_DIR/frontend"

# Override proxy for production build — the built app is served by Nginx
# which proxies /api to Node
cat > .env.production <<EOF
REACT_APP_API_URL=http://${SERVER_IP}/api
EOF

npm install --legacy-peer-deps
npm run build
ok "Frontend built."

# ── 10. PM2 process configuration ────────────────────────────────────────────
info "Configuring PM2 processes..."
cd "$PROJECT_DIR"

cat > ecosystem.config.js <<EOF
module.exports = {
  apps: [
    {
      name: 'hms-node',
      cwd: '${PROJECT_DIR}/backend-node',
      script: 'server.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: { NODE_ENV: 'production' }
    },
    {
      name: 'hms-python',
      cwd: '${PROJECT_DIR}/backend-python',
      script: '${PROJECT_DIR}/backend-python/venv/bin/uvicorn',
      args: 'main:app --host 127.0.0.1 --port 8000 --workers 2',
      interpreter: 'none',
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: { NODE_ENV: 'production' }
    }
  ]
};
EOF

pm2 delete all 2>/dev/null || true
pm2 start ecosystem.config.js
pm2 save
sudo env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$USER" --hp "$HOME" | tail -1 | sudo bash
ok "PM2 processes started and registered for auto-start."

# ── 11. Nginx ─────────────────────────────────────────────────────────────────
info "Configuring Nginx..."

sudo tee /etc/nginx/sites-available/hms > /dev/null <<EOF
server {
    listen 80;
    server_name _;

    # React frontend (built static files)
    root ${PROJECT_DIR}/frontend/build;
    index index.html;

    # API — proxy to Node.js gateway
    location /api/ {
        proxy_pass         http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade \$http_upgrade;
        proxy_set_header   Connection 'upgrade';
        proxy_set_header   Host \$host;
        proxy_set_header   X-Real-IP \$remote_addr;
        proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_cache_bypass \$http_upgrade;
    }

    # SPA fallback — serve index.html for all non-file routes
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;
}
EOF

sudo ln -sf /etc/nginx/sites-available/hms /etc/nginx/sites-enabled/hms
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
ok "Nginx configured and reloaded."

# ── 12. Firewall ──────────────────────────────────────────────────────────────
if command -v ufw &>/dev/null; then
    info "Configuring UFW firewall..."
    sudo ufw allow OpenSSH  2>/dev/null || true
    sudo ufw allow 'Nginx HTTP' 2>/dev/null || true
    sudo ufw --force enable 2>/dev/null || true
    ok "Firewall configured."
fi

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║        MediCore HMS deployed successfully! 🏥         ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "  App URL   : ${CYAN}http://${SERVER_IP}${NC}"
echo -e "  Node API  : ${CYAN}http://${SERVER_IP}/api  (via Nginx)${NC}"
echo -e "  Python API: ${CYAN}http://localhost:8000  (internal only)${NC}"
echo ""
echo -e "  PM2 status: ${YELLOW}pm2 status${NC}"
echo -e "  Node logs : ${YELLOW}pm2 logs hms-node${NC}"
echo -e "  Python logs: ${YELLOW}pm2 logs hms-python${NC}"
echo -e "  Nginx logs: ${YELLOW}sudo tail -f /var/log/nginx/error.log${NC}"
echo ""
echo -e "  ${YELLOW}Default login — admin / password123${NC}"
echo -e "  ${RED}Change all passwords after first login!${NC}"
echo ""
