// Admin authentication.
// The browser signs in with Firebase and sends its ID token on each request:
//     Authorization: Bearer <token>
// Verifying a token needs only the project id (Google's public keys are fetched
// automatically), so the service account key is not loaded here.
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const firebaseApp = initializeApp({
    projectId: process.env.FIREBASE_PROJECT_ID || 'hospitaldb-8af6e'
});

const verifyFirebaseToken = (token) => getAuth(firebaseApp).verifyIdToken(token);

// `verify` is a parameter so tests can supply known users.
function createRequireAdmin(verify = verifyFirebaseToken) {
    return async function requireAdmin(req, res, next) {
        const match = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') || '');
        if (!match) {
            return res.status(401).json({ error: 'Sign in required' });
        }

        let user;
        try {
            user = await verify(match[1]);
        } catch (err) {
            console.warn('Rejected ID token:', err.code || 'unknown error');
            return res.status(401).json({ error: 'Invalid or expired sign-in' });
        }

        if (user.admin !== true) {
            return res.status(403).json({ error: 'Admin access required' });
        }
        req.user = user;
        next();
    };
}

module.exports = { createRequireAdmin };
