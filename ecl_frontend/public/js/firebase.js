// Firebase is used only for admin sign-in. The web apiKey is public by design.
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/9.22.2/firebase-auth.js";

const auth = getAuth(initializeApp({
  apiKey: "AIzaSyBRagKBXwNZVRG9ybXRD9cNI_yrbfr_gZc",
  authDomain: "hospitaldb-8af6e.firebaseapp.com",
  projectId: "hospitaldb-8af6e",
  appId: "1:367874392389:web:f050ecd4d7aaa6c51ebe2c"
}));

const isAdmin = async (user) => (await user.getIdTokenResult()).claims.admin === true;

// Signs in, or throws. Non-admin accounts are signed straight out again.
export async function signInAdmin(email, password) {
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  if (!(await isAdmin(user))) {
    await signOut(auth);
    throw new Error('This account is not an administrator.');
  }
}

// Calls back with true or false whenever the sign-in state changes.
export function watchAdmin(callback) {
  onAuthStateChanged(auth, async (user) => callback(Boolean(user) && await isAdmin(user).catch(() => false)));
}

// Firebase renews the token itself when it is close to expiring.
export const getToken = () => auth.currentUser.getIdToken();
export const signOutAdmin = () => signOut(auth);
