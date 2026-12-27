/**
 * Async storage for the shared player directory, Riki Tiki history,
 * Tablice history, and chess results.
 *
 * localStorage is the offline cache. When Firebase is configured and this
 * runs in a browser, the same records are merged with Firestore.
 * In-progress games stay on the device.
 */
import { storeConfig } from "./store.config.js";

export const STORE_KEYS = {
  players: "boki-players-v1",
  riki: "rikki-tikki-v2",
  rikiV1: "rikki-tikki-v1",
  chessResults: "boki-chess-results-v1",
  chessSeries: "boki-chess-series-v1",
  tablice: "boki-tablice-v1",
  meta: "boki-store-meta",
};

export function normaliseName(name) {
  return String(name ?? "").trim().replace(/\s+/g, " ");
}

export function nameKey(name) {
  return normaliseName(name).toLowerCase();
}

function cacheGet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function cacheSet(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function stamp(name) {
  const next = cacheGet(STORE_KEYS.meta) || {};
  next[name] = Date.now();
  cacheSet(STORE_KEYS.meta, next);
}

let cloudOverride = null;
let cloudStartTimeoutMs = 8000;
let cloudSynced = false;

function cloudOn() {
  if (cloudOverride) return true;
  return storeConfig.backend === "firebase"
    && storeConfig.firebase
    && storeConfig.firebase.projectId
    && typeof window !== "undefined";
}

let cloudApi = null;
function firebaseApi() {
  if (cloudOverride) return Promise.resolve(cloudOverride);
  if (!cloudApi) cloudApi = import("./firebase.js");
  return cloudApi;
}

/** Test-only: inject a fake Firebase adapter and reset boot state. */
export function useCloudApiForTests(api, options = {}) {
  cloudOverride = api || null;
  bootPromise = null;
  cloudSynced = false;
  cloudStartTimeoutMs = options.timeoutMs || 8000;
}

function preferName(prev, next) {
  const caps = (s) => (String(s).match(/[A-Z]/g) || []).length;
  return caps(next) > caps(prev) ? next : prev;
}

export function mergeById(localList, remoteList) {
  const map = new Map();
  const put = (item) => {
    if (!item || !item.id) return;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
      return;
    }
    if (item.removed && !prev.removed) {
      map.set(item.id, { ...prev, ...item });
      return;
    }
    if ((item.updatedAt || 0) >= (prev.updatedAt || 0)) map.set(item.id, { ...prev, ...item });
  };
  (localList || []).forEach(put);
  (remoteList || []).forEach(put);
  return [...map.values()];
}

export function mergePlayers(localList, remoteList) {
  const map = new Map();
  for (const player of [...(localList || []), ...(remoteList || [])]) {
    if (!player || !player.nameKey) continue;
    const prev = map.get(player.nameKey);
    if (!prev) {
      map.set(player.nameKey, player);
      continue;
    }
    const newer = (player.updatedAt || 0) >= (prev.updatedAt || 0) ? player : prev;
    const older = newer === player ? prev : player;
    map.set(player.nameKey, {
      ...older,
      ...newer,
      name: preferName(prev.name, player.name),
      chesscom: newer.chesscom || older.chesscom || null,
      pieceStyle: newer.pieceStyle || older.pieceStyle || undefined,
      id: prev.id || player.id,
    });
  }
  return [...map.values()];
}

function mergeTablice(local, remoteProfiles, remoteMatches) {
  const base = local && typeof local === "object" ? { ...local } : { version: 1, profiles: [], matches: [] };
  base.profiles = mergeById(base.profiles, remoteProfiles).filter((p) => p && p.id && p.name);
  base.matches = mergeById(base.matches, remoteMatches).filter((m) => m && m.id && Array.isArray(m.players));
  base.matches.sort((a, b) => String(b.endedAt || "").localeCompare(String(a.endedAt || "")));
  if (!base.version) base.version = 1;
  return base;
}

function profileRank(profile) {
  const created = Date.parse(profile && profile.createdAt ? profile.createdAt : "") || Number.MAX_SAFE_INTEGER;
  return [profile && profile.removed ? 1 : 0, created, String(profile && profile.id || "")];
}

function betterProfile(a, b) {
  const left = profileRank(a);
  const right = profileRank(b);
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] < right[i]) return a;
    if (right[i] < left[i]) return b;
  }
  return a;
}

/** Two devices can mint different ids for the same name. Keep one live profile and point matches at it. */
function collapseRikiByName(base) {
  const profiles = Array.isArray(base.profiles) ? base.profiles : [];
  const liveByKey = new Map();
  for (const profile of profiles) {
    if (!profile || !profile.id || !profile.name || profile.removed) continue;
    const key = nameKey(profile.name);
    const prev = liveByKey.get(key);
    liveByKey.set(key, prev ? betterProfile(prev, profile) : profile);
  }
  const remap = new Map();
  const now = Date.now();
  base.profiles = profiles.map((profile) => {
    if (!profile || !profile.id || !profile.name || profile.removed) return profile;
    const canonical = liveByKey.get(nameKey(profile.name));
    if (!canonical || canonical.id === profile.id) return profile;
    remap.set(profile.id, canonical.id);
    return { ...profile, removed: true, updatedAt: Math.max(now, (profile.updatedAt || 0) + 1) };
  });
  if (!remap.size) return base;
  const mapId = (id) => (id && remap.get(id)) || id;
  base.matches = (base.matches || []).map((match) => {
    if (!match) return match;
    let changed = false;
    const players = (match.players || []).map((player) => {
      if (!player || !player.id || !remap.has(player.id)) return player;
      changed = true;
      return { ...player, id: remap.get(player.id) };
    });
    const winnerIds = Array.isArray(match.winnerIds)
      ? match.winnerIds.map((id) => {
        const next = mapId(id);
        if (next !== id) changed = true;
        return next;
      })
      : match.winnerIds;
    if (!changed) return match;
    return { ...match, players, winnerIds, updatedAt: Math.max(now, (match.updatedAt || 0) + 1) };
  });
  if (Array.isArray(base.setupSeats)) {
    base.setupSeats = base.setupSeats.map((seat) => {
      if (!seat || !seat.profileId || !remap.has(seat.profileId)) return seat;
      return { ...seat, profileId: remap.get(seat.profileId) };
    });
  }
  if (base.game && Array.isArray(base.game.profileIds)) {
    base.game = { ...base.game, profileIds: base.game.profileIds.map(mapId) };
  }
  return base;
}

export function mergeRiki(local, remoteProfiles, remoteMatches) {
  const base = local && typeof local === "object" ? { ...local } : { version: 2, profiles: [], matches: [] };
  base.profiles = mergeById(base.profiles, remoteProfiles).filter((p) => p && p.id && p.name);
  base.matches = mergeById(base.matches, remoteMatches).filter((m) => m && m.id && !m.removed);
  collapseRikiByName(base);
  base.matches.sort((a, b) => String(b.endedAt || "").localeCompare(String(a.endedAt || "")));
  if (!base.version) base.version = 2;
  return base;
}

function withStamp(item) {
  if (!item || item.updatedAt) return item;
  return { ...item, updatedAt: Date.now() };
}

function stampPlayer(player) {
  return withStamp(player);
}

function stableStringify(value) {
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + stableStringify(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}

function indexBy(list, key) {
  const map = new Map();
  for (const item of list || []) {
    if (item && item[key]) map.set(item[key], item);
  }
  return map;
}

function payloadOf(item) {
  if (!item || typeof item !== "object") return item;
  const copy = { ...item };
  delete copy.updatedAt;
  return copy;
}

function shouldPush(item, previous) {
  if (!item) return false;
  if (!previous) return true;
  const nextAt = item.updatedAt || 0;
  const prevAt = previous.updatedAt || 0;
  if (nextAt > prevAt) return true;
  if (nextAt < prevAt) return false;
  return stableStringify(item) !== stableStringify(previous);
}

function changedItems(items, previousList, key = "id") {
  const previous = indexBy(previousList, key);
  const out = [];
  for (const item of items || []) {
    if (!item || !item[key]) continue;
    const stamped = withStamp(item);
    if (shouldPush(stamped, previous.get(stamped[key]))) out.push(stamped);
  }
  return out;
}

function saveDirty(items, previousList, key = "id") {
  const previous = indexBy(previousList, key);
  const out = [];
  for (const item of items || []) {
    if (!item || !item[key]) continue;
    const prev = previous.get(item[key]);
    if (!prev) {
      out.push(withStamp(item));
      continue;
    }
    if ((item.updatedAt || 0) > (prev.updatedAt || 0) || stableStringify(payloadOf(item)) !== stableStringify(payloadOf(prev))) {
      out.push(item.updatedAt ? item : { ...item, updatedAt: Date.now() });
    }
  }
  return out;
}

async function pushChanged(items, previousList, pushFn, key = "id") {
  const writes = changedItems(items, previousList, key).map((item) => Promise.resolve().then(() => pushFn(item)));
  return Promise.allSettled(writes);
}

function flattenResults(groups) {
  return groups.flatMap((group) => (Array.isArray(group) ? group : []));
}

function isOnline() {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

function noteCloudResult(fb, results) {
  const list = flattenResults(results);
  const failed = list.filter((row) => row && row.status === "rejected");
  if (list.length && failed.length === list.length) {
    const error = failed[0].reason;
    cloudSynced = false;
    fb.note("offline", error && error.code ? error.code : "sync");
    return;
  }
  cloudSynced = failed.length === 0;
  fb.note(isOnline() ? "synced" : "offline");
}

let bootPromise = null;
async function cloudBoot() {
  if (!cloudOn()) return;
  if (!bootPromise) bootPromise = runCloudBoot().catch((error) => {
    bootPromise = null;
    throw error;
  });
  try { await bootPromise; } catch (e) { /* local cache still works */ }
}

async function runCloudBoot() {
  const fb = await firebaseApi();
  fb.note("syncing");
  let timedOut = false;
  let timer = null;
  const online = await Promise.race([
    fb.start(),
    new Promise((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve(false);
      }, cloudStartTimeoutMs);
    }),
  ]);
  if (timer) clearTimeout(timer);
  if (!online) {
    cloudSynced = false;
    bootPromise = null;
    fb.note("offline", timedOut ? "timeout" : "offline");
    return;
  }
  try {
    const remotePlayers = await fb.pullPlayers();
    const localPlayers = Array.isArray(cacheGet(STORE_KEYS.players)) ? cacheGet(STORE_KEYS.players) : [];
    const players = mergePlayers(localPlayers, remotePlayers).map(stampPlayer);
    cacheSet(STORE_KEYS.players, players);

    const remoteProfiles = await fb.pullRikiProfiles();
    const remoteMatches = await fb.pullRikiMatches();
    const localRiki = cacheGet(STORE_KEYS.riki) || cacheGet(STORE_KEYS.rikiV1);
    let mergedRiki = null;
    if (localRiki || remoteProfiles.length || remoteMatches.length) {
      mergedRiki = mergeRiki(localRiki, remoteProfiles, remoteMatches);
      cacheSet(STORE_KEYS.riki, mergedRiki);
      stamp("riki");
    }

    const remoteChess = await fb.pullChessResults();
    const localChess = Array.isArray(cacheGet(STORE_KEYS.chessResults)) ? cacheGet(STORE_KEYS.chessResults) : [];
    const chess = mergeById(localChess, remoteChess).map(withStamp);
    cacheSet(STORE_KEYS.chessResults, chess);
    stamp("chessResults");

    const remoteSeries = await fb.pullChessSeries();
    const localSeries = Array.isArray(cacheGet(STORE_KEYS.chessSeries)) ? cacheGet(STORE_KEYS.chessSeries) : [];
    const series = mergeById(localSeries, remoteSeries).map(withStamp);
    cacheSet(STORE_KEYS.chessSeries, series);
    stamp("chessSeries");

    const remoteTabliceProfiles = await fb.pullTabliceProfiles();
    const remoteTabliceMatches = await fb.pullTabliceMatches();
    const localTablice = cacheGet(STORE_KEYS.tablice);
    let mergedTablice = null;
    if (localTablice || remoteTabliceProfiles.length || remoteTabliceMatches.length) {
      mergedTablice = mergeTablice(localTablice, remoteTabliceProfiles, remoteTabliceMatches);
      cacheSet(STORE_KEYS.tablice, mergedTablice);
      stamp("tablice");
    }

    const results = await Promise.all([
      pushChanged(players, remotePlayers, (player) => fb.pushPlayer(player), "nameKey"),
      pushChanged(mergedRiki && mergedRiki.profiles, remoteProfiles, (profile) => fb.pushProfile(profile)),
      pushChanged(mergedRiki && mergedRiki.matches, remoteMatches, (match) => fb.pushMatch(match)),
      pushChanged(chess, remoteChess, (game) => fb.pushChessResult(game)),
      pushChanged(series, remoteSeries, (row) => fb.pushChessSeries(row)),
      pushChanged(mergedTablice && mergedTablice.profiles, remoteTabliceProfiles, (profile) => fb.pushTabliceProfile(profile)),
      pushChanged(mergedTablice && mergedTablice.matches, remoteTabliceMatches, (match) => fb.pushTabliceMatch(match)),
    ]);
    noteCloudResult(fb, results);
  } catch (error) {
    cloudSynced = false;
    bootPromise = null;
    fb.note("offline", error && error.code ? error.code : "sync");
  }
}

export function ensureCloud() {
  return cloudBoot();
}

export function peekPlayers() {
  const data = cacheGet(STORE_KEYS.players);
  return Array.isArray(data) ? data : [];
}

export function peekRiki() {
  const current = cacheGet(STORE_KEYS.riki);
  if (current && typeof current === "object") return mergeRiki(current, [], []);
  const legacy = cacheGet(STORE_KEYS.rikiV1);
  return legacy && typeof legacy === "object" ? mergeRiki(legacy, [], []) : null;
}

export async function listPlayers() {
  await cloudBoot();
  const data = cacheGet(STORE_KEYS.players);
  return Array.isArray(data) ? data : [];
}

export async function savePlayers(list) {
  const rows = Array.isArray(list) ? list : [];
  const previous = Array.isArray(cacheGet(STORE_KEYS.players)) ? cacheGet(STORE_KEYS.players) : [];
  cacheSet(STORE_KEYS.players, rows);
  stamp("players");
  if (cloudOn()) {
    try {
      const fb = await firebaseApi();
      const toPush = cloudSynced ? saveDirty(rows, previous, "nameKey") : rows.map(stampPlayer);
      const results = await Promise.allSettled(toPush.map((player) => Promise.resolve().then(() => fb.pushPlayer(player))));
      noteCloudResult(fb, results);
    } catch (e) {
      cloudSynced = false;
      try { (await firebaseApi()).note("offline"); } catch (err) { /* ignore */ }
    }
  }
  return rows;
}

export async function rememberPlayer(name, patch = {}) {
  await cloudBoot();
  const clean = normaliseName(name);
  const key = nameKey(clean);
  if (!key) return null;
  const all = Array.isArray(cacheGet(STORE_KEYS.players)) ? cacheGet(STORE_KEYS.players).slice() : [];
  let player = all.find((p) => p && p.nameKey === key);
  if (!player) {
    player = {
      id: "p_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      name: clean,
      nameKey: key,
      createdAt: new Date().toISOString(),
      chesscom: null,
      updatedAt: Date.now(),
    };
    all.push(player);
  } else {
    player.name = preferName(player.name, clean);
    player.updatedAt = Date.now();
  }
  if (Object.prototype.hasOwnProperty.call(patch, "chesscom")) {
    const n = Number(patch.chesscom);
    player.chesscom = Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "pieceStyle")) {
    const style = String(patch.pieceStyle || "");
    if (/^[a-z0-9-]{1,32}$/.test(style)) player.pieceStyle = style;
  }
  await savePlayers(all);
  return player;
}

export async function loadRiki() {
  await cloudBoot();
  const current = cacheGet(STORE_KEYS.riki);
  if (current && typeof current === "object") {
    const merged = mergeRiki(current, [], []);
    cacheSet(STORE_KEYS.riki, merged);
    return merged;
  }
  const legacy = cacheGet(STORE_KEYS.rikiV1);
  return legacy && typeof legacy === "object" ? mergeRiki(legacy, [], []) : null;
}

export async function saveRiki(snapshot) {
  const previous = cacheGet(STORE_KEYS.riki);
  cacheSet(STORE_KEYS.riki, snapshot);
  stamp("riki");
  if (cloudOn() && snapshot) {
    try {
      const fb = await firebaseApi();
      const prevProfiles = previous && Array.isArray(previous.profiles) ? previous.profiles : [];
      const prevMatches = previous && Array.isArray(previous.matches) ? previous.matches : [];
      const profiles = (snapshot.profiles || []).filter((profile) => profile && profile.id && profile.name);
      const matches = (snapshot.matches || []).filter((match) => match && match.id);
      const profilesToPush = cloudSynced ? saveDirty(profiles, prevProfiles) : profiles.map(withStamp);
      const matchesToPush = cloudSynced ? saveDirty(matches, prevMatches) : matches.map(withStamp);
      const results = await Promise.all([
        Promise.allSettled(profilesToPush.map((profile) => Promise.resolve().then(() => fb.pushProfile(profile)))),
        Promise.allSettled(matchesToPush.map((match) => Promise.resolve().then(() => fb.pushMatch(match)))),
      ]);
      noteCloudResult(fb, results);
    } catch (e) {
      cloudSynced = false;
      try { (await firebaseApi()).note("offline"); } catch (err) { /* ignore */ }
    }
  }
  return snapshot;
}

export async function loadTablice() {
  await cloudBoot();
  const data = cacheGet(STORE_KEYS.tablice);
  return data && typeof data === "object" ? data : null;
}

export async function saveTablice(snapshot) {
  const previous = cacheGet(STORE_KEYS.tablice);
  cacheSet(STORE_KEYS.tablice, snapshot);
  stamp("tablice");
  if (cloudOn() && snapshot) {
    try {
      const fb = await firebaseApi();
      const prevProfiles = previous && Array.isArray(previous.profiles) ? previous.profiles : [];
      const prevMatches = previous && Array.isArray(previous.matches) ? previous.matches : [];
      const profiles = (snapshot.profiles || []).filter((profile) => profile && profile.id && profile.name);
      const matches = (snapshot.matches || []).filter((match) => match && match.id);
      const profilesToPush = cloudSynced ? saveDirty(profiles, prevProfiles) : profiles.map(withStamp);
      const matchesToPush = cloudSynced ? saveDirty(matches, prevMatches) : matches.map(withStamp);
      const results = await Promise.all([
        Promise.allSettled(profilesToPush.map((profile) => Promise.resolve().then(() => fb.pushTabliceProfile(profile)))),
        Promise.allSettled(matchesToPush.map((match) => Promise.resolve().then(() => fb.pushTabliceMatch(match)))),
      ]);
      noteCloudResult(fb, results);
    } catch (e) {
      cloudSynced = false;
      try { (await firebaseApi()).note("offline"); } catch (err) { /* ignore */ }
    }
  }
  return snapshot;
}

export async function listChessResults() {
  await cloudBoot();
  const data = cacheGet(STORE_KEYS.chessResults);
  return (Array.isArray(data) ? data : []).filter((g) => g && !g.removed);
}

async function writeChess(list) {
  const previous = Array.isArray(cacheGet(STORE_KEYS.chessResults)) ? cacheGet(STORE_KEYS.chessResults) : [];
  cacheSet(STORE_KEYS.chessResults, list);
  stamp("chessResults");
  if (!cloudOn()) return;
  try {
    const fb = await firebaseApi();
    const toPush = cloudSynced ? saveDirty(list, previous) : (list || []).map(withStamp);
    const results = await Promise.allSettled(toPush.map((game) => Promise.resolve().then(() => fb.pushChessResult(game))));
    noteCloudResult(fb, results);
  } catch (e) {
    cloudSynced = false;
    try { (await firebaseApi()).note("offline"); } catch (err) { /* ignore */ }
  }
}

export async function recordChessResult(game) {
  if (!game || !game.id) return listChessResults();
  await cloudBoot();
  const all = Array.isArray(cacheGet(STORE_KEYS.chessResults)) ? cacheGet(STORE_KEYS.chessResults).slice() : [];
  const stamped = withStamp({ ...game, removed: false, updatedAt: Date.now() });
  const index = all.findIndex((g) => g && g.id === game.id);
  if (index >= 0) all[index] = { ...all[index], ...stamped, removed: false };
  else all.unshift(stamped);
  await writeChess(all);
  return all.filter((g) => g && !g.removed);
}

export async function listChessSeries() {
  await cloudBoot();
  const data = cacheGet(STORE_KEYS.chessSeries);
  return Array.isArray(data) ? data : [];
}

export async function saveChessSeries(row) {
  if (!row || !row.id) return listChessSeries();
  await cloudBoot();
  const all = Array.isArray(cacheGet(STORE_KEYS.chessSeries)) ? cacheGet(STORE_KEYS.chessSeries).slice() : [];
  const stamped = withStamp({ ...row, updatedAt: Date.now() });
  const index = all.findIndex((item) => item && item.id === row.id);
  if (index >= 0) all[index] = { ...all[index], ...stamped };
  else all.unshift(stamped);
  cacheSet(STORE_KEYS.chessSeries, all);
  stamp("chessSeries");
  if (cloudOn()) {
    try {
      const fb = await firebaseApi();
      await fb.pushChessSeries(stamped);
      fb.note(isOnline() ? "synced" : "offline");
    } catch (e) {
      try { (await firebaseApi()).note("offline"); } catch (err) { /* ignore */ }
    }
  }
  return all;
}

export async function removeChessResult(id) {
  await cloudBoot();
  const all = (Array.isArray(cacheGet(STORE_KEYS.chessResults)) ? cacheGet(STORE_KEYS.chessResults) : []).map((g) => {
    if (!g || g.id !== id) return g;
    return { ...g, removed: true, updatedAt: Date.now() };
  });
  await writeChess(all);
  return all.filter((g) => g && !g.removed);
}
