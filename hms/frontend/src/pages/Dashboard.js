import React, { useEffect, useState } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { getDashboardStats } from '../services/api';

const COLORS = ['#0f4c81', '#00b4d8', '#22c55e', '#f59e0b', '#ef4444'];

const StatusBadge = ({ status }) => {
  const map = {
    'Scheduled': 'badge-info', 'Confirmed': 'badge-primary', 'In-Progress': 'badge-warning',
    'Completed': 'badge-success', 'Cancelled': 'badge-danger', 'No-Show': 'badge-gray'
  };
  return <span className={`badge ${map[status] || 'badge-gray'}`}>{status}</span>;
};

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDashboardStats()
      .then(res => setStats(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading">⏳ Loading dashboard...</div>;
  if (!stats) return <div className="loading">Failed to load dashboard</div>;

  const { summary, revenue_trend, appointment_trend, department_stats, appointments_by_status, recent_patients } = stats;

  const statusPieData = Object.entries(appointments_by_status || {}).map(([name, value]) => ({ name, value }));

  return (
    <div>
      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card blue">
          <div className="stat-icon">👥</div>
          <div className="stat-info">
            <div className="value">{summary.total_patients}</div>
            <div className="label">Total Patients</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">📅</div>
          <div className="stat-info">
            <div className="value">{summary.today_appointments}</div>
            <div className="label">Today's Appointments</div>
          </div>
        </div>
        <div className="stat-card yellow">
          <div className="stat-icon">⏳</div>
          <div className="stat-info">
            <div className="value">{summary.pending_appointments}</div>
            <div className="label">Pending Appointments</div>
          </div>
        </div>
        <div className="stat-card green">
          <div className="stat-icon">💰</div>
          <div className="stat-info">
            <div className="value">${summary.monthly_revenue?.toFixed(0)}</div>
            <div className="label">Monthly Revenue</div>
          </div>
        </div>
        <div className="stat-card red">
          <div className="stat-icon">🧾</div>
          <div className="stat-info">
            <div className="value">{summary.pending_bills}</div>
            <div className="label">Pending Bills</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">👨‍⚕️</div>
          <div className="stat-info">
            <div className="value">{summary.active_doctors}</div>
            <div className="label">Active Doctors</div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="charts-grid">
        <div className="card">
          <div className="card-header"><h3>📈 Revenue Trend (7 Days)</h3></div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={revenue_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => [`$${v}`, 'Revenue']} />
                <Line type="monotone" dataKey="revenue" stroke="#0f4c81" strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>📅 Appointments (7 Days)</h3></div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={appointment_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#00b4d8" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>🏥 Top Departments</h3></div>
          <div className="card-body">
            {department_stats.length === 0 ? (
              <div className="empty-state"><div>No data yet</div></div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={department_stats} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} width={90} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0f4c81" radius={[0,4,4,0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>📊 Today's Status Breakdown</h3></div>
          <div className="card-body">
            {statusPieData.length === 0 ? (
              <div className="empty-state"><div>No appointments today</div></div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={statusPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                    {statusPieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Legend />
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Recent Patients */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header"><h3>🆕 Recently Registered Patients</h3></div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Code</th><th>Name</th><th>Gender</th><th>Registered</th></tr>
            </thead>
            <tbody>
              {recent_patients.map((p, i) => (
                <tr key={i}>
                  <td><code style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 4, fontSize: 12 }}>{p.patient_code}</code></td>
                  <td><strong>{p.full_name}</strong></td>
                  <td>{p.gender}</td>
                  <td className="text-muted">{new Date(p.registered_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {recent_patients.length === 0 && (
                <tr><td colSpan={4} className="text-center text-muted" style={{ padding: 32 }}>No patients yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
