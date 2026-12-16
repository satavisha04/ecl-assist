import { watchAdmin, getToken, signOutAdmin } from './firebase.js';

const { api, el, orMissing, fullAddress, FACILITY_TYPES, DISTRICTS } = window.ECL;
const PAGE_SIZE = 25;

const HOSPITAL_FIELDS = [
  { name: 'name', label: 'Hospital name', required: true, maxlength: 200 },
  { name: 'address', label: 'Address', maxlength: 500 },
  { name: 'location', label: 'Town or city', maxlength: 120 },
  { name: 'district', label: 'District', options: ['', ...DISTRICTS] },
  { name: 'pincode', label: 'PIN code', maxlength: 6, inputmode: 'numeric' },
  { name: 'latitude', label: 'Latitude (needed for nearest search)', type: 'number', step: 'any', min: -90, max: 90 },
  { name: 'longitude', label: 'Longitude', type: 'number', step: 'any', min: -180, max: 180 },
  { name: 'contact_number', label: 'Contact number', maxlength: 30 },
  { name: 'facility_type', label: 'Type', options: ['', ...Object.keys(FACILITY_TYPES)], labels: FACILITY_TYPES },
  { name: 'ownership', label: 'Run by (for example ECL or Government)', maxlength: 40 },
  { name: 'total_beds', label: 'Total beds (leave empty if not known)', type: 'number', min: 0, max: 10000 },
  { name: 'available_beds', label: 'Available beds (leave empty if not known)', type: 'number', min: 0, max: 10000 },
  { name: 'status', label: 'Status', options: ['', 'available', 'limited', 'unavailable'] },
  { name: 'is_verified', label: 'Details verified with an official source', options: ['false', 'true'], labels: { false: 'No', true: 'Yes' }, boolean: true }
];

const HOSPITAL_COLUMNS = [
  ['Name', (h) => h.name],
  ['Type', (h) => FACILITY_TYPES[h.facility_type]],
  ['Address', fullAddress],
  ['Beds (available / total)', (h) => `${orMissing(h.available_beds)} / ${orMissing(h.total_beds)}`],
  ['Verified', (h) => (h.is_verified ? 'Yes' : 'No')]
];

const CONTACT_FIELDS = [
  { name: 'name', label: 'Name', required: true, maxlength: 120 },
  { name: 'phone', label: 'Phone', required: true, maxlength: 30 },
  { name: 'department', label: 'Department', maxlength: 120 },
  { name: 'contact_type', label: 'Type (for example ecl, ambulance, national)', maxlength: 50 },
  { name: 'source', label: 'Where this number comes from', maxlength: 200 },
  { name: 'is_verified', label: 'Verified with an official source', options: ['false', 'true'], labels: { false: 'No', true: 'Yes' }, boolean: true },
  { name: 'available', label: 'Show on the site', options: ['true', 'false'], labels: { true: 'Yes', false: 'No' }, boolean: true }
];

const CONTACT_COLUMNS = [
  ['Name', (c) => c.name],
  ['Phone', (c) => c.phone],
  ['Department', (c) => c.department],
  ['Source', (c) => c.source],
  ['Verified', (c) => (c.is_verified ? 'Yes' : 'No')]
];

// One list with search, paging and an add/edit form, for any API collection
// that answers GET with { items, total }.
function createPanel({ mount, title, noun, path, fields, columns, views }) {
  let offset = 0;
  let editingId = null;

  const message = el('p', { class: 'panel-message', role: 'status' });
  const search = el('input', { type: 'search', placeholder: 'Search', 'aria-label': `Search ${title}` });
  const view = views && el('select', { 'aria-label': 'Records to show', onchange: () => { offset = 0; load(); } },
    Object.entries(views).map(([value, text]) => el('option', { value }, text)));
  const tbody = el('tbody');
  const pageInfo = el('span');
  const previous = el('button', { type: 'button', class: 'btn', onclick: () => { offset -= PAGE_SIZE; load(); } }, 'Previous');
  const next = el('button', { type: 'button', class: 'btn', onclick: () => { offset += PAGE_SIZE; load(); } }, 'Next');

  const inputs = {};
  const formTitle = el('h3');
  const form = el('form', { class: 'admin-card', hidden: true, onsubmit: save }, formTitle,
    fields.map((field) => {
      const id = `${noun}-${field.name}`;
      const { name, label, options, labels = {}, boolean, ...attributes } = field;
      inputs[name] = options
        ? el('select', { id }, options.map((o) => el('option', { value: o }, labels[o] || o || 'Not known')))
        : el('input', { id, type: 'text', ...attributes });
      return el('div', { class: 'form-group' }, el('label', { for: id }, label + (field.required ? ' *' : '')), inputs[name]);
    }),
    el('div', { class: 'form-actions' },
      el('button', { type: 'button', class: 'btn', onclick: () => { form.hidden = true; } }, 'Cancel'), ' ',
      el('button', { type: 'submit', class: 'btn' }, `Save ${noun}`)));

  function openForm(item) {
    editingId = item ? item.id : null;
    formTitle.textContent = item ? `Edit ${noun}` : `Add ${noun}`;
    for (const field of fields) {
      inputs[field.name].value = item ? (item[field.name] ?? '') : (field.options ? field.options[0] : '');
    }
    form.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    inputs[fields[0].name].focus({ preventScroll: true });
  }

  function readForm() {
    return Object.fromEntries(fields.map(({ name, type, boolean }) => {
      const value = inputs[name].value.trim();
      if (boolean) return [name, value === 'true'];
      if (value === '') return [name, null];
      return [name, type === 'number' ? Number(value) : value];
    }));
  }

  async function save(event) {
    event.preventDefault();
    await attempt(async () => {
      const token = await getToken();
      await api(editingId ? `${path}/${editingId}` : path, { method: editingId ? 'PUT' : 'POST', body: readForm(), token });
      form.hidden = true;
      await load();
      message.textContent = `Saved ${noun}.`;
    });
  }

  async function remove(item) {
    if (!confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    await attempt(async () => {
      await api(`${path}/${item.id}`, { method: 'DELETE', token: await getToken() });
      await load();
      message.textContent = `Deleted ${noun}.`;
    });
  }

  async function attempt(action) {
    message.textContent = '';
    try { await action(); } catch (error) {
      message.textContent = error.message;
      if (error.status === 401) location.href = 'login.html';
      else alert(error.message);
    }
  }

  async function load() {
    const query = new URLSearchParams({ limit: PAGE_SIZE, offset, q: search.value.trim() });
    try {
      const hidden = view && view.value;
      if (hidden) query.set(hidden, 'false');
      const { items, total } = await api(`${path}?${query}`, { token: hidden ? await getToken() : undefined });
      if (!items.length && offset > 0) { offset = Math.max(0, offset - PAGE_SIZE); return load(); }
      tbody.replaceChildren(...(items.length ? items.map(row) : [el('tr', {}, el('td', { colspan: columns.length + 1 }, 'Nothing found.'))]));
      pageInfo.textContent = total ? ` ${offset + 1} to ${offset + items.length} of ${total} ` : '';
      previous.disabled = offset === 0;
      next.disabled = offset + items.length >= total;
    } catch (error) {
      tbody.replaceChildren(el('tr', {}, el('td', { colspan: columns.length + 1 }, error.message)));
    }
  }

  const row = (item) => el('tr', {},
    columns.map(([, read]) => el('td', {}, orMissing(read(item)))),
    el('td', {}, item.is_protected
      ? el('em', { title: 'Original record: locked until it has been verified' }, 'Protected')
      : [el('button', { type: 'button', class: 'btn', onclick: () => openForm(item) }, 'Edit'), ' ',
         el('button', { type: 'button', class: 'btn-danger', onclick: () => remove(item) }, 'Delete')]));

  let timer;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { offset = 0; load(); }, 300);
  });

  mount.append(
    el('div', { class: 'admin-header' }, el('h2', {}, title),
      el('button', { type: 'button', class: 'btn', onclick: () => openForm(null) }, `Add ${noun}`)),
    message, form,
    el('div', { class: 'admin-card' }, el('div', { class: 'form-group' }, view, search),
      el('div', { class: 'table-scroll' }, el('table', { class: 'data-table' },
        el('thead', {}, el('tr', {}, columns.map(([heading]) => el('th', {}, heading)), el('th', {}, 'Actions'))), tbody)),
      el('div', { class: 'form-actions' }, previous, pageInfo, next)));
  load();
}

let started = false;
watchAdmin((isAdmin) => {
  if (!isAdmin) {
    location.href = 'login.html';
    return;
  }
  if (started) return;
  started = true;
  const main = document.getElementById('adminMain');
  main.replaceChildren();
  createPanel({ mount: main, title: 'Hospitals', noun: 'hospital', path: '/hospitals', fields: HOSPITAL_FIELDS, columns: HOSPITAL_COLUMNS,
    views: { '': 'Hospitals shown on the site', listed: 'Original 459 records (hidden, protected)' } });
  createPanel({ mount: main, title: 'Emergency contacts', noun: 'contact', path: '/emergency-contacts', fields: CONTACT_FIELDS, columns: CONTACT_COLUMNS,
    views: { '': 'Contacts shown on the site', listed: 'Hidden contacts' } });
});

document.getElementById('logoutBtn').addEventListener('click', signOutAdmin);
