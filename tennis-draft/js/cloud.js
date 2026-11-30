// Shared Firebase boot for 6–0 6–0. The web config matches shared/store.config.js.
// It is not a secret. Anonymous sign-in is already enabled on boki-games.
//
// Facebook stays off until a Meta app id is added in the Firebase console.
// Email link (passwordless) is free. Phone sign-in is not: SMS is billed.
// Photo upload is not wired: Firebase Storage needs the Blaze plan.
// Avatar objects use kind "builtin" | "provider", and can later grow "upload".

const SDK = "https://www.gstatic.com/firebasejs/11.10.0";

const firebaseConfig = {
  apiKey: "AIzaSyAFwL_ldrdUFjy6oSAuaen79GCQfPDo86Y",
  authDomain: "boki-games.firebaseapp.com",
  projectId: "boki-games",
  storageBucket: "boki-games.firebasestorage.app",
  messagingSenderId: "1075568553770",
  appId: "1:1075568553770:web:584e91ed74d4f5a24d3853",
};

export const AUTH_PROVIDERS = {
  google: true,
  facebook: false,
  email: true,
};

let boot = null;
let db = null;
let fs = null;
let auth = null;

export async function cloud() {
  if (!boot) {
    boot = (async () => {
      const { initializeApp, getApps } = await import(`${SDK}/firebase-app.js`);
      const authSdk = await import(`${SDK}/firebase-auth.js`);
      fs = await import(`${SDK}/firebase-firestore.js`);
      const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      try {
        db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
      } catch {
        db = fs.getFirestore(app);
      }
      auth = authSdk.getAuth(app);
      try {
        await authSdk.getRedirectResult(auth);
      } catch { /* the player can try the popup again */ }
      if (!auth.currentUser) await authSdk.signInAnonymously(auth);
      return true;
    })().catch((error) => {
      boot = null;
      throw error;
    });
  }
  await boot;
  return { db, fs, auth, user: auth.currentUser, uid: auth.currentUser ? auth.currentUser.uid : null, sdk: SDK };
}

export function currentUid() {
  return auth && auth.currentUser ? auth.currentUser.uid : null;
}
