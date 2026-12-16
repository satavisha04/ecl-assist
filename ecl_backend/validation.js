const { DISTRICT_STATES, FACILITY_TYPES } = require('./regions');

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

// Missing numbers and choices are stored as NULL, meaning "not known".
const isMissing = (value) => value === undefined || value === null || value === '';

function readBeds(body, field, errors) {
    const value = body[field];
    if (isMissing(value)) return null;
    if (!Number.isInteger(value) || value < 0 || value > MAX_BEDS) {
        errors[field] = `must be a whole number from 0 to ${MAX_BEDS}`;
        return null;
    }
    return value;
}

function readChoice(body, field, choices, errors) {
    const value = body[field];
    if (isMissing(value)) return null;
    if (!choices.includes(value)) {
        errors[field] = `must be one of: ${choices.join(', ')}`;
        return null;
    }
    return value;
}

function readCoordinate(body, field, limit, errors) {
    const value = body[field];
    if (isMissing(value)) return null;
    if (typeof value !== 'number' || !(Math.abs(value) <= limit)) {
        errors[field] = `must be a number from -${limit} to ${limit}`;
        return null;
    }
    return value;
}

const isPhone = (text) => /^[0-9+()\-\/, ]+$/.test(text) && /[0-9]/.test(text);

function readFlag(body, field, fallback, errors) {
    const value = body[field] ?? fallback;
    if (typeof value !== 'boolean') errors[field] = 'must be true or false';
    return value;
}

// Returns { contact, errors }; errors is null when the input is valid.
function validateContact(input) {
    const body = input && typeof input === 'object' ? input : {};
    const errors = {};
    const contact = {
        name: readText(body, 'name', { required: true, max: 120 }, errors),
        department: readText(body, 'department', { max: 120 }, errors),
        phone: readText(body, 'phone', { required: true, max: 30 }, errors),
        contact_type: readText(body, 'contact_type', { max: 50 }, errors),
        source: readText(body, 'source', { max: 200 }, errors),
        available: readFlag(body, 'available', true, errors),
        is_verified: readFlag(body, 'is_verified', false, errors)
    };
    if (contact.phone && !isPhone(contact.phone)) errors.phone = 'must be a phone number';
    return { contact, errors: Object.keys(errors).length ? errors : null };
}

// Returns { hospital, errors }; errors is null when the input is valid.
function validateHospital(input) {
    const body = input && typeof input === 'object' ? input : {};
    const errors = {};

    const hospital = {
        name: readText(body, 'name', { required: true, max: 200 }, errors),
        address: readText(body, 'address', { max: 500 }, errors),
        location: readText(body, 'location', { max: 120 }, errors),
        contact_number: readText(body, 'contact_number', { max: 30 }, errors),
        district: readChoice(body, 'district', Object.keys(DISTRICT_STATES), errors),
        pincode: readText(body, 'pincode', { max: 6 }, errors),
        latitude: readCoordinate(body, 'latitude', 90, errors),
        longitude: readCoordinate(body, 'longitude', 180, errors),
        facility_type: readChoice(body, 'facility_type', FACILITY_TYPES, errors),
        ownership: readText(body, 'ownership', { max: 40 }, errors),
        total_beds: readBeds(body, 'total_beds', errors),
        available_beds: readBeds(body, 'available_beds', errors),
        status: readChoice(body, 'status', HOSPITAL_STATUSES, errors),
        is_verified: readFlag(body, 'is_verified', false, errors)
    };
    hospital.state = DISTRICT_STATES[hospital.district] || null;

    if (hospital.contact_number && !isPhone(hospital.contact_number)) {
        errors.contact_number = 'must be a phone number';
    }
    if (hospital.pincode && !/^[1-9][0-9]{5}$/.test(hospital.pincode)) errors.pincode = 'must be 6 digits';
    if (!errors.latitude && !errors.longitude && (hospital.latitude === null) !== (hospital.longitude === null)) {
        errors.latitude = 'and longitude must be given together';
    }
    if (hospital.available_beds !== null && !errors.total_beds) {
        if (hospital.total_beds === null) errors.available_beds = 'needs total_beds as well';
        else if (hospital.available_beds > hospital.total_beds) errors.available_beds = 'cannot be more than total_beds';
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

// Reads ?district= and ?type= (one or more types, separated by commas).
// A missing filter is null, which the SQL treats as "any".
function readHospitalFilters(query) {
    const district = query.district || null;
    if (district !== null && !Object.hasOwn(DISTRICT_STATES, district)) return { error: 'Unknown district' };
    if (!query.type) return { district, types: null };
    const types = typeof query.type === 'string' ? query.type.split(',') : [];
    if (!types.length || !types.every((t) => FACILITY_TYPES.includes(t))) return { error: 'Unknown facility type' };
    return { district, types };
}

function readPosition(query) {
    const isNumber = (v) => typeof v === 'string' && /^-?[0-9]+(\.[0-9]+)?$/.test(v);
    const latitude = Number(query.lat), longitude = Number(query.lon);
    if (!isNumber(query.lat) || !isNumber(query.lon) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        return { error: 'lat and lon must be valid coordinates' };
    }
    return { latitude, longitude };
}

module.exports = { validateHospital, validateContact, isValidId, readListQuery, readHospitalFilters, readPosition };
