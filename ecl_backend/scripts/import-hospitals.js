// Adds regional health facilities to hospitals from three downloaded datasets:
//   node scripts/import-hospitals.js <folder with the datasets> [--dry-run]
// Only inserts. Existing rows are never changed, so it is safe to run again.
// Nothing here is marked verified; unknown values stay NULL.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const pool = require('../db');
const { DISTRICT_STATES } = require('../regions');

const folder = process.argv[2];
const dryRun = process.argv.includes('--dry-run');
if (!folder) {
    console.error('Usage: node scripts/import-hospitals.js <folder with the datasets> [--dry-run]');
    process.exit(1);
}

// Spellings used by the datasets -> the name stored in the database.
const DISTRICT_ALIASES = { Barddhaman: 'Bardhaman', Puruliya: 'Purulia', Pakaur: 'Pakur' };
const districtOf = (name) => {
    const clean = name.trim();
    const district = DISTRICT_ALIASES[clean] || clean;
    return DISTRICT_STATES[district] ? district : null;
};

const clean = (v) => {
    const text = (v ?? '').replace(/\s+/g, ' ').trim();
    return ['', '0', 'NA'].includes(text) ? null : text;
};

// Rough box around the ten districts; points outside it are mistakes.
const inRegion = (lat, lon) => lat > 22.4 && lat < 25.4 && lon > 85.5 && lon < 88.6;

function coordinates(a, b) {
    const lat = parseFloat(a), lon = parseFloat(b);
    if (inRegion(lat, lon)) return { latitude: lat, longitude: lon };
    if (inRegion(lon, lat)) return { latitude: lon, longitude: lat, note: 'Latitude and longitude were swapped in the source.' };
    return { latitude: null, longitude: null, note: Number.isFinite(lat) ? 'Source coordinates were outside the region and were dropped.' : null };
}

function parseCsv(file) {
    const text = fs.readFileSync(path.join(folder, file), 'utf8').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c !== '"') cell += c;
            else if (text[i + 1] === '"') { cell += '"'; i++; }
            else quoted = false;
        } else if (c === '"') quoted = true;
        else if (c === ',') { row.push(cell); cell = ''; }
        else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
        else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const header = rows.shift().map((h) => h.trim());
    return rows.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const inStates = (state) => ['West Bengal', 'Jharkhand'].includes((state || '').trim());

// 1. Government facilities with coordinates.
const GOVERNMENT_TYPES = {
    sub_cen: 'sub_centre', phc: 'primary_health_centre', chc: 'community_health_centre',
    s_t_h: 'sub_district_hospital', dis_h: 'district_hospital'
};
function readGovernment() {
    const all = parseCsv('geocode_health_centre.csv').filter((r) => inStates(r['State Name']));
    const seen = new Set();
    const facilities = [];
    for (const r of all) {
        const district = districtOf(r['District Name']);
        if (!district) continue;
        const name = clean(r['Facility Name']);
        const key = [district, r['Facility Type'], name.toLowerCase(), r.Latitude, r.Longitude].join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        const { note, ...position } = coordinates(r.Latitude, r.Longitude);
        const town = clean(r['Subdistrict Name']);
        facilities.push({
            name, district, ...position, source_note: note,
            location: town === 'District HQ' ? null : town,
            facility_type: GOVERNMENT_TYPES[r['Facility Type']] || 'other',
            ownership: 'Government',
            source: 'geocode_health_centre.csv',
            source_record_id: crypto.createHash('sha1').update(key).digest('hex')
        });
    }
    // Every government facility in the two states, used to place OSM points in a district.
    const anchors = all.map((r) => ({ lat: parseFloat(r.Latitude), lon: parseFloat(r.Longitude), district: r['District Name'].trim() }))
        .filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lon));
    return { facilities, anchors };
}

// 2. National hospital directory.
function typeFromName(name) {
    if (/\bA?PHC\b|primary health/i.test(name)) return 'primary_health_centre';
    if (/\bCHC\b|community health/i.test(name)) return 'community_health_centre';
    if (/nursing\s*home/i.test(name)) return 'nursing_home';
    if (/hospital|medical college/i.test(name)) return 'hospital';
    if (/clinic/i.test(name)) return 'clinic';
    return 'other';
}
function readDirectory() {
    const rows = parseCsv('hospital_directory.csv').filter((r) => inStates(r.State) && districtOf(r.District));
    // Coordinates shared by several hospitals are town centres, not locations.
    const uses = {};
    for (const r of rows) uses[r.Location_Coordinates] = (uses[r.Location_Coordinates] || 0) + 1;
    return rows.map((r) => {
        const [lat, lon] = uses[r.Location_Coordinates] === 1 ? r.Location_Coordinates.split(',') : [];
        const { note, ...position } = coordinates(lat, lon);
        const name = clean(r.Hospital_Name);
        const pincode = clean(r.Pincode);
        return {
            name, district: districtOf(r.District), ...position, source_note: note,
            address: clean(r.Address_Original_First_Line) || clean(r.Location),
            location: null,
            pincode: /^[1-9][0-9]{5}$/.test(pincode) ? pincode : null,
            contact_number: clean(r.Telephone),
            facility_type: typeFromName(name), ownership: null,
            source: 'hospital_directory.csv', source_record_id: r.Sr_No
        };
    });
}

// 3. OpenStreetMap hospitals and clinics.
const distanceKm = (aLat, aLon, bLat, bLon) =>
    Math.hypot((aLat - bLat) * 111.2, (aLon - bLon) * 111.2 * Math.cos(aLat * Math.PI / 180));

function readOsm(anchors) {
    const zip = path.join(folder, 'india-osm-places-and-facilities-geojson.zip');
    const list = spawnSync('C:/Windows/System32/tar.exe', ['-tf', zip], { encoding: 'utf8' });
    const entry = (list.stdout || '').split(/\r?\n/).find((n) => n.includes('health_facilities'));
    if (!entry) throw new Error('health_facilities.geojson was not found in the OSM zip');
    const out = spawnSync('C:/Windows/System32/tar.exe', ['-xOf', zip, entry], { encoding: 'utf8', maxBuffer: 2 ** 28 });
    if (out.status !== 0) throw new Error('Could not read the OSM zip');

    const result = [];
    for (const { properties: p, geometry } of JSON.parse(out.stdout).features) {
        const [lon, lat] = geometry.coordinates;
        const name = clean(p.name);
        if (!name || !['hospital', 'clinic'].includes(p.facility_type)) continue;
        if (!(lon >= 86.2 && lon <= 88 && lat >= 23 && lat <= 25.3)) continue;
        const nearest = anchors.map((a) => [distanceKm(lat, lon, a.lat, a.lon), a.district])
            .sort((x, y) => x[0] - y[0]).slice(0, 5);
        if (nearest[0][0] > 15) continue;
        const votes = {};
        for (const [, d] of nearest) votes[d] = (votes[d] || 0) + 1;
        const district = districtOf(Object.entries(votes).sort((x, y) => y[1] - x[1])[0][0]);
        if (!district) continue;
        const type = typeFromName(name);
        result.push({
            name: name.slice(0, 200), district, latitude: lat, longitude: lon,
            source_note: 'District estimated from the nearest government facilities.',
            location: null, facility_type: type === 'other' ? p.facility_type : type, ownership: null,
            source: 'openstreetmap', source_record_id: `${p.osm_type}/${p.osm_id}`
        });
    }
    return result;
}

// Names the project owner had entered in Firestore. ECL documents confirm both are
// ECL hospitals; bed figures are left out because the sources disagree.
const ECL_HOSPITALS = [
    { name: 'Central Hospital, Kalla (ECL)', address: 'C H Kalla, Churulia Road, Asansol', location: 'Asansol', pincode: '713340', source_record_id: 'kalla' },
    { name: 'Sanctoria Hospital (ECL)', address: 'Jhalbagan, Sanctoria, West Bengal', location: 'Sanctoria', pincode: '713333', source_record_id: 'sanctoria' }
].map((h) => ({
    ...h, district: 'Bardhaman', facility_type: 'hospital', ownership: 'ECL', latitude: null, longitude: null,
    source: 'firestore', source_note: 'Address from the earlier Firestore data, not yet confirmed by ECL.'
}));

// Names without generic words, for spotting the same place in two sources.
const nameKey = (name) => name.toLowerCase().replace(/&/g, ' and ').replace(/\bsub[ -]?divisional hospital\b/g, 'sdh')
    .replace(/[^a-z0-9 ]/g, '').replace(/\b(the|hospital|nursing home|clinic|and)\b/g, ' ').replace(/\s+/g, ' ').trim();

function removeDuplicates(government, directory, osm) {
    const stats = { osmSameAsGovernment: 0, osmSameAsDirectory: 0, directoryGainedCoordinates: 0 };
    const keep = [];
    for (const place of osm) {
        const key = nameKey(place.name);
        if (key && government.some((g) => g.latitude && nameKey(g.name) === key
            && distanceKm(place.latitude, place.longitude, g.latitude, g.longitude) < 2)) {
            stats.osmSameAsGovernment++;
            continue;
        }
        const matches = key.length >= 4 ? directory.filter((d) => d.district === place.district && nameKey(d.name) === key) : [];
        if (matches.length === 1) {
            stats.osmSameAsDirectory++;
            if (!matches[0].latitude) {
                Object.assign(matches[0], {
                    latitude: place.latitude, longitude: place.longitude,
                    source_note: `Coordinates from OpenStreetMap (${place.source_record_id}), matched by name and district.`
                });
                stats.directoryGainedCoordinates++;
            }
            continue;
        }
        keep.push(place);
    }
    return { osm: keep, stats };
}

const COLUMNS = ['name', 'address', 'location', 'district', 'state', 'pincode', 'latitude', 'longitude', 'contact_number',
    'facility_type', 'ownership', 'source', 'source_record_id', 'source_note'];

const ORIGINALS = `SELECT count(*)::int AS n, md5(string_agg(h::text, '|' ORDER BY id)) AS hash FROM hospitals h WHERE id <= 460`;

async function main() {
    const { facilities, anchors } = readGovernment();
    const directory = readDirectory();
    const { osm, stats } = removeDuplicates(facilities, directory, readOsm(anchors));
    const all = [...ECL_HOSPITALS, ...facilities, ...directory, ...osm]
        .map((h) => ({ ...h, state: DISTRICT_STATES[h.district] }));

    console.log('Duplicates handled:', stats);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const before = (await client.query(ORIGINALS)).rows[0];
        const inserted = {};
        for (let i = 0; i < all.length; i += 500) {
            const { rows } = await client.query(
                `INSERT INTO hospitals (${COLUMNS.join(', ')})
                 SELECT ${COLUMNS.join(', ')} FROM jsonb_populate_recordset(NULL::hospitals, $1::jsonb)
                 ON CONFLICT (source, source_record_id) DO NOTHING
                 RETURNING source`,
                [JSON.stringify(all.slice(i, i + 500))]
            );
            for (const { source } of rows) inserted[source] = (inserted[source] || 0) + 1;
        }
        const after = (await client.query(ORIGINALS)).rows[0];
        if (before.n !== after.n || before.hash !== after.hash) throw new Error('The original records changed; rolling back');
        await client.query(dryRun ? 'ROLLBACK' : 'COMMIT');
        console.log(dryRun ? 'Dry run, nothing saved. Would insert:' : 'Inserted:', inserted);
        console.log(`Original records unchanged: ${after.n}`);
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch((err) => { console.error('Import failed:', err.message); process.exitCode = 1; });
