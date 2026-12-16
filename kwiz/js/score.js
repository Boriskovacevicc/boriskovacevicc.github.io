// A correct answer in the first second scores 20. After that it drops by
// 2 points for each further second: 18 from 1s, 16 from 2s, down to 2 at 10s.
// A miss or a timeout scores 0. Question 7 doubles the result.
// Seven fast correct answers are still 160.

export function pointsFor(elapsedMs, correct, bonus) {
  if (!correct) return 0;
  const seconds = Math.min(10, Math.max(0, elapsedMs / 1000));
  let points = seconds < 1 ? 20 : 20 - 2 * Math.floor(seconds);
  if (points < 2) points = 2;
  if (points > 20) points = 20;
  return bonus ? points * 2 : points;
}
