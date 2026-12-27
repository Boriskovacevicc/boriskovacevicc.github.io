const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(),
};

const store = await import("./store.js");
const { rikiStandings, chessStandings, tabliceStandings } = await import("./standings.js");

let failed = 0;
const t = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
  if (!cond) failed += 1;
};

const boris = await store.rememberPlayer("boris kovacevic");
const again = await store.rememberPlayer("Boris Kovacevic", { chesscom: 1500 });
t("Boris Kovacevic is stored once", boris.id === again.id);
t("proper capitals are kept", again.name === "Boris Kovacevic", again.name);
t("chess.com rating is saved on the player", again.chesscom === 1500);
t("directory key is boki-players-v1", localStorage.getItem(store.STORE_KEYS.players).includes("Boris Kovacevic"));

const mum = await store.rememberPlayer("Mum", { chesscom: 1000 });
t("a second player is separate", mum.id !== again.id && (await store.listPlayers()).length === 2);

const legacy = { version: 1, profiles: [{ id: "p1", name: "Boris Kovacevic" }], matches: [], setupCount: 4 };
localStorage.setItem(store.STORE_KEYS.rikiV1, JSON.stringify(legacy));
const loadedLegacy = await store.loadRiki();
t("Riki Tiki v1 is still readable", loadedLegacy && loadedLegacy.profiles[0].name === "Boris Kovacevic");
await store.saveRiki({ version: 2, profiles: legacy.profiles, matches: [{ id: "m1", players: [{ id: "p1", name: "Boris Kovacevic" }], totals: [10], winnerIds: ["p1"] }] });
t("saving Riki writes rikki-tikki-v2", !!localStorage.getItem(store.STORE_KEYS.riki));
t("saving Riki leaves rikki-tikki-v1 in place", !!localStorage.getItem(store.STORE_KEYS.rikiV1));
const v2 = await store.loadRiki();
t("v2 is preferred once it exists", v2.version === 2);

const game = {
  id: "cg1", date: "2026-01-01T12:00:00.000Z",
  white: "Boris Kovacevic", black: "Mum", result: "1-0",
  winner: "Boris Kovacevic", loser: "Mum",
};
await store.recordChessResult(game);
await store.recordChessResult(game);
t("chess result is stored once", (await store.listChessResults()).length === 1);
t("chess results key is boki-chess-results-v1", !!localStorage.getItem(store.STORE_KEYS.chessResults));
await store.removeChessResult("cg1");
t("a taken-back chess result is removed", (await store.listChessResults()).length === 0);

const ranks = rikiStandings([
  { players: [{ id: "a", name: "Boris Kovacevic" }, { id: "b", name: "Mum" }], totals: [20, 5], winnerIds: ["a"], winnerNames: ["Boris Kovacevic"] },
  { players: [{ id: "a", name: "Boris Kovacevic" }, { id: "b", name: "Mum" }], totals: [4, 12], winnerIds: ["b"], winnerNames: ["Mum"] },
  { players: [{ id: "a", name: "Boris Kovacevic" }, { id: "b", name: "Mum" }], totals: [8, 8], winnerIds: ["a", "b"], winnerNames: ["Boris Kovacevic", "Mum"] },
]);
t("Riki ranks by wins then average points", ranks[0].name === "Boris Kovacevic" && ranks[0].wins === 2 && ranks[1].wins === 2 && ranks[0].avg > ranks[1].avg, JSON.stringify(ranks));
const tiedOnlyTotals = rikiStandings([
  { players: [{ id: "a", name: "Boris Kovacevic" }, { id: "b", name: "Mum" }], totals: [11, 11], winnerIds: ["a"], winnerNames: ["Boris Kovacevic"] },
]);
t("a tied top score credits both players with a win", tiedOnlyTotals[0].wins === 1 && tiedOnlyTotals[1].wins === 1, JSON.stringify(tiedOnlyTotals));

await store.recordChessResult({ id: "c1", white: "Boris Kovacevic", black: "Mum", result: "1-0" });
await store.recordChessResult({ id: "c2", white: "Mum", black: "Boris Kovacevic", result: "1/2-1/2" });
await store.recordChessResult({ id: "c3", white: "Mum", black: "Boris Kovacevic", result: "0-1" });
const chessRanks = chessStandings(await store.listChessResults());
t("chess ranks Boris first on wins", chessRanks[0].name === "Boris Kovacevic" && chessRanks[0].wins === 2, JSON.stringify(chessRanks));
t("a draw is a game and not a win", chessRanks[0].games === 3 && chessRanks[1].wins === 0);

const tablice = {
  version: 1,
  profiles: [{ id: "tb", name: "Boris Kovacevic" }, { id: "tm", name: "Mum" }],
  matches: [{
    id: "tab1",
    players: [{ id: "tb", name: "Boris Kovacevic" }, { id: "tm", name: "Mum" }, { id: "ta", name: "Ana" }, { id: "tt", name: "Tata" }],
    sides: [{ label: "Boris Kovacevic & Mum", members: [0, 1] }, { label: "Ana & Tata", members: [2, 3] }],
    rounds: [{ cards: [12, 10], most: 0, tablas: [1, 0, 0, 0], points: [16, 10] }],
    winnerIds: ["tb", "tm"],
    void: false,
  }],
};
await store.saveTablice(tablice);
const loadedTablice = await store.loadTablice();
t("Tablice save uses boki-tablice-v1", loadedTablice.matches[0].id === "tab1" && !!localStorage.getItem(store.STORE_KEYS.tablice));
const table = tabliceStandings(loadedTablice.matches);
t("a pairs win counts for both partners", table.find((row) => row.name === "Boris Kovacevic").wins === 1 && table.find((row) => row.name === "Mum").wins === 1 && table.find((row) => row.name === "Ana").wins === 0);
t("tablas are counted per player", table.find((row) => row.name === "Boris Kovacevic").tablas === 1 && table.find((row) => row.name === "Mum").tablas === 0);
const withPractice = tabliceStandings([
  ...loadedTablice.matches,
  {
    id: "practice",
    players: [{ id: "tb", name: "Boris Kovacevic" }, { id: "tx", name: "Test 1" }],
    sides: [{ label: "Boris Kovacevic", members: [0] }, { label: "Test 1", members: [1] }],
    rounds: [{ points: [10, 5], tablas: [0, 2] }],
    winnerIds: ["tx"],
  },
]);
t("a test name is left off the Tablice table", !withPractice.some((row) => /test/i.test(row.name)) && withPractice.find((row) => row.name === "Boris Kovacevic").wins === 1 && withPractice.find((row) => row.name === "Boris Kovacevic").games === 1);
const rikiPractice = rikiStandings([
  { players: [{ id: "a", name: "Boris Kovacevic" }, { id: "t", name: "Testing" }], totals: [1, 20], winnerIds: ["t"] },
]);
t("a test match does not change Riki rankings", rikiPractice.length === 0);
const chessPractice = chessStandings(
  [{ id: "p", white: "Boris Kovacevic", black: "test10", result: "0-1" }],
  [{ finished: true, drawn: false, winnerKey: "t", keyW: "t", keyB: "b", nameW: "Test 1", nameB: "Boris Kovacevic" }],
);
t("a test game does not change the chess table", chessPractice.length === 0);

const split = store.mergeRiki(
  {
    version: 2,
    profiles: [{ id: "ipad1", name: "Boris Kovacevic", createdAt: "2026-01-01T00:00:00.000Z" }],
    matches: [{ id: "m-local", endedAt: "2026-02-01T00:00:00.000Z", players: [{ id: "ipad1", name: "Boris Kovacevic" }, { id: "mum1", name: "Mum" }], totals: [12, 4], winnerIds: ["ipad1"] }],
  },
  [{ id: "ipad2", name: "Boris Kovacevic", createdAt: "2026-01-02T00:00:00.000Z" }, { id: "mum1", name: "Mum", createdAt: "2026-01-01T00:00:00.000Z" }],
  [{ id: "m-remote", endedAt: "2026-02-02T00:00:00.000Z", players: [{ id: "ipad2", name: "Boris Kovacevic" }, { id: "mum1", name: "Mum" }], totals: [3, 15], winnerIds: ["mum1"] }],
);
const liveBoris = split.profiles.filter((p) => p && !p.removed && store.nameKey(p.name) === "boris kovacevic");
t("two iPads keep one live Boris Kovacevic profile", liveBoris.length === 1 && liveBoris[0].id === "ipad1", JSON.stringify(split.profiles));
t("matches from the other iPad point at the kept profile", split.matches.every((match) => (match.players || []).some((p) => p.id === "ipad1" && p.name === "Boris Kovacevic")), JSON.stringify(split.matches));

function mockCloud(overrides = {}) {
  const notes = [];
  const pushed = { profiles: [], matches: [], players: [] };
  const api = {
    notes,
    pushed,
    note(state, detail = "") { notes.push({ state, detail }); },
    async start() { return true; },
    async pullPlayers() { return []; },
    async pushPlayer(player) { pushed.players.push(player); },
    async pullRikiProfiles() { return []; },
    async pullRikiMatches() { return []; },
    async pushProfile(profile) { pushed.profiles.push(profile); },
    async pushMatch(match) { pushed.matches.push(match); },
    async pullChessResults() { return []; },
    async pushChessResult() {},
    async pullChessSeries() { return []; },
    async pushChessSeries() {},
    async pullTabliceProfiles() { return []; },
    async pullTabliceMatches() { return []; },
    async pushTabliceProfile() {},
    async pushTabliceMatch() {},
    ...overrides,
  };
  return api;
}

localStorage.clear();
const hanging = mockCloud({ start: () => new Promise(() => {}) });
store.useCloudApiForTests(hanging, { timeoutMs: 30 });
await store.loadRiki();
t("a cloud start timeout clears Syncing", hanging.notes.some((n) => n.state === "offline" && n.detail === "timeout") && hanging.notes.at(-1).state !== "syncing", JSON.stringify(hanging.notes));

localStorage.clear();
const remoteProfile = { id: "p-remote", name: "Boris Kovacevic", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: 10 };
const remoteMatch = { id: "m-remote", endedAt: "2026-02-01T00:00:00.000Z", players: [{ id: "p-remote", name: "Boris Kovacevic" }, { id: "p-mum", name: "Mum" }], totals: [10, 4], winnerIds: ["p-remote"], updatedAt: 11 };
const unchanged = mockCloud({
  pullRikiProfiles: async () => [remoteProfile, { id: "p-mum", name: "Mum", updatedAt: 10 }],
  pullRikiMatches: async () => [remoteMatch],
});
store.useCloudApiForTests(unchanged);
await store.loadRiki();
t("unchanged remote Riki docs are not re-pushed on boot", unchanged.pushed.profiles.length === 0 && unchanged.pushed.matches.length === 0, JSON.stringify(unchanged.pushed));
t("boot finishes as synced after a clean pull", unchanged.notes.at(-1) && unchanged.notes.at(-1).state === "synced", JSON.stringify(unchanged.notes));

localStorage.clear();
localStorage.setItem(store.STORE_KEYS.riki, JSON.stringify({
  version: 2,
  profiles: [
    { id: "bad-profile", name: "Broken", updatedAt: 50 },
    { id: "p-local", name: "Mum", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: 50 },
  ],
  matches: [{ id: "m-local", endedAt: "2026-03-01T00:00:00.000Z", players: [{ id: "p-local", name: "Mum" }, { id: "p-remote", name: "Boris Kovacevic" }], totals: [8, 8], winnerIds: ["p-local", "p-remote"], updatedAt: 50 }],
}));
const isolated = mockCloud({
  pullRikiProfiles: async () => [remoteProfile],
  pullRikiMatches: async () => [remoteMatch],
  async pushProfile(profile) {
    isolated.pushed.profiles.push(profile);
    if (profile && profile.id === "bad-profile") throw new Error("profile rejected");
  },
});
store.useCloudApiForTests(isolated);
await store.loadRiki();
t("a failing profile push still uploads the local match", isolated.pushed.matches.some((match) => match.id === "m-local"), JSON.stringify(isolated.pushed));
t("boot still leaves Syncing after a partial write failure", isolated.notes.at(-1) && isolated.notes.at(-1).state === "synced", JSON.stringify(isolated.notes));

await store.saveRiki({
  version: 2,
  profiles: [
    { id: "bad-profile", name: "Broken", updatedAt: 50 },
    { id: "p-local", name: "Mum", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: 50 },
    remoteProfile,
  ],
  matches: [
    remoteMatch,
    { id: "m-local", endedAt: "2026-03-01T00:00:00.000Z", players: [{ id: "p-local", name: "Mum" }, { id: "p-remote", name: "Boris Kovacevic" }], totals: [8, 8], winnerIds: ["p-local", "p-remote"], updatedAt: 50 },
    { id: "m-new", endedAt: "2026-03-02T00:00:00.000Z", players: [{ id: "p-local", name: "Mum" }, { id: "p-remote", name: "Boris Kovacevic" }], totals: [9, 2], winnerIds: ["p-local"], updatedAt: 60 },
  ],
});
t("saveRiki uploads a new match even if a profile write fails", isolated.pushed.matches.some((match) => match.id === "m-new"), JSON.stringify(isolated.pushed.matches.map((m) => m.id)));

store.useCloudApiForTests(null);

if (failed) process.exit(1);
