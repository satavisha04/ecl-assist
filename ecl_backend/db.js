const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const { Pool } = require('pg');

// Note: DB_NAME in older .env files belongs to the retired MongoDB setup, so the
// PostgreSQL settings use the PG_ prefix.
const pool = new Pool({
    user: process.env.PG_USER || 'postgres',
    host: process.env.PG_HOST || 'localhost',
    database: process.env.PG_DATABASE || 'ecl_assist',
    password: process.env.DB_PASSWORD,
    port: Number(process.env.PG_PORT) || 5432
});

pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL error:', err.message);
});

module.exports = pool;
