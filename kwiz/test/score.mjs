import { pointsFor } from "../js/score.js";

let failed = 0;
const t = (name, cond) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) failed += 1;
};

t("under 1 second is 20", pointsFor(0, true, false) === 20 && pointsFor(999, true, false) === 20);
t("1 second is 18", pointsFor(1000, true, false) === 18);
t("1.9 seconds is still 18", pointsFor(1900, true, false) === 18);
t("2 seconds is 16", pointsFor(2000, true, false) === 16);
t("9 seconds is 2", pointsFor(9000, true, false) === 2);
t("10 seconds is the floor of 2", pointsFor(10000, true, false) === 2);
t("a wrong answer is 0", pointsFor(500, false, false) === 0);
t("a timeout is 0", pointsFor(10000, false, false) === 0);
t("bonus doubles a fast answer to 40", pointsFor(400, true, true) === 40);
t("bonus doubles 1 second to 36", pointsFor(1000, true, true) === 36);
t("bonus doubles the floor to 4", pointsFor(10000, true, true) === 4);
t("bonus does not rescue a miss", pointsFor(100, false, true) === 0);

const perfect = Array.from({ length: 6 }, () => pointsFor(0, true, false))
  .concat(pointsFor(0, true, true))
  .reduce((sum, n) => sum + n, 0);
t("seven fast correct answers total 160", perfect === 160);

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("score ok");
