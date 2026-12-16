// Applies migrations/*.sql in name order, each once, each in a transaction.
// Run `npm run backup` first.
const fs = require('fs');
const path = require('path');
const pool = require('../db');

async function migrate() {
    const dir = path.join(__dirname, '..', 'migrations');
    const client = await pool.connect();
    try {
        await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
            name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
        for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
            if ((await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [name])).rowCount) continue;
            try {
                await client.query('BEGIN');
                await client.query(fs.readFileSync(path.join(dir, name), 'utf8'));
                await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
                await client.query('COMMIT');
                console.log('Applied', name);
            } catch (err) {
                await client.query('ROLLBACK');
                throw new Error(`${name} failed and was rolled back: ${err.message}`);
            }
        }
        console.log('Database is up to date:', pool.options.database);
    } finally {
        client.release();
        await pool.end();
    }
}

migrate().catch((err) => { console.error(err.message); process.exitCode = 1; });
