import React, { useState, useEffect, useCallback } from 'react';
import { getBills, createBill, processPayment, getPatients } from '../services/api';

const PAYMENT_STATUSES = ['Pending', 'Partial', 'Paid', 'Overdue', 'Waived'];
const ITEM_TYPES = ['Consultation', 'Lab Test', 'Medication', 'Procedure', 'Room Charge', 'Other'];
const STATUS_BADGE = { 'Paid': 'badge-success', 'Pending': 'badge-warning', 'Partial': 'badge-info', 'Overdue': 'badge-danger', 'Waived': 'badge-gray' };

const emptyBill = {
  patient_id: '', appointment_id: '', due_date: '',
  discount_percent: 0, tax_percent: 0, insurance_claim: 0,
  payment_method: 'Cash', notes: '',
  items: [{ item_description: '', item_type: 'Consultation', quantity: 1, unit_price: 0 }]
};

export default function Billing() {
  const [bills, setBills] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [showBillModal, setShowBillModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [selectedBill, setSelectedBill] = useState(null);
  const [form, setForm] = useState(emptyBill);
  const [payForm, setPayForm] = useState({ paid_amount: '', payment_method: 'Cash', notes: '' });
  const [patients, setPatients] = useState([]);
  const [patientSearch, setPatientSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fetchBills = useCallback(() => {
    setLoading(true);
    getBills({ page, limit: 12, ...(filterStatus && { status: filterStatus }) })
      .then(res => { setBills(res.data.bills); setTotal(res.data.total); setPages(res.data.pages); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [page, filterStatus]);

  useEffect(() => { fetchBills(); }, [fetchBills]);

  const searchPatients = useCallback(() => {
    if (patientSearch.length < 2) return;
    getPatients({ search: patientSearch, limit: 8 }).then(res => setPatients(res.data.patients));
  }, [patientSearch]);
  useEffect(() => { searchPatients(); }, [searchPatients]);

  const calcSubtotal = () => form.items.reduce((sum, i) => sum + (parseFloat(i.unit_price) || 0) * (parseInt(i.quantity) || 1), 0);
  const calcTotal = () => {
    const sub = calcSubtotal();
    const disc = sub * (parseFloat(form.discount_percent) / 100 || 0);
    const tax = (sub - disc) * (parseFloat(form.tax_percent) / 100 || 0);
    return sub - disc + tax - (parseFloat(form.insurance_claim) || 0);
  };

  const handleBillSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setError('');
    try {
      await createBill(form);
      setShowBillModal(false); fetchBills();
    } catch (err) {
      setError(err.response?.data?.detail || err.response?.data?.error || 'Failed to create bill');
    } finally { setSaving(false); }
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault(); setSaving(true); setError('');
    try {
      await processPayment(selectedBill.id, payForm);
      setShowPayModal(false); fetchBills();
    } catch (err) {
      setError(err.response?.data?.detail || 'Payment failed');
    } finally { setSaving(false); }
  };

  const openPayModal = (bill) => {
    setSelectedBill(bill);
    const remaining = parseFloat(bill.total_amount) - parseFloat(bill.paid_amount);
    setPayForm({ paid_amount: remaining.toFixed(2), payment_method: 'Cash', notes: '' });
    setError(''); setShowPayModal(true);
  };

  const updateItem = (i, key, val) => {
    const items = [...form.items];
    items[i] = { ...items[i], [key]: val };
    setForm({ ...form, items });
  };

  return (
    <div>
      <div className="flex-between mb-6">
        <div className="flex gap-3">
          <select value={filterStatus} onChange={e => { setFilterStatus(e.target.value); setPage(1); }} style={{ width: 160 }}>
            <option value="">All Statuses</option>
            {PAYMENT_STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
          <span className="text-muted" style={{ lineHeight: '40px' }}>{total} bills</span>
        </div>
        <button className="btn btn-primary" onClick={() => { setForm(emptyBill); setPatientSearch(''); setError(''); setShowBillModal(true); }}>
          + Create Bill
        </button>
      </div>

      <div className="card">
        <div className="table-wrap">
          {loading ? <div className="loading">Loading bills...</div> : (
            <table>
              <thead>
                <tr><th>Bill #</th><th>Patient</th><th>Date</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {bills.map(b => {
                  const balance = parseFloat(b.total_amount) - parseFloat(b.paid_amount);
                  return (
                    <tr key={b.id}>
                      <td><code style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 4, fontSize: 11 }}>{b.bill_number}</code></td>
                      <td>
                        <strong>{b.patient_name}</strong>
                        <div className="text-muted" style={{ fontSize: 11 }}>{b.patient_code}</div>
                      </td>
                      <td>{new Date(b.bill_date).toLocaleDateString()}</td>
                      <td><strong>${parseFloat(b.total_amount).toFixed(2)}</strong></td>
                      <td style={{ color: '#22c55e' }}>${parseFloat(b.paid_amount).toFixed(2)}</td>
                      <td style={{ color: balance > 0 ? '#ef4444' : '#22c55e' }}>${balance.toFixed(2)}</td>
                      <td><span className={`badge ${STATUS_BADGE[b.payment_status] || 'badge-gray'}`}>{b.payment_status}</span></td>
                      <td>
                        {b.payment_status !== 'Paid' && b.payment_status !== 'Waived' && (
                          <button className="btn btn-sm btn-success" onClick={() => openPayModal(b)}>💳 Pay</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {bills.length === 0 && (
                  <tr><td colSpan={8}><div className="empty-state"><div className="icon">💳</div><div>No bills found</div></div></td></tr>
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

      {/* Create Bill Modal */}
      {showBillModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowBillModal(false)}>
          <div className="modal" style={{ maxWidth: 800 }}>
            <div className="modal-header">
              <h3>🧾 Create New Bill</h3>
              <button className="modal-close" onClick={() => setShowBillModal(false)}>×</button>
            </div>
            <form onSubmit={handleBillSubmit}>
              <div className="modal-body">
                {error && <div className="error-msg">⚠️ {error}</div>}
                <div className="form-grid mb-4">
                  <div className="form-group full" style={{ position: 'relative' }}>
                    <label>Patient *</label>
                    <input placeholder="Search patient..." value={patientSearch} onChange={e => setPatientSearch(e.target.value)} />
                    {patients.length > 0 && patientSearch.length >= 2 && (
                      <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, border: '1px solid #e2e8f0', borderRadius: 8, background: 'white', boxShadow: '0 4px 16px rgba(0,0,0,0.1)' }}>
                        {patients.map(p => (
                          <div key={p.id} onClick={() => { setForm({ ...form, patient_id: p.id }); setPatientSearch(`${p.full_name} (${p.patient_code})`); setPatients([]); }}
                            style={{ padding: '10px 16px', cursor: 'pointer', borderBottom: '1px solid #f1f5f9', fontSize: 14 }}
                            onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                            onMouseLeave={e => e.currentTarget.style.background = 'white'}
                          >
                            <strong>{p.full_name}</strong> <span style={{ color: '#94a3b8', fontSize: 12 }}>{p.patient_code}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="form-group">
                    <label>Due Date</label>
                    <input type="date" value={form.due_date} onChange={e => setForm({ ...form, due_date: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Payment Method</label>
                    <select value={form.payment_method} onChange={e => setForm({ ...form, payment_method: e.target.value })}>
                      {['Cash', 'Card', 'Insurance', 'Bank Transfer', 'Online'].map(m => <option key={m}>{m}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Discount %</label>
                    <input type="number" min="0" max="100" value={form.discount_percent} onChange={e => setForm({ ...form, discount_percent: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Tax %</label>
                    <input type="number" min="0" max="100" value={form.tax_percent} onChange={e => setForm({ ...form, tax_percent: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Insurance Claim ($)</label>
                    <input type="number" min="0" value={form.insurance_claim} onChange={e => setForm({ ...form, insurance_claim: e.target.value })} />
                  </div>
                </div>

                {/* Line Items */}
                <div className="flex-between" style={{ marginBottom: 12 }}>
                  <p style={{ fontWeight: 600, fontSize: 14 }}>Line Items</p>
                  <button type="button" className="btn btn-sm btn-outline"
                    onClick={() => setForm({ ...form, items: [...form.items, { item_description: '', item_type: 'Consultation', quantity: 1, unit_price: 0 }] })}>
                    + Add Item
                  </button>
                </div>
                {form.items.map((item, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: 8, marginBottom: 8, alignItems: 'end' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      {i === 0 && <label>Description</label>}
                      <input value={item.item_description} onChange={e => updateItem(i, 'item_description', e.target.value)} placeholder="Service description" required />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      {i === 0 && <label>Type</label>}
                      <select value={item.item_type} onChange={e => updateItem(i, 'item_type', e.target.value)}>
                        {ITEM_TYPES.map(t => <option key={t}>{t}</option>)}
                      </select>
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      {i === 0 && <label>Qty</label>}
                      <input type="number" min="1" value={item.quantity} onChange={e => updateItem(i, 'quantity', e.target.value)} />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      {i === 0 && <label>Unit Price ($)</label>}
                      <input type="number" min="0" step="0.01" value={item.unit_price} onChange={e => updateItem(i, 'unit_price', e.target.value)} required />
                    </div>
                    <div style={{ marginBottom: 2 }}>
                      {form.items.length > 1 && (
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => setForm({ ...form, items: form.items.filter((_, idx) => idx !== i) })}>×</button>
                      )}
                    </div>
                  </div>
                ))}

                <div style={{ background: '#f0f4f8', borderRadius: 8, padding: 16, marginTop: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 4 }}>
                    <span>Subtotal</span><span>${calcSubtotal().toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#64748b', marginBottom: 4 }}>
                    <span>Discount ({form.discount_percent}%)</span><span>-${(calcSubtotal() * form.discount_percent / 100).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#64748b', marginBottom: 4 }}>
                    <span>Tax ({form.tax_percent}%)</span><span>+${((calcSubtotal() - calcSubtotal() * form.discount_percent / 100) * form.tax_percent / 100).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 16, borderTop: '1px solid #cbd5e1', paddingTop: 8, marginTop: 4 }}>
                    <span>Total</span><span>${calcTotal().toFixed(2)}</span>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowBillModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving || !form.patient_id}>{saving ? 'Creating...' : '🧾 Create Bill'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {showPayModal && selectedBill && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowPayModal(false)}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3>💳 Process Payment — {selectedBill.bill_number}</h3>
              <button className="modal-close" onClick={() => setShowPayModal(false)}>×</button>
            </div>
            <form onSubmit={handlePaySubmit}>
              <div className="modal-body">
                {error && <div className="error-msg">⚠️ {error}</div>}
                <div style={{ background: '#f0f4f8', borderRadius: 8, padding: 16, marginBottom: 20 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                    <span>Total</span><strong>${parseFloat(selectedBill.total_amount).toFixed(2)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                    <span>Paid</span><span style={{ color: '#22c55e' }}>${parseFloat(selectedBill.paid_amount).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, borderTop: '1px solid #cbd5e1', paddingTop: 8, marginTop: 8 }}>
                    <span>Balance</span><span style={{ color: '#ef4444' }}>${(parseFloat(selectedBill.total_amount) - parseFloat(selectedBill.paid_amount)).toFixed(2)}</span>
                  </div>
                </div>
                <div className="form-group">
                  <label>Payment Amount ($) *</label>
                  <input type="number" min="0.01" step="0.01" value={payForm.paid_amount}
                    onChange={e => setPayForm({ ...payForm, paid_amount: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label>Payment Method</label>
                  <select value={payForm.payment_method} onChange={e => setPayForm({ ...payForm, payment_method: e.target.value })}>
                    {['Cash', 'Card', 'Insurance', 'Bank Transfer', 'Online'].map(m => <option key={m}>{m}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Notes</label>
                  <input value={payForm.notes} onChange={e => setPayForm({ ...payForm, notes: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowPayModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-success" disabled={saving}>{saving ? 'Processing...' : '✅ Confirm Payment'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
