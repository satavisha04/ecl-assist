const express = require('express');
const cors = require('cors');
const path = require('path');
const pool = require('./db');
const { createRequireAdmin } = require('./auth');
const { validateHospital, validateContact, isValidId, readListQuery, readHospitalFilters, readPosition } = require('./validation');

// Columns an admin can set, in the order used by the INSERT and UPDATE below.
const EDITABLE = ['name', 'address', 'location', 'district', 'state', 'pincode', 'latitude', 'longitude',
    'contact_number', 'facility_type', 'ownership', 'total_beds', 'available_beds', 'status', 'is_verified'];
const HOSPITAL_COLUMNS = ['id', ...EDITABLE, 'source', 'source_note', 'created_at', 'updated_at'].join(', ');

const CONTACT_EDITABLE = ['name', 'department', 'phone', 'contact_type', 'source', 'available', 'is_verified'];
const CONTACT_COLUMNS = ['id', ...CONTACT_EDITABLE, 'updated_at'].join(', ');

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
        const { district, types, error: filterError } = readHospitalFilters(req.query);
        if (error || filterError) return res.status(400).json({ error: error || filterError });
        const values = [req.query.listed !== 'false', search, district, types];
        const where = `WHERE is_listed = $1
            AND (name ILIKE $2 OR address ILIKE $2 OR location ILIKE $2 OR pincode ILIKE $2)
            AND ($3::text IS NULL OR district = $3)
            AND ($4::text[] IS NULL OR facility_type = ANY($4))`;
        const [items, total] = await Promise.all([
            pool.query(`SELECT ${HOSPITAL_COLUMNS} FROM hospitals ${where}
                ORDER BY (ownership = 'ECL') DESC NULLS LAST, name, id LIMIT $5 OFFSET $6`, [...values, limit, offset]),
            pool.query(`SELECT count(*)::int AS n FROM hospitals ${where}`, values)
        ]);
        res.json({ items: items.rows.map(present), total: total.rows[0].n });
    });

    // Straight-line distance (haversine). Facilities without coordinates are left out.
    app.get('/hospitals/nearest', async (req, res) => {
        const { latitude, longitude, error } = readPosition(req.query);
        const { limit, error: limitError } = readListQuery({ limit: req.query.limit ?? '10' });
        const { district, types, error: filterError } = readHospitalFilters(req.query);
        if (error || limitError || filterError) return res.status(400).json({ error: error || limitError || filterError });
        const result = await pool.query(
            `SELECT ${HOSPITAL_COLUMNS},
                    round((2 * 6371 * asin(sqrt(least(1,
                        power(sin(radians(latitude - $1) / 2), 2)
                        + cos(radians($1)) * cos(radians(latitude)) * power(sin(radians(longitude - $2) / 2), 2)
                    ))))::numeric, 1)::float8 AS distance_km
             FROM hospitals
             WHERE is_listed AND latitude IS NOT NULL
               AND ($3::text IS NULL OR district = $3)
               AND ($4::text[] IS NULL OR facility_type = ANY($4))
             ORDER BY distance_km, name, id
             LIMIT $5`,
            [latitude, longitude, district, types, limit]
        );
        res.json({ items: result.rows.map(present) });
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

    // Emergency contacts. Verified numbers come first. ?listed=false shows the
    // ones an admin has hidden.
    function readContact(req, res, next) {
        if (req.params.id !== undefined && !isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Invalid contact id' });
        }
        if (req.method === 'DELETE') return next();
        const { contact, errors } = validateContact(req.body);
        if (errors) return res.status(400).json({ error: 'Invalid contact details', fields: errors });
        req.contact = contact;
        next();
    }

    app.get('/emergency-contacts', adminForHidden, async (req, res) => {
        const { search, limit, offset, error } = readListQuery(req.query);
        if (error) return res.status(400).json({ error });
        const values = [req.query.listed !== 'false', search];
        const where = 'WHERE available = $1 AND (name ILIKE $2 OR department ILIKE $2 OR phone ILIKE $2)';
        const [items, total] = await Promise.all([
            pool.query(`SELECT ${CONTACT_COLUMNS} FROM emergency_contacts ${where}
                ORDER BY is_verified DESC, id LIMIT $3 OFFSET $4`, [...values, limit, offset]),
            pool.query(`SELECT count(*)::int AS n FROM emergency_contacts ${where}`, values)
        ]);
        res.json({ items: items.rows, total: total.rows[0].n });
    });

    app.post('/emergency-contacts', requireAdmin, readContact, async (req, res) => {
        const result = await pool.query(
            `INSERT INTO emergency_contacts (${CONTACT_EDITABLE.join(', ')})
             VALUES (${CONTACT_EDITABLE.map((_, i) => `$${i + 1}`).join(', ')})
             RETURNING ${CONTACT_COLUMNS}`,
            CONTACT_EDITABLE.map((column) => req.contact[column])
        );
        res.status(201).json(result.rows[0]);
    });

    app.put('/emergency-contacts/:id', requireAdmin, readContact, async (req, res) => {
        const result = await pool.query(
            `UPDATE emergency_contacts
             SET ${CONTACT_EDITABLE.map((column, i) => `${column} = $${i + 1}`).join(', ')}, updated_at = CURRENT_TIMESTAMP
             WHERE id = $${CONTACT_EDITABLE.length + 1}
             RETURNING ${CONTACT_COLUMNS}`,
            [...CONTACT_EDITABLE.map((column) => req.contact[column]), req.params.id]
        );
        if (result.rowCount === 0) return res.status(404).json({ error: 'Contact not found' });
        res.json(result.rows[0]);
    });

    app.delete('/emergency-contacts/:id', requireAdmin, readContact, async (req, res) => {
        const result = await pool.query('DELETE FROM emergency_contacts WHERE id = $1', [req.params.id]);
        if (result.rowCount === 0) return res.status(404).json({ error: 'Contact not found' });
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
