// API tests. They run against a throwaway database built from schema.sql, so the
// real ecl_assist database is never written to.
const TEST_DB = 'ecl_assist_test';
process.env.PG_DATABASE = TEST_DB;
process.env.PROTECTED_HOSPITAL_MAX_ID = '460';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Client } = require('pg');
const pool = require('../db');
const { createApp } = require('../app');
const { createRequireAdmin } = require('../auth');

const users = { 'admin-token': { uid: 'a', admin: true }, 'user-token': { uid: 'b' }, 'string-claim': { uid: 'c', admin: 'true' } };
const fakeVerify = async (token) => {
    if (!users[token]) throw new Error('bad token');
    return users[token];
};

let server, realServer;
const listen = (app) => new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });

async function asPostgres(sql) {
    const { user, host, password, port } = pool.options;
    const client = new Client({ user, host, password, port, database: 'postgres' });
    await client.connect();
    try { for (const s of sql) await client.query(s); } finally { await client.end(); }
}

async function call(method, url, { token, body, raw, on = server } = {}) {
    const res = await fetch(`http://127.0.0.1:${on.address().port}${url}`, {
        method,
        redirect: 'manual',
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: raw ?? (body && JSON.stringify(body))
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, headers: res.headers };
}

const valid = { name: 'Test Hospital', address: 'Asansol', total_beds: 10, available_beds: 4 };

before(async () => {
    await asPostgres([`DROP DATABASE IF EXISTS ${TEST_DB}`, `CREATE DATABASE ${TEST_DB}`]);
    const schema = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8').replace(/^\\.*$/gm, '');
    const client = await pool.connect();
    const { rows } = await client.query('SELECT current_database() AS db');
    assert.equal(rows[0].db, TEST_DB, 'refusing to run against any other database');
    await client.query(schema);
    await client.query(`INSERT INTO public.hospitals (id, name, address, is_listed) VALUES (5, 'Original', 'Delhi', false), (461, 'Regional', NULL, true)`);
    await client.query(`INSERT INTO public.hospitals (id, name, district, facility_type, latitude, longitude, is_listed) VALUES
        (462, 'Dhanbad Hospital', 'Dhanbad', 'hospital', 23.7957, 86.4304, true),
        (463, 'Durgapur SDH', 'Bardhaman', 'sub_district_hospital', 23.5262, 87.3415, true),
        (6, 'Hidden original', NULL, NULL, 23.6739, 86.9524, false)`);
    await client.query(`SELECT setval('public.hospitals_id_seq', 463)`);
    client.release(true); // schema.sql clears search_path on this connection
    server = await listen(createApp({ requireAdmin: createRequireAdmin(fakeVerify) }));
    realServer = await listen(createApp()); // uses real Firebase verification
});

after(async () => {
    server?.close();
    realServer?.close();
    await pool.end();
    await asPostgres([`DROP DATABASE IF EXISTS ${TEST_DB}`]);
});

test('anyone can list hospitals', async () => {
    const res = await call('GET', '/hospitals');
    assert.equal(res.status, 200);
    assert.ok(res.json.items.some((h) => h.name === 'Regional'));
});

test('the list can be searched and paged', async () => {
    const found = await call('GET', '/hospitals?q=REGI&limit=1');
    assert.equal(found.json.total, 1);
    assert.equal(found.json.items[0].total_beds, null, 'unknown beds stay unknown');
    assert.equal((await call('GET', '/hospitals?q=%25')).json.total, 0, '% is matched literally');
    for (const bad of ['limit=0', 'limit=201', 'limit=x', 'offset=-1', 'q=a&q=b', `q=${'x'.repeat(101)}`]) {
        assert.equal((await call('GET', `/hospitals?${bad}`)).status, 400, bad);
    }
});

test('hospitals can be filtered by district and type', async () => {
    const total = async (query) => (await call('GET', `/hospitals?${query}`)).json.total;
    assert.equal(await total('district=Dhanbad'), 1);
    assert.equal(await total('district=Dhanbad&type=hospital,clinic'), 1);
    assert.equal(await total('district=Dhanbad&type=sub_centre'), 0);
    for (const bad of ['district=Mumbai', 'district=toString', 'type=x', 'type=hospital,', 'type=clinic&type=other']) {
        assert.equal((await call('GET', `/hospitals?${bad}`)).status, 400, bad);
    }
});

test('nearest facilities come back in order with correct distances', async () => {
    // Asansol to Dhanbad is about 56 km in a straight line, to Durgapur about 41 km.
    const { status, json } = await call('GET', '/hospitals/nearest?lat=23.6739&lon=86.9524');
    assert.equal(status, 200);
    assert.deepEqual(json.items.map((h) => h.name), ['Durgapur SDH', 'Dhanbad Hospital'], 'no hidden or unlocated rows');
    assert.ok(Math.abs(json.items[0].distance_km - 43) < 3, String(json.items[0].distance_km));
    assert.ok(Math.abs(json.items[1].distance_km - 55) < 3, String(json.items[1].distance_km));
    assert.equal((await call('GET', '/hospitals/nearest?lat=23.6739&lon=86.9524&type=hospital&limit=1')).json.items[0].name, 'Dhanbad Hospital');
    for (const bad of ['', 'lat=23', 'lat=91&lon=0', 'lat=&lon=', 'lat=1e1&lon=2', 'lat=1&lon=2&limit=0', 'lat=1&lon=2&type=x']) {
        assert.equal((await call('GET', `/hospitals/nearest?${bad}`)).status, 400, bad);
    }
});

test('only the Apache origins may call the API from another site', async () => {
    const origin = async (o) => (await fetch(`http://127.0.0.1:${server.address().port}/hospitals`, { headers: { Origin: o } })).headers.get('access-control-allow-origin');
    assert.equal(await origin('http://localhost'), 'http://localhost');
    assert.equal(await origin('https://evil.example'), null);
});

test('every write needs a verified admin', async () => {
    for (const [method, url] of [['POST', '/hospitals'], ['PUT', '/hospitals/999'], ['DELETE', '/hospitals/999'],
        ['POST', '/emergency-contacts'], ['PUT', '/emergency-contacts/1'], ['DELETE', '/emergency-contacts/1']]) {
        assert.equal((await call(method, url, { body: valid })).status, 401, `${method} without token`);
        assert.equal((await call(method, url, { body: valid, token: 'nope' })).status, 401, `${method} bad token`);
        assert.equal((await call(method, url, { body: valid, token: 'user-token' })).status, 403, `${method} non-admin`);
        assert.equal((await call(method, url, { body: valid, token: 'string-claim' })).status, 403, `${method} claim not true`);
    }
});

test('the old UID token and login route no longer work', async () => {
    const uid = 'iX4sU5eSyiSr5g6RHY4x57fDbrc2';
    assert.equal((await call('POST', '/hospitals', { body: { ...valid, token: uid } })).status, 401);
    assert.equal((await call('DELETE', `/hospitals/999?token=${uid}`)).status, 401);
    assert.equal((await call('POST', '/admin/login', { body: { email: 'a@b.c', password: 'x' } })).status, 404);
});

test('real Firebase verification rejects forged tokens', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const claims = {
        iss: 'https://securetoken.google.com/hospitaldb-8af6e', aud: 'hospitaldb-8af6e',
        sub: 'attacker', auth_time: now, iat: now, exp: now + 3600, admin: true
    };
    const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const signed = `${b64({ alg: 'RS256', kid: 'forged', typ: 'JWT' })}.${b64(claims)}`;
    const forged = `${signed}.${crypto.sign('RSA-SHA256', Buffer.from(signed), privateKey).toString('base64url')}`;
    const unsigned = `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.`;
    for (const token of ['garbage', forged, unsigned]) {
        assert.equal((await call('POST', '/hospitals', { body: valid, token, on: realServer })).status, 401);
    }
});

test('an admin can create, update and delete a hospital', async () => {
    const token = 'admin-token';
    const created = await call('POST', '/hospitals', { token, body: { ...valid, name: "  O'Brien; DROP TABLE hospitals;--  " } });
    assert.equal(created.status, 201);
    assert.equal(created.json.name, "O'Brien; DROP TABLE hospitals;--");
    assert.equal(created.json.available_beds, 4);
    assert.equal(created.json.status, null);
    assert.equal(created.json.source, 'admin');

    const minimal = await call('POST', '/hospitals', { token, body: { name: 'Name only', district: 'Dhanbad' } });
    assert.equal(minimal.status, 201);
    assert.equal(minimal.json.state, 'Jharkhand');
    assert.equal(minimal.json.total_beds, null);

    const url = `/hospitals/${created.json.id}`;
    const updated = await call('PUT', url, { token, body: { ...valid, name: 'Renamed', status: 'limited' } });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.name, 'Renamed');
    assert.ok(updated.json.updated_at > created.json.updated_at);

    assert.equal((await call('DELETE', url, { token })).status, 200);
    assert.equal((await call('DELETE', url, { token })).status, 404);
    assert.equal((await call('PUT', url, { token, body: valid })).status, 404);
});

test('original records are hidden from the public but kept for admins', async () => {
    assert.equal((await call('GET', '/hospitals?q=Original')).json.total, 0);
    assert.equal((await call('GET', '/hospitals?listed=false')).status, 401);
    const { items } = (await call('GET', '/hospitals?listed=false', { token: 'admin-token' })).json;
    assert.deepEqual(items.map((h) => [h.id, h.is_protected]), [['6', true], ['5', true]]);
});

test('original records cannot be changed or deleted', async () => {
    const token = 'admin-token';
    assert.equal((await call('DELETE', '/hospitals/5', { token })).status, 409);
    assert.equal((await call('PUT', '/hospitals/460', { token, body: valid })).status, 409);
    assert.equal((await call('GET', '/hospitals?listed=false', { token })).json.total, 2);
});

test('invalid input is rejected with the field names', async () => {
    const token = 'admin-token';
    const cases = [
        [{ name: '   ' }, 'name'], [{ name: undefined }, 'name'], [{ name: 'x'.repeat(201) }, 'name'], [{ name: { a: 1 } }, 'name'],
        [{ address: 5 }, 'address'], [{ district: 'Mumbai' }, 'district'], [{ pincode: '7133' }, 'pincode'],
        [{ latitude: 23.6 }, 'latitude'], [{ latitude: 91, longitude: 87 }, 'latitude'], [{ facility_type: 'x' }, 'facility_type'],
        [{ is_verified: 'yes' }, 'is_verified'], [{ total_beds: null }, 'available_beds'], [{ total_beds: -1 }, 'total_beds'], [{ total_beds: '10' }, 'total_beds'],
        [{ total_beds: 1.5 }, 'total_beds'], [{ available_beds: 11 }, 'available_beds'],
        [{ contact_number: '<script>' }, 'contact_number'], [{ status: 'open' }, 'status']
    ];
    for (const [change, field] of cases) {
        const res = await call('POST', '/hospitals', { token, body: { ...valid, ...change } });
        assert.equal(res.status, 400, JSON.stringify(change));
        assert.ok(res.json.fields[field], `expected an error for ${field}`);
    }
    for (const id of ['abc', '0', '-1', '1.5', '9'.repeat(30)]) {
        assert.equal((await call('DELETE', `/hospitals/${id}`, { token })).status, 400, id);
    }
    assert.equal((await call('POST', '/hospitals', { token, raw: '{bad' })).status, 400);
    assert.equal((await call('POST', '/hospitals', { token })).status, 400);
});

test('emergency contacts: public list, admin changes, validation', async () => {
    const token = 'admin-token', url = '/emergency-contacts';
    const add = (body) => call('POST', url, { token, body });
    const first = await add({ name: 'Control room', phone: '(0341) 111' });
    assert.equal(first.status, 201);
    assert.equal(first.json.is_verified, false, 'unverified unless stated');
    await add({ name: 'National', phone: '112', is_verified: true });
    const hidden = await add({ name: 'Old', phone: '999', available: false });

    const list = (await call('GET', url)).json;
    assert.deepEqual(list.items.map((c) => c.name), ['National', 'Control room'], 'verified first, hidden left out');
    assert.equal((await call('GET', `${url}?listed=false`)).status, 401);
    assert.equal((await call('GET', `${url}?listed=false`, { token })).json.items[0].id, hidden.json.id);

    const item = `${url}/${first.json.id}`;
    assert.equal((await call('PUT', item, { token, body: { name: 'Control room', phone: '222' } })).json.phone, '222');
    for (const bad of [{ name: 'x' }, { name: '', phone: '1' }, { name: 'x', phone: 'call me' }, { name: 'x', phone: '--' }, { name: 'x', phone: '1', available: 'no' }]) {
        assert.equal((await add(bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await call('DELETE', `${url}/abc`, { token })).status, 400);
    assert.equal((await call('DELETE', item, { token })).status, 200);
    assert.equal((await call('DELETE', item, { token })).status, 404);
});

test('/ opens the home page', async () => {
    const res = await call('GET', '/');
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/public/index.html');
    assert.equal((await call('GET', '/public/index.html')).status, 200);
});
