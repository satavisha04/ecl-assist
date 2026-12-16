import { findIntent, findPlace, wantsNearest } from './chatbot-intents.js';

const { api, el, fullAddress, phoneLink, getPosition, DISTRICTS } = window.ECL;
const HOSPITAL_TYPES = 'hospital,district_hospital,sub_district_hospital,nursing_home';
const messages = document.getElementById('messages');
const input = document.getElementById('user-input');

const CALL_112 = "In an emergency call 112, India's national emergency number.";
const TOPICS = '- Emergency contacts\n- Nearest hospital, or hospitals in a town or district\n- Injury claim process\n- Safety protocols';

function addMessage(className, ...content) {
  messages.append(el('div', { class: className }, ...content));
  messages.scrollTop = messages.scrollHeight;
}

const hospitalItem = (h) => el('li', {},
  el('strong', {}, h.name), h.distance_km === undefined ? '' : ` (${h.distance_km} km)`, el('br'),
  fullAddress(h), h.contact_number && [el('br'), phoneLink(h.contact_number)]);

const hospitalList = (intro, items) => [intro, el('ul', {}, items.map(hospitalItem)), 'Details may be out of date. See the Medical page for more.'];

async function emergencyAnswer() {
  try {
    const { items } = await api('/emergency-contacts?limit=10');
    return [CALL_112, el('ul', {}, items.filter((c) => c.phone !== '112').map((c) =>
      el('li', {}, `${c.name}: `, phoneLink(c.phone), c.is_verified ? '' : ' (not verified)')))];
  } catch {
    return [`${CALL_112}\nOther contacts cannot be loaded right now.`];
  }
}

async function hospitalAnswer(message) {
  const district = DISTRICTS.find((d) => message.toLowerCase().includes(d.toLowerCase()));
  const place = district || findPlace(message);
  if (place) {
    const query = new URLSearchParams({ type: HOSPITAL_TYPES, limit: 5, ...(district ? { district } : { q: place }) });
    const { items, total } = await api(`/hospitals?${query}`);
    return items.length
      ? hospitalList(`${total} found for "${place}". Here are ${items.length}:`, items)
      : [`I found no hospital for "${place}". Try a district such as ${DISTRICTS.slice(0, 4).join(', ')}.`];
  }

  let problem = '';
  if (wantsNearest(message)) {
    try {
      const { latitude, longitude } = await getPosition();
      const { items } = await api(`/hospitals/nearest?lat=${latitude}&lon=${longitude}&type=${HOSPITAL_TYPES}&limit=3`);
      return hospitalList('Nearest to you, in a straight line:', items);
    } catch (error) {
      problem = `${error.message}\n`;
    }
  }
  const { items } = await api(`/hospitals?q=${encodeURIComponent('(ECL)')}&limit=5`);
  return hospitalList(`${problem}ECL hospitals I know of. You can also ask for "hospitals in Dhanbad".`, items);
}

const ANSWERS = {
  emergency: emergencyAnswer,
  hospital: hospitalAnswer,
  claim: () => ['Injury claim process:\n1. Report to your supervisor immediately\n2. Visit an ECL hospital for treatment\n3. Fill Form A-1 within 24 hours\n4. Submit it to HR with the medical reports\n\nThis is general guidance. Please confirm the form and deadline with your HR office.'],
  safety: () => ['Basic safety protocols:\n1. Always wear PPE\n2. Follow all warning signs\n3. Attend safety training regularly\n4. Report unsafe conditions immediately'],
  greeting: () => ["Hello! I'm the ECL Assist bot. You can ask me about:\n" + TOPICS],
  help: () => [`${CALL_112}\nI can tell you about:\n${TOPICS}`],
  unknown: () => [`Sorry, I didn't understand that. ${CALL_112}\nYou can ask me about:\n${TOPICS}`]
};

async function ask(message) {
  addMessage('user-message', message);
  try {
    addMessage('bot-message', ...await ANSWERS[findIntent(message)](message));
  } catch (error) {
    addMessage('bot-message', `${error.message}\n${CALL_112}`);
  }
}

document.getElementById('quick-replies').append(
  ...['Emergency contacts', 'Nearest hospital', 'Injury claim process', 'Safety protocols']
    .map((text) => el('button', { type: 'button', onclick: () => ask(text) }, text)));

document.getElementById('chat-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const message = input.value.trim();
  input.value = '';
  if (message) ask(message);
});

addMessage('bot-message', `Welcome to ECL Assist! How can I help you today?\n${CALL_112}`);
