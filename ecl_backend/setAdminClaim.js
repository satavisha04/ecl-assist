// setAdminClaim.js
const admin = require('firebase-admin');

// Path to your downloaded service account key JSON
const serviceAccount = require('./serviceAccountKey.json');

// Initialize the Firebase Admin SDK
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

// Replace this with the Firebase UID of the user you want to make admin
const uid = 'iX4sU5eSyiSr5g6RHY4x57fDbrc2'; 

// Add the custom claim
admin.auth().setCustomUserClaims(uid, { admin: true })
  .then(() => {
    console.log(`✅ Success! Custom admin claim set for user: ${uid}`);
    process.exit();
  })
  .catch(error => {
    console.error(`❌ Error setting custom claim:`, error);
    process.exit(1);
  });
