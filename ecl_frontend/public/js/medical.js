const { api, el, orMissing, fullAddress, getPosition, FACILITY_TYPES, DISTRICTS } = window.ECL;
const PAGE_SIZE = 20;
const list = document.getElementById('hospitalList');
const status = document.getElementById('hospitalStatus');
const more = document.getElementById('loadMore');
const form = document.getElementById('hospitalSearch');
let offset = 0;
let latestRequest = 0;

form.district.append(...DISTRICTS.map((d) => el('option', { value: d }, d)));

const line = (label, value) => el('p', {}, el('strong', {}, `${label}: `), orMissing(value));

function card(hospital) {
  const { latitude, longitude, distance_km: distance } = hospital;
  const beds = hospital.total_beds === null ? null
    : `${orMissing(hospital.available_beds)} available / ${hospital.total_beds} total`;
  return el('article', { class: 'info-card' },
    el('h3', {}, hospital.name),
    distance !== undefined && line('Distance', `${distance} km in a straight line`),
    line('Type', [FACILITY_TYPES[hospital.facility_type], hospital.ownership].filter(Boolean).join(', ')),
    line('Address', fullAddress(hospital)),
    line('Phone', hospital.contact_number),
    line('Beds', beds),
    latitude !== null && el('p', {}, el('a', {
      href: `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`, target: '_blank', rel: 'noopener noreferrer'
    }, 'Get directions')),
    el('p', { class: 'data-note' }, hospital.is_verified ? 'Details verified.' : 'Details not verified. Please confirm before travelling.'));
}

// Runs a request and shows its result, unless a newer one has started since.
async function show(loading, request) {
  const id = ++latestRequest;
  status.textContent = loading;
  more.hidden = true;
  try {
    const apply = await request();
    if (id === latestRequest) apply();
  } catch (error) {
    if (id === latestRequest) status.textContent = error.message;
  }
}

function search(reset) {
  if (reset) offset = 0;
  const query = new URLSearchParams({
    q: form.q.value.trim(), district: form.district.value, type: form.type.value, limit: PAGE_SIZE, offset
  });
  return show('Loading...', async () => {
    const { items, total } = await api(`/hospitals?${query}`);
    return () => {
      if (reset) list.replaceChildren();
      list.append(...items.map(card));
      offset += items.length;
      status.textContent = total ? `Showing ${offset} of ${total}` : 'No facilities match your search.';
      more.hidden = offset >= total;
    };
  });
}

function nearest() {
  return show('Finding your location...', async () => {
    const { latitude, longitude } = await getPosition();
    const query = new URLSearchParams({ lat: latitude, lon: longitude, type: form.type.value, limit: 10 });
    const { items } = await api(`/hospitals/nearest?${query}`);
    return () => {
      list.replaceChildren(...items.map(card));
      status.textContent = items.length && items[0].distance_km > 100
        ? 'You seem to be outside the ECL region. These are the closest facilities we have listed.'
        : `${items.length} nearest facilities. Places without a mapped location are not included.`;
    };
  });
}

form.addEventListener('submit', (event) => { event.preventDefault(); search(true); });
form.district.addEventListener('change', () => search(true));
form.type.addEventListener('change', () => search(true));
document.getElementById('nearMe').addEventListener('click', nearest);
more.addEventListener('click', () => search(false));
search(true);
