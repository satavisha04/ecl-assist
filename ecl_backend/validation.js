const HOSPITAL_STATUSES = ['available', 'limited', 'unavailable'];
const MAX_BEDS = 10000;

function readText(body, field, { required = false, max }, errors) {
    const value = body[field];
    if (value === undefined || value === null || value === '') {
        if (required) errors[field] = 'is required';
        return null;
    }
    if (typeof value !== 'string') {
        errors[field] = 'must be text';
        return null;
    }
    const text = value.trim();
    if (!text && required) errors[field] = 'is required';
    if (text.length > max) errors[field] = `must be at most ${max} characters`;
    if (text.includes('\0')) errors[field] = 'contains an invalid character';
    return text || null;
}

function readBeds(body, field, errors) {
    const value = body[field];
    if (!Number.isInteger(value) || value < 0 || value > MAX_BEDS) {
        errors[field] = `must be a whole number from 0 to ${MAX_BEDS}`;
        return null;
    }
    return value;
}

// Returns { hospital, errors }; errors is null when the input is valid.
function validateHospital(input) {
    const body = input && typeof input === 'object' ? input : {};
    const errors = {};

    const hospital = {
        name: readText(body, 'name', { required: true, max: 200 }, errors),
        address: readText(body, 'address', { required: true, max: 500 }, errors),
        location: readText(body, 'location', { max: 120 }, errors),
        contact_number: readText(body, 'contact_number', { max: 30 }, errors),
        total_beds: readBeds(body, 'total_beds', errors),
        status: body.status === undefined ? 'available' : body.status
    };

    if (hospital.contact_number && !/^[0-9+()\-\/, ]+$/.test(hospital.contact_number)) {
        errors.contact_number = 'must be a phone number';
    }
    if (!HOSPITAL_STATUSES.includes(hospital.status)) {
        errors.status = `must be one of: ${HOSPITAL_STATUSES.join(', ')}`;
    }

    hospital.available_beds = body.available_beds === undefined
        ? hospital.total_beds
        : readBeds(body, 'available_beds', errors);
    if (!errors.total_beds && !errors.available_beds && hospital.available_beds > hospital.total_beds) {
        errors.available_beds = 'cannot be more than total_beds';
    }

    return { hospital, errors: Object.keys(errors).length ? errors : null };
}

// PostgreSQL bigint ids, kept as strings.
const isValidId = (id) => /^[1-9][0-9]{0,17}$/.test(id);

function readInteger(value, fallback, min, max) {
    if (value === undefined) return fallback;
    const number = Number(value);
    return /^[0-9]+$/.test(value) && number >= min && number <= max ? number : null;
}

// Reads ?q=&limit=&offset= for list endpoints. `search` is an ILIKE pattern.
function readListQuery(query) {
    const q = query.q ?? '';
    const limit = readInteger(query.limit, 50, 1, 200);
    const offset = readInteger(query.offset, 0, 0, 1000000);
    if (typeof q !== 'string' || q.length > 100 || q.includes('\0')) return { error: 'q must be text of at most 100 characters' };
    if (limit === null) return { error: 'limit must be from 1 to 200' };
    if (offset === null) return { error: 'offset must be 0 or more' };
    return { search: `%${q.trim().replace(/[\\%_]/g, '\\$&')}%`, limit, offset };
}

module.exports = { validateHospital, isValidId, readListQuery };
