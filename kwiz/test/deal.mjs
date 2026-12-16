import { pickRound } from "../js/deal.js";

let failed = 0;
const t = (name, cond) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) failed += 1;
};

const q = (difficulty, id) => ({ difficulty, q: id });
const bank = [
  ...Array.from({ length: 8 }, (_, i) => q("easy", `e${i}`)),
  ...Array.from({ length: 6 }, (_, i) => q("medium", `m${i}`)),
  ...Array.from({ length: 5 }, (_, i) => q("hard", `h${i}`)),
];

const round = pickRound(bank);
t("seven questions", round.length === 7);
t("opens with three easy", round.slice(0, 3).every((item) => item.difficulty === "easy"));
t("middle two are medium", round.slice(3, 5).every((item) => item.difficulty === "medium"));
t("last two are hard", round.slice(5).every((item) => item.difficulty === "hard"));
t("no repeats", new Set(round.map((item) => item.q)).size === 7);

const shortHard = [
  ...Array.from({ length: 4 }, (_, i) => q("easy", `e${i}`)),
  ...Array.from({ length: 4 }, (_, i) => q("medium", `m${i}`)),
  q("hard", "h0"),
];
const fallback = pickRound(shortHard);
t("a short hard pool still ends on a hard question", fallback[6].difficulty === "hard" && fallback[5].difficulty === "medium");
t("easy slots stay easy when there are enough", fallback.slice(0, 3).every((item) => item.difficulty === "easy"));

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("deal ok");
