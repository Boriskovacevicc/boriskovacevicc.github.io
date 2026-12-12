// Headless balance check. Plays full drafts with the live rules, then the
// season engine. No UI.
//
//   node tennis-draft/tools/draft-balance.mjs          # 5000 each
//   node tennis-draft/tools/draft-balance.mjs 200      # quicker look
//
// Strategies
//   expert  scouts every slot, spends the era reroll on the weakest offer
//           when its best card is under 94, spends the surface reroll where
//           the other two surfaces are better on average, then locks the
//           highest remaining rating
//   casual  goes in slot order, picks at random among the top 3, rerolls the
//           era once if the best card is under 86, and rerolls a surface once
//           if the chosen card is under 88
//   random  slot order, a uniform card, and a coin flip on each reroll button

import { readFileSync } from "node:fs";
import { ATTRS, SURFACES, TUNING, makeRng, simulateSeason } from "../js/engine.js";

const ERAS = ["Pre-1980s", "1980s", "1990s", "2000s", "2010s", "2020s"];
const DEAL = 8;
const N = Math.max(1, Number(process.argv[2]) || 5000);

const db = JSON.parse(readFileSync(new URL("../data/atp-players.json", import.meta.url), "utf8"));
const byEra = Object.fromEntries(ERAS.map((era) => [era, db.filter((p) => p.era === era)]));

function idOf(player) {
  return `${player.era}::${player.name}`;
}

function ratingOf(player, surface, attr) {
  return player.surface[surface][attr];
}

function bestSurface(player, attr) {
  let best = SURFACES[0];
  for (const surface of SURFACES) {
    if (ratingOf(player, surface, attr) > ratingOf(player, best, attr)) best = surface;
  }
  return best;
}

// Top of each era for each attribute, on that player's best surface.
const elite = {};
for (const era of ERAS) {
  elite[era] = {};
  for (const attr of ATTRS) {
    const ranked = byEra[era].slice().sort((a, b) => ratingOf(b, bestSurface(b, attr), attr) - ratingOf(a, bestSurface(a, attr), attr));
    elite[era][attr] = {
      best: ranked[0],
      top5: new Set(ranked.slice(0, 5).map(idOf)),
    };
  }
  const byCourt = byEra[era].slice().sort((a, b) => b.all_court - a.all_court);
  elite[era].court = new Set(byCourt.slice(0, 5).map(idOf));
}

function roll(rng, used) {
  let era = ERAS[rng.int(ERAS.length)];
  let pool = byEra[era].filter((p) => !used.has(idOf(p)));
  if (pool.length < DEAL) {
    era = ERAS[rng.int(ERAS.length)];
    pool = byEra[era].filter((p) => !used.has(idOf(p)));
  }
  const bag = pool.slice();
  rng.shuffle(bag);
  return {
    era,
    cards: bag.slice(0, DEAL).map((player) => ({
      id: idOf(player),
      player,
      surface: SURFACES[rng.int(SURFACES.length)],
    })),
  };
}

function topUp(offer, rng, used) {
  offer.cards = offer.cards.filter((card) => !used.has(card.id));
  const have = new Set(offer.cards.map((card) => card.id));
  const pool = byEra[offer.era].filter((p) => !used.has(idOf(p)) && !have.has(idOf(p)));
  rng.shuffle(pool);
  while (offer.cards.length < DEAL && pool.length) {
    const player = pool.pop();
    offer.cards.push({ id: idOf(player), player, surface: SURFACES[rng.int(SURFACES.length)] });
  }
}

function cardRating(card, attr) {
  return ratingOf(card.player, card.surface, attr);
}

function otherSurfaces(surface) {
  return SURFACES.filter((item) => item !== surface);
}

function scout(rng) {
  return ATTRS.map((attr) => ({ attr, ...roll(rng, new Set()) }));
}

function rerollEra(offers, index, rng) {
  const fresh = roll(rng, new Set());
  offers[index] = { attr: ATTRS[index], ...fresh };
}

function rerollSurface(card, attr, rng) {
  const others = otherSurfaces(card.surface);
  card.surface = others[rng.int(2)];
  return cardRating(card, attr);
}

function draftExpert(rng) {
  const offers = scout(rng);
  let worst = 0;
  let worstBest = Infinity;
  for (let i = 0; i < 9; i++) {
    const best = Math.max(...offers[i].cards.map((card) => cardRating(card, ATTRS[i])));
    if (best < worstBest) {
      worstBest = best;
      worst = i;
    }
  }
  if (worstBest < 94) rerollEra(offers, worst, rng);

  let gain = 0;
  let target = null;
  for (let i = 0; i < 9; i++) {
    const attr = ATTRS[i];
    const card = offers[i].cards.reduce((best, item) => (cardRating(item, attr) > cardRating(best, attr) ? item : best));
    const others = otherSurfaces(card.surface);
    const expected = (ratingOf(card.player, others[0], attr) + ratingOf(card.player, others[1], attr)) / 2;
    const delta = expected - cardRating(card, attr);
    if (delta > gain) {
      gain = delta;
      target = card;
    }
  }
  if (target) {
    const others = otherSurfaces(target.surface);
    target.surface = others[rng.int(2)];
  }

  const used = new Set();
  const picks = Array(9).fill(null);
  for (let n = 0; n < 9; n++) {
    let best = null;
    for (let i = 0; i < 9; i++) {
      if (picks[i]) continue;
      for (const card of offers[i].cards) {
        if (used.has(card.id)) continue;
        const value = cardRating(card, ATTRS[i]);
        if (!best || value > best.value) best = { i, card, value };
      }
    }
    picks[best.i] = best.card;
    used.add(best.card.id);
    for (let i = 0; i < 9; i++) {
      if (!picks[i] && offers[i].cards.some((card) => card.id === best.card.id)) topUp(offers[i], rng, used);
    }
  }
  return picks.map((card, i) => cardRating(card, ATTRS[i]));
}

function draftCasual(rng) {
  const offers = scout(rng);
  const used = new Set();
  const ratings = [];
  let eraLeft = true;
  let surfaceLeft = true;
  for (let i = 0; i < 9; i++) {
    let offer = offers[i];
    const attr = ATTRS[i];
    const bestNow = Math.max(...offer.cards.map((card) => cardRating(card, attr)));
    if (eraLeft && bestNow < 86) {
      offer = { attr, ...roll(rng, used) };
      offers[i] = offer;
      eraLeft = false;
    }
    const open = offer.cards.filter((card) => !used.has(card.id));
    const ranked = open.slice().sort((a, b) => cardRating(b, attr) - cardRating(a, attr));
    const pool = ranked.slice(0, Math.min(3, ranked.length));
    let card = pool[rng.int(pool.length)];
    if (surfaceLeft && cardRating(card, attr) < 88) {
      rerollSurface(card, attr, rng);
      surfaceLeft = false;
    }
    ratings.push(cardRating(card, attr));
    used.add(card.id);
    for (let j = i + 1; j < 9; j++) {
      if (offers[j].cards.some((item) => item.id === card.id)) topUp(offers[j], rng, used);
    }
  }
  return ratings;
}

function draftRandom(rng) {
  const offers = scout(rng);
  const used = new Set();
  const ratings = [];
  const eraAt = rng() < 0.5 ? rng.int(9) : -1;
  const surfaceAt = rng() < 0.5 ? rng.int(9) : -1;
  for (let i = 0; i < 9; i++) {
    let offer = offers[i];
    if (i === eraAt) {
      offer = { attr: ATTRS[i], ...roll(rng, used) };
      offers[i] = offer;
    }
    const open = offer.cards.filter((card) => !used.has(card.id));
    let card = open[rng.int(open.length)];
    if (i === surfaceAt) rerollSurface(card, ATTRS[i], rng);
    ratings.push(cardRating(card, ATTRS[i]));
    used.add(card.id);
    for (let j = i + 1; j < 9; j++) {
      if (offers[j].cards.some((item) => item.id === card.id)) topUp(offers[j], rng, used);
    }
  }
  return ratings;
}

function sampleDeals(samples) {
  const rng = makeRng(42);
  const stat = {};
  for (const attr of ATTRS) {
    stat[attr] = { maxes: [], eliteInDeal: 0, top5InDeal: 0, courtInDeal: 0, ge95: 0, ge90: 0 };
  }
  for (let n = 0; n < samples; n++) {
    for (let i = 0; i < 9; i++) {
      const attr = ATTRS[i];
      const offer = roll(rng, new Set());
      const values = offer.cards.map((card) => cardRating(card, attr));
      const max = Math.max(...values);
      const bag = stat[attr];
      bag.maxes.push(max);
      if (max >= 95) bag.ge95++;
      if (max >= 90) bag.ge90++;
      const ids = new Set(offer.cards.map((card) => card.id));
      if (ids.has(idOf(elite[offer.era][attr].best))) bag.eliteInDeal++;
      if ([...ids].some((id) => elite[offer.era][attr].top5.has(id))) bag.top5InDeal++;
      if ([...ids].some((id) => elite[offer.era].court.has(id))) bag.courtInDeal++;
    }
  }
  const deals = samples * 9;
  console.log(`\nInitial deals, ${samples} drafts × 9 slots (${deals} deals), ${DEAL} from 50`);
  console.log("attr     medianMax  p10   p90   max>=95  max>=90  era#1 shown  top5 shown  courtTop5");
  for (const attr of ATTRS) {
    const bag = stat[attr];
    const sorted = bag.maxes.slice().sort((a, b) => a - b);
    const pct = (p) => sorted[Math.floor(p * (sorted.length - 1))];
    const share = (n) => `${((100 * n) / bag.maxes.length).toFixed(1)}%`.padStart(8);
    console.log(
      `${attr.padEnd(8)} ${String(pct(0.5)).padStart(9)} ${String(pct(0.1)).padStart(5)} ${String(pct(0.9)).padStart(5)} ${share(bag.ge95)} ${share(bag.ge90)} ${share(bag.eliteInDeal)} ${share(bag.top5InDeal)} ${share(bag.courtInDeal)}`,
    );
  }
}

function pct(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))];
}

function runStrategy(name, draft, n) {
  const rows = [];
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const rng = makeRng(1000 + i * 17 + name.length * 100000);
    const ratings = draft(rng);
    const season = simulateSeason(ratings, db, rng);
    const avg = ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
    rows.push({
      avg,
      wins: season.wins,
      losses: season.losses,
      score: season.seasonScore,
      slams: season.slamsWon,
    });
  }
  const seconds = (performance.now() - t0) / 1000;
  const take = (key) => rows.map((row) => row[key]).sort((a, b) => a - b);
  const avg = take("avg");
  const wins = take("wins");
  const losses = take("losses");
  const score = take("score");
  const slams = rows.reduce((sum, row) => sum + row.slams, 0) / n;
  const win95 = rows.filter((row) => row.wins >= 95).length / n;
  const win99 = rows.filter((row) => row.wins >= 99).length / n;
  const hot = rows.filter((row) => row.wins >= 99 && row.losses <= 3).length / n;
  const score90 = rows.filter((row) => row.score >= 90).length / n;
  const unbeaten = rows.filter((row) => row.score === 100).length / n;
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  console.log(`\n${name}  n=${n}  ${seconds.toFixed(1)}s  tuning pull=${TUNING.tourPull} divisor=${TUNING.gapDivisor} deal=${DEAL}`);
  console.log(`  build avg   median ${pct(avg, 0.5).toFixed(1)}  p10 ${pct(avg, 0.1).toFixed(1)}  p90 ${pct(avg, 0.9).toFixed(1)}  mean ${mean(avg).toFixed(1)}`);
  console.log(`  wins        median ${pct(wins, 0.5)}  p10 ${pct(wins, 0.1)}  p90 ${pct(wins, 0.9)}  mean ${mean(wins).toFixed(1)}`);
  console.log(`  losses      median ${pct(losses, 0.5)}  p10 ${pct(losses, 0.1)}  p90 ${pct(losses, 0.9)}  mean ${mean(losses).toFixed(1)}`);
  console.log(`  record med  ${pct(wins, 0.5)}-${pct(losses, 0.5)}`);
  console.log(`  score       median ${pct(score, 0.5)}  p10 ${pct(score, 0.1)}  p90 ${pct(score, 0.9)}  mean ${mean(score).toFixed(1)}`);
  console.log(`  wins p95 ${pct(wins, 0.95)}  p98 ${pct(wins, 0.98)}  p99 ${pct(wins, 0.99)}`);
  console.log(`  wins>=95 ${(100 * win95).toFixed(1)}%   wins>=99 ${(100 * win99).toFixed(1)}%   99+ wins and <=3 losses ${(100 * hot).toFixed(2)}%`);
  console.log(`  score>=90 ${(100 * score90).toFixed(1)}%   score 100 ${(100 * unbeaten).toFixed(2)}%   avg slams ${slams.toFixed(2)}`);
  return { name, medianScore: pct(score, 0.5), p10: pct(score, 0.1), p90: pct(score, 0.9), win95, score90, unbeaten, slams };
}

console.log(`Tennis Draft balance  players=${db.length}  N=${N}`);
sampleDeals(Math.max(N, 2000));
runStrategy("expert", draftExpert, N);
runStrategy("casual", draftCasual, N);
runStrategy("random", draftRandom, N);
