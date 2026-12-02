// ATP / WTA leaderboard on the existing boki-games Firebase project.
// Anonymous sign-in is already enabled. WTA is accepted by the rules and
// reserved in the UI; this build only submits ATP scores.
//
// The public web config matches shared/store.config.js. It is not a secret.

import { hasDuplicatePlayer } from "./engine.js";

const SDK = "https://www.gstatic.com/firebasejs/11.10.0";
const COLLECTION = "tennisDraftScores";
const CACHE_KEY = "tennis-draft-board-v1";
const NAME_KEY = "tennis-draft-player-name";

const firebaseConfig = {
  apiKey: "AIzaSyAFwL_ldrdUFjy6oSAuaen79GCQfPDo86Y",
  authDomain: "boki-games.firebaseapp.com",
  projectId: "boki-games",
  storageBucket: "boki-games.firebasestorage.app",
  messagingSenderId: "1075568553770",
  appId: "1:1075568553770:web:584e91ed74d4f5a24d3853",
};

export const TOURS = ["ATP", "WTA"];

let boot = null;
let db = null;
let fs = null;
let uid = null;

export function isTestName(name) {
  return String(name || "").toLowerCase().includes("test");
}

export function rememberedName() {
  try {
    return localStorage.getItem(NAME_KEY) || "";
  } catch {
    return "";
  }
}

export function rememberName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch { /* private mode */ }
}

export function loadBoardCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.allTime)) return null;
    return data;
  } catch {
    return null;
  }
}

function saveBoardCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...data, savedAt: Date.now() }));
  } catch { /* ignore */ }
}

export function startOfUtcWeek(now = new Date()) {
  const day = now.getUTCDay() || 7;
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - (day - 1));
  return start;
}

async function ensure() {
  if (boot) return boot;
  boot = (async () => {
    const { initializeApp, getApps } = await import(`${SDK}/firebase-app.js`);
    const { getAuth, signInAnonymously } = await import(`${SDK}/firebase-auth.js`);
    fs = await import(`${SDK}/firebase-firestore.js`);
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    try {
      db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
    } catch {
      db = fs.getFirestore(app);
    }
    const auth = getAuth(app);
    const cred = await signInAnonymously(auth);
    uid = cred.user.uid;
    return true;
  })().catch((error) => {
    boot = null;
    throw error;
  });
  return boot;
}

function rowFromDoc(docSnap) {
  const data = docSnap.data() || {};
  const created = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate().toISOString() : null;
  return {
    id: docSnap.id,
    tour: data.tour || "ATP",
    name: data.name || "",
    score: Number(data.score) || 0,
    wins: Number(data.wins) || 0,
    losses: Number(data.losses) || 0,
    slams: Number(data.slams) || 0,
    masters: Number(data.masters) || 0,
    record: data.record || "",
    build: Array.isArray(data.build) ? data.build : [],
    createdAt: created,
    uid: data.uid || "",
  };
}

function visible(rows) {
  return rows.filter((row) => row.name && !isTestName(row.name));
}

export async function loadLeaderboard(tour = "COMBINED") {
  const cached = loadBoardCache();
  const cachedTour = cached && cached.tour === tour ? cached : null;
  const combined = tour === "COMBINED";
  try {
    await ensure();
    const col = fs.collection(db, COLLECTION);
    let snaps;
    try {
      snaps = combined
        ? await fs.getDocs(fs.query(col, fs.orderBy("score", "desc"), fs.limit(100)))
        : await fs.getDocs(fs.query(
          col,
          fs.where("tour", "==", tour),
          fs.orderBy("score", "desc"),
          fs.limit(100),
        ));
    } catch {
      snaps = await fs.getDocs(fs.query(col, fs.orderBy("score", "desc"), fs.limit(160)));
    }
    const all = visible(snaps.docs.map(rowFromDoc).filter((row) => combined || row.tour === tour))
      .sort((a, b) => b.score - a.score || String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 100);
    const weekStart = startOfUtcWeek().toISOString();
    const week = all
      .filter((row) => row.createdAt && row.createdAt >= weekStart)
      .slice(0, 100);
    // The all-time query is only the top 100, so a quiet week can hide
    // mid-table scores from this week. Pull a recent slice and merge.
    let recent = [];
    try {
      const recentSnap = await fs.getDocs(fs.query(col, fs.orderBy("createdAt", "desc"), fs.limit(200)));
      recent = visible(recentSnap.docs.map(rowFromDoc).filter((row) => (combined || row.tour === tour) && row.createdAt && row.createdAt >= weekStart));
    } catch { /* the top-100 week slice still stands */ }
    const weekMap = new Map();
    for (const row of [...week, ...recent]) weekMap.set(row.id, row);
    const weekRows = [...weekMap.values()]
      .sort((a, b) => b.score - a.score || String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 100);
    const payload = { tour, allTime: all, week: weekRows, uid, offline: false };
    saveBoardCache(payload);
    return payload;
  } catch (error) {
    if (cachedTour) return { ...cachedTour, uid, offline: true, error: error && error.code };
    return { tour, allTime: [], week: [], uid, offline: true, error: error && error.code };
  }
}

export async function submitScore(entry) {
  await ensure();
  const name = String(entry.name || "").trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 20) throw new Error("Name must be 1 to 20 characters");
  const score = Math.round(Number(entry.score));
  if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error("Score is out of range");
  if (hasDuplicatePlayer((entry.build || []).map((slot) => ({ name: slot.player || slot.name })))) {
    throw new Error("Each player can be drafted once");
  }
  const id = `atp_${uid}_${String(entry.resultId || Date.now()).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40)}`;
  const doc = {
    tour: "ATP",
    name,
    score,
    wins: Math.round(Number(entry.wins) || 0),
    losses: Math.round(Number(entry.losses) || 0),
    slams: Math.round(Number(entry.slams) || 0),
    masters: Math.round(Number(entry.masters) || 0),
    record: String(entry.record || "").slice(0, 12),
    build: (entry.build || []).slice(0, 9).map((slot) => ({
      attr: String(slot.attr || "").slice(0, 12),
      player: String(slot.player || slot.name || "").slice(0, 40),
      era: String(slot.era || "").slice(0, 20),
      surface: slot.surface,
      rating: Math.round(Number(slot.rating) || 0),
    })).sort((a, b) => (a.player < b.player ? -1 : a.player > b.player ? 1 : 0)),
    createdAt: fs.serverTimestamp(),
    uid,
  };
  await fs.setDoc(fs.doc(db, COLLECTION, id), doc);
  rememberName(name);
  return { id, uid, name, testName: isTestName(name) };
}

export function currentUid() {
  return uid;
}
