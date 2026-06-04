# MediCore — Hospital Management System

A full-stack hospital management system with a React frontend, Node.js API gateway, and Python FastAPI microservice.

---

## Stack

| Layer | Tech |
|---|---|
| Frontend | React 18, Recharts, Axios |
| API Gateway | Node.js + Express |
| Microservice | Python 3 + FastAPI |
| Database | PostgreSQL |
| Process manager | PM2 |
| Web server | Nginx |

---

## Quick Deploy (Ubuntu 22.04 LTS)

```bash
# 1. Clone or unzip the project onto your server
# 2. Run the deploy script — it handles everything
bash deploy.sh
```

The script will:
- Install Node.js 20, Python 3, PostgreSQL, Nginx, PM2
- Create the database and apply the schema
- Prompt you for a PostgreSQL password and auto-generate a secure JWT secret
- Write `.env` files
- Install all dependencies
- Build the React app
- Start Node + Python with PM2 (auto-restarts on crash, survives reboots)
- Configure Nginx as a reverse proxy

When it finishes, open `http://<your-server-ip>` in a browser.

---

## Manual Setup (Development)

### Prerequisites
- Node.js ≥ 18
- Python 3.10+
- PostgreSQL 14+

### 1. Database
```bash
sudo -u postgres psql -c "CREATE DATABASE hospital_db;"
sudo -u postgres psql -d hospital_db -f schema.sql
```

### 2. Backend — Node.js
```bash
cd backend-node
cp .env.example .env          # fill in your values
npm install
npm run dev                   # runs on port 5000
```

### 3. Backend — Python
```bash
cd backend-python
cp .env.example .env          # fill in your values
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 4. Frontend
```bash
cd frontend
npm install
npm start                     # runs on port 3000, proxies /api to Node on 5000
```

---

## Environment Variables

### `backend-node/.env`

| Variable | Description |
|---|---|
| `NODE_PORT` | Port for the Node server (default: 5000) |
| `DB_*` | PostgreSQL connection details |
| `JWT_SECRET` | Long random string — generate with `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `FRONTEND_URL` | Origin allowed by CORS (e.g. `http://your-server-ip`) |
| `PYTHON_API_URL` | URL of the Python service (default: `http://localhost:8000`) |

### `backend-python/.env`

| Variable | Description |
|---|---|
| `PYTHON_PORT` | Port for the Python server (default: 8000) |
| `DB_*` | PostgreSQL connection details (same DB as Node) |
| `NODE_API_URL` | URL of the Node gateway (for CORS) |
| `FRONTEND_URL` | Frontend origin (for CORS) |

---

## Useful Commands

```bash
pm2 status                    # See all running processes
pm2 logs hms-node             # Node logs
pm2 logs hms-python           # Python logs
pm2 restart all               # Restart everything
sudo systemctl reload nginx   # Reload Nginx config
```

---

## Fixes Applied (from code review)

1. **`.gitignore` added** — `node_modules/`, `.env`, `__pycache__/` are no longer tracked.
2. **Secrets never committed** — `.env` files replaced with `.env.example`. `deploy.sh` auto-generates a 64-byte random JWT secret.
3. **JWT_SECRET fails fast** — No silent hardcoded fallback; both services exit immediately if the secret is missing.
4. **`/register` is now admin-only** — Requires a valid JWT with `role=admin`. Anyone could previously register any role.
5. **Express route ordering fixed** — `/appointments/today` and `/appointments/doctors/list` moved above `/:id` so they are no longer shadowed.
6. **FastAPI route ordering fixed** — `/billing/patient/:id` moved above `/{bill_id}` in `billing.py`; same pattern applied in `records.py`.
7. **Race condition in code generation fixed** — `generatePatientCode` and `generateApptCode` now use PostgreSQL advisory locks inside a transaction.
8. **`PUT /patients/:id` and `PUT /appointments/:id` now validated** — Same `express-validator` rules as their POST counterparts.
9. **Analytics proxy now forwards user headers** — `x-user-id` and `x-user-role` are now sent to Python for all three proxied services.
10. **DB connection pooling** — Python now uses `ThreadedConnectionPool` instead of opening a new connection per request.
11. **CORS locked** — Both services read `FRONTEND_URL` / `NODE_API_URL` from env instead of allowing `*`.
12. **Stray `package-lock.json`** removed from `backend-python/`.
13. **`node_modules/` and `__pycache__/`** excluded via `.gitignore`.
