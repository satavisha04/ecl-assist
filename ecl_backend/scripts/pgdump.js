// npm run backup -> full backup in backups/ ; npm run schema -> refreshes schema.sql
// Set PG_BIN if PostgreSQL is installed somewhere else.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { user, host, port, database, password } = require('../db').options;

const root = path.join(__dirname, '..');
const schemaOnly = process.argv[2] === 'schema';
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const file = schemaOnly ? path.join(root, 'schema.sql') : path.join(root, 'backups', `${database}_${stamp}.dump`);
fs.mkdirSync(path.dirname(file), { recursive: true });

const result = spawnSync(
    path.join(process.env.PG_BIN || 'C:/Program Files/PostgreSQL/18/bin', 'pg_dump'),
    ['-h', host, '-p', String(port), '-U', user, '-d', database, '-f', file,
        ...(schemaOnly ? ['--schema-only', '--no-owner', '--no-privileges'] : ['-Fc'])],
    { env: { ...process.env, PGPASSWORD: password }, stdio: 'inherit' }
);
if (result.status === 0) console.log('Wrote', file);
else console.error('pg_dump failed', result.error?.message || '');
process.exitCode = result.status ?? 1;
