const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('estimated districts are labelled until the record is verified', () => {
    const file = path.join(__dirname, '..', '..', 'ecl_frontend', 'public', 'js', 'api.js');
    const context = { window: {}, location: { port: '3000' } };
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), context);
    const { fullAddress } = context.window.ECL;

    const place = { district: 'Bankura', state: 'West Bengal', source: 'openstreetmap', is_verified: false };
    assert.equal(fullAddress(place), 'Bankura (district estimated), West Bengal');
    assert.equal(fullAddress({ ...place, district: 'Bardhaman', is_verified: true }), 'Bardhaman, West Bengal');
    assert.equal(fullAddress({ ...place, source: 'admin' }), 'Bankura, West Bengal');
    assert.equal(fullAddress({ address: 'Churulia Road, Asansol', location: 'Asansol' }), 'Churulia Road, Asansol');
});
