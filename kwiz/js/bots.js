import { pointsFor } from "./score.js";

// Hidden strengths. Names stay the ones already used in a match.
export const ROSTER = [
  { name: "Riley", strong: ["sports", "football", "tennis", "basketball", "golf", "olympics", "formula-1", "cricket", "rugby", "padel", "swimming"], weak: ["chemistry", "physics", "math", "biology"] },
  { name: "Jordan", strong: ["biology", "chemistry", "physics", "space", "dinosaurs", "body", "weather"], weak: ["film", "music", "video-games", "art"] },
  { name: "Casey", strong: ["geography", "flags", "capitals", "landmarks", "rivers", "languages"], weak: ["math", "chemistry", "physics"] },
  { name: "Avery", strong: ["film", "music", "video-games", "art", "food", "literature"], weak: ["math", "physics", "chemistry", "ancient-rome"] },
  { name: "Quinn", strong: ["history", "mythology", "ancient-rome", "ancient-egypt", "literature", "art"], weak: ["formula-1", "video-games", "basketball"] },
  { name: "Skye", strong: ["animals", "birds", "dinosaurs", "weather", "space", "biology"], weak: ["cars", "formula-1", "chess"] },
  { name: "Nico", strong: ["cars", "formula-1", "inventions", "physics", "math", "chess"], weak: ["mythology", "literature", "art", "film"] },
  { name: "Remy", strong: ["food", "languages", "music", "film", "literature", "art"], weak: ["rugby", "cricket", "golf", "physics"] },
];

const BASE = {
  easy: { hit: 0.92, min: 1150, span: 1600 },
  medium: { hit: 0.8, min: 1650, span: 1800 },
  hard: { hit: 0.58, min: 2250, span: 2400 },
};

function readTime(prompt) {
  const extra = Math.max(0, String(prompt || "").length - 60);
  return Math.min(400, extra * 10);
}

function tune(bot, topicId) {
  if (bot.strong.includes(topicId)) return { hit: 0.12, time: -500 };
  if (bot.weak.includes(topicId)) return { hit: -0.12, time: 600 };
  return { hit: 0, time: 0 };
}

export function planAnswer(bot, topicId, difficulty, fast, rand = Math.random, prompt = "") {
  const level = BASE[difficulty] || BASE.medium;
  const shift = tune(bot, topicId || "");
  const hit = Math.min(0.97, Math.max(0.2, level.hit + shift.hit));
  const correct = rand() < hit;
  if (fast) return { correct, elapsedMs: 40 };
  const min = Math.max(1100, level.min + shift.time + readTime(prompt));
  const elapsedMs = Math.round(min + rand() * level.span);
  return { correct, elapsedMs };
}

export function roundScore(bot, topicId, rand = Math.random) {
  const order = ["easy", "easy", "easy", "medium", "medium", "hard", "hard"];
  return order.reduce((sum, difficulty, index) => {
    const plan = planAnswer(bot, topicId, difficulty, false, rand);
    return sum + pointsFor(plan.elapsedMs, plan.correct, index === 6);
  }, 0);
}

function freshTopics(topics, used) {
  const unused = topics.filter((topic) => !used.has(topic.id));
  return unused.length ? unused : topics;
}

export function chooseCategory(bot, topics, used, rand = Math.random) {
  const pool = freshTopics(topics, used);
  const strong = pool.filter((topic) => bot.strong.includes(topic.id));
  const neutral = pool.filter((topic) => !bot.strong.includes(topic.id) && !bot.weak.includes(topic.id));
  const weak = pool.filter((topic) => bot.weak.includes(topic.id));
  const bag = strong.length ? strong : neutral.length ? neutral : weak.length ? weak : pool;
  return bag[Math.floor(rand() * bag.length)];
}

export function randomCategory(topics, used, rand = Math.random) {
  const pool = freshTopics(topics, used);
  return pool[Math.floor(rand() * pool.length)];
}

export function decideSet(you, opp) {
  if (you > opp) return { winner: "you" };
  if (opp > you) return { winner: "opp" };
  return { winner: "draw" };
}

export function pickDuration(roundIndex, fast) {
  if (fast) return 1200;
  return roundIndex < 2 ? 45000 : 15000;
}

export function pickerFor(roundIndex, youFirst) {
  const youPick = youFirst ? roundIndex % 2 === 0 : roundIndex % 2 === 1;
  return youPick ? "you" : "opp";
}

const MATCH_ROUNDS = 5;

export function seriesOver(setsYou, setsOpp, roundsPlayed) {
  const remaining = MATCH_ROUNDS - roundsPlayed;
  if (remaining <= 0) return true;
  return setsYou > setsOpp + remaining || setsOpp > setsYou + remaining;
}

export function roundPick(roundIndex, youFirst, setsYou, setsOpp, pointsYou, pointsOpp) {
  const alternate = pickerFor(roundIndex, youFirst);
  if (roundIndex !== 4 || setsYou !== 2 || setsOpp !== 2) return { who: alternate, reason: "" };
  if (pointsYou > pointsOpp) return { who: "you", reason: "points" };
  if (pointsOpp > pointsYou) return { who: "opp", reason: "points" };
  return { who: youFirst ? "you" : "opp", reason: "toss" };
}

export function pickNote(who, reason, botName, pointsYou, pointsOpp) {
  if (reason === "toss") return `Tied on total points (${pointsYou} – ${pointsOpp}) — coin toss winner picks`;
  if (reason === "points" && who === "you") return `You pick Round 5 — leading on total points (${pointsYou} – ${pointsOpp})`;
  if (reason === "points") return `${botName} picks Round 5 — leading on total points (${pointsOpp} – ${pointsYou})`;
  return "";
}

export function matchCall(setsYou, setsOpp, pointsYou, pointsOpp) {
  if (setsYou > setsOpp) return { winner: "you", via: "sets" };
  if (setsOpp > setsYou) return { winner: "opp", via: "sets" };
  if (pointsYou > pointsOpp) return { winner: "you", via: "points" };
  if (pointsOpp > pointsYou) return { winner: "opp", via: "points" };
  return { winner: "draw", via: "points" };
}

export function pointsLine(pointsYou, pointsOpp, drawn) {
  const score = `${pointsYou} – ${pointsOpp}`;
  return drawn ? `Tied on total points: ${score}` : `Won on total points: ${score}`;
}
