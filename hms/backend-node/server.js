require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { createProxyMiddleware } = require('http-proxy-middleware');

const authRoutes = require('./routes/auth');
const patientRoutes = require('./routes/patients');
const appointmentRoutes = require('./routes/appointments');
const userRoutes = require('./routes/users');
const { authenticateToken } = require('./middleware/auth');

const app = express();
const PORT = process.env.NODE_PORT || 5000;
const PYTHON_API = process.env.PYTHON_API_URL || 'http://localhost:8000';

// FIX: Lock CORS to the configured frontend origin, not wildcard
const allowedOrigin = process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(helmet());
app.use(cors({
  origin: allowedOrigin,
  credentials: true,
}));
app.use(morgan('dev'));
app.use(express.json());

// ── Health Check ────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'OK', service: 'Node.js API Gateway', timestamp: new Date().toISOString() });
});

// ── Public Routes ───────────────────────────────────────────
app.use('/api/auth', authRoutes);

// ── Protected Routes (Node.js handles) ─────────────────────
app.use('/api/patients', authenticateToken, patientRoutes);
app.use('/api/appointments', authenticateToken, appointmentRoutes);
app.use('/api/users', authenticateToken, userRoutes);

// Helper: inject user identity headers for the Python service
const injectUserHeaders = (req, res, next) => {
  req.headers['x-user-id'] = req.user.id;
  req.headers['x-user-role'] = req.user.role;
  next();
};

// ── Proxy to Python (Medical Records, Billing, Analytics) ───
app.use('/api/records', authenticateToken, injectUserHeaders, createProxyMiddleware({
  target: PYTHON_API,
  changeOrigin: true,
  on: {
    error: (err, req, res) => {
      res.status(503).json({ error: 'Medical Records service unavailable' });
    }
  }
}));

app.use('/api/billing', authenticateToken, injectUserHeaders, createProxyMiddleware({
  target: PYTHON_API,
  changeOrigin: true,
  on: {
    error: (err, req, res) => {
      res.status(503).json({ error: 'Billing service unavailable' });
    }
  }
}));

// FIX: Analytics proxy now also forwards user headers (was missing before)
app.use('/api/analytics', authenticateToken, injectUserHeaders, createProxyMiddleware({
  target: PYTHON_API,
  changeOrigin: true,
  on: {
    error: (err, req, res) => {
      res.status(503).json({ error: 'Analytics service unavailable' });
    }
  }
}));

// ── 404 Handler ─────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ── Global Error Handler ────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

app.listen(PORT, () => {
  console.log(`\n🏥 Hospital Node.js API Gateway running on port ${PORT}`);
  console.log(`📡 Proxying analytics/records/billing to Python at ${PYTHON_API}\n`);
});
