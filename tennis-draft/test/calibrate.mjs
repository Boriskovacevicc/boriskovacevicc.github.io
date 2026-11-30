import { readFileSync } from "node:fs";
import {
  ATTRS,
  CALENDAR,
  TUNING,
  bracketList,
  buildSlots,
  makeRng,
  playIsolated,
  ratingsOn,
  simulateMatch,
  seasonScore,
  simulateSeason,
  strength,
  tourRatings,
} from "../js/engine.js";

const db = JSON.parse(readFileSync(new URL("../data/atp-players.json", import.meta.url), "utf8"));
const eras = ["Pre-1980s", "1980s", "1990s", "2000s", "2010s", "2020s"];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function checkData() {
  assert(db.length === 300, `expected 300 players, got ${db.length}`);
  for (const era of eras) {
    const n = db.filter((p) => p.era === era).length;
    assert(n === 50, `${era} has ${n}`);
  }
  const names = new Set();
  for (const p of db) {
    const id = `${p.era}::${p.name}`;
    assert(!names.has(id), `duplicate ${id}`);
    names.add(id);
    for (const k of ATTRS) {
      for (const s of ["Hard", "Clay", "Grass"]) {
        const v = p.surface[s][k];
        assert(v >= 40 && v <= 99, `${p.name} ${s} ${k} ${v}`);
      }
    }
  }
}

function fakeField(n, userAt = 0) {
  const field = [];
  for (let i = 0; i < n; i++) {
    field.push({
      id: i,
      isUser: i === userAt,
      score: 1000 - i,
      preseasonRank: i + 1,
      seed: null,
    });
  }
  return field;
}

function checkDraws() {
  const rng = makeRng(7);
  let metSeed1Early = 0;
  for (let trial = 0; trial < 400; trial++) {
    for (const spec of [
      { size: 128, seeds: 16, byes: 0, players: 128 },
      { size: 64, seeds: 16, byes: 8, players: 56 },
      { size: 32, seeds: 8, byes: 0, players: 32 },
    ]) {
      const field = fakeField(spec.players, spec.players - 1);
      const { slots, byeAt } = buildSlots(field, spec, rng);
      const block = spec.size / spec.seeds;
      const list = bracketList(spec.seeds);
      const placed = [];
      for (let b = 0; b < spec.seeds; b++) {
        const pos = b * block;
        const player = slots[pos];
        assert(player && player.seed === list[b], `seed ${list[b]} not at block ${b}`);
        placed.push(player);
        if (list[b] <= spec.byes) assert(byeAt.has(pos ^ 1), `bye missing opposite seed ${list[b]}`);
      }
      const quarters = spec.size / 4;
      const q = new Set(placed.filter((p) => p.seed <= 4).map((p) => Math.floor(slots.indexOf(p) / quarters)));
      assert(q.size === 4, "top 4 seeds share a quarter");
      const halves = spec.size / 2;
      const s1 = slots.indexOf(placed.find((p) => p.seed === 1));
      const s2 = slots.indexOf(placed.find((p) => p.seed === 2));
      assert(Math.floor(s1 / halves) !== Math.floor(s2 / halves), "seeds 1 and 2 share a half");
      const sixteenth = spec.size / spec.seeds;
      const sections = new Set(placed.map((p) => Math.floor(slots.indexOf(p) / sixteenth)));
      assert(sections.size === spec.seeds, "seeds share a protected section");
      const filled = slots.filter(Boolean).length;
      assert(filled === spec.players, `filled ${filled} wanted ${spec.players}`);
      if (spec.size === 128) {
        const user = field.find((p) => p.isUser);
        if (slots[1] === user) metSeed1Early++;
      }
    }
  }
  assert(metSeed1Early > 0, "unseeded player never drew the No. 1 seed in round 1");
}

function rate(a, b, surface, bestOf, n, seed) {
  const rng = makeRng(seed);
  let w = 0;
  for (let i = 0; i < n; i++) if (playIsolated(a, b, surface, bestOf, rng, true)) w++;
  return w / n;
}

function flat(n) {
  return ATTRS.map(() => n);
}

function blownLeadRate(a, b, surface, n) {
  const rng = makeRng(99);
  let led = 0;
  let blown = 0;
  for (let i = 0; i < n; i++) {
    const res = simulateMatch(a, b, surface, 5, rng, true);
    if (res.setWins.length >= 2 && res.setWins[0] && res.setWins[1]) {
      led++;
      if (!res.aWins) blown++;
    }
  }
  return { led, blown, rate: led ? blown / led : 0 };
}

function summarize(label, seasons) {
  const n = seasons.length;
  const avg = (fn) => seasons.reduce((s, r) => s + fn(r), 0) / n;
  const undefeated = seasons.filter((r) => r.losses === 0 && r.wins > 0).length / n;
  const no1 = seasons.filter((r) => r.rank === 1).length / n;
  const slam4 = seasons.filter((r) => r.slamsWon === 4).length / n;
  const sortedW = seasons.map((r) => r.wins).sort((a, b) => a - b);
  const sortedL = seasons.map((r) => r.losses).sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const slamPlayed = seasons.reduce((s, r) => s + r.slamMatches, 0);
  const slamWon = seasons.reduce((s, r) => s + r.slamWins, 0);
  console.log(
    `${label}: n=${n} median ${sortedW[mid]}-${sortedL[mid]} ` +
      `mean ${avg((r) => r.wins).toFixed(1)}-${avg((r) => r.losses).toFixed(1)} ` +
      `undefeated ${(undefeated * 100).toFixed(1)}% No.1 ${(no1 * 100).toFixed(1)}% ` +
      `4 slams ${(slam4 * 100).toFixed(1)}% mean slams ${avg((r) => r.slamsWon).toFixed(2)} ` +
      `mean M1000 ${avg((r) => r.mastersWon).toFixed(2)} mean titles ${avg((r) => r.titles).toFixed(2)} ` +
      `mean rank ${avg((r) => r.rank).toFixed(1)} ` +
      `slam matches ${(100 * slamWon / Math.max(1, slamPlayed)).toFixed(2)}% (${slamWon}/${slamPlayed}) ` +
      `mean matches ${(avg((r) => r.wins + r.losses)).toFixed(1)}`,
  );
}

function greedyBuild(rng) {
  const used = new Set();
  const ratings = [];
  for (let a = 0; a < 9; a++) {
    const era = eras[rng.int(eras.length)];
    const pool = db.filter((p) => p.era === era && !used.has(`${p.era}::${p.name}`));
    const eight = pool.slice().sort(() => rng() - 0.5).slice(0, 8);
    let best = null;
    for (const p of eight) {
      const surface = ["Grass", "Clay", "Hard"][rng.int(3)];
      const rating = p.surface[surface][ATTRS[a]];
      if (!best || rating > best.rating) best = { p, rating };
    }
    used.add(`${best.p.era}::${best.p.name}`);
    ratings.push(best.rating);
  }
  return ratings;
}

function runSeasons(ratings, n, seed) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(simulateSeason(ratings, db, makeRng(seed + i * 17)));
  return out;
}

checkData();
checkDraws();
console.log("draw + data checks passed");
console.log("calendar", CALENDAR.length, "events");

const dj = db.find((p) => p.name === "Novak Djokovic" && p.era === "2010s");
const fed = db.find((p) => p.name === "Roger Federer" && p.era === "2000s");
const nadal = db.find((p) => p.name === "Rafael Nadal" && p.era === "2010s");
const djH = tourRatings(ratingsOn(dj, "Hard"));
const fedG = tourRatings(ratingsOn(fed, "Grass"));
const nadC = tourRatings(ratingsOn(nadal, "Clay"));
console.log(
  "strengths",
  "user98", strength(flat(98), "Hard", { setIndex: 0, bestOf: 3, late: true }).toFixed(2),
  "djH", strength(djH, "Hard", { setIndex: 0, bestOf: 3, late: true }).toFixed(2),
  "fedG", strength(fedG, "Grass", { setIndex: 0, bestOf: 5, late: true }).toFixed(2),
  "nadC", strength(nadC, "Clay", { setIndex: 0, bestOf: 5, late: true }).toFixed(2),
);

const top = db.slice().sort((a, b) => b.all_court - a.all_court).slice(0, 8);
console.log("\nIsolated Bo3 final win rate, flat 98 vs top 8 on hard");
let sum = 0;
for (const p of top) {
  const r = rate(flat(98), tourRatings(ratingsOn(p, "Hard")), "Hard", 3, 2000, 1000 + p.all_court * 10);
  sum += r;
  console.log(`  ${p.name} ${p.era} ${(r * 100).toFixed(1)}%`);
}
console.log(`  mean ${(sum / top.length * 100).toFixed(2)}%`);
console.log("98 vs Djokovic hard Bo3", (rate(flat(98), djH, "Hard", 3, 4000, 42) * 100).toFixed(2) + "%");
console.log("98 vs Djokovic hard Bo5", (rate(flat(98), djH, "Hard", 5, 2500, 43) * 100).toFixed(2) + "%");
console.log("98 vs Federer grass Bo5", (rate(flat(98), fedG, "Grass", 5, 2000, 44) * 100).toFixed(2) + "%");
console.log("98 vs Nadal clay Bo5", (rate(flat(98), nadC, "Clay", 5, 2000, 45) * 100).toFixed(2) + "%");
console.log("97 vs Djokovic hard Bo3", (rate(flat(97), djH, "Hard", 3, 2500, 46) * 100).toFixed(2) + "%");
console.log("99 vs Djokovic hard Bo3", (rate(flat(99), djH, "Hard", 3, 2000, 47) * 100).toFixed(2) + "%");

const cannon = [96, 95, 96, 94, 90, 88, 94, 60, 92];
const grinder = flat(88);
for (let set = 0; set < 5; set++) {
  const sa = strength(cannon, "Clay", { setIndex: set, bestOf: 5, late: set >= 3 });
  const sb = strength(grinder, "Clay", { setIndex: set, bestOf: 5, late: set >= 3 });
  console.log(`  stamina set ${set}: cannon ${sa.toFixed(1)} grinder ${sb.toFixed(1)}`);
}
const blow = blownLeadRate(cannon, grinder, "Clay", 700);
console.log(`glass cannon 2-0 leads blown on clay Bo5: ${(blow.rate * 100).toFixed(1)}% of ${blow.led} leads`);

console.log("\nFull seasons (divisor", TUNING.gapDivisor + ")");
const t0 = performance.now();
const perfect = runSeasons(flat(98), 200, 5000);
console.log(`200 perfect seasons in ${((performance.now() - t0) / 1000).toFixed(2)}s`);
summarize("flat 98", perfect);
summarize("flat 90", runSeasons(flat(90), 120, 8000));
summarize("flat 84", runSeasons(flat(84), 120, 9000));
summarize("flat 78", runSeasons(flat(78), 80, 10000));

const greedy = [];
const greedyRatings = [];
for (let i = 0; i < 80; i++) {
  const ratings = greedyBuild(makeRng(20000 + i));
  greedyRatings.push(ratings);
  greedy.push(simulateSeason(ratings, db, makeRng(30000 + i)));
}
const meanG = greedyRatings[0].map((_, i) => greedyRatings.reduce((s, r) => s + r[i], 0) / greedyRatings.length);
console.log("greedy draft mean attrs", meanG.map((n) => n.toFixed(1)).join(", "));
summarize("greedy draft", greedy);

function scoreDist(label, seasons) {
  const scores = seasons.map((r) => r.seasonScore).sort((a, b) => a - b);
  const n = scores.length;
  const mean = scores.reduce((s, x) => s + x, 0) / n;
  const pct = (p) => scores[Math.min(n - 1, Math.floor(p * (n - 1)))];
  const hundreds = scores.filter((s) => s === 100).length;
  const bands = {};
  for (const s of scores) {
    const name = s >= 100 ? "100" : s >= 90 ? "90-99" : s >= 75 ? "75-89" : s >= 55 ? "55-74" : s >= 30 ? "30-54" : "0-29";
    bands[name] = (bands[name] || 0) + 1;
  }
  console.log(`${label} score mean ${mean.toFixed(1)} median ${pct(0.5)} p10 ${pct(0.1)} p90 ${pct(0.9)} hundreds ${(100 * hundreds / n).toFixed(0)}% bands ${JSON.stringify(bands)}`);
}
scoreDist("flat 98", perfect);
scoreDist("flat 84", runSeasons(flat(84), 120, 9000));

function famousScore(spec) {
  const tournaments = [];
  for (const [name, round] of Object.entries(spec.slams)) {
    if (!round) tournaments.push({ tier: "GS", name, skipped: true, round: null });
    else tournaments.push({ tier: "GS", name, skipped: false, round });
  }
  for (const round of spec.masters) tournaments.push({ tier: "M1000", skipped: false, round });
  for (let i = spec.masters.length; i < 9; i++) tournaments.push({ tier: "M1000", skipped: true, round: null });
  tournaments.push({ tier: "F", skipped: spec.finals == null, round: spec.finals });
  for (const round of spec.small || []) tournaments.push({ tier: "500", skipped: false, round });
  const scored = seasonScore({ wins: spec.wins, losses: spec.losses, tournaments });
  console.log(`${spec.name}: ${scored.score} ${scored.label} raw ${scored.parts.raw} (win ${scored.parts.win}, slams ${scored.parts.slams}, masters ${scored.parts.masters}, finals ${scored.parts.finals}, small ${scored.parts.small}) — ${spec.note}`);
}
console.log("\nFamous seasons, approximate, on this formula");
famousScore({
  name: "McEnroe 1984", wins: 82, losses: 3,
  slams: { AO: null, RG: "F", W: "W", US: "W" },
  masters: ["W", "W", "W", "W", "F"],
  finals: "W",
  small: ["W", "W", "W"],
  note: "AO not played; RG final; year-end title. Masters are a rough fit to the modern nine.",
});
famousScore({
  name: "Federer 2006", wins: 92, losses: 5,
  slams: { AO: "W", RG: "F", W: "W", US: "W" },
  masters: ["W", "W", "W", "W", "F", "F"],
  finals: "W",
  small: ["W", "W", "W"],
  note: "3 Slams, RG final, 4 Masters titles and 2 Masters finals, year-end title.",
});
famousScore({
  name: "Federer 2005", wins: 81, losses: 4,
  slams: { AO: "SF", RG: "SF", W: "W", US: "W" },
  masters: ["W", "W", "W", "W", "F"],
  finals: "F",
  small: ["W", "W"],
  note: "Wimbledon and US Open; lost the year-end final.",
});
famousScore({
  name: "Djokovic 2015", wins: 82, losses: 6,
  slams: { AO: "W", RG: "F", W: "W", US: "W" },
  masters: ["W", "W", "W", "W", "W", "W", "F"],
  finals: "W",
  small: ["W", "W"],
  note: "3 Slams, RG final, 6 Masters, year-end title.",
});
famousScore({
  name: "Djokovic 2011", wins: 70, losses: 6,
  slams: { AO: "W", RG: "SF", W: "W", US: "W" },
  masters: ["W", "W", "W", "W", "W", "SF"],
  finals: "SF",
  small: ["W", "W"],
  note: "3 Slams, RG semi, 5 Masters. Year-end semi is the published result.",
});
famousScore({
  name: "Lendl 1986", wins: 74, losses: 6,
  slams: { AO: null, RG: "W", W: "F", US: "W" },
  masters: ["W", "W", "W", "F"],
  finals: "W",
  small: ["W", "W"],
  note: "AO was not held. French Open, US Open, Wimbledon final, year-end title.",
});
famousScore({
  name: "Nadal 2013", wins: 75, losses: 7,
  slams: { AO: null, RG: "W", W: "R128", US: "W" },
  masters: ["W", "W", "W", "W", "W", "F"],
  finals: "F",
  small: ["W", "W", "W"],
  note: "AO missed; Wimbledon first round; 5 Masters; lost the year-end final.",
});

const sample = perfect[0];
console.log("\nSample 98 season:", sample.headline, "titles", sample.titles, "streak", sample.bestStreak, "pts", sample.points);
for (const t of sample.tournaments) {
  const opp = t.opponent?.named ? `${t.opponent.name} (${t.opponent.era})` : t.opponent?.seed ? `seed ${t.opponent.seed}` : t.opponent?.rank ? `No.${t.opponent.rank}` : "";
  console.log(`  ${t.name.padEnd(18)} ${t.skipped ? "SKIP" : t.round} ${t.score || ""} ${opp} +${t.points}`);
}
