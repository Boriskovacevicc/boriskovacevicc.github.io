import { readFileSync } from "node:fs";
import { FLAG_IDS, flagSvg } from "../js/flags.js";

const bank = JSON.parse(readFileSync(new URL("../data/questions.json", import.meta.url), "utf8"));
const names = ["Sports", "Math", "Geography", "Flags", "Biology", "Chemistry", "Football", "Tennis", "History", "Capitals", "Space", "Music", "Human Body", "Inventions", "Animals", "Languages", "World Landmarks", "Food & Drink", "Physics", "Basketball", "Formula 1", "Olympics", "Cricket", "Padel", "Art", "Mythology", "Cars", "Video Games", "Film & TV", "Rivers", "Literature", "Dinosaurs", "Weather", "Birds", "Chess", "Golf", "Rugby", "Swimming", "Ancient Rome", "Ancient Egypt"];
let failed = 0;
const t = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${!cond && extra ? "  " + extra : ""}`);
  if (!cond) failed += 1;
};

t("topics stay in order", bank.topics.map((topic) => topic.name).join("|") === names.join("|"));

const known = {
  "What is 7 × 8?": "56",
  "What is 12 × 12?": "144",
  "What is the square root of 81?": "9",
  "How many degrees are in a right angle?": "90",
  "What is 5 + 5 × 5?": "30",
  "What is the capital of Canada?": "Ottawa",
  "What is the capital of Australia?": "Canberra",
  "What is the capital of Brazil?": "Brasília",
  "Which is the largest ocean?": "Pacific",
  "How many chambers does the human heart have?": "4",
  "How many bones are in a typical adult human skeleton?": "206",
  "What is the chemical symbol for gold?": "Au",
  "What is the chemical formula of water?": "H2O",
  "What is the pH of pure water at 25°C?": "7",
  "Which country won the 2022 men's FIFA World Cup?": "Argentina",
  "How many players from one team are on the pitch in football (soccer)?": "11",
};

for (const topic of bank.topics) {
  t(`${topic.name} has 30 or more questions`, topic.questions.length >= 30);
  const levels = { easy: 0, medium: 0, hard: 0 };
  for (const item of topic.questions) {
    if (levels[item.difficulty] != null) levels[item.difficulty] += 1;
  }
  t(
    `${topic.name} has enough of each difficulty`,
    levels.easy >= 3 && levels.medium >= 2 && levels.hard >= 2,
    JSON.stringify(levels),
  );
  const seen = new Set();
  for (const item of topic.questions) {
    const answers = item.answers || [];
    t(`${topic.name} question has 4 answers`, answers.length === 4 && new Set(answers).size === 4 && item.q);
    if (topic.name === "Flags" && item.flag) {
      t(`flag ${item.flag} draws`, FLAG_IDS.includes(item.flag) && flagSvg(item.flag).includes("<svg"));
      seen.add(item.flag);
    }
    if (known[item.q]) t(`fact ${item.q}`, answers[0] === known[item.q]);
  }
  if (topic.name === "Flags") t("every flag picture is unique", seen.size === topic.questions.filter((item) => item.flag).length);
}

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("bank ok");
