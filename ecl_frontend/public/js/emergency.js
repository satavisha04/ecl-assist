const { api, el, phoneLink } = window.ECL;
const list = document.getElementById('emergencyList');
const status = document.getElementById('emergencyStatus');

const card = (contact) => el('article', { class: 'info-card' },
  el('h3', {}, contact.name),
  contact.department && el('p', {}, contact.department),
  el('p', {}, el('strong', {}, 'Phone: '), phoneLink(contact.phone)),
  el('p', { class: 'data-note' }, contact.is_verified
    ? 'Verified with an official source.'
    : 'Not verified. This may not be a 24-hour emergency line.'));

try {
  const { items } = await api('/emergency-contacts?limit=200');
  list.replaceChildren(...items.map(card));
  status.textContent = '';
} catch (error) {
  status.textContent = `${error.message} You can still call 112.`;
}
