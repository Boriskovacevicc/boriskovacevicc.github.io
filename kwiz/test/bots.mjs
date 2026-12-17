import { ROSTER, roundScore, chooseCategory, randomCategory, decideSet, pickerFor } from "../js/bots.js";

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

const topics = [
  { id: "football", name: "Football" },
  { id: "chemistry", name: "Chemistry" },
  { id: "history", name: "History" },
];
const pick = chooseCategory(neutral, topics, new Set(), () => 0);
t("the bot picks a favourite category first", pick.id === "football", pick.id);
const later = chooseCategory(neutral, topics, new Set(["football"]), () => 0);
t("a used favourite is skipped", later.id === "history", later.id);
const fallback = randomCategory(topics, new Set(["football", "history"]), () => 0);
t("a random fallback prefers an unused category", fallback.id === "chemistry");

t("a higher score wins the set", decideSet(100, 90, 5000, 4000).winner === "you");
t("a tied score goes to the quicker player", decideSet(80, 80, 9000, 7000).winner === "opp" && decideSet(80, 80, 4000, 7000).winner === "you");
t("the toss winner picks round 1", pickerFor(0, true) === "you" && pickerFor(0, false) === "opp");
t("picks alternate", pickerFor(1, true) === "opp" && pickerFor(2, true) === "you");

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("bots ok");
