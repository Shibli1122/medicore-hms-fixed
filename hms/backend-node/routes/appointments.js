const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../db');

const router = express.Router();

// FIX: Use advisory lock to prevent race condition in code generation
const generateApptCode = async (client) => {
  const year = new Date().getFullYear();
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`appt_code_${year}`]);
  const result = await client.query(
    "SELECT COUNT(*) FROM appointments WHERE appointment_code LIKE $1",
    [`APT-${year}-%`]
  );
  const count = parseInt(result.rows[0].count) + 1;
  return `APT-${year}-${String(count).padStart(4, '0')}`;
};

// ─────────────────────────────────────────────────────────────────────────────
// FIX: Specific routes MUST come before /:id to avoid Express swallowing them
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/appointments/today  ← must be BEFORE /:id
router.get('/today', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT a.*, p.full_name AS patient_name, p.patient_code,
              u.full_name AS doctor_name, d.name AS department_name
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN users u ON a.doctor_id = u.id
       LEFT JOIN departments d ON a.department_id = d.id
       WHERE a.appointment_date = CURRENT_DATE
       ORDER BY a.appointment_time ASC`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch today appointments' });
  }
});

// GET /api/appointments/doctors/list  ← must be BEFORE /:id
router.get('/doctors/list', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.full_name, d.specialization, d.consultation_fee, dep.name AS department_name
       FROM users u
       JOIN doctors d ON u.id = d.id
       LEFT JOIN departments dep ON d.department_id = dep.id
       WHERE u.is_active = TRUE ORDER BY u.full_name`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch doctors' });
  }
});

// GET /api/appointments
router.get('/', async (req, res) => {
  const { patient_id, doctor_id, date, status, page = 1, limit = 10 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const conditions = [];
  const params = [];

  if (patient_id) { params.push(patient_id); conditions.push(`a.patient_id = $${params.length}`); }
  if (doctor_id)  { params.push(doctor_id);  conditions.push(`a.doctor_id = $${params.length}`); }
  if (date)       { params.push(date);        conditions.push(`a.appointment_date = $${params.length}`); }
  if (status)     { params.push(status);      conditions.push(`a.status = $${params.length}`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(parseInt(limit), offset);

  try {
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM appointments a ${where}`,
      params.slice(0, -2)
    );

    const result = await pool.query(
      `SELECT a.*,
              p.full_name AS patient_name, p.patient_code,
              u.full_name AS doctor_name,
              d.name AS department_name
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN users u ON a.doctor_id = u.id
       LEFT JOIN departments d ON a.department_id = d.id
       ${where}
       ORDER BY a.appointment_date DESC, a.appointment_time DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({
      appointments: result.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      pages: Math.ceil(countResult.rows[0].count / parseInt(limit))
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

// GET /api/appointments/:id
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT a.*, p.full_name AS patient_name, p.patient_code, p.phone AS patient_phone,
              u.full_name AS doctor_name, d.name AS department_name
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN users u ON a.doctor_id = u.id
       LEFT JOIN departments d ON a.department_id = d.id
       WHERE a.id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Appointment not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch appointment' });
  }
});

// POST /api/appointments
router.post('/', [
  body('patient_id').isUUID().withMessage('Valid patient ID required'),
  body('doctor_id').isUUID().withMessage('Valid doctor ID required'),
  body('appointment_date').isDate().withMessage('Valid date required'),
  body('appointment_time').notEmpty().withMessage('Appointment time required')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { patient_id, doctor_id, department_id, appointment_date, appointment_time, type, reason, notes } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Check for conflicts
    const conflict = await client.query(
      `SELECT id FROM appointments WHERE doctor_id=$1 AND appointment_date=$2 AND appointment_time=$3 AND status NOT IN ('Cancelled','No-Show')`,
      [doctor_id, appointment_date, appointment_time]
    );
    if (conflict.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Doctor already has an appointment at this time' });
    }

    const appointment_code = await generateApptCode(client);
    const result = await client.query(
      `INSERT INTO appointments (appointment_code, patient_id, doctor_id, department_id,
        appointment_date, appointment_time, type, reason, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [appointment_code, patient_id, doctor_id, department_id,
       appointment_date, appointment_time, type || 'Consultation', reason, notes, req.user.id]
    );
    await client.query('COMMIT');
    res.status(201).json({ message: 'Appointment created', appointment: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to create appointment' });
  } finally {
    client.release();
  }
});

// PATCH /api/appointments/:id/status
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['Scheduled', 'Confirmed', 'In-Progress', 'Completed', 'Cancelled', 'No-Show'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  try {
    const result = await pool.query(
      `UPDATE appointments SET status=$1, updated_at=NOW() WHERE id=$2 RETURNING *`,
      [status, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Appointment not found' });
    res.json({ message: 'Status updated', appointment: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// PUT /api/appointments/:id — FIX: added input validation
router.put('/:id', [
  body('appointment_date').isDate().withMessage('Valid date required'),
  body('appointment_time').notEmpty().withMessage('Appointment time required'),
  body('status').isIn(['Scheduled', 'Confirmed', 'In-Progress', 'Completed', 'Cancelled', 'No-Show']).withMessage('Invalid status')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { appointment_date, appointment_time, type, reason, notes, status } = req.body;
  try {
    const result = await pool.query(
      `UPDATE appointments SET appointment_date=$1, appointment_time=$2, type=$3, reason=$4,
       notes=$5, status=$6, updated_at=NOW() WHERE id=$7 RETURNING *`,
      [appointment_date, appointment_time, type, reason, notes, status, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Appointment not found' });
    res.json({ message: 'Appointment updated', appointment: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update appointment' });
  }
});

module.exports = router;
