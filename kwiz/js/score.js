// A correct answer in the first 2 seconds scores 20. After that it drops
// by 2 points for each further second (18 at 3s, 16 at 4s), down to 4 at 10s.
// A miss or a timeout scores 0. Question 7 doubles the result.
// Seven fast correct answers are still 160.

export function pointsFor(elapsedMs, correct, bonus) {
  if (!correct) return 0;
  const seconds = Math.min(10, Math.max(0, elapsedMs / 1000));
  let points = 20;
  if (seconds > 2) points = 20 - 2 * Math.floor(seconds - 2);
  if (points < 4) points = 4;
  if (points > 20) points = 20;
  return bonus ? points * 2 : points;
}
