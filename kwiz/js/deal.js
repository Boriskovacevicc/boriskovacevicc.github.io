// A match is 3 easy, then 2 medium, then 2 hard. If a level runs short,
// the empty slots are filled from the neighbouring level, then the one beyond.
// Questions already seen on this topic are skipped until that difficulty
// has none left. Only then are seen questions used again.

const ORDER = ["easy", "medium", "hard"];
const FALLBACK = {
  easy: ["medium", "hard"],
  medium: ["easy", "hard"],
  hard: ["medium", "easy"],
};

export function questionId(question) {
  const correct = question.answers && question.answers[0] ? question.answers[0] : "";
  const raw = `${question.flag || ""}|${question.q}|${correct}`;
  let hash = 5381;
  for (let i = 0; i < raw.length; i += 1) {
    hash = Math.imul(hash, 33) ^ raw.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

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

export function pickRound(questions, seenIds = []) {
  const pools = { easy: [], medium: [], hard: [] };
  questions.forEach((question) => pools[levelOf(question)].push(question));
  const known = new Set(questions.map(questionId));
  const seenSet = new Set(seenIds.filter((id) => known.has(id)));
  const used = new Set();

  function drawBucket(bucket, count) {
    const available = pools[bucket].filter((question) => !used.has(question));
    const unseen = shuffle(available.filter((question) => !seenSet.has(questionId(question))));
    const picked = [];
    for (const question of unseen) {
      if (picked.length >= count) break;
      used.add(question);
      picked.push(question);
    }
    if (picked.length >= count) return picked;
    const already = available.filter((question) => seenSet.has(questionId(question)) && !used.has(question));
    if (!already.length) return picked;
    pools[bucket].forEach((question) => seenSet.delete(questionId(question)));
    for (const question of shuffle(already)) {
      if (picked.length >= count) break;
      used.add(question);
      picked.push(question);
    }
    return picked;
  }

  const take = (level, count) => {
    const buckets = [level, ...FALLBACK[level]];
    const groups = buckets.map(() => []);
    let filled = 0;
    buckets.forEach((bucket, groupIndex) => {
      if (filled >= count) return;
      const picked = drawBucket(bucket, count - filled);
      groups[groupIndex] = picked;
      filled += picked.length;
    });
    // Keep the real level at the end of a hard pair, so question 7 stays hard.
    if (level === "hard") return [...groups.slice(1).flat(), ...groups[0]];
    return groups.flat();
  };

  const chosen = [...take("easy", 3), ...take("medium", 2), ...take("hard", 2)];
  if (chosen.length < 7) {
    const rest = shuffle(questions.filter((question) => !used.has(question)));
    const unseen = rest.filter((question) => !seenSet.has(questionId(question)));
    const seen = rest.filter((question) => seenSet.has(questionId(question)));
    [...unseen, ...seen].forEach((question) => {
      if (chosen.length >= 7 || used.has(question)) return;
      used.add(question);
      chosen.push(question);
    });
  }
  chosen.slice(0, 7).forEach((question) => seenSet.add(questionId(question)));
  return { round: chosen.slice(0, 7), seen: [...seenSet] };
}
