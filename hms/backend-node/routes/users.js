const express = require('express');
const pool = require('../db');
const { authorizeRoles } = require('../middleware/auth');

const router = express.Router();

// GET /api/users (admin only)
router.get('/', authorizeRoles('admin'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.username, u.role, u.full_name, u.email, u.phone, u.is_active, u.created_at,
              d.specialization, d.license_number, d.consultation_fee, dep.name AS department_name
       FROM users u
       LEFT JOIN doctors d ON u.id = d.id
       LEFT JOIN departments dep ON d.department_id = dep.id
       ORDER BY u.role, u.full_name`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// GET /api/users/departments
router.get('/departments', async (req, res) => {
  try {
    const result = await pool.query(`SELECT * FROM departments ORDER BY name`);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch departments' });
  }
});

// PATCH /api/users/:id/toggle-status (admin only)
router.patch('/:id/toggle-status', authorizeRoles('admin'), async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE users SET is_active = NOT is_active WHERE id=$1 RETURNING id, is_active, full_name`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.json({ message: `User ${result.rows[0].is_active ? 'activated' : 'deactivated'}`, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle user status' });
  }
});

module.exports = router;
