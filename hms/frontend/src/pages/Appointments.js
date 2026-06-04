import React, { useState, useEffect, useCallback } from 'react';
import { getAppointments, createAppointment, updateAppointmentStatus, getDoctors, getPatients } from '../services/api';

const STATUS_COLORS = {
  'Scheduled': 'badge-info', 'Confirmed': 'badge-primary', 'In-Progress': 'badge-warning',
  'Completed': 'badge-success', 'Cancelled': 'badge-danger', 'No-Show': 'badge-gray'
};
const STATUSES = ['Scheduled', 'Confirmed', 'In-Progress', 'Completed', 'Cancelled', 'No-Show'];
const TYPES = ['Consultation', 'Follow-Up', 'Emergency', 'Routine Check-Up', 'Surgery'];

const emptyForm = {
  patient_id: '', doctor_id: '', department_id: '',
  appointment_date: new Date().toISOString().slice(0, 10),
  appointment_time: '09:00', type: 'Consultation', reason: '', notes: ''
};

export default function Appointments() {
  const [appts, setAppts] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
  const [patientSearch, setPatientSearch] = useState('');

  const fetchAppts = useCallback(() => {
    setLoading(true);
    const params = { page, limit: 12 };
    if (filterStatus) params.status = filterStatus;
    if (filterDate) params.date = filterDate;
    getAppointments(params)
      .then(res => { setAppts(res.data.appointments); setTotal(res.data.total); setPages(res.data.pages); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [page, filterStatus, filterDate]);

  useEffect(() => { fetchAppts(); }, [fetchAppts]);

  useEffect(() => {
    getDoctors().then(res => setDoctors(res.data)).catch(console.error);
  }, []);

  const searchPatients = useCallback(() => {
    if (patientSearch.length < 2) return;
    getPatients({ search: patientSearch, limit: 10 })
      .then(res => setPatients(res.data.patients))
      .catch(console.error);
  }, [patientSearch]);

  useEffect(() => { searchPatients(); }, [searchPatients]);

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setError('');
    try {
      await createAppointment(form);
      setShowModal(false); fetchAppts();
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.errors?.[0]?.msg || 'Failed to schedule appointment');
    } finally { setSaving(false); }
  };

  const changeStatus = async (id, status) => {
    try {
      await updateAppointmentStatus(id, status);
      fetchAppts();
    } catch { alert('Failed to update status'); }
  };

  const f = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <div>
      <div className="flex-between mb-6">
        <div className="flex gap-3">
          <input type="date" value={filterDate} onChange={e => { setFilterDate(e.target.value); setPage(1); }} style={{ width: 170 }} />
          <select value={filterStatus} onChange={e => { setFilterStatus(e.target.value); setPage(1); }} style={{ width: 160 }}>
            <option value="">All Statuses</option>
            {STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
          <span className="text-muted" style={{ lineHeight: '40px' }}>{total} records</span>
        </div>
        <button className="btn btn-primary" onClick={() => { setForm(emptyForm); setError(''); setShowModal(true); }}>
          + New Appointment
        </button>
      </div>

      <div className="card">
        <div className="table-wrap">
          {loading ? <div className="loading">Loading appointments...</div> : (
            <table>
              <thead>
                <tr>
                  <th>Code</th><th>Patient</th><th>Doctor</th><th>Department</th>
                  <th>Date & Time</th><th>Type</th><th>Status</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {appts.map(a => (
                  <tr key={a.id}>
                    <td><code style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 4, fontSize: 11 }}>{a.appointment_code}</code></td>
                    <td>
                      <strong>{a.patient_name}</strong>
                      <div className="text-muted" style={{ fontSize: 11 }}>{a.patient_code}</div>
                    </td>
                    <td>{a.doctor_name}</td>
                    <td className="text-muted">{a.department_name || '—'}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{new Date(a.appointment_date).toLocaleDateString()}</div>
                      <div className="text-muted" style={{ fontSize: 12 }}>{a.appointment_time?.slice(0,5)}</div>
                    </td>
                    <td><span className="badge badge-gray">{a.type}</span></td>
                    <td><span className={`badge ${STATUS_COLORS[a.status]}`}>{a.status}</span></td>
                    <td>
                      <select
                        className="btn btn-sm btn-outline"
                        value={a.status}
                        onChange={e => changeStatus(a.id, e.target.value)}
                        style={{ padding: '4px 8px', cursor: 'pointer' }}
                      >
                        {STATUSES.map(s => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
                {appts.length === 0 && (
                  <tr><td colSpan={8}>
                    <div className="empty-state"><div className="icon">📅</div><div>No appointments found</div></div>
                  </td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        {pages > 1 && (
          <div className="pagination" style={{ padding: '12px 16px' }}>
            <button className="btn btn-sm btn-outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>← Prev</button>
            <span>Page {page} of {pages}</span>
            <button className="btn btn-sm btn-outline" disabled={page === pages} onClick={() => setPage(p => p + 1)}>Next →</button>
          </div>
        )}
      </div>

      {/* New Appointment Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal">
            <div className="modal-header">
              <h3>📅 Schedule Appointment</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {error && <div className="error-msg">⚠️ {error}</div>}
                <div className="form-grid">
                  <div className="form-group full">
                    <label>Search Patient *</label>
                    <input
                      placeholder="Type patient name to search..."
                      value={patientSearch}
                      onChange={e => setPatientSearch(e.target.value)}
                    />
                    {patients.length > 0 && patientSearch && (
                      <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, marginTop: 4, maxHeight: 160, overflowY: 'auto', background: 'white' }}>
                        {patients.map(p => (
                          <div key={p.id}
                            onClick={() => { setForm({...form, patient_id: p.id}); setPatientSearch(`${p.full_name} (${p.patient_code})`); setPatients([]); }}
                            style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid #f1f5f9', fontSize: 14 }}
                            onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                            onMouseLeave={e => e.currentTarget.style.background = 'white'}
                          >
                            <strong>{p.full_name}</strong> <span style={{ color: '#94a3b8', fontSize: 12 }}>{p.patient_code}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="form-group full">
                    <label>Doctor *</label>
                    <select value={form.doctor_id} onChange={f('doctor_id')} required>
                      <option value="">Select doctor...</option>
                      {doctors.map(d => (
                        <option key={d.id} value={d.id}>{d.full_name} — {d.specialization} (${d.consultation_fee})</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Date *</label>
                    <input type="date" value={form.appointment_date} onChange={f('appointment_date')} required />
                  </div>
                  <div className="form-group">
                    <label>Time *</label>
                    <input type="time" value={form.appointment_time} onChange={f('appointment_time')} required />
                  </div>
                  <div className="form-group">
                    <label>Type</label>
                    <select value={form.type} onChange={f('type')}>
                      {TYPES.map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="form-group full">
                    <label>Reason / Chief Complaint</label>
                    <textarea value={form.reason} onChange={f('reason')} rows={3} />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving || !form.patient_id}>
                  {saving ? 'Scheduling...' : 'Schedule Appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
