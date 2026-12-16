import { pickRound, questionId } from "../js/deal.js";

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

const round = pickRound(bank).round;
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
const fallback = pickRound(shortHard).round;
t("a short hard pool still ends on a hard question", fallback[6].difficulty === "hard" && fallback[5].difficulty === "medium");
t("easy slots stay easy when there are enough", fallback.slice(0, 3).every((item) => item.difficulty === "easy"));

const easyQs = bank.filter((item) => item.difficulty === "easy");
const marked = easyQs.slice(0, 5).map(questionId);
const preferred = pickRound(bank, marked).round.slice(0, 3).map((item) => item.q);
const unseenEasy = new Set(easyQs.slice(5).map((item) => item.q));
t("unseen easy questions are used first", preferred.every((id) => unseenEasy.has(id)));

let seen = [];
const used = { easy: new Set(), medium: new Set(), hard: new Set() };
for (let pass = 0; pass < 2; pass += 1) {
  const next = pickRound(bank, seen);
  next.round.forEach((item) => {
    t(`pass ${pass} does not repeat ${item.difficulty}`, !used[item.difficulty].has(item.q));
    used[item.difficulty].add(item.q);
  });
  seen = next.seen;
}
const before = new Set(used.easy);
const third = pickRound(bank, seen);
const easyThird = third.round.slice(0, 3).map((item) => item.q);
t("the last unseen easy questions are still preferred", easyThird.filter((id) => !before.has(id)).length === 2);
t("a seen easy question is used only after that pool is exhausted", easyThird.filter((id) => before.has(id)).length === 1);

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("deal ok");
