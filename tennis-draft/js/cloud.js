// Shared Firebase boot for 6–0 6–0. The web config matches shared/store.config.js.
// It is not a secret. Anonymous sign-in is already enabled on boki-games.
//
// Google and Facebook are both on. The Meta app id is set in Firebase.
// There is no Apple sign-in and nothing here is billed.

const SDK = "https://www.gstatic.com/firebasejs/11.10.0";

const firebaseConfig = {
  apiKey: "AIzaSyAFwL_ldrdUFjy6oSAuaen79GCQfPDo86Y",
  authDomain: "boki-games.firebaseapp.com",
  projectId: "boki-games",
  storageBucket: "boki-games.firebasestorage.app",
  messagingSenderId: "1075568553770",
  appId: "1:1075568553770:web:584e91ed74d4f5a24d3853",
};

export const GOOGLE_ENABLED = true;
export const FACEBOOK_ENABLED = false;

let boot = null;
let db = null;
let fs = null;
let auth = null;
let redirectResult = null;
let redirectError = null;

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
        redirectResult = await authSdk.getRedirectResult(auth);
      } catch (error) {
        redirectError = error;
      }
      if (!auth.currentUser) await authSdk.signInAnonymously(auth);
      return true;
    })().catch((error) => {
      boot = null;
      throw error;
    });
  }
  await boot;
  return {
    db, fs, auth, sdk: SDK,
    user: auth.currentUser,
    uid: auth.currentUser ? auth.currentUser.uid : null,
    redirectResult, redirectError,
  };
}

export function clearRedirect() {
  redirectResult = null;
  redirectError = null;
}

export function currentUid() {
  return auth && auth.currentUser ? auth.currentUser.uid : null;
}
