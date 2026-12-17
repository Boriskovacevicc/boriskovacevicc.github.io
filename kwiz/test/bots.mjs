import { ROSTER, roundScore, planAnswer, chooseCategory, randomCategory, decideSet, pickerFor, pickDuration, seriesOver, roundPick, pickNote, matchCall, pointsLine } from "../js/bots.js";

let failed = 0;
const t = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${!cond && extra ? "  " + extra : ""}`);
  if (!cond) failed += 1;
};

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let value = Math.imul(a ^ (a >>> 15), 1 | a);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const neutral = ROSTER[0];
const scores = Array.from({ length: 800 }, (_, i) => roundScore(neutral, "history", mulberry32(1000 + i)));
const mean = scores.reduce((sum, n) => sum + n, 0) / scores.length;
t("a neutral topic averages near 100", mean >= 90 && mean <= 115, mean.toFixed(1));

const strong = Array.from({ length: 400 }, (_, i) => roundScore(neutral, "football", mulberry32(3000 + i)));
const weak = Array.from({ length: 400 }, (_, i) => roundScore(neutral, "chemistry", mulberry32(5000 + i)));
const strongMean = strong.reduce((sum, n) => sum + n, 0) / strong.length;
const weakMean = weak.reduce((sum, n) => sum + n, 0) / weak.length;
t("a favourite topic scores higher than a weak one", strongMean > weakMean + 12, `${strongMean.toFixed(1)} vs ${weakMean.toFixed(1)}`);
const quick = planAnswer(neutral, "football", "easy", false, () => 0);
t("a fast favourite still takes over a second", quick.elapsedMs >= 1100 && quick.elapsedMs <= 1300, String(quick.elapsedMs));
const shortPrompt = planAnswer(neutral, "history", "medium", false, () => 0.2, "Name the capital.");
const longPrompt = planAnswer(neutral, "history", "medium", false, () => 0.2, "Which of these long descriptions matches the landmark that was finished after decades of work by several architects?");
t("a long prompt adds a little reading time", longPrompt.elapsedMs - shortPrompt.elapsedMs >= 150 && longPrompt.elapsedMs - shortPrompt.elapsedMs <= 400, `${shortPrompt.elapsedMs} vs ${longPrompt.elapsedMs}`);

const topics = [
  { id: "football", name: "Football" },
  { id: "chemistry", name: "Chemistry" },
  { id: "history", name: "History" },
];
const pick = chooseCategory(neutral, topics, new Set(), () => 0);
t("the bot picks a favourite category first", pick.id === "football", pick.id);
const later = chooseCategory(neutral, topics, new Set(["football"]), () => 0);
t("a used favourite is skipped", later.id === "history", later.id);
const onlyFresh = new Set(["football", "history"]);
const repeats = Array.from({ length: 12 }, (_, i) => {
  const roll = (i + 0.5) / 12;
  return [chooseCategory(neutral, topics, onlyFresh, () => roll).id, randomCategory(topics, onlyFresh, () => roll).id];
});
t("a used category cannot be picked again", repeats.every(([botPick, anyPick]) => botPick === "chemistry" && anyPick === "chemistry"));

t("a higher score wins the set", decideSet(100, 90).winner === "you" && decideSet(70, 90).winner === "opp");
t("an exact tie draws the round", decideSet(86, 86).winner === "draw");
t("the first two topic picks last 45 seconds", pickDuration(0, false) === 45000 && pickDuration(1, false) === 45000 && pickDuration(2, false) === 15000 && pickDuration(4, false) === 15000 && pickDuration(0, true) === 1200);
t("the toss winner picks round 1", pickerFor(0, true) === "you" && pickerFor(0, false) === "opp");
t("picks alternate through round 4", pickerFor(1, true) === "opp" && pickerFor(2, true) === "you" && pickerFor(3, true) === "opp" && pickerFor(4, true) === "you");
t("three sets clinch with rounds left", seriesOver(3, 0, 3) && seriesOver(1, 3, 4));
t("2–0 after round 4 is clinched", seriesOver(2, 0, 4) && !seriesOver(2, 0, 3));
t("2–1 after round 4 still plays round 5", !seriesOver(2, 1, 4));
t("a 2–2 series is not over before round 5", !seriesOver(2, 2, 4) && seriesOver(2, 2, 5));
t("round 5 at 2–1 stays with the toss winner", roundPick(4, true, 2, 1, 300, 400).who === "you" && roundPick(4, false, 1, 2, 400, 300).who === "opp" && roundPick(4, true, 2, 1, 300, 400).reason === "");
t("round 5 at 2–2 goes to the points leader", roundPick(4, false, 2, 2, 410, 406).who === "you" && roundPick(4, true, 2, 2, 406, 410).who === "opp");
t("tied round 5 points fall back to the toss winner", roundPick(4, true, 2, 2, 400, 400).who === "you" && roundPick(4, false, 2, 2, 400, 400).who === "opp" && roundPick(4, false, 2, 2, 400, 400).reason === "toss");
t("the points leader note names the totals", pickNote("you", "points", "Nico", 410, 406) === "You pick Round 5 — leading on total points (410 – 406)" && pickNote("opp", "points", "Nico", 406, 410) === "Nico picks Round 5 — leading on total points (410 – 406)");
t("a tied points note names the toss", pickNote("opp", "toss", "Nico", 400, 400) === "Tied on total points (400 – 400) — coin toss winner picks");
t("more sets win the match", matchCall(3, 1, 100, 400).winner === "you" && matchCall(3, 1, 100, 400).via === "sets");
t("tied sets go to total points", matchCall(2, 2, 482, 474).winner === "you" && matchCall(1, 1, 300, 320).winner === "opp" && matchCall(0, 0, 10, 12).via === "points");
t("identical totals draw the match", matchCall(2, 2, 400, 400).winner === "draw" && matchCall(0, 0, 0, 0).winner === "draw");
t("the points line states the totals", pointsLine(482, 474, false) === "Won on total points: 482 – 474" && pointsLine(400, 400, true) === "Tied on total points: 400 – 400");

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("bots ok");
