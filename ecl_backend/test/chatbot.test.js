const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const file = path.join(__dirname, '..', '..', 'ecl_frontend', 'public', 'js', 'chatbot-intents.js');
const load = () => import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(file, 'utf8'))}`);

test('messages reach the right topic', async () => {
    const { findIntent } = await load();
    const cases = {
        'which hospital is near me': 'hospital', 'Nearest hospital': 'hospital', 'is this a doctor machine': 'hospital',
        'Emergency contacts': 'emergency', 'hi, there was an accident': 'emergency', 'help my friend is bleeding': 'emergency',
        'someone is injured near the hospital': 'emergency', 'medical emergency': 'emergency', 'help number': 'emergency',
        'Injury claim process': 'claim', 'compensation after an accident': 'claim', 'injury': 'claim',
        'Safety protocols': 'safety', 'Hi': 'greeting', 'help': 'help', 'machine': 'unknown', '???': 'unknown'
    };
    for (const [message, intent] of Object.entries(cases)) assert.equal(findIntent(message), intent, message);
});

test('places are picked out of a question', async () => {
    const { findPlace, wantsNearest } = await load();
    assert.equal(findPlace('hospitals in Durgapur please'), 'Durgapur');
    assert.equal(findPlace('doctor near Asansol'), 'Asansol');
    assert.equal(findPlace('hospital near me'), null);
    assert.equal(findPlace('hospital near my house'), null);
    assert.ok(wantsNearest('which hospital is near me'));
});
