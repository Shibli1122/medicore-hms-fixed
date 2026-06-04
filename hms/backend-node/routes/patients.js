const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../db');
const { authorizeRoles } = require('../middleware/auth');

const router = express.Router();

// FIX: Use a DB sequence-safe approach for patient codes via advisory lock
const generatePatientCode = async (client) => {
  const year = new Date().getFullYear();
  // Lock against concurrent code generation for the same year
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`patient_code_${year}`]);
  const result = await client.query(
    "SELECT COUNT(*) FROM patients WHERE patient_code LIKE $1",
    [`PAT-${year}-%`]
  );
  const count = parseInt(result.rows[0].count) + 1;
  return `PAT-${year}-${String(count).padStart(3, '0')}`;
};

const patientValidation = [
  body('full_name').notEmpty().trim().withMessage('Full name is required'),
  body('date_of_birth').isDate().withMessage('Valid date of birth is required'),
  body('gender').isIn(['Male', 'Female', 'Other']).withMessage('Gender must be Male, Female, or Other'),
  body('phone').notEmpty().trim().withMessage('Phone is required'),
];

// GET /api/patients
router.get('/', async (req, res) => {
  const { search, page = 1, limit = 10 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  try {
    let whereClause = '';
    let params = [parseInt(limit), offset];

    if (search) {
      whereClause = `WHERE full_name ILIKE $3 OR patient_code ILIKE $3 OR phone ILIKE $3 OR email ILIKE $3`;
      params.push(`%${search}%`);
    }

    const countQuery = await pool.query(
      `SELECT COUNT(*) FROM patients ${search ? 'WHERE full_name ILIKE $1 OR patient_code ILIKE $1 OR phone ILIKE $1 OR email ILIKE $1' : ''}`,
      search ? [`%${search}%`] : []
    );

    const result = await pool.query(
      `SELECT id, patient_code, full_name, date_of_birth, gender, blood_group, phone, email,
              insurance_provider, registered_at,
              EXTRACT(YEAR FROM AGE(date_of_birth)) AS age
       FROM patients ${whereClause}
       ORDER BY registered_at DESC LIMIT $1 OFFSET $2`,
      params
    );

    res.json({
      patients: result.rows,
      total: parseInt(countQuery.rows[0].count),
      page: parseInt(page),
      pages: Math.ceil(countQuery.rows[0].count / parseInt(limit))
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch patients' });
  }
});

// GET /api/patients/:id
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT p.*, EXTRACT(YEAR FROM AGE(p.date_of_birth)) AS age FROM patients p WHERE p.id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Patient not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch patient' });
  }
});

// POST /api/patients
router.post('/', patientValidation, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const {
    full_name, date_of_birth, gender, blood_group, phone, email,
    address, emergency_contact_name, emergency_contact_phone,
    allergies, chronic_conditions, insurance_provider, insurance_number
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const patient_code = await generatePatientCode(client);
    const result = await client.query(
      `INSERT INTO patients (patient_code, full_name, date_of_birth, gender, blood_group, phone, email,
        address, emergency_contact_name, emergency_contact_phone, allergies, chronic_conditions,
        insurance_provider, insurance_number)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [patient_code, full_name, date_of_birth, gender, blood_group, phone, email,
       address, emergency_contact_name, emergency_contact_phone,
       allergies, chronic_conditions, insurance_provider, insurance_number]
    );
    await client.query('COMMIT');
    res.status(201).json({ message: 'Patient registered', patient: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to register patient' });
  } finally {
    client.release();
  }
});

// PUT /api/patients/:id — FIX: added validation (same as POST)
router.put('/:id', patientValidation, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const {
    full_name, date_of_birth, gender, blood_group, phone, email,
    address, emergency_contact_name, emergency_contact_phone,
    allergies, chronic_conditions, insurance_provider, insurance_number
  } = req.body;

  try {
    const result = await pool.query(
      `UPDATE patients SET full_name=$1, date_of_birth=$2, gender=$3, blood_group=$4, phone=$5,
       email=$6, address=$7, emergency_contact_name=$8, emergency_contact_phone=$9,
       allergies=$10, chronic_conditions=$11, insurance_provider=$12, insurance_number=$13,
       updated_at=NOW() WHERE id=$14 RETURNING *`,
      [full_name, date_of_birth, gender, blood_group, phone, email,
       address, emergency_contact_name, emergency_contact_phone,
       allergies, chronic_conditions, insurance_provider, insurance_number, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Patient not found' });
    res.json({ message: 'Patient updated', patient: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update patient' });
  }
});

// DELETE /api/patients/:id (admin only)
router.delete('/:id', authorizeRoles('admin'), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM patients WHERE id=$1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Patient not found' });
    res.json({ message: 'Patient deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete patient' });
  }
});

module.exports = router;
