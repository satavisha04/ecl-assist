const express = require('express');
const cors = require('cors');
const path = require('path');
const pool = require('./db');
const { createRequireAdmin } = require('./auth');
const { validateHospital, isValidId, readListQuery } = require('./validation');

// Columns an admin can set, in the order used by the INSERT and UPDATE below.
const EDITABLE = ['name', 'address', 'location', 'district', 'state', 'pincode', 'latitude', 'longitude',
    'contact_number', 'facility_type', 'ownership', 'total_beds', 'available_beds', 'status', 'is_verified'];
const HOSPITAL_COLUMNS = ['id', ...EDITABLE, 'source', 'source_note', 'created_at', 'updated_at'].join(', ');

function createApp({ requireAdmin = createRequireAdmin() } = {}) {
    const app = express();
    const protectedMaxId = BigInt(process.env.PROTECTED_HOSPITAL_MAX_ID || 460);

    app.disable('x-powered-by');
    // Pages opened through XAMPP's Apache (port 80) call this API cross-origin.
    app.use(cors({
        origin: (process.env.CORS_ORIGINS || 'http://localhost,http://127.0.0.1').split(',').map((o) => o.trim()),
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization']
    }));
    app.use(express.json({ limit: '100kb' }));
    app.use(express.static(path.join(__dirname, '..', 'ecl_frontend')));
    app.get('/', (req, res) => res.redirect('/public/index.html'));

    // Rejects malformed ids, and changes to the original records.
    function checkEditableId(req, res, next) {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Invalid hospital id' });
        }
        if (BigInt(req.params.id) <= protectedMaxId) {
            return res.status(409).json({ error: 'This original record is protected until it has been verified' });
        }
        next();
    }

    function readHospital(req, res, next) {
        const { hospital, errors } = validateHospital(req.body);
        if (errors) return res.status(400).json({ error: 'Invalid hospital details', fields: errors });
        req.hospital = hospital;
        next();
    }

    const present = (row) => ({ ...row, is_protected: BigInt(row.id) <= protectedMaxId });

    // ?listed=false shows the original records kept out of public view (admins only).
    const adminForHidden = (req, res, next) => (req.query.listed === 'false' ? requireAdmin(req, res, next) : next());

    app.get('/hospitals', adminForHidden, async (req, res) => {
        const { search, limit, offset, error } = readListQuery(req.query);
        if (error) return res.status(400).json({ error });
        const values = [req.query.listed !== 'false', search];
        const where = `WHERE is_listed = $1 AND (name ILIKE $2 OR address ILIKE $2 OR location ILIKE $2)`;
        const [items, total] = await Promise.all([
            pool.query(`SELECT ${HOSPITAL_COLUMNS} FROM hospitals ${where} ORDER BY name, id LIMIT $3 OFFSET $4`, [...values, limit, offset]),
            pool.query(`SELECT count(*)::int AS n FROM hospitals ${where}`, values)
        ]);
        res.json({ items: items.rows.map(present), total: total.rows[0].n });
    });

    app.post('/hospitals', requireAdmin, readHospital, async (req, res) => {
        const result = await pool.query(
            `INSERT INTO hospitals (${EDITABLE.join(', ')})
             VALUES (${EDITABLE.map((_, i) => `$${i + 1}`).join(', ')})
             RETURNING ${HOSPITAL_COLUMNS}`,
            EDITABLE.map((column) => req.hospital[column])
        );
        res.status(201).json(present(result.rows[0]));
    });

    app.put('/hospitals/:id', requireAdmin, checkEditableId, readHospital, async (req, res) => {
        const result = await pool.query(
            `UPDATE hospitals
             SET ${EDITABLE.map((column, i) => `${column} = $${i + 1}`).join(', ')}, updated_at = CURRENT_TIMESTAMP
             WHERE id = $${EDITABLE.length + 1}
             RETURNING ${HOSPITAL_COLUMNS}`,
            [...EDITABLE.map((column) => req.hospital[column]), req.params.id]
        );
        if (result.rowCount === 0) return res.status(404).json({ error: 'Hospital not found' });
        res.json(present(result.rows[0]));
    });

    app.delete('/hospitals/:id', requireAdmin, checkEditableId, async (req, res) => {
        const result = await pool.query('DELETE FROM hospitals WHERE id = $1', [req.params.id]);
        if (result.rowCount === 0) return res.status(404).json({ error: 'Hospital not found' });
        res.json({ success: true });
    });

    // Express 5 forwards rejected promises here. Internal details stay in the log.
    app.use((err, req, res, next) => {
        if (res.headersSent) return next(err);
        if (err.status >= 400 && err.status < 500) {
            return res.status(err.status).json({ error: 'Invalid request' });
        }
        console.error(`${req.method} ${req.path} failed:`, err.message);
        res.status(500).json({ error: 'Something went wrong on the server' });
    });

    return app;
}

module.exports = { createApp };
