import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../services/api';
import { useAuth } from '../App';

export default function Login() {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login: doLogin } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const res = await login(form);
      doLogin(res.data.token, res.data.user);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
    } finally { setLoading(false); }
  };

  return (
    <div className="login-page">
      <div className="login-left">
        <div>
          <div className="login-brand">Medi<span>Core</span></div>
          <p className="login-tagline">
            Comprehensive Hospital Management System for modern healthcare facilities.
          </p>
          <div style={{ marginTop: 40, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { icon: '👥', text: 'Patient registration & management' },
              { icon: '📅', text: 'Appointment scheduling' },
              { icon: '📋', text: 'Electronic medical records' },
              { icon: '💳', text: 'Billing & payment processing' },
              { icon: '📊', text: 'Real-time analytics dashboard' },
            ].map((f, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'rgba(255,255,255,0.7)', fontSize: 14 }}>
                <span style={{ fontSize: 20 }}>{f.icon}</span> {f.text}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="login-right">
        <h2>Welcome back</h2>
        <p className="subtitle">Sign in to your account to continue</p>

        <form className="login-form" onSubmit={handleSubmit}>
          {error && <div className="error-msg">⚠️ {error}</div>}

          <div className="form-group">
            <label>Username</label>
            <input
              type="text" placeholder="Enter username" autoComplete="username"
              value={form.username}
              onChange={e => setForm({...form, username: e.target.value})}
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password" placeholder="Enter password" autoComplete="current-password"
              value={form.password}
              onChange={e => setForm({...form, password: e.target.value})}
              required
            />
          </div>

          <button className="btn btn-primary" type="submit" disabled={loading}
            style={{ width: '100%', justifyContent: 'center', marginTop: 8, padding: '12px' }}>
            {loading ? 'Signing in...' : '→ Sign In'}
          </button>
        </form>

        <div style={{ marginTop: 32, padding: 16, background: '#f8fafc', borderRadius: 8, width: '100%' }}>
          <p style={{ fontSize: 12, fontWeight: 600, color: '#64748b', marginBottom: 8 }}>DEMO CREDENTIALS</p>
          {[
            { role: 'Admin', user: 'admin' },
            { role: 'Doctor', user: 'dr.smith' },
            { role: 'Receptionist', user: 'receptionist1' }
          ].map(c => (
            <div key={c.user} style={{ fontSize: 12, color: '#475569', display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span><strong>{c.role}:</strong> {c.user}</span>
              <span style={{ color: '#94a3b8' }}>password123</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
