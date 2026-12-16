const ADMIN_UID = "iX4sU5eSyiSr5g6RHY4x57fDbrc2";
const express = require('express');
const path = require('path');
const { initializeApp } = require('firebase/app');
const { getFirestore, doc, setDoc, getDocs, collection } = require('firebase/firestore');
const { getAuth, signInWithEmailAndPassword } = require('firebase/auth');
const { deleteDoc } = require('firebase/firestore');
require('dotenv').config();
const pool = require('./db');

const app = express(); // ✅ Lowercase, consistent
app.use(express.json());
app.use(express.static(path.join(__dirname,'..','ecl_frontend')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname,'..', 'ecl_frontend', 'homepage.html'));
});
// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyBRagKBXwNZVRG9ybXRD9cNI_yrbfr_gZc",
  authDomain: "hospitaldb-8af6e.firebaseapp.com",
  projectId: "hospitaldb-8af6e",
  storageBucket: "hospitaldb-8af6e.appspot.com", // ✅ Corrected
  messagingSenderId: "367874392389",
  appId: "1:367874392389:web:f050ecd4d7aaa6c51ebe2c",
  measurementId: "G-SFB0768302"
};

// Initialize Firebase
const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);
const auth = getAuth(firebaseApp);

// Admin login (Note: not secure for production)
app.post('/admin/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await signInWithEmailAndPassword(auth, email, password);
    res.send({ success: true, token: user.user.uid });
  } catch (err) {
    res.status(401).send({ error: "Invalid credentials" });
  }
});

// Add hospital (PostgreSQL is now the source of truth for hospital data)
app.post('/hospitals', async (req, res) => {
  const { token, name, address, beds } = req.body;
  if (!token || token !== ADMIN_UID) {
    return res.status(403).send("Unauthorized");
  }
  const totalBeds = parseInt(beds, 10) || 0;
  try {
    const result = await pool.query(
      `INSERT INTO hospitals (name, address, total_beds, available_beds)
       VALUES ($1, $2, $3, $3)
       RETURNING id`,
      [name, address, totalBeds]
    );
    res.json({ success: true, id: result.rows[0].id });
  } catch (err) {
    console.error('PostgreSQL error (POST /hospitals):', err.message);
    res.status(500).json({ error: "Failed to add hospital" });
  }
});

// Get hospitals
app.get('/hospitals', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, address, total_beds, available_beds, created_at
       FROM hospitals
       ORDER BY id`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('PostgreSQL error (GET /hospitals):', err.message);
    res.status(500).json({ error: "Failed to fetch hospitals" });
  }
});
// DELETE hospital by ID
app.delete('/hospitals/:id', async (req, res) => {
  const token = req.query.token;
  if (!token || token !== ADMIN_UID) {
    return res.status(403).send("Unauthorized");
  }
  const id = req.params.id;
  try {
    const result = await pool.query('DELETE FROM hospitals WHERE id = $1', [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Hospital not found" });
    }
    res.json({ success: true, message: "Hospital deleted!" });
  } catch (err) {
    console.error('PostgreSQL error (DELETE /hospitals/:id):', err.message);
    res.status(500).json({ error: "Failed to delete hospital" });
  }
});


app.listen(3000, () => console.log('🚀 Server running on http://localhost:3000'));

