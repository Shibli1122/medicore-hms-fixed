import React, { useState, useEffect, useCallback } from 'react';
import { getPatients, createPatient, updatePatient, deletePatient } from '../services/api';
import { useAuth } from '../App';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const emptyForm = {
  full_name: '', date_of_birth: '', gender: 'Male', blood_group: 'O+',
  phone: '', email: '', address: '', emergency_contact_name: '',
  emergency_contact_phone: '', allergies: '', chronic_conditions: '',
  insurance_provider: '', insurance_number: ''
};

export default function Patients() {
  const { user } = useAuth();
  const [patients, setPatients] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editPatient, setEditPatient] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fetchPatients = useCallback(() => {
    setLoading(true);
    getPatients({ search, page, limit: 10 })
      .then(res => {
        setPatients(res.data.patients);
        setTotal(res.data.total);
        setPages(res.data.pages);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [search, page]);

  useEffect(() => { fetchPatients(); }, [fetchPatients]);

  const openAdd = () => { setEditPatient(null); setForm(emptyForm); setError(''); setShowModal(true); };
  const openEdit = (p) => {
    setEditPatient(p);
    setForm({ ...emptyForm, ...p, date_of_birth: p.date_of_birth?.slice(0, 10) || '' });
    setError(''); setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setError('');
    try {
      if (editPatient) {
        await updatePatient(editPatient.id, form);
      } else {
        await createPatient(form);
      }
      setShowModal(false); fetchPatients();
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.errors?.[0]?.msg || 'Failed to save patient');
    } finally { setSaving(false); }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete patient "${name}"? This cannot be undone.`)) return;
    try {
      await deletePatient(id);
      fetchPatients();
    } catch (err) {
      alert(err.response?.data?.error || 'Delete failed');
    }
  };

  const f = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <div>
      <div className="flex-between mb-6">
        <div className="search-bar">
          <input
            type="text" placeholder="🔍 Search by name, code, phone..."
            value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ minWidth: 280 }}
          />
          <span className="text-muted">{total} patients</span>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>+ Register Patient</button>
      </div>

      <div className="card">
        <div className="table-wrap">
          {loading ? <div className="loading">Loading patients...</div> : (
            <table>
              <thead>
                <tr>
                  <th>Code</th><th>Name</th><th>Age / Gender</th><th>Blood</th>
                  <th>Phone</th><th>Insurance</th><th>Registered</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {patients.map(p => (
                  <tr key={p.id}>
                    <td><code style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 4, fontSize: 12 }}>{p.patient_code}</code></td>
                    <td>
                      <strong>{p.full_name}</strong>
                      {p.email && <div className="text-muted" style={{ fontSize: 12 }}>{p.email}</div>}
                    </td>
                    <td>{p.age}y / {p.gender}</td>
                    <td><span className="badge badge-info">{p.blood_group}</span></td>
                    <td>{p.phone}</td>
                    <td className="text-muted">{p.insurance_provider || '—'}</td>
                    <td className="text-muted">{new Date(p.registered_at).toLocaleDateString()}</td>
                    <td>
                      <div className="flex gap-2">
                        <button className="btn btn-sm btn-outline" onClick={() => openEdit(p)}>✏️</button>
                        {user.role === 'admin' && (
                          <button className="btn btn-sm btn-danger" onClick={() => handleDelete(p.id, p.full_name)}>🗑️</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {patients.length === 0 && (
                  <tr><td colSpan={8}>
                    <div className="empty-state"><div className="icon">👥</div><div>No patients found</div></div>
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

      {/* Patient Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal" style={{ maxWidth: 760 }}>
            <div className="modal-header">
              <h3>{editPatient ? '✏️ Edit Patient' : '➕ Register New Patient'}</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {error && <div className="error-msg">⚠️ {error}</div>}

                <p style={{ fontWeight: 600, fontSize: 13, color: '#64748b', marginBottom: 12 }}>PERSONAL INFORMATION</p>
                <div className="form-grid">
                  <div className="form-group full">
                    <label>Full Name *</label>
                    <input value={form.full_name} onChange={f('full_name')} required />
                  </div>
                  <div className="form-group">
                    <label>Date of Birth *</label>
                    <input type="date" value={form.date_of_birth} onChange={f('date_of_birth')} required />
                  </div>
                  <div className="form-group">
                    <label>Gender *</label>
                    <select value={form.gender} onChange={f('gender')}>
                      <option>Male</option><option>Female</option><option>Other</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Blood Group</label>
                    <select value={form.blood_group} onChange={f('blood_group')}>
                      {BLOOD_GROUPS.map(b => <option key={b}>{b}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Phone *</label>
                    <input value={form.phone} onChange={f('phone')} required />
                  </div>
                  <div className="form-group">
                    <label>Email</label>
                    <input type="email" value={form.email} onChange={f('email')} />
                  </div>
                  <div className="form-group full">
                    <label>Address</label>
                    <input value={form.address} onChange={f('address')} />
                  </div>
                </div>

                <p style={{ fontWeight: 600, fontSize: 13, color: '#64748b', margin: '20px 0 12px' }}>EMERGENCY CONTACT</p>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Contact Name</label>
                    <input value={form.emergency_contact_name} onChange={f('emergency_contact_name')} />
                  </div>
                  <div className="form-group">
                    <label>Contact Phone</label>
                    <input value={form.emergency_contact_phone} onChange={f('emergency_contact_phone')} />
                  </div>
                </div>

                <p style={{ fontWeight: 600, fontSize: 13, color: '#64748b', margin: '20px 0 12px' }}>MEDICAL INFO</p>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Allergies</label>
                    <textarea value={form.allergies} onChange={f('allergies')} rows={2} />
                  </div>
                  <div className="form-group">
                    <label>Chronic Conditions</label>
                    <textarea value={form.chronic_conditions} onChange={f('chronic_conditions')} rows={2} />
                  </div>
                  <div className="form-group">
                    <label>Insurance Provider</label>
                    <input value={form.insurance_provider} onChange={f('insurance_provider')} />
                  </div>
                  <div className="form-group">
                    <label>Insurance Number</label>
                    <input value={form.insurance_number} onChange={f('insurance_number')} />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : (editPatient ? 'Save Changes' : 'Register Patient')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
