// A match is 3 easy, then 2 medium, then 2 hard. If a level runs short,
// the empty slots are filled from the neighbouring level, then the one beyond.

const ORDER = ["easy", "medium", "hard"];
const FALLBACK = {
  easy: ["medium", "hard"],
  medium: ["easy", "hard"],
  hard: ["medium", "easy"],
};

function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function levelOf(question) {
  return ORDER.includes(question.difficulty) ? question.difficulty : "medium";
}

export function pickRound(questions) {
  const pools = { easy: [], medium: [], hard: [] };
  questions.forEach((question) => pools[levelOf(question)].push(question));
  const used = new Set();
  const take = (level, count) => {
    const buckets = [level, ...FALLBACK[level]];
    const groups = buckets.map(() => []);
    let filled = 0;
    buckets.forEach((bucket, groupIndex) => {
      shuffle(pools[bucket]).forEach((question) => {
        if (filled >= count || used.has(question)) return;
        used.add(question);
        groups[groupIndex].push(question);
        filled += 1;
      });
    });
    // Keep the real level at the end of a hard pair, so question 7 stays hard.
    if (level === "hard") return [...groups.slice(1).flat(), ...groups[0]];
    return groups.flat();
  };
  const chosen = [...take("easy", 3), ...take("medium", 2), ...take("hard", 2)];
  if (chosen.length < 7) {
    shuffle(questions).forEach((question) => {
      if (chosen.length >= 7 || used.has(question)) return;
      used.add(question);
      chosen.push(question);
    });
  }
  return chosen.slice(0, 7);
}
