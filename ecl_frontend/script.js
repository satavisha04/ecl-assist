// ======================
// PUBLIC - Fetch hospitals
// ======================

function fetchHospitals() {
  fetch('/hospitals')
    .then(res => res.json())
    .then(hospitals => {
      const list = document.getElementById('hospital-list');
      list.innerHTML = ''; // Clear old list if any

      hospitals.forEach(hospital => {
        const div = document.createElement('div');
        div.innerHTML = `
          <h3>${hospital.name}</h3>
          <p>Address: ${hospital.address}</p>
          <p>Beds: ${hospital.beds}</p>
        `;
        list.appendChild(div);
      });
    })
    .catch(err => console.error('Error fetching hospitals:', err));
}

// ======================
// ADMIN - Login
// ======================

function adminLogin() {
  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value.trim();

  if (!email || !password) {
    alert('Please enter both email and password.');
    return;
  }

  fetch('/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ email, password })
  })
  .then(res => res.json())
  .then(data => {
    if (data.success) {
      localStorage.setItem('token', data.token);
      alert('Login successful!');
      // Optional: Redirect to dashboard
      // window.location.href = '/admin-dashboard.html';
    } else {
      alert('Login failed: ' + (data.error || 'Invalid credentials.'));
    }
  })
  .catch(err => console.error('Login error:', err));
}

// ======================
// ADMIN - Add Hospital
// ======================

function addHospital() {
  const token = localStorage.getItem('token');
  if (!token) {
    alert('Please log in first.');
    return;
  }

  const name = document.getElementById('hospitalName').value.trim();
  const address = document.getElementById('hospitalAddress').value.trim();
  const beds = parseInt(document.getElementById('hospitalBeds').value.trim(), 10);

  if (!name || !address || isNaN(beds)) {
    alert('Please enter valid hospital details.');
    return;
  }

  fetch('/hospitals', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ token, name, address, beds })
  })
  .then(res => res.text())
  .then(message => {
    alert(message);
    // Optionally clear form
    document.getElementById('hospitalName').value = '';
    document.getElementById('hospitalAddress').value = '';
    document.getElementById('hospitalBeds').value = '';
  })
  .catch(err => console.error('Add hospital error:', err));
}

// ======================
// Optional: Logout function
// ======================

function adminLogout() {
  localStorage.removeItem('token');
  alert('Logged out!');
  // Optionally redirect
  // window.location.href = '/admin.html';
}
