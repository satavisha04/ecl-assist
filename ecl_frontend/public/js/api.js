// Shared helpers for every page that talks to the Express API.
window.ECL = (function () {
  // Express serves the pages itself on port 3000. When a page comes from
  // XAMPP's Apache (port 80/443) the API is on port 3000 of the same machine.
  const viaWebServer = ['', '80', '443'].includes(location.port);
  const apiBase = viaWebServer ? `http://${location.hostname}:3000` : '';

  async function api(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    let response;
    try {
      response = await fetch(apiBase + path, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      throw new Error('Cannot reach the ECL Assist server. Please check that it is running.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const details = Object.entries(data.fields || {}).map(([field, problem]) => `${field.replaceAll('_', ' ')} ${problem}`);
      const error = new Error([data.error || 'Request failed', ...details].join('\n'));
      error.status = response.status;
      throw error;
    }
    return data;
  }

  // Builds an element. Text always goes in as text, never as HTML, so data from
  // the database cannot inject markup.
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false).map(toNode));
    return node;
  }
  const toNode = (c) => (c instanceof Node ? c : document.createTextNode(String(c)));

  const orMissing = (value) => (value === null || value === undefined || value === '' ? 'Not available' : value);

  const FACILITY_TYPES = {
    hospital: 'Hospital', district_hospital: 'District hospital', sub_district_hospital: 'Sub-district hospital',
    community_health_centre: 'Community health centre', primary_health_centre: 'Primary health centre',
    sub_centre: 'Health sub-centre', nursing_home: 'Nursing home', clinic: 'Clinic', other: 'Other'
  };
  const DISTRICTS = ['Bankura', 'Bardhaman', 'Birbhum', 'Deoghar', 'Dhanbad', 'Dumka', 'Godda', 'Jamtara', 'Pakur', 'Purulia'];

  // OpenStreetMap gives no district, so the import estimated one. It can be wrong
  // near borders, so it is labelled until an admin marks the record verified.
  const districtName = (h) => (h.district && h.source === 'openstreetmap' && !h.is_verified
    ? `${h.district} (district estimated)` : h.district);

  // Joins the address parts, leaving out any the address already mentions.
  const fullAddress = (h) => [h.address, h.location, districtName(h), h.state, h.pincode]
    .reduce((text, part) => (!part || text.includes(part) ? text : text ? `${text}, ${part}` : part), '');

  // "(0341) 2520052" -> a link that dials it.
  const phoneLink = (phone) => el('a', { href: `tel:${phone.replace(/[^0-9+]/g, '')}` }, phone);

  // Asks the browser for the user's position. Rounded to about 100 m, which is
  // precise enough to rank hospitals.
  function getPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('This browser cannot share your location. Please search by district.'));
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({ latitude: coords.latitude.toFixed(3), longitude: coords.longitude.toFixed(3) }),
        () => reject(new Error('Your location is not available. Please allow location access, or search by district.')),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    });
  }

  return { api, el, orMissing, fullAddress, phoneLink, getPosition, FACILITY_TYPES, DISTRICTS };
})();
