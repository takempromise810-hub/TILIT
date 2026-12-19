import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import { getAnalytics, isSupported } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-analytics.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc
} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "AIzaSyAPIORXi0DcCfEqOwxI4axHSJDq3dNF_HU",
  authDomain: "tilit-5e33c.firebaseapp.com",
  projectId: "tilit-5e33c",
  storageBucket: "tilit-5e33c.firebasestorage.app",
  messagingSenderId: "967432524435",
  appId: "1:967432524435:web:167b794b5cb5ee59937366",
  measurementId: "G-0TL8ZE10E3"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const analyticsPromise = isSupported()
  .then(ok => (ok ? getAnalytics(app) : null))
  .catch(() => null);

const toB64Url = buf =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromB64Url = str => {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob((str + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};

export async function enrollOrVerifySensor(uid, label = 'TILIT Champion') {
  if (!window.PublicKeyCredential || window.isSecureContext === false) {
    throw new Error('HTTPS or localhost is required for sensor biometrics.');
  }
  const ref = doc(db, 'users', uid, 'security', 'passkey');
  const snap = await getDoc(ref);
  const challenge = crypto.getRandomValues(new Uint8Array(32));

  if (!snap.exists()) {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'TILIT', id: location.hostname },
        user: {
          id: new TextEncoder().encode(uid),
          name: `${uid}@tilit.local`,
          displayName: label
        },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required'
        },
        timeout: 60000
      }
    });
    const credId = toB64Url(cred.rawId);
    await setDoc(ref, { credId, enrolledAt: Date.now() }, { merge: true });
    return { mode: 'enrolled', credId };
  }

  const { credId } = snap.data();
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: fromB64Url(credId), transports: ['internal'] }],
      userVerification: 'required',
      timeout: 60000
    }
  });
  return { mode: 'verified', credId: toB64Url(assertion.rawId) };
}

export function watchAuth(cb) {
  return onAuthStateChanged(auth, cb);
}

export function loginEmail(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function registerEmail(email, password) {
  return createUserWithEmailAndPassword(auth, email, password);
}

export function logoutUser() {
  return signOut(auth);
}
