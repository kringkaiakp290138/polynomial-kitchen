// fb.js — ตัวเชื่อม Firebase (Authentication + Realtime Database)
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, signInAnonymously, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  onAuthStateChanged, signOut,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getDatabase, ref, set, update, get, onValue, push, remove, onDisconnect, runTransaction,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

export const configured = !String(firebaseConfig.apiKey || '').startsWith('ใส่');

let app, auth, db, offset = 0;
if (configured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
  onValue(ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
}

export const fb = {
  set: (p, v) => set(ref(db, p), v),
  update: (p, v) => update(ref(db, p), v),
  get: async (p) => (await get(ref(db, p))).val(),
  on: (p, cb) => onValue(ref(db, p), (s) => cb(s.val())),
  push: (p, v) => push(ref(db, p), v).key,
  remove: (p) => remove(ref(db, p)),
  tx: (p, fn) => runTransaction(ref(db, p), fn),
  onDisconnectSet: (p, v) => onDisconnect(ref(db, p)).set(v),
  now: () => Date.now() + offset,
  anon: () => signInAnonymously(auth),
  login: (e, pw) => signInWithEmailAndPassword(auth, e, pw),
  register: (e, pw) => createUserWithEmailAndPassword(auth, e, pw),
  logout: () => signOut(auth),
  onUser: (cb) => onAuthStateChanged(auth, cb),
};
