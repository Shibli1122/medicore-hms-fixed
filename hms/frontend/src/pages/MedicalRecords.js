import React, { useState, useEffect, useCallback } from 'react';
import { getPatients, getDoctors, getPatientRecords, createRecord, createPrescription } from '../services/api';

const emptyRecord = {
  patient_id: '', doctor_id: '', visit_date: new Date().toISOString().slice(0, 10),
  chief_complaint: '', diagnosis: '', diagnosis_code: '',
  treatment_plan: '', notes: '', follow_up_date: '',
  vital_signs: { bp: '', pulse: '', temperature: '', weight: '', height: '', spo2: '' }
};

const emptyRx = {
  record_id: '', patient_id: '', doctor_id: '', valid_until: '', notes: '',
  items: [{ medicine_name: '', dosage: '', frequency: '', duration: '', instructions: '' }]
};

export default function MedicalRecords() {
  const [tab, setTab] = useState('records');
  const [patientSearch, setPatientSearch] = useState('');
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [records, setRecords] = useState([]);
  const [loadingRec, setLoadingRec] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showRxModal, setShowRxModal] = useState(false);
  const [form, setForm] = useState(emptyRecord);
  const [rxForm, setRxForm] = useState(emptyRx);
  const [doctors, setDoctors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getDoctors().then(res => setDoctors(res.data)).catch(console.error);
  }, []);

  const searchPatients = useCallback(() => {
    if (patientSearch.length < 2) return;
    getPatients({ search: patientSearch, limit: 8 })
      .then(res => setPatients(res.data.patients)).catch(console.error);
  }, [patientSearch]);

  useEffect(() => { searchPatients(); }, [searchPatients]);

  const selectPatient = (p) => {
    setSelectedPatient(p);
    setPatients([]);
    setPatientSearch(`${p.full_name} (${p.patient_code})`);
    setLoadingRec(true);
    getPatientRecords(p.id).then(res => setRecords(res.data)).catch(console.error).finally(() => setLoadingRec(false));
  };

  const vs = (key) => (e) => setForm({ ...form, vital_signs: { ...form.vital_signs, [key]: e.target.value } });

  const handleRecordSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setError('');
    try {
      const data = { ...form };
      if (Object.values(data.vital_signs).every(v => !v)) data.vital_signs = null;
      await createRecord(data);
      setShowRecordModal(false);
      if (selectedPatient) {
        getPatientRecords(selectedPatient.id).then(res => setRecords(res.data));
      }
    } catch (err) {
      setError(err.response?.data?.detail || err.response?.data?.error || 'Failed to save record');
    } finally { setSaving(false); }
  };

  const handleRxSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setError('');
    try {
      await createPrescription(rxForm);
      setShowRxModal(false);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save prescription');
    } finally { setSaving(false); }
  };

  const addRxItem = () => setRxForm({ ...rxForm, items: [...rxForm.items, { medicine_name: '', dosage: '', frequency: '', duration: '', instructions: '' }] });
  const removeRxItem = (i) => setRxForm({ ...rxForm, items: rxForm.items.filter((_, idx) => idx !== i) });
  const updateRxItem = (i, key, val) => {
    const items = [...rxForm.items];
    items[i] = { ...items[i], [key]: val };
    setRxForm({ ...rxForm, items });
  };

  const openNewRecord = () => {
    setForm({ ...emptyRecord, patient_id: selectedPatient?.id || '', doctor_id: doctors[0]?.id || '' });
    setError(''); setShowRecordModal(true);
  };

  const openNewRx = (record) => {
    setRxForm({ ...emptyRx, record_id: record.id, patient_id: record.patient_id, doctor_id: record.doctor_id });
    setError(''); setShowRxModal(true);
  };

  return (
    <div>
      <div className="tabs">
        <button className={`tab ${tab === 'records' ? 'active' : ''}`} onClick={() => setTab('records')}>📋 Medical Records</button>
        <button className={`tab ${tab === 'prescriptions' ? 'active' : ''}`} onClick={() => setTab('prescriptions')}>💊 Prescriptions</button>
      </div>

      {/* Patient Search */}
      <div className="card mb-4">
        <div className="card-body" style={{ paddingBottom: 16 }}>
          <div className="flex gap-3" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1, position: 'relative' }}>
              <input
                placeholder="🔍 Search patient by name, code, or phone..."
                value={patientSearch}
                onChange={e => { setPatientSearch(e.target.value); if (!e.target.value) setSelectedPatient(null); }}
                style={{ width: '100%' }}
              />
              {patients.length > 0 && (
                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, border: '1px solid #e2e8f0', borderRadius: 8, background: 'white', boxShadow: '0 4px 16px rgba(0,0,0,0.1)' }}>
                  {patients.map(p => (
                    <div key={p.id} onClick={() => selectPatient(p)}
                      style={{ padding: '10px 16px', cursor: 'pointer', borderBottom: '1px solid #f1f5f9', fontSize: 14 }}
                      onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                      onMouseLeave={e => e.currentTarget.style.background = 'white'}
                    >
                      <strong>{p.full_name}</strong> <span style={{ color: '#94a3b8', fontSize: 12 }}>{p.patient_code}</span>
                      <span style={{ marginLeft: 8, fontSize: 12, color: '#64748b' }}>{p.gender}, {p.age}y</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {selectedPatient && (
              <button className="btn btn-primary" onClick={openNewRecord}>+ Add Record</button>
            )}
          </div>

          {selectedPatient && (
            <div style={{ marginTop: 16, padding: 16, background: '#f0f4f8', borderRadius: 8, display: 'flex', gap: 24, fontSize: 14 }}>
              <div><strong>Patient:</strong> {selectedPatient.full_name}</div>
              <div><strong>Code:</strong> {selectedPatient.patient_code}</div>
              <div><strong>Blood:</strong> {selectedPatient.blood_group}</div>
              <div><strong>DOB:</strong> {selectedPatient.date_of_birth?.slice(0,10)}</div>
            </div>
          )}
        </div>
      </div>

      {/* Records List */}
      {selectedPatient && (
        <div className="card">
          <div className="card-header">
            <h3>📋 Medical Records — {selectedPatient.full_name}</h3>
            <span className="text-muted">{records.length} records</span>
          </div>
          <div className="table-wrap">
            {loadingRec ? <div className="loading">Loading...</div> : (
              <table>
                <thead>
                  <tr><th>Date</th><th>Doctor</th><th>Chief Complaint</th><th>Diagnosis</th><th>Follow-Up</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {records.map(r => (
                    <tr key={r.id}>
                      <td>{new Date(r.visit_date).toLocaleDateString()}</td>
                      <td>{r.doctor_name}</td>
                      <td style={{ maxWidth: 200 }}>{r.chief_complaint}</td>
                      <td>
                        <strong>{r.diagnosis}</strong>
                        {r.diagnosis_code && <span className="badge badge-gray" style={{ marginLeft: 6, fontSize: 10 }}>{r.diagnosis_code}</span>}
                      </td>
                      <td className="text-muted">{r.follow_up_date ? new Date(r.follow_up_date).toLocaleDateString() : '—'}</td>
                      <td>
                        <button className="btn btn-sm btn-accent" onClick={() => openNewRx(r)}>💊 Prescribe</button>
                      </td>
                    </tr>
                  ))}
                  {records.length === 0 && (
                    <tr><td colSpan={6}><div className="empty-state"><div className="icon">📋</div><div>No records found</div></div></td></tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {!selectedPatient && (
        <div className="card"><div className="card-body"><div className="empty-state"><div className="icon">🔍</div><div>Search for a patient to view their records</div></div></div></div>
      )}

      {/* Record Modal */}
      {showRecordModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowRecordModal(false)}>
          <div className="modal" style={{ maxWidth: 760 }}>
            <div className="modal-header">
              <h3>📋 New Medical Record</h3>
              <button className="modal-close" onClick={() => setShowRecordModal(false)}>×</button>
            </div>
            <form onSubmit={handleRecordSubmit}>
              <div className="modal-body">
                {error && <div className="error-msg">⚠️ {error}</div>}
                <div className="form-grid">
                  <div className="form-group">
                    <label>Doctor *</label>
                    <select value={form.doctor_id} onChange={e => setForm({...form, doctor_id: e.target.value})} required>
                      <option value="">Select doctor...</option>
                      {doctors.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Visit Date *</label>
                    <input type="date" value={form.visit_date} onChange={e => setForm({...form, visit_date: e.target.value})} required />
                  </div>
                  <div className="form-group full">
                    <label>Chief Complaint *</label>
                    <textarea value={form.chief_complaint} onChange={e => setForm({...form, chief_complaint: e.target.value})} required rows={2} />
                  </div>
                  <div className="form-group">
                    <label>Diagnosis *</label>
                    <textarea value={form.diagnosis} onChange={e => setForm({...form, diagnosis: e.target.value})} required rows={2} />
                  </div>
                  <div className="form-group">
                    <label>ICD Code</label>
                    <input value={form.diagnosis_code} onChange={e => setForm({...form, diagnosis_code: e.target.value})} placeholder="e.g. J06.9" />
                  </div>
                  <div className="form-group full">
                    <label>Treatment Plan</label>
                    <textarea value={form.treatment_plan} onChange={e => setForm({...form, treatment_plan: e.target.value})} rows={2} />
                  </div>
                </div>

                <p style={{ fontWeight: 600, fontSize: 13, color: '#64748b', margin: '16px 0 12px' }}>VITAL SIGNS</p>
                <div className="form-grid">
                  {[['bp', 'Blood Pressure'], ['pulse', 'Pulse (bpm)'], ['temperature', 'Temp (°C)'], ['weight', 'Weight (kg)'], ['height', 'Height (cm)'], ['spo2', 'SpO2 (%)']].map(([key, label]) => (
                    <div className="form-group" key={key}>
                      <label>{label}</label>
                      <input value={form.vital_signs[key]} onChange={vs(key)} placeholder={key === 'bp' ? '120/80' : ''} />
                    </div>
                  ))}
                </div>

                <div className="form-grid" style={{ marginTop: 12 }}>
                  <div className="form-group">
                    <label>Follow-Up Date</label>
                    <input type="date" value={form.follow_up_date} onChange={e => setForm({...form, follow_up_date: e.target.value})} />
                  </div>
                  <div className="form-group full">
                    <label>Notes</label>
                    <textarea value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} rows={2} />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowRecordModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Record'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Prescription Modal */}
      {showRxModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowRxModal(false)}>
          <div className="modal" style={{ maxWidth: 760 }}>
            <div className="modal-header">
              <h3>💊 New Prescription</h3>
              <button className="modal-close" onClick={() => setShowRxModal(false)}>×</button>
            </div>
            <form onSubmit={handleRxSubmit}>
              <div className="modal-body">
                {error && <div className="error-msg">⚠️ {error}</div>}
                <div className="form-grid mb-4">
                  <div className="form-group">
                    <label>Valid Until</label>
                    <input type="date" value={rxForm.valid_until} onChange={e => setRxForm({...rxForm, valid_until: e.target.value})} />
                  </div>
                  <div className="form-group">
                    <label>Notes</label>
                    <input value={rxForm.notes} onChange={e => setRxForm({...rxForm, notes: e.target.value})} />
                  </div>
                </div>

                <div className="flex-between mb-4">
                  <p style={{ fontWeight: 600, fontSize: 14 }}>Medications</p>
                  <button type="button" className="btn btn-sm btn-outline" onClick={addRxItem}>+ Add Medicine</button>
                </div>

                {rxForm.items.map((item, i) => (
                  <div key={i} style={{ background: '#f8fafc', borderRadius: 8, padding: 16, marginBottom: 12, border: '1px solid #e2e8f0' }}>
                    <div className="flex-between mb-4" style={{ marginBottom: 12 }}>
                      <span style={{ fontWeight: 600, fontSize: 13 }}>Medicine #{i + 1}</span>
                      {rxForm.items.length > 1 && (
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => removeRxItem(i)}>Remove</button>
                      )}
                    </div>
                    <div className="form-grid">
                      <div className="form-group">
                        <label>Medicine Name *</label>
                        <input value={item.medicine_name} onChange={e => updateRxItem(i, 'medicine_name', e.target.value)} required />
                      </div>
                      <div className="form-group">
                        <label>Dosage *</label>
                        <input value={item.dosage} onChange={e => updateRxItem(i, 'dosage', e.target.value)} placeholder="e.g. 500mg" required />
                      </div>
                      <div className="form-group">
                        <label>Frequency *</label>
                        <input value={item.frequency} onChange={e => updateRxItem(i, 'frequency', e.target.value)} placeholder="e.g. Twice daily" required />
                      </div>
                      <div className="form-group">
                        <label>Duration *</label>
                        <input value={item.duration} onChange={e => updateRxItem(i, 'duration', e.target.value)} placeholder="e.g. 7 days" required />
                      </div>
                      <div className="form-group full">
                        <label>Instructions</label>
                        <input value={item.instructions} onChange={e => updateRxItem(i, 'instructions', e.target.value)} placeholder="e.g. Take after meals" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowRxModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-accent" disabled={saving}>{saving ? 'Saving...' : '💊 Save Prescription'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
