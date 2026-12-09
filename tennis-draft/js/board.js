// ATP / WTA / combined leaderboard. Scores are written with the profile
// update, in one transaction. This module only reads.

import { cloud, currentUid } from "./cloud.js";

const COLLECTION = "tennisDraftScores";
const CACHE_KEY = "tennis-draft-board-v1";

export const TOURS = ["ATP", "WTA", "COMBINED"];

let db = null;
let fs = null;

export { currentUid };

export function isTestName(name) {
  return String(name || "").toLowerCase().includes("test");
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
  const ready = await cloud();
  db = ready.db;
  fs = ready.fs;
}

function rowFromDoc(docSnap) {
  const data = docSnap.data() || {};
  const created = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate().toISOString() : null;
  return {
    id: docSnap.id,
    tour: data.tour === "WTA" ? "WTA" : "ATP",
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

async function withProfileNames(rows) {
  const ids = [...new Set(rows.map((row) => row.uid).filter(Boolean))];
  if (!ids.length) return rows;
  const names = new Map();
  await Promise.all(ids.map(async (uid) => {
    try {
      const snap = await fs.getDoc(fs.doc(db, "users", uid));
      const name = snap.exists() ? String(snap.data().displayName || "").trim() : "";
      if (name) names.set(uid, name);
    } catch { /* keep the name stored on the score */ }
  }));
  if (!names.size) return rows;
  return rows.map((row) => {
    const name = names.get(row.uid);
    return name ? { ...row, name } : row;
  });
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
    const mapped = await withProfileNames(snaps.docs.map(rowFromDoc));
    const all = visible(mapped.filter((row) => combined || row.tour === tour))
      .sort((a, b) => b.score - a.score || String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 50);
    const weekStart = startOfUtcWeek().toISOString();
    const week = all
      .filter((row) => row.createdAt && row.createdAt >= weekStart)
      .slice(0, 100);
    // The all-time query is only the top 100, so a quiet week can hide
    // mid-table scores from this week. Pull a recent slice and merge.
    let recent = [];
    try {
      const recentSnap = await fs.getDocs(fs.query(col, fs.orderBy("createdAt", "desc"), fs.limit(200)));
      recent = visible((await withProfileNames(recentSnap.docs.map(rowFromDoc))).filter((row) => (combined || row.tour === tour) && row.createdAt && row.createdAt >= weekStart));
    } catch { /* the top-100 week slice still stands */ }
    const weekMap = new Map();
    for (const row of [...week, ...recent]) weekMap.set(row.id, row);
    const weekRows = [...weekMap.values()]
      .sort((a, b) => b.score - a.score || String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 100);
    const payload = { tour, allTime: all, week: weekRows, uid: currentUid(), offline: false };
    saveBoardCache(payload);
    return payload;
  } catch (error) {
    if (cachedTour) return { ...cachedTour, uid: currentUid(), offline: true, error: error && error.code };
    return { tour, allTime: [], week: [], uid: currentUid(), offline: true, error: error && error.code };
  }
}
