const { api, el, orMissing } = window.ECL;
const PAGE_SIZE = 20;
const list = document.getElementById('hospitalList');
const status = document.getElementById('hospitalStatus');
const more = document.getElementById('loadMore');
const form = document.getElementById('hospitalSearch');
let offset = 0;
let latestRequest = 0;

const line = (label, value) => el('p', {}, el('strong', {}, `${label}: `), orMissing(value));

function card(hospital) {
  const beds = hospital.total_beds === null ? null
    : `${orMissing(hospital.available_beds)} available / ${hospital.total_beds} total`;
  return el('article', { class: 'info-card' },
    el('h3', {}, hospital.name),
    line('Address', [hospital.address, hospital.location].filter(Boolean).join(', ')),
    line('Phone', hospital.contact_number),
    line('Beds', beds));
}

async function load(reset) {
  const request = ++latestRequest;
  if (reset) offset = 0;
  status.textContent = 'Loading...';
  more.hidden = true;
  try {
    const query = new URLSearchParams({ q: form.q.value.trim(), limit: PAGE_SIZE, offset });
    const { items, total } = await api(`/hospitals?${query}`);
    if (request !== latestRequest) return; // a newer search has started
    if (reset) list.replaceChildren();
    list.append(...items.map(card));
    offset += items.length;
    status.textContent = total ? `Showing ${offset} of ${total}` : 'No facilities match your search.';
    more.hidden = offset >= total;
  } catch (error) {
    if (request === latestRequest) status.textContent = error.message;
  }
}

form.addEventListener('submit', (event) => { event.preventDefault(); load(true); });
more.addEventListener('click', () => load(false));
load(true);
