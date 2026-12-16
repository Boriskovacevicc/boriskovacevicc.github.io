// Correct answers score 20 minus the seconds taken, rounded, and never
// less than 10. A miss or a timeout scores 0. Question 7 doubles the result.
// Seven instant correct answers are 160 (6 × 20 + 40).

export function pointsFor(elapsedMs, correct, bonus) {
  if (!correct) return 0;
  const seconds = Math.min(10, Math.max(0, elapsedMs / 1000));
  let points = Math.round(20 - seconds);
  if (points < 10) points = 10;
  if (points > 20) points = 20;
  return bonus ? points * 2 : points;
}
