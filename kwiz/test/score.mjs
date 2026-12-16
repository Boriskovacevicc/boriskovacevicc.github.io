import { pointsFor } from "../js/score.js";

let failed = 0;
const t = (name, cond) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) failed += 1;
};

t("instant correct is 20", pointsFor(0, true, false) === 20);
t("2 seconds is still 20", pointsFor(2000, true, false) === 20);
t("just under 3 seconds is still 20", pointsFor(2999, true, false) === 20);
t("3 seconds is 18", pointsFor(3000, true, false) === 18);
t("4 seconds is 16", pointsFor(4000, true, false) === 16);
t("9 seconds is 6", pointsFor(9000, true, false) === 6);
t("10 seconds is the floor of 4", pointsFor(10000, true, false) === 4);
t("a wrong answer is 0", pointsFor(2000, false, false) === 0);
t("a timeout is 0", pointsFor(10000, false, false) === 0);
t("bonus doubles a fast answer to 40", pointsFor(1500, true, true) === 40);
t("bonus doubles 3 seconds to 36", pointsFor(3000, true, true) === 36);
t("bonus doubles the floor to 8", pointsFor(10000, true, true) === 8);
t("bonus does not rescue a miss", pointsFor(1000, false, true) === 0);

const perfect = Array.from({ length: 6 }, () => pointsFor(0, true, false))
  .concat(pointsFor(0, true, true))
  .reduce((sum, n) => sum + n, 0);
t("seven fast correct answers total 160", perfect === 160);

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("score ok");
