/**
 * Cloud sync for the 2027 tracker.
 * Same Firebase project and adapter pattern as the rest of the site:
 * anonymous sign-in and Firestore persistent cache.
 * The page still works if this module cannot load.
 */
import { storeConfig } from "../shared/store.config.js";

const SDK = "https://www.gstatic.com/firebasejs/11.10.0";

let starting = null;
let db = null;
let fs = null;
let unsub = null;

function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue;
      out[key] = clean(item);
    }
    return out;
  }
  return value;
}

export function start() {
  if (starting) return starting;
  starting = boot().catch(() => {
    starting = null;
    return false;
  });
  return starting;
}

async function boot() {
  const cfg = storeConfig.firebase || {};
  const { initializeApp, getApps } = await import(`${SDK}/firebase-app.js`);
  const { getAuth, signInAnonymously } = await import(`${SDK}/firebase-auth.js`);
  fs = await import(`${SDK}/firebase-firestore.js`);
  const app = getApps().length ? getApps()[0] : initializeApp({
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain,
    projectId: cfg.projectId,
    storageBucket: cfg.storageBucket,
    messagingSenderId: cfg.messagingSenderId,
    appId: cfg.appId,
  });
  const auth = getAuth(app);
  try {
    db = fs.initializeFirestore(app, {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
    });
  } catch (e) {
    try {
      db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
    } catch (err) {
      db = fs.getFirestore(app);
    }
  }
  await signInAnonymously(auth);
  return true;
}

async function ready() {
  const ok = await start();
  if (!ok || !db || !fs) throw new Error("cloud unavailable");
}

export async function pullBoard(boardId) {
  await ready();
  const snap = await fs.getDoc(fs.doc(db, "resolutionBoards", boardId));
  return snap.exists() ? snap.data() : null;
}

export async function pushBoard(boardId, data) {
  await ready();
  await fs.setDoc(fs.doc(db, "resolutionBoards", boardId), clean(data));
}

export async function listenBoard(boardId, onData) {
  await ready();
  if (unsub) unsub();
  unsub = fs.onSnapshot(fs.doc(db, "resolutionBoards", boardId), (snap) => {
    if (snap.exists()) onData(snap.data());
  });
}
