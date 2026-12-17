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
  easy: { hit: 0.92, min: 900, span: 1600 },
  medium: { hit: 0.8, min: 1400, span: 1800 },
  hard: { hit: 0.58, min: 2000, span: 2400 },
};

function tune(bot, topicId) {
  if (bot.strong.includes(topicId)) return { hit: 0.12, time: -500 };
  if (bot.weak.includes(topicId)) return { hit: -0.12, time: 600 };
  return { hit: 0, time: 0 };
}

export function planAnswer(bot, topicId, difficulty, fast, rand = Math.random) {
  const level = BASE[difficulty] || BASE.medium;
  const shift = tune(bot, topicId || "");
  const hit = Math.min(0.97, Math.max(0.2, level.hit + shift.hit));
  const correct = rand() < hit;
  if (fast) return { correct, elapsedMs: 40 };
  const min = Math.max(400, level.min + shift.time);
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

export function chooseCategory(bot, topics, used, rand = Math.random) {
  const unused = topics.filter((topic) => !used.has(topic.id));
  const pool = unused.length ? unused : topics.slice();
  const strong = pool.filter((topic) => bot.strong.includes(topic.id));
  const neutral = pool.filter((topic) => !bot.strong.includes(topic.id) && !bot.weak.includes(topic.id));
  const weak = pool.filter((topic) => bot.weak.includes(topic.id));
  const bag = strong.length ? strong : neutral.length ? neutral : weak.length ? weak : pool;
  return bag[Math.floor(rand() * bag.length)];
}

export function randomCategory(topics, used, rand = Math.random) {
  const unused = topics.filter((topic) => !used.has(topic.id));
  const pool = unused.length ? unused : topics;
  return pool[Math.floor(rand() * pool.length)];
}

export function decideSet(you, opp, youMs, oppMs) {
  if (you > opp) return { winner: "you", tied: false };
  if (opp > you) return { winner: "opp", tied: false };
  if (youMs < oppMs) return { winner: "you", tied: true };
  if (oppMs < youMs) return { winner: "opp", tied: true };
  return { winner: "you", tied: true };
}

export function pickerFor(roundIndex, youFirst) {
  const youPick = youFirst ? roundIndex % 2 === 0 : roundIndex % 2 === 1;
  return youPick ? "you" : "opp";
}
