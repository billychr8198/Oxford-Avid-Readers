/* Source of js/vendor/firebase.js, the only code that talks to Firebase.
   Build (from any folder with `npm i firebase esbuild`):
     npx esbuild tools/firebase-entry.js --bundle --minify --format=iife \
       --target=es2020 --outfile=js/vendor/firebase.js                      */
import { initializeApp } from "firebase/app";
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, signInWithPopup, GoogleAuthProvider,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail,
  signOut, deleteUser, reauthenticateWithCredential, reauthenticateWithPopup, EmailAuthProvider
} from "firebase/auth";
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, deleteDoc, runTransaction, serverTimestamp
} from "firebase/firestore/lite";

let auth, db;
const ref = (uid) => doc(db, "registers", uid);
const read = (snap) => (snap.exists() ? { data: snap.data().data, rev: snap.data().rev } : null);

window.OXFB = {
  init(config, emulator) {
    const app = initializeApp(config);
    auth = getAuth(app);
    auth.useDeviceLanguage();
    db = getFirestore(app);
    if (emulator) {
      connectAuthEmulator(auth, emulator.auth, { disableWarnings: true });
      connectFirestoreEmulator(db, "127.0.0.1", emulator.firestore);
    }
  },
  onUser: (fn) => onAuthStateChanged(auth, fn),
  user: () => auth.currentUser,
  google: () => signInWithPopup(auth, new GoogleAuthProvider()),
  signIn: (email, pass) => signInWithEmailAndPassword(auth, email, pass),
  signUp: (email, pass) => createUserWithEmailAndPassword(auth, email, pass),
  reset: (email) => sendPasswordResetEmail(auth, email),
  signOut: () => signOut(auth),

  load: async (uid) => read(await getDoc(ref(uid))),

  /* decide(remote) returns the text to store, or null to leave it alone. It
     may run more than once if another device writes at the same moment. */
  transact: (uid, decide) => runTransaction(db, async (tx) => {
    const remote = read(await tx.get(ref(uid)));
    const data = decide(remote);
    if (data === null) return remote;
    const rev = remote ? remote.rev + 1 : 1;
    tx.set(ref(uid), { v: 1, rev, data, updatedAt: serverTimestamp() });
    return { data, rev };
  }),

  /* Asks for proof of identity first, so a borrowed phone cannot do this. */
  async deleteAccount(password) {
    const u = auth.currentUser;
    if (u.providerData.some((p) => p.providerId === "password")) {
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password));
    } else await reauthenticateWithPopup(u, new GoogleAuthProvider());
    await deleteDoc(ref(u.uid));
    await deleteUser(u);
  }
};
