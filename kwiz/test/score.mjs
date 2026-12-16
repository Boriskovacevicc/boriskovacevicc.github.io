import { pointsFor } from "../js/score.js";

let failed = 0;
const t = (name, cond) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) failed += 1;
};

t("instant correct is 20", pointsFor(0, true, false) === 20);
t("3 seconds rounds to 17", pointsFor(3000, true, false) === 17);
t("3.4 seconds rounds to 17", pointsFor(3400, true, false) === 17);
t("9.6 seconds stays at the floor of 10", pointsFor(9600, true, false) === 10);
t("a correct answer at 10 seconds is 10", pointsFor(10000, true, false) === 10);
t("a wrong answer is 0", pointsFor(2000, false, false) === 0);
t("a timeout is 0", pointsFor(10000, false, false) === 0);
t("bonus doubles a fast answer to 36", pointsFor(2000, true, true) === 36);
t("bonus doubles the floor to 20", pointsFor(9600, true, true) === 20);
t("bonus does not rescue a miss", pointsFor(1000, false, true) === 0);
t("half a second still rounds to 20", pointsFor(400, true, false) === 20);

const perfect = Array.from({ length: 6 }, () => pointsFor(0, true, false))
  .concat(pointsFor(0, true, true))
  .reduce((sum, n) => sum + n, 0);
t("seven perfect answers total 160", perfect === 160);

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("score ok");
