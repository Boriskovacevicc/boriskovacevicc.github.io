// Season engine for 6–0 6–0. No DOM. Runs in the browser and in Node.
//
// A set is won with p = 1 / (1 + 10^(-gap / 8)), gap in rating points.
// All-time greats already sit in the mid-90s, so a literal gap against a
// 98-rated build is only about two points and a perfect season never happens.
// Tour opponents are pulled toward the middle of the tour (tourPull) before
// the match. The build you drafted is not pulled. That is the calibration:
// a near-perfect build is a level above today's field, and players a few
// points apart still upset each other. test/calibrate.mjs measures it.

export const ATTRS = ["SRV", "RET", "FH", "BH", "NET", "TCH", "MOV", "STA", "MEN"];

export const ATTR_META = [
  { key: "SRV", name: "Serve", hint: "Holds, aces, cheap points" },
  { key: "RET", name: "Return", hint: "Starts the rally on their serve" },
  { key: "FH", name: "Forehand", hint: "The main weapon from the back" },
  { key: "BH", name: "Backhand", hint: "Holds up under pressure" },
  { key: "NET", name: "Net play", hint: "Volleys and the first strike" },
  { key: "TCH", name: "Touch", hint: "Drops, angles, feel" },
  { key: "MOV", name: "Movement", hint: "Court coverage" },
  { key: "STA", name: "Stamina", hint: "Grows in weight every set" },
  { key: "MEN", name: "Mentality", hint: "Finals and tiebreaks" },
];

export const SURFACES = ["Grass", "Clay", "Hard"];

// Same weights the player file was built with. They sum to 100.
const BASE_W = {
  Hard: [15, 14, 14, 12, 6, 6, 13, 8, 12],
  Clay: [8, 14, 15, 12, 3, 9, 16, 12, 11],
  Grass: [22, 12, 12, 9, 12, 8, 9, 5, 11],
};

export const TUNING = {
  gapDivisor: 8,
  tourMean: 84,
  tourPull: 0.48,
  formStd: 1.05,
  staGrowth: 0.62,
  bo5Sta: 0.38,
  lateMen: 1.55,
  tbMen: 1.42,
  fatMov: 0.035,
  fatSta: 0.07,
  restPerWeek: 17,
  skip250Fatigue: 18,
  skip500Fatigue: 46,
};

// Verified season records (not guessed):
// McEnroe 1984 82–3 — ATP Tour bio / ATP Heritage.
// Djokovic 2011 70–6 — season page, three Slams and five Masters.
// Djokovic 2015 82–6 — djokovic.com season review, three Slams and six Masters.
// Federer 2006 92–5 — Wikipedia season page, three Slams, 12 titles.
// Federer 2005 81–4 — cited on the 2006 season page and contemporary reviews.
// Lendl 1986 74–6 — TennisMyLife season log and Open Era reviews. The Australian
// Open was not held in 1986. French Open and US Open.
// Nadal 2013 75–7 — Wikipedia season page and ATP.com, 10 titles, five Masters.
export const FAMOUS_SEASONS = [
  { player: "John McEnroe", year: 1984, wins: 82, losses: 3, slams: "Wimbledon, US Open", note: "Best Open Era win rate" },
  { player: "Roger Federer", year: 2006, wins: 92, losses: 5, slams: "AO, Wimbledon, US Open", note: "Three Slams, 12 titles" },
  { player: "Roger Federer", year: 2005, wins: 81, losses: 4, slams: "Wimbledon, US Open", note: "11 titles" },
  { player: "Novak Djokovic", year: 2015, wins: 82, losses: 6, slams: "AO, Wimbledon, US Open", note: "Three Slams, six Masters" },
  { player: "Novak Djokovic", year: 2011, wins: 70, losses: 6, slams: "AO, Wimbledon, US Open", note: "Three Slams, five Masters" },
  { player: "Ivan Lendl", year: 1986, wins: 74, losses: 6, slams: "French Open, US Open", note: "Year-end No. 1" },
  { player: "Rafael Nadal", year: 2013, wins: 75, losses: 7, slams: "French Open, US Open", note: "10 titles, five Masters" },
];

// 2025 PIF ATP rankings points (rulebook / media guide). 32-draw 250s and 500s
// pay nothing for a first-round loss. Masters use the 56-draw row. Finals points
// are 200 per round-robin win, 400 for a semi win, 500 for the final.
const POINTS = {
  GS: { W: 2000, F: 1300, SF: 800, QF: 400, R16: 200, R32: 100, R64: 50, R128: 10 },
  M1000: { W: 1000, F: 650, SF: 400, QF: 200, R16: 100, R32: 50, R64: 10 },
  500: { W: 500, F: 330, SF: 200, QF: 100, R16: 50, R32: 0 },
  250: { W: 250, F: 165, SF: 100, QF: 50, R16: 25, R32: 0 },
  125: { W: 125, F: 81, SF: 49, QF: 25, R16: 13, R32: 0 },
};

let activeCalendar = null;

export const CALENDAR = [
  { id: "adelaide", name: "Adelaide", tier: "250", surface: "Hard", week: 1, endWeek: 1, bestOf: 3 },
  { id: "ao", name: "Australian Open", tier: "GS", surface: "Hard", week: 3, endWeek: 4, bestOf: 5 },
  { id: "rotterdam", name: "Rotterdam", tier: "500", surface: "Hard", week: 6, endWeek: 6, bestOf: 3, indoor: true },
  { id: "doha", name: "Doha", tier: "250", surface: "Hard", week: 7, endWeek: 7, bestOf: 3 },
  { id: "iw", name: "Indian Wells", tier: "M1000", surface: "Hard", week: 10, endWeek: 11, bestOf: 3, mandatory: true },
  { id: "miami", name: "Miami", tier: "M1000", surface: "Hard", week: 12, endWeek: 13, bestOf: 3, mandatory: true },
  { id: "mc", name: "Monte Carlo", tier: "M1000", surface: "Clay", week: 15, endWeek: 15, bestOf: 3, mandatory: false },
  { id: "barcelona", name: "Barcelona", tier: "500", surface: "Clay", week: 16, endWeek: 16, bestOf: 3 },
  { id: "madrid", name: "Madrid", tier: "M1000", surface: "Clay", week: 18, endWeek: 18, bestOf: 3, mandatory: true },
  { id: "rome", name: "Rome", tier: "M1000", surface: "Clay", week: 19, endWeek: 20, bestOf: 3, mandatory: true },
  { id: "rg", name: "Roland Garros", tier: "GS", surface: "Clay", week: 22, endWeek: 23, bestOf: 5 },
  { id: "stuttgart", name: "Stuttgart", tier: "250", surface: "Grass", week: 24, endWeek: 24, bestOf: 3 },
  { id: "queens", name: "Queen's Club", tier: "500", surface: "Grass", week: 25, endWeek: 25, bestOf: 3 },
  { id: "wim", name: "Wimbledon", tier: "GS", surface: "Grass", week: 27, endWeek: 28, bestOf: 5 },
  { id: "washington", name: "Washington", tier: "500", surface: "Hard", week: 30, endWeek: 30, bestOf: 3 },
  { id: "canada", name: "Canada", tier: "M1000", surface: "Hard", week: 32, endWeek: 32, bestOf: 3, mandatory: true },
  { id: "cincy", name: "Cincinnati", tier: "M1000", surface: "Hard", week: 33, endWeek: 33, bestOf: 3, mandatory: true },
  { id: "uso", name: "US Open", tier: "GS", surface: "Hard", week: 35, endWeek: 36, bestOf: 5 },
  { id: "beijing", name: "Beijing", tier: "500", surface: "Hard", week: 39, endWeek: 39, bestOf: 3 },
  { id: "shanghai", name: "Shanghai", tier: "M1000", surface: "Hard", week: 41, endWeek: 41, bestOf: 3, mandatory: true },
  { id: "basel", name: "Basel", tier: "500", surface: "Hard", week: 43, endWeek: 43, bestOf: 3, indoor: true },
  { id: "paris", name: "Paris", tier: "M1000", surface: "Hard", week: 45, endWeek: 45, bestOf: 3, mandatory: true, indoor: true },
  { id: "finals", name: "ATP Finals", tier: "F", surface: "Hard", week: 47, endWeek: 47, bestOf: 3, indoor: true },
];

export const WTA_CALENDAR = [
  { id: "auckland", name: "Auckland", tier: "250", surface: "Hard", week: 1, endWeek: 1, bestOf: 3 },
  { id: "adelaide", name: "Adelaide", tier: "250", surface: "Hard", week: 2, endWeek: 2, bestOf: 3 },
  { id: "ao", name: "Australian Open", tier: "GS", surface: "Hard", week: 3, endWeek: 4, bestOf: 3 },
  { id: "abudhabi", name: "Abu Dhabi Open", tier: "500", surface: "Hard", week: 6, endWeek: 6, bestOf: 3 },
  { id: "doha", name: "Doha", tier: "M1000", surface: "Hard", week: 7, endWeek: 7, bestOf: 3, mandatory: true },
  { id: "dubai", name: "Dubai", tier: "M1000", surface: "Hard", week: 8, endWeek: 8, bestOf: 3, mandatory: true },
  { id: "iw", name: "Indian Wells", tier: "M1000", surface: "Hard", week: 10, endWeek: 11, bestOf: 3, mandatory: true },
  { id: "miami", name: "Miami", tier: "M1000", surface: "Hard", week: 12, endWeek: 13, bestOf: 3, mandatory: true },
  { id: "madrid", name: "Madrid", tier: "M1000", surface: "Clay", week: 17, endWeek: 18, bestOf: 3, mandatory: true },
  { id: "rome", name: "Rome", tier: "M1000", surface: "Clay", week: 19, endWeek: 20, bestOf: 3, mandatory: true },
  { id: "rg", name: "Roland Garros", tier: "GS", surface: "Clay", week: 22, endWeek: 23, bestOf: 3 },
  { id: "birmingham", name: "Birmingham Open (WTA 125)", tier: "125", surface: "Grass", week: 24, endWeek: 24, bestOf: 3 },
  { id: "eastbourne", name: "Eastbourne", tier: "500", surface: "Grass", week: 25, endWeek: 25, bestOf: 3 },
  { id: "wim", name: "Wimbledon", tier: "GS", surface: "Grass", week: 27, endWeek: 28, bestOf: 3 },
  { id: "canada", name: "Canada", tier: "M1000", surface: "Hard", week: 32, endWeek: 32, bestOf: 3, mandatory: true },
  { id: "cincy", name: "Cincinnati", tier: "M1000", surface: "Hard", week: 33, endWeek: 33, bestOf: 3, mandatory: true },
  { id: "uso", name: "US Open", tier: "GS", surface: "Hard", week: 35, endWeek: 36, bestOf: 3 },
  { id: "wuhan", name: "Wuhan", tier: "M1000", surface: "Hard", week: 39, endWeek: 39, bestOf: 3, mandatory: true },
  { id: "beijing", name: "Beijing", tier: "M1000", surface: "Hard", week: 40, endWeek: 41, bestOf: 3, mandatory: true },
  { id: "tokyo", name: "Tokyo", tier: "500", surface: "Hard", week: 43, endWeek: 43, bestOf: 3 },
  { id: "finals", name: "WTA Finals", tier: "F", surface: "Hard", week: 46, endWeek: 46, bestOf: 3, indoor: true },
];

activeCalendar = CALENDAR;

const ROUND_ORDER = ["R128", "R64", "R32", "R16", "QF", "SF", "F"];

const PRESEASON = [
  [1, 9200], [2, 7400], [3, 6400], [4, 5600], [6, 4500], [8, 3700],
  [12, 2850], [16, 2300], [24, 1750], [32, 1380], [48, 980], [64, 740],
  [80, 600], [100, 480], [120, 400], [150, 330], [180, 280],
];

const STYLES = [
  { name: "server", off: [8, -5, 1, -2, 2, -3, -3, -2, 0], surf: { Grass: 2.4, Clay: -3.2, Hard: 0.6 } },
  { name: "clay", off: [-4, 2, 3, 1, -5, 0, 3, 4, 1], surf: { Grass: -2.6, Clay: 3.4, Hard: -0.6 } },
  { name: "defender", off: [-5, 4, -1, 2, -4, 1, 4, 3, 2], surf: { Grass: -1, Clay: 1.4, Hard: 0.4 } },
  { name: "allcourt", off: [1, 1, 1, 1, 2, 2, 1, 0, 1], surf: { Grass: 0.8, Clay: 0, Hard: 0.4 } },
  { name: "aggressor", off: [2, 0, 4, 1, -3, -2, 0, 0, -1], surf: { Grass: 0.4, Clay: 0.2, Hard: 1.2 } },
];

export function playerId(p) {
  return `${p.era}::${p.name}`;
}

// The same person can have a card in more than one era. A draft may take him once.
export function personKey(value) {
  const name = value && typeof value === "object" ? (value.name || value.player || "") : value;
  return String(name || "").trim().toLowerCase();
}

export function hasDuplicatePlayer(slots) {
  const seen = new Set();
  for (const slot of slots || []) {
    if (!slot) continue;
    const key = personKey(slot);
    if (!key) continue;
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.gauss = () => {
    const u = Math.max(1e-12, next());
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  next.shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = next.int(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  };
  return next;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Pull an opponent's attributes toward the middle of the tour. The drafted
// build is never passed through this.
export function tourRatings(raw) {
  const mean = TUNING.tourMean;
  const pull = TUNING.tourPull;
  return raw.map((v) => clamp(mean + (v - mean) * pull, 50, 97));
}

export function strength(ratings, surface, ctx) {
  const w = BASE_W[surface];
  const setIndex = ctx.setIndex || 0;
  let staMul = 1 + setIndex * TUNING.staGrowth;
  if (ctx.bestOf === 5) staMul += TUNING.bo5Sta;
  let menMul = 1;
  if (ctx.late) menMul *= TUNING.lateMen;
  if (ctx.tiebreak) menMul *= TUNING.tbMen;
  const fat = ctx.fatigue || 0;
  let num = 0;
  let den = 0;
  for (let i = 0; i < 9; i++) {
    let wi = w[i];
    if (i === 7) wi *= staMul;
    else if (i === 8) wi *= menMul;
    let ri = ratings[i];
    if (fat) {
      if (i === 6) ri -= fat * TUNING.fatMov;
      else if (i === 7) ri -= fat * TUNING.fatSta;
    }
    if (ri < 36) ri = 36;
    num += wi * ri;
    den += wi;
  }
  return num / den + (ctx.form || 0);
}

function winP(gap) {
  return 1 / (1 + 10 ** (-gap / TUNING.gapDivisor));
}

function setGames(aWins, p, rng) {
  const dom = aWins ? p : 1 - p;
  const r = rng();
  let loser;
  if (dom > 0.94) loser = r < 0.16 ? 0 : r < 0.52 ? 1 : r < 0.84 ? 2 : 3;
  else if (dom > 0.82) loser = r < 0.12 ? 1 : r < 0.48 ? 2 : r < 0.84 ? 3 : 4;
  else loser = r < 0.1 ? 2 : r < 0.38 ? 3 : r < 0.72 ? 4 : 5;
  if (loser === 5) return aWins ? [7, 5] : [5, 7];
  return aWins ? [6, loser] : [loser, 6];
}

function sideStrength(ratings, event, setIndex, late, tiebreak, fatigue, form) {
  return strength(ratings, event.surface, {
    surface: event.surface,
    setIndex,
    bestOf: event.bestOf,
    late,
    tiebreak,
    fatigue,
    form,
  });
}

function playMatchReal(a, b, event, roundName, late, formA, formB, rng, detail, need) {
  let aSets = 0;
  let bSets = 0;
  const lines = [];
  const setWins = [];
  let setIndex = 0;
  const aR = a.ratings[event.surface];
  const bR = b.ratings[event.surface];
  while (aSets < need && bSets < need && setIndex < 5) {
    const sa = sideStrength(aR, event, setIndex, late, false, a.fatigue || 0, formA);
    const sb = sideStrength(bR, event, setIndex, late, false, b.fatigue || 0, formB);
    const absGap = Math.abs(sa - sb);
    const tbChance = 0.32 / (1 + absGap / 2.6);
    let aWins;
    let games;
    if (rng() < tbChance) {
      const ta = sideStrength(aR, event, setIndex, late, true, a.fatigue || 0, formA);
      const tbv = sideStrength(bR, event, setIndex, late, true, b.fatigue || 0, formB);
      const p = winP(ta - tbv);
      aWins = rng() < p;
      games = aWins ? [7, 6] : [6, 7];
    } else {
      const p = winP(sa - sb);
      aWins = rng() < p;
      games = detail ? setGames(aWins, p, rng) : null;
    }
    if (detail && games) lines.push(games);
    setWins.push(aWins);
    if (aWins) aSets++;
    else bSets++;
    setIndex++;
  }
  return { aWins: aSets > bSets, sets: lines, setWins, aSets, bSets, roundName };
}

function taxFatigue(player, event) {
  if (!player.isUser) return;
  const add = event.bestOf === 5 ? 6.4 : 4;
  player.fatigue = Math.min(100, (player.fatigue || 0) + add);
}

function preseasonPoints(rank) {
  if (rank <= PRESEASON[0][0]) return PRESEASON[0][1];
  for (let i = 1; i < PRESEASON.length; i++) {
    const [r1, p1] = PRESEASON[i - 1];
    const [r2, p2] = PRESEASON[i];
    if (rank <= r2) {
      const t = (rank - r1) / (r2 - r1);
      return Math.round(p1 + (p2 - p1) * t);
    }
  }
  return PRESEASON[PRESEASON.length - 1][1];
}

function curveOverall(rank) {
  // Match scale, already in the same units as tourRatings(). Rank 17 sits
  // just under the compressed edge of the top 16; the tail is a real tour.
  return clamp(99.6 - 3.45 * Math.log2(rank), 68, 87);
}

function vecFromSurface(surfaceObj) {
  return ATTRS.map((k) => surfaceObj[k]);
}

function fitRatings(seedRatings, surface, target) {
  const r = seedRatings.slice();
  for (let k = 0; k < 8; k++) {
    const s = strength(r, surface, { setIndex: 0, bestOf: 3 });
    const d = target - s;
    if (Math.abs(d) < 0.08) break;
    for (let i = 0; i < 9; i++) r[i] = clamp(r[i] + d, 48, 99);
  }
  return r;
}

function synthRatings(target, rng) {
  const style = STYLES[rng.int(STYLES.length)];
  const out = {};
  for (const surface of SURFACES) {
    const t = clamp(target + style.surf[surface] + rng.gauss() * 0.4, 64, 93);
    const base = style.off.map((off) => clamp(t + off + rng.gauss() * 1.1, 50, 98));
    out[surface] = fitRatings(base, surface, t);
  }
  return out;
}

function compareRank(a, b) {
  if (a.score !== b.score) return b.score - a.score;
  return a.preseasonRank - b.preseasonRank;
}

function preseasonFade(week) {
  // Last year's points fall away as this season replaces them, so a great
  // year ends above the preseason No. 1 instead of stacking on top of it.
  const t = Math.max(0, Math.min(1, (week - 1) / 46));
  return 1 - t * 0.9;
}

function totalPoints(player, week = 47) {
  const byId = player.ledger;
  let sum = Math.round(player.preseason * preseasonFade(week));
  const others = [];
  for (const ev of activeCalendar) {
    const pts = byId[ev.id];
    if (ev.tier === "F") {
      if (pts) sum += pts;
      continue;
    }
    if (ev.tier === "GS" || (ev.tier === "M1000" && ev.mandatory)) {
      sum += pts || 0;
      continue;
    }
    if (pts != null) others.push(pts);
  }
  others.sort((a, b) => b - a);
  const keep = Math.min(6, others.length);
  for (let i = 0; i < keep; i++) sum += others[i];
  return sum;
}

function refreshScores(tour, week) {
  for (const p of tour) p.score = totalPoints(p, week);
}

function specFor(tier) {
  if (tier === "GS") return { size: 128, seeds: 16, byes: 0, players: 128 };
  if (tier === "M1000") return { size: 64, seeds: 16, byes: 8, players: 56 };
  return { size: 32, seeds: 8, byes: 0, players: 32 };
}

export function bracketList(n) {
  let seeds = [1];
  let d = 2;
  while (d <= n) {
    const next = [];
    for (const s of seeds) {
      next.push(s);
      next.push(d + 1 - s);
    }
    seeds = next;
    d *= 2;
  }
  return seeds;
}

function roundNames(size) {
  const n = Math.round(Math.log2(size));
  return ROUND_ORDER.slice(ROUND_ORDER.length - n);
}

export function buildSlots(field, spec, rng) {
  const ordered = field.slice().sort(compareRank);
  const slots = new Array(spec.size).fill(undefined);
  const seedList = bracketList(spec.seeds);
  const block = spec.size / spec.seeds;
  const seedAt = new Array(spec.seeds + 1);
  for (let blockIndex = 0; blockIndex < spec.seeds; blockIndex++) {
    const seedNum = seedList[blockIndex];
    const pos = blockIndex * block;
    const player = ordered[seedNum - 1];
    slots[pos] = player;
    player.seed = seedNum;
    seedAt[seedNum] = pos;
  }
  const byeAt = new Set();
  if (spec.byes) {
    for (let s = 1; s <= spec.byes; s++) {
      const opp = seedAt[s] ^ 1;
      byeAt.add(opp);
    }
  }
  const unseeded = ordered.slice(spec.seeds);
  const open = [];
  for (let i = 0; i < spec.size; i++) {
    if (slots[i] || byeAt.has(i)) continue;
    open.push(i);
  }
  rng.shuffle(unseeded);
  if (unseeded.length !== open.length) {
    throw new Error(`Draw fill mismatch: ${unseeded.length} players, ${open.length} slots`);
  }
  for (let i = 0; i < open.length; i++) {
    slots[open[i]] = unseeded[i];
    unseeded[i].seed = null;
  }
  return { slots, byeAt };
}

function selectField(tour, event, rng) {
  const ranked = tour.slice().sort(compareRank);
  const user = ranked.find((p) => p.isUser);
  const others = ranked.filter((p) => !p.isUser);
  let field;
  if (event.tier === "GS") field = others.slice(0, 127);
  else if (event.tier === "M1000") field = others.slice(0, 55);
  else if (event.tier === "500") {
    const stars = others.slice(0, 16);
    const mid = others.slice(16, 100);
    rng.shuffle(stars);
    rng.shuffle(mid);
    field = stars.slice(0, 5).concat(mid.slice(0, 26));
  } else {
    const mid = others.slice(20, others.length);
    rng.shuffle(mid);
    field = mid.slice(0, 31);
  }
  field = field.filter((p) => p && p !== user);
  const cap = specFor(event.tier).players - 1;
  if (field.length > cap) field.length = cap;
  while (field.length < cap) {
    const extra = others.find((p) => !field.includes(p));
    if (!extra) break;
    field.push(extra);
  }
  field.push(user);
  return field;
}

function userRank(tour) {
  const ranked = tour.slice().sort(compareRank);
  return ranked.findIndex((p) => p.isUser) + 1;
}

function shouldSkip(user, event, rank) {
  if (rank > 8) return false;
  if ((event.tier === "250" || event.tier === "125") && user.fatigue >= TUNING.skip250Fatigue) return true;
  if (event.tier === "500" && user.fatigue >= TUNING.skip500Fatigue) return true;
  return false;
}

function recover(user, event) {
  if (user.lastWeek == null) return;
  const rest = Math.max(0, event.week - user.lastWeek - 1);
  user.fatigue = Math.max(0, user.fatigue - rest * TUNING.restPerWeek);
}

function surfaceLabel(event) {
  return event.indoor ? `${event.surface} · indoor` : event.surface;
}

function blankEvent(event) {
  return {
    id: event.id,
    name: event.name,
    tier: event.tier,
    surface: event.surface,
    indoor: !!event.indoor,
    surfaceLabel: surfaceLabel(event),
    skipped: false,
    round: null,
    points: 0,
    score: null,
    opponent: null,
    matches: 0,
    rr: null,
  };
}

function describeOpponent(player, late, entryRank) {
  if (!late || !player.face) {
    return {
      named: false,
      rank: entryRank.get(player) || player.preseasonRank,
      seed: player.seed || null,
    };
  }
  return {
    named: true,
    name: player.face.name,
    era: player.face.era,
    country: player.face.country,
    rank: entryRank.get(player) || player.preseasonRank,
    seed: player.seed || null,
  };
}

function scoreLine(sets, userIsA) {
  if (!sets || !sets.length) return null;
  return sets.map(([x, y]) => (userIsA ? `${x}-${y}` : `${y}-${x}`)).join(" ");
}

function ensureFace(player, event, pool, used, rng) {
  if (player.face) return;
  const target = strength(player.ratings[event.surface], event.surface, { setIndex: 0, bestOf: 3 });
  const band = [];
  const rest = [];
  for (const p of pool) {
    const id = playerId(p);
    if (used.has(id)) continue;
    const d = Math.abs(p.ovr[event.surface] - target);
    const row = { p, id, d };
    if (d <= 2.4) band.push(row);
    rest.push(row);
  }
  const source = band.length ? band : rest;
  if (!source.length) return;
  // Prefer a handful of the closest, then pick one, so names vary.
  source.sort((a, b) => a.d - b.d);
  const short = source.slice(0, Math.min(6, source.length));
  const pick = short[rng.int(short.length)];
  used.add(pick.id);
  player.face = { name: pick.p.name, era: pick.p.era, country: pick.p.country };
}

function pointsForResult(tier, round, hadBye, names) {
  if (round === "W") return POINTS[tier].W;
  if (hadBye && round === names[1]) return POINTS[tier][names[0]];
  return POINTS[tier][round] ?? 0;
}

function playBracket(slots, event, rng, facePool, usedFaces) {
  const names = roundNames(slots.length);
  let current = slots;
  const out = new Map();
  const hadBye = new Set();
  const userLog = {
    matches: 0,
    loss: null,
    finalWin: null,
  };
  for (let r = 0; r < names.length; r++) {
    const roundName = names[r];
    const late = roundName === "QF" || roundName === "SF" || roundName === "F";
    const next = [];
    for (let i = 0; i < current.length; i += 2) {
      const a = current[i];
      const b = current[i + 1];
      if (a && !b) {
        if (r === 0) hadBye.add(a);
        next.push(a);
        continue;
      }
      if (b && !a) {
        if (r === 0) hadBye.add(b);
        next.push(b);
        continue;
      }
      if (!a && !b) {
        next.push(null);
        continue;
      }
      if (late) {
        if (!a.isUser) ensureFace(a, event, facePool, usedFaces, rng);
        if (!b.isUser) ensureFace(b, event, facePool, usedFaces, rng);
      }
      const userIn = !!(a.isUser || b.isUser);
      const res = playMatchReal(
        a,
        b,
        event,
        roundName,
        late,
        rng.gauss() * TUNING.formStd,
        rng.gauss() * TUNING.formStd,
        rng,
        userIn,
        event.bestOf === 5 ? 3 : 2,
      );
      const winner = res.aWins ? a : b;
      const loser = res.aWins ? b : a;
      out.set(loser, roundName);
      if (userIn) {
        userLog.matches++;
        taxFatigue(a.isUser ? a : b, event);
        const userIsA = a.isUser;
        const userWon = winner.isUser;
        const opp = userWon ? loser : winner;
        const packed = {
          round: roundName,
          score: scoreLine(res.sets, userIsA),
          opponent: opp,
          won: userWon,
        };
        if (!userWon) userLog.loss = packed;
        else if (roundName === "F") userLog.finalWin = packed;
      }
      next.push(winner);
    }
    if (next.length !== current.length / 2) throw new Error("Bracket did not halve");
    current = next;
  }
  const champ = current[0];
  if (champ) out.set(champ, "W");
  return { out, hadBye, userLog, names, champ };
}

function playFinals(field, event, rng, facePool, usedFaces, entryRank) {
  // Groups: 1,4,5,8 and 2,3,6,7. Seeds are ranking order inside the eight.
  const seeded = field.slice().sort(compareRank);
  const groupOf = [
    [seeded[0], seeded[3], seeded[4], seeded[7]],
    [seeded[1], seeded[2], seeded[5], seeded[6]],
  ];
  const rrWins = new Map();
  const setsFor = new Map();
  const setsAgainst = new Map();
  for (const p of seeded) {
    rrWins.set(p, 0);
    setsFor.set(p, 0);
    setsAgainst.set(p, 0);
  }
  const userLog = { matches: 0, losses: [], wins: [] };
  function playOne(a, b) {
    if (!a.isUser) ensureFace(a, event, facePool, usedFaces, rng);
    if (!b.isUser) ensureFace(b, event, facePool, usedFaces, rng);
    const res = playMatchReal(
      a, b, event, "RR", true,
      rng.gauss() * TUNING.formStd,
      rng.gauss() * TUNING.formStd,
      rng,
      a.isUser || b.isUser,
      2,
    );
    const winner = res.aWins ? a : b;
    const loser = res.aWins ? b : a;
    rrWins.set(winner, rrWins.get(winner) + 1);
    const wf = res.aWins ? res.aSets : res.bSets;
    const lf = res.aWins ? res.bSets : res.aSets;
    setsFor.set(winner, setsFor.get(winner) + wf);
    setsAgainst.set(winner, setsAgainst.get(winner) + lf);
    setsFor.set(loser, setsFor.get(loser) + lf);
    setsAgainst.set(loser, setsAgainst.get(loser) + wf);
    if (a.isUser || b.isUser) {
      userLog.matches++;
      taxFatigue(a.isUser ? a : b, event);
      const userIsA = a.isUser;
      const packed = {
        round: "RR",
        score: scoreLine(res.sets, userIsA),
        opponent: userIsA ? b : a,
        won: winner.isUser,
      };
      if (winner.isUser) userLog.wins.push(packed);
      else userLog.losses.push(packed);
    }
    return winner;
  }
  for (const g of groupOf) {
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) playOne(g[i], g[j]);
    }
  }
  function standings(group) {
    return group.slice().sort((a, b) => {
      const dw = rrWins.get(b) - rrWins.get(a);
      if (dw) return dw;
      const da = (setsFor.get(b) - setsAgainst.get(b)) - (setsFor.get(a) - setsAgainst.get(a));
      if (da) return da;
      return compareRank(a, b);
    });
  }
  const A = standings(groupOf[0]);
  const B = standings(groupOf[1]);
  // Winner of A plays runner-up of B.
  function knock(a, b, roundName) {
    if (!a.isUser) ensureFace(a, event, facePool, usedFaces, rng);
    if (!b.isUser) ensureFace(b, event, facePool, usedFaces, rng);
    const res = playMatchReal(
      a, b, event, roundName, true,
      rng.gauss() * TUNING.formStd,
      rng.gauss() * TUNING.formStd,
      rng,
      a.isUser || b.isUser,
      2,
    );
    const winner = res.aWins ? a : b;
    const loser = res.aWins ? b : a;
    if (a.isUser || b.isUser) {
      userLog.matches++;
      taxFatigue(a.isUser ? a : b, event);
      const userIsA = a.isUser;
      const packed = {
        round: roundName,
        score: scoreLine(res.sets, userIsA),
        opponent: winner.isUser ? loser : winner,
        won: winner.isUser,
      };
      if (winner.isUser) userLog.wins.push(packed);
      else userLog.losses.push(packed);
    }
    return { winner, loser };
  }
  const sf1 = knock(A[0], B[1], "SF");
  const sf2 = knock(B[0], A[1], "SF");
  const fin = knock(sf1.winner, sf2.winner, "F");
  const points = new Map();
  for (const p of seeded) points.set(p, rrWins.get(p) * 200);
  points.set(sf1.winner, points.get(sf1.winner) + 400);
  points.set(sf2.winner, points.get(sf2.winner) + 400);
  points.set(fin.winner, points.get(fin.winner) + 500);
  return { points, userLog, champ: fin.winner, rrWins, entryRank };
}

function buildTour(db, userRatings, rng) {
  const sorted = db.slice().sort((a, b) => b.all_court - a.all_court);
  const tour = [];
  const reserved = new Set();
  for (let i = 0; i < 16; i++) {
    const p = sorted[i];
    reserved.add(playerId(p));
    tour.push({
      isUser: false,
      preseasonRank: i + 1,
      preseason: preseasonPoints(i + 1),
      ledger: {},
      fatigue: 0,
      lastWeek: null,
      seed: null,
      face: { name: p.name, era: p.era, country: p.country },
      ratings: {
        Hard: tourRatings(vecFromSurface(p.surface.Hard)),
        Clay: tourRatings(vecFromSurface(p.surface.Clay)),
        Grass: tourRatings(vecFromSurface(p.surface.Grass)),
      },
    });
  }
  for (let rank = 17; rank <= 150; rank++) {
    tour.push({
      isUser: false,
      preseasonRank: rank,
      preseason: preseasonPoints(rank),
      ledger: {},
      fatigue: 0,
      lastWeek: null,
      seed: null,
      face: null,
      ratings: synthRatings(curveOverall(rank), rng),
    });
  }
  const ratings = ATTRS.map((_, i) => clamp(userRatings[i], 40, 99));
  const user = {
    isUser: true,
    preseasonRank: 999,
    preseason: 0,
    ledger: {},
    fatigue: 0,
    lastWeek: null,
    seed: null,
    face: { name: "You", era: "", country: "" },
    ratings: { Hard: ratings, Clay: ratings.slice(), Grass: ratings.slice() },
  };
  tour.push(user);
  const facePool = db.filter((p) => !reserved.has(playerId(p)));
  return { tour, user, facePool };
}

function opponentView(player, late, rankMap) {
  return describeOpponent(player, late, rankMap);
}

export function simulateSeason(userRatings, db, rng = makeRng((Math.random() * 0x100000000) >>> 0), options = {}) {
  if (!Array.isArray(userRatings) || userRatings.length !== 9) {
    throw new Error("A season needs nine attribute ratings");
  }
  const previousCalendar = activeCalendar;
  activeCalendar = options.calendar || CALENDAR;
  const weights = options.weights || SCORE_WEIGHTS;
  const mastersTarget = options.mastersTarget || 9;
  const mastersName = options.mastersName || "Masters";
  const { tour, user, facePool } = buildTour(db, userRatings, rng);
  const tournaments = [];
  let wins = 0;
  let losses = 0;
  let streak = 0;
  let bestStreak = 0;
  let slamMatches = 0;
  let slamWins = 0;

  const bump = (won) => {
    if (won) {
      wins++;
      streak++;
      if (streak > bestStreak) bestStreak = streak;
    } else {
      losses++;
      streak = 0;
    }
  };

  for (const event of activeCalendar) {
    refreshScores(tour, event.week);
    const rank = userRank(tour);
    recover(user, event);
    const row = blankEvent(event);

    if (event.tier === "F") {
      const ranked = tour.slice().sort(compareRank);
      const field = ranked.slice(0, 8);
      const qualified = field.includes(user);
      if (!qualified) {
        row.round = "DNQ";
        // Still play it so the ranking reflects the real Finals.
        const { points } = playFinals(field, event, rng, facePool, new Set(), new Map());
        for (const [p, pts] of points) p.ledger[event.id] = pts;
        tournaments.push(row);
        continue;
      }
      const usedFaces = new Set(field.filter((p) => p.face).map((p) => `${p.face.era}::${p.face.name}`));
      const entryRank = new Map(ranked.map((p, i) => [p, i + 1]));
      const finals = playFinals(field, event, rng, facePool, usedFaces, entryRank);
      for (const [p, pts] of finals.points) p.ledger[event.id] = pts;
      row.points = finals.points.get(user) || 0;
      row.matches = finals.userLog.matches;
      const rrW = finals.userLog.wins.filter((m) => m.round === "RR").length;
      const rrL = finals.userLog.losses.filter((m) => m.round === "RR").length;
      row.rr = `${rrW}-${rrL}`;
      for (const m of finals.userLog.wins) bump(true);
      for (const m of finals.userLog.losses) bump(false);
      const koLoss = finals.userLog.losses.find((m) => m.round === "SF" || m.round === "F");
      const koWinF = finals.userLog.wins.find((m) => m.round === "F");
      if (koWinF) {
        row.round = "W";
        row.score = koWinF.score;
        row.opponent = opponentView(koWinF.opponent, true, entryRank);
      } else if (koLoss) {
        row.round = koLoss.round;
        row.score = koLoss.score;
        row.opponent = opponentView(koLoss.opponent, true, entryRank);
      } else {
        row.round = "RR";
        const last = finals.userLog.losses[finals.userLog.losses.length - 1];
        if (last) {
          row.score = last.score;
          row.opponent = opponentView(last.opponent, true, entryRank);
        }
      }
      user.lastWeek = event.endWeek;
      tournaments.push(row);
      continue;
    }

    if (shouldSkip(user, event, rank)) {
      row.skipped = true;
      tournaments.push(row);
      continue;
    }

    const spec = specFor(event.tier);
    const field = selectField(tour, event, rng);
    const ranked = tour.slice().sort(compareRank);
    const entryRank = new Map(ranked.map((p, i) => [p, i + 1]));
    const { slots } = buildSlots(field, spec, rng);
    const usedFaces = new Set();
    for (const p of field) {
      if (p.face) usedFaces.add(`${p.face.era}::${p.face.name}`);
    }
    const bracket = playBracket(slots, event, rng, facePool, usedFaces);
    for (const p of field) {
      const round = bracket.out.get(p);
      if (!round) throw new Error(`No result for a player at ${event.name}`);
      p.ledger[event.id] = pointsForResult(event.tier, round, bracket.hadBye.has(p), bracket.names);
    }
    row.points = user.ledger[event.id] || 0;
    row.matches = bracket.userLog.matches;
    // Walk the user's matches. playBracket only stored the loss and the final.
    // Match wins/losses need every round. Re-read: userLog.matches counts them
    // but bump() was not called inside the bracket. Count from the result.
    const userRound = bracket.out.get(user);
    const wonEvent = userRound === "W";
    // Every match the user played is a win except the last one if they lost.
    const matchWins = wonEvent ? row.matches : Math.max(0, row.matches - 1);
    const matchLosses = wonEvent ? 0 : row.matches > 0 ? 1 : 0;
    for (let i = 0; i < matchWins; i++) {
      bump(true);
      if (event.tier === "GS") {
        slamMatches++;
        slamWins++;
      }
    }
    for (let i = 0; i < matchLosses; i++) {
      bump(false);
      if (event.tier === "GS") slamMatches++;
    }
    row.round = userRound;
    if (wonEvent && bracket.userLog.finalWin) {
      row.score = bracket.userLog.finalWin.score;
      row.opponent = opponentView(bracket.userLog.finalWin.opponent, true, entryRank);
    } else if (bracket.userLog.loss) {
      row.score = bracket.userLog.loss.score;
      const late = ["QF", "SF", "F"].includes(bracket.userLog.loss.round);
      row.opponent = opponentView(bracket.userLog.loss.opponent, late, entryRank);
    }
    user.lastWeek = event.endWeek;
    tournaments.push(row);
  }

  refreshScores(tour, 47);
  const rank = userRank(tour);
  const slamsWon = tournaments.filter((t) => t.tier === "GS" && t.round === "W").length;
  const mastersWon = tournaments.filter((t) => t.tier === "M1000" && t.round === "W").length;
  const titles = tournaments.filter((t) => t.round === "W").length;
  const result = {
    wins,
    losses,
    rank,
    points: user.score,
    slamsWon,
    mastersWon,
    titles,
    bestStreak,
    slamMatches,
    slamWins,
    tournaments,
    ratings: user.ratings.Hard.slice(),
  };
  result.tour = options.tour || "ATP";
  result.mastersTarget = mastersTarget;
  result.mastersName = mastersName;
  result.headline = headlineOf(result);
  const scored = seasonScore(result, { weights, mastersTarget, scale: options.scale });
  result.seasonScore = scored.score;
  result.scoreLabel = scored.label;
  result.scoreParts = scored.parts;
  activeCalendar = previousCalendar;
  return result;
}

const SCORE_WEIGHTS = {
  win: 30,
  slam: { W: 10, F: 6, SF: 3, QF: 1.5, R16: 0.5 },
  master: { W: 2, F: 1.2, SF: 0.6, QF: 0.25 },
  finals: { W: 12, F: 7, SF: 4, RR: 2 },
  small: { 500: { W: 2.5, F: 1.2, SF: 0.5 }, 250: { W: 1.5, F: 0.7, SF: 0.3 }, 125: { W: 0.8, F: 0.4, SF: 0.15 } },
  smallCap: 8,
};

function round1(n) {
  return Math.round(n * 10) / 10;
}

export function scoreLabel(score) {
  if (score >= 100) return "Greatest season ever";
  if (score >= 90) return "Hall of Fame";
  if (score >= 75) return "Champion";
  if (score >= 55) return "Contender";
  if (score >= 15) return "Journeyman";
  if (score >= 1) return "Also-ran";
  return "Rough year";
}

// 100 is an undefeated run through every event entered, including all four
// Slams, all nine Masters and the Finals. Win rate is 30, Slams 40, Masters
// 18, the Finals 12. 500s and 250s can add up to 8, then the total stops at
// 100, so resting from those events does not take points away. A season with
// no wins scores 0.
export const WTA_WEIGHTS = {
  win: 30,
  slam: { W: 10, F: 6, SF: 3, QF: 1.5, R16: 0.5 },
  master: { W: 1.8, F: 1.08, SF: 0.54, QF: 0.22 },
  finals: { W: 12, F: 7, SF: 4, RR: 2 },
  small: { 500: { W: 2.5, F: 1.2, SF: 0.5 }, 250: { W: 1.5, F: 0.7, SF: 0.3 }, 125: { W: 0.8, F: 0.4, SF: 0.15 } },
  smallCap: 8,
};

export function seasonScore(result, options = {}) {
  const weights = options.weights || SCORE_WEIGHTS;
  const mastersTarget = options.mastersTarget || 9;
  const scale = options.scale || 1;
  const wins = result.wins || 0;
  const losses = result.losses || 0;
  const played = wins + losses;
  const empty = {
    win: 0, slams: 0, masters: 0, finals: 0, small: 0,
    winMax: weights.win, slamMax: 40, masterMax: 18, finalsMax: 12, smallMax: weights.smallCap,
    slamTitles: 0, masterTitles: 0, smallTitles: 0,
    finalsText: "Did not qualify",
    raw: 0, perfect: false,
  };
  if (!wins || !played) {
    return { score: 0, label: scoreLabel(0), parts: empty };
  }
  const win = losses === 0 ? weights.win : (weights.win * wins) / played;
  let slams = 0;
  let masters = 0;
  let finals = 0;
  let small = 0;
  let slamTitles = 0;
  let masterTitles = 0;
  let smallTitles = 0;
  let finalsText = "Did not qualify";
  let enteredAllWon = true;
  for (const t of result.tournaments || []) {
    if (t.skipped) continue;
    if (t.round !== "W") enteredAllWon = false;
    if (t.tier === "GS") {
      slams += weights.slam[t.round] || 0;
      if (t.round === "W") slamTitles += 1;
    } else if (t.tier === "M1000") {
      masters += weights.master[t.round] || 0;
      if (t.round === "W") masterTitles += 1;
    } else if (t.tier === "F") {
      const key = t.round === "RR" ? "RR" : t.round;
      finals = weights.finals[key] || 0;
      finalsText = t.round === "W" ? "Champion" : t.round === "F" ? "Finalist" : t.round === "SF" ? "Semi-final" : "Round robin";
    } else if (t.tier === "500" || t.tier === "250" || t.tier === "125") {
      small += (weights.small[t.tier] && weights.small[t.tier][t.round]) || 0;
      if (t.round === "W") smallTitles += 1;
    }
  }
  small = Math.min(weights.smallCap, small);
  const raw = win + slams + masters + finals + small;
  const scaled = raw * scale;
  const perfect = losses === 0 && enteredAllWon && slamTitles === 4 && masterTitles === mastersTarget && finalsText === "Champion";
  // Below 84 the score is the scaled total, so a typical expert season stays put.
  // Above 84 it is squeezed toward 99, which now needs almost every big title.
  // WTA passes a scale under 1 so the same curve lines up with the ATP tour.
  const knee = 84;
  const ceiling = 108;
  let score;
  if (perfect) score = 100;
  else if (scaled <= knee) score = Math.max(0, Math.round(scaled));
  else {
    const t = Math.min(1, (scaled - knee) / (ceiling - knee));
    const eased = 1 - (1 - t) ** 2;
    score = Math.min(99, Math.round(knee + eased * 15));
  }
  return {
    score,
    label: scoreLabel(score),
    parts: {
      win: round1(win),
      slams: round1(slams),
      masters: round1(masters),
      finals: round1(finals),
      small: round1(small),
      winMax: SCORE_WEIGHTS.win,
      slamMax: 40,
      masterMax: 18,
      finalsMax: 12,
      smallMax: weights.smallCap,
      slamTitles,
      masterTitles,
      smallTitles,
      finalsText,
      raw: round1(raw),
      perfect,
    },
  };
}

export function headlineOf(r) {
  const place = r.rank === 1 ? "year-end No. 1" : `year-end No. ${r.rank}`;
  const target = r.mastersTarget || 9;
  const label = r.mastersName || "Masters";
  return `${r.slamsWon}/4 Slams, ${r.mastersWon}/${target} ${label}, record ${r.wins}-${r.losses}, ${place}`;
}

export function roundLabel(round, tier) {
  if (!round) return "";
  if (round === "W") return "Champion";
  if (round === "DNQ") return "Did not qualify";
  if (round === "RR") return "Round robin";
  if (round === "F") return "Final";
  if (round === "SF") return "Semi-final";
  if (round === "QF") return "Quarter-final";
  if (round === "R16") return "Round of 16";
  if (round === "R32") return tier === "250" || tier === "500" ? "First round" : "Round of 32";
  if (round === "R64") return tier === "M1000" ? "First round" : "Round of 64";
  if (round === "R128") return "First round";
  return round;
}

export function opponentText(opponent) {
  if (!opponent) return "";
  if (opponent.named && opponent.name) {
    const era = opponent.era ? ` (${opponent.era})` : "";
    return `${opponent.name}${era}`;
  }
  if (opponent.seed) return `No. ${opponent.seed} seed`;
  if (opponent.rank) return `No. ${opponent.rank}`;
  return "a ranked opponent";
}

// Isolated match used by the calibration harness.
export function playIsolated(aRatings, bRatings, surface, bestOf, rng, late = true) {
  return simulateMatch(aRatings, bRatings, surface, bestOf, rng, late).aWins;
}

export function simulateMatch(aRatings, bRatings, surface, bestOf, rng, late = true) {
  const event = { surface, bestOf, tier: "GS" };
  const pack = (r) => ({ Hard: r, Clay: r, Grass: r });
  const a = { isUser: true, fatigue: 0, ratings: pack(aRatings) };
  const b = { isUser: false, fatigue: 0, ratings: pack(bRatings), face: { name: "Opp", era: "", country: "" } };
  return playMatchReal(
    a, b, event, late ? "F" : "R32", late,
    rng.gauss() * TUNING.formStd,
    rng.gauss() * TUNING.formStd,
    rng,
    false,
    bestOf === 5 ? 3 : 2,
  );
}

export function ratingsOn(player, surface) {
  return vecFromSurface(player.surface[surface]);
}
