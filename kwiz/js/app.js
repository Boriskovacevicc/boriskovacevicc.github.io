import { pointsFor } from "./score.js";
import { flagSvg } from "./flags.js";
import { pickRound } from "./deal.js";
import { ROSTER, planAnswer, chooseCategory, randomCategory, decideSet, roundPick, pickNote, pickDuration, seriesOver, matchCall, pointsLine } from "./bots.js";

const ROUND_MS_DEFAULT = 10000;
const LETTERS = ["A", "B", "C", "D"];

const params = new URLSearchParams(location.search);
const FAST = params.has("fast");
const ROUND_MS = FAST ? 4000 : ROUND_MS_DEFAULT;
const HOLD_MS = FAST ? 40 : 2000;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const OUT_MS = FAST || reducedMotion ? 0 : 300;
const IN_MS = FAST || reducedMotion ? 0 : 300;
const READY_MS = FAST ? 0 : 1000;
const READ_MS = FAST ? 0 : 2000;
const COUNT_MS = FAST ? 0 : 1000;
const COIN_MS = FAST || reducedMotion ? 0 : 1100;
const COIN_HOLD = FAST ? 1500 : 900;
const OPP_PICK_MS = FAST ? 200 : 2300;
const REVEAL_MS = FAST ? 200 : 2500;
const SET_MS = FAST ? 80 : 2500;
const SEEN_KEY = "kwiz-seen";

const view = document.getElementById("view");
const brandSub = document.getElementById("brand-sub");
const hub = document.getElementById("hub");
const themeBtn = document.getElementById("theme");
const rails = document.getElementById("rails");
const railYou = document.getElementById("rail-you");
const railOpp = document.getElementById("rail-opp");
const MAX_SCORE = 160;

function syncViewport() {
  const vv = window.visualViewport;
  const height = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  document.documentElement.style.setProperty("--app-h", `${Math.round(height)}px`);
  document.documentElement.style.setProperty("--app-top", `${Math.round(top)}px`);
}
syncViewport();
window.visualViewport?.addEventListener("resize", syncViewport);
window.visualViewport?.addEventListener("scroll", syncViewport);
window.addEventListener("resize", syncViewport);

function setRailHeights() {
  railYou.style.height = `${Math.min(100, (you / MAX_SCORE) * 100)}%`;
  railOpp.style.height = `${Math.min(100, (opp / MAX_SCORE) * 100)}%`;
}

let bank = null;
let topic = null;
let rival = null;
let botName = "Riley";
let round = [];
let index = 0;
let you = 0;
let opp = 0;
let token = 0;
let matchId = 0;
let phase = "home";
let homeMode = "single";
let series = null;
let finishRound = null;
let raf = 0;
let botTimer = 0;
let advanceTimer = 0;
let onKey = null;

function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function clearClocks() {
  if (raf) cancelAnimationFrame(raf);
  clearTimeout(botTimer);
  clearTimeout(advanceTimer);
  if (onKey) document.removeEventListener("keydown", onKey);
  raf = 0;
  onKey = null;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function fitName(node, name) {
  const text = String(name || "").slice(0, 20);
  node.textContent = text;
  node.style.textOverflow = "clip";
  const fit = () => {
    if (!node.isConnected) return;
    let size = 11;
    const min = 8;
    node.style.fontSize = `${size}px`;
    while (size > min && node.scrollWidth > node.clientWidth + 0.5) {
      size -= 0.5;
      node.style.fontSize = `${size}px`;
    }
    if (node.scrollWidth > node.clientWidth + 0.5) node.style.textOverflow = "ellipsis";
  };
  requestAnimationFrame(fit);
}

function icon(kind) {
  if (kind === "sun") {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M16 3.2A8.2 8.2 0 1 0 20.8 14 6.4 6.4 0 0 1 16 3.2z"/></svg>';
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#f6f4ef" : "#08110d");
  const dark = theme === "dark";
  themeBtn.innerHTML = icon(dark ? "sun" : "moon");
  themeBtn.setAttribute("aria-label", dark ? "Switch to day theme" : "Switch to night theme");
}

themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("kwiz-theme", next);
  document.documentElement.dataset.themeChoice = next;
  applyTheme(next);
});

applyTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");

function sortedTopics() {
  return bank.topics.slice().sort((a, b) => a.name.localeCompare(b.name, "en"));
}

function fillTopicSelect(select, used) {
  sortedTopics().forEach((item) => {
    if (used && used.has(item.id)) return;
    const option = el("option", null, item.name);
    option.value = item.id;
    select.append(option);
  });
}

function freshRival(keep) {
  if (!keep || !rival) rival = ROSTER[Math.floor(Math.random() * ROSTER.length)];
  botName = rival.name;
}

function showHome() {
  clearClocks();
  phase = "home";
  token += 1;
  matchId += 1;
  series = null;
  finishRound = null;
  document.documentElement.classList.remove("playing");
  rails.hidden = true;
  setRailHeights();
  brandSub.textContent = "Pick a mode";
  hub.hidden = false;
  view.replaceChildren();
  const hero = el("section", "hero");
  hero.innerHTML = `<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#dff25a"/><path fill="#15200c" d="M11.2 8.4h3.2v5.6l4.8-5.6h3.5l-5.8 6.5 6.2 8.3h-3.6l-4.9-6.8v6.8h-3.4z"/></svg>`;
  hero.append(el("h1", null, "Kwiz"), el("p", null, "Seven questions. Beat the clock."));

  const modes = el("div", "modes");
  const choices = [
    ["single", "Single", "One round of 7 questions"],
    ["topic", "Topic Match", "Best of 5 · pick topics"],
    ["general", "General Match", "Best of 5 · random topics"],
  ];
  const buttons = choices.map(([id, title, detail]) => {
    const button = el("button", "mode");
    button.type = "button";
    button.dataset.mode = id;
    button.append(el("b", null, title), el("span", null, detail));
    button.addEventListener("click", () => {
      homeMode = id;
      paint();
    });
    modes.append(button);
    return button;
  });

  const picker = el("div", "picker");
  const select = el("select", "topic-select");
  select.id = "topic-select";
  select.setAttribute("aria-label", "Topic");
  fillTopicSelect(select);
  const start = el("button", "go", "Play");
  start.type = "button";
  const paint = () => {
    buttons.forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.mode === homeMode ? "true" : "false");
    });
    select.hidden = homeMode !== "single";
    start.textContent = "Play";
  };
  start.addEventListener("click", () => {
    if (homeMode !== "single") {
      startSeries(false, homeMode);
      return;
    }
    const item = bank.topics.find((topicItem) => topicItem.id === select.value);
    if (item) startSingle(item, false);
  });
  paint();
  picker.append(select, start);
  view.append(hero, modes, picker);
}

function readSeen(topicId) {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) || "{}");
    const list = all[topicId];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeSeen(topicId, ids) {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) || "{}");
    all[topicId] = ids;
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // A blocked store still lets the match play.
  }
}

function deal(item) {
  const dealt = pickRound(item.questions, readSeen(item.id));
  writeSeen(item.id, dealt.seen);
  return dealt.round.map((question) => ({
    q: question.q,
    difficulty: question.difficulty,
    flag: question.flag || "",
    alt: question.alt || "A national flag",
    answers: shuffle(question.answers.map((text, answerIndex) => ({ text, correct: answerIndex === 0 }))),
  }));
}

function labelRound() {
  brandSub.textContent = topic ? topic.name : "Pick a mode";
}

function setPips(won) {
  const stack = el("div", "set-pips");
  stack.setAttribute("role", "img");
  stack.setAttribute("aria-label", `${won} of 3 sets`);
  for (let slot = 3; slot >= 1; slot -= 1) {
    stack.append(el("span", slot <= won ? "pip on" : "pip"));
  }
  return stack;
}

function startSingle(item, sameBot) {
  series = null;
  finishRound = () => showResult();
  freshRival(sameBot);
  beginRound(item);
}

function beginRound(item) {
  topic = item;
  round = deal(item);
  index = 0;
  you = 0;
  opp = 0;
  phase = "play";
  document.documentElement.classList.add("playing");
  rails.hidden = false;
  setRailHeights();
  hub.hidden = true;
  labelRound();
  matchId += 1;
  const mid = matchId;
  const begin = () => {
    if (mid !== matchId) return;
    showQuestion();
  };
  if (COUNT_MS === 0) begin();
  else showCountdown(mid, begin);
}

function startSeries(sameBot, kind) {
  freshRival(sameBot);
  series = {
    kind: kind === "general" ? "general" : "topic",
    setsYou: 0,
    setsOpp: 0,
    pointsYou: 0,
    pointsOpp: 0,
    round: 0,
    youFirst: false,
    played: new Set(),
    log: [],
    picker: "you",
    pickNote: "",
  };
  finishRound = () => finishSet();
  if (series.kind === "general") showGeneralRound();
  else showCoin();
}

function showGeneralRound() {
  series.pickNote = "";
  brandSub.textContent = `Sets ${series.setsYou}–${series.setsOpp}`;
  const item = randomCategory(bank.topics, series.played);
  revealCategory(item, "random");
}

function showCoin() {
  clearClocks();
  phase = "coin";
  matchId += 1;
  const mid = matchId;
  const youWin = Math.random() < 0.5;
  series.youFirst = youWin;
  document.documentElement.classList.remove("playing");
  rails.hidden = true;
  hub.hidden = true;
  brandSub.textContent = "Toss";
  const screen = el("section", "stage coin-screen");
  const coin = el("div", `coin ${youWin ? "land-you" : "land-opp"}`);
  const front = el("div", "coin-face", "You");
  const back = el("div", "coin-face back", botName);
  coin.append(front, back);
  const title = el("h2", "stage-title", "Toss");
  const note = el("p", "stage-note", "Who picks first?");
  screen.append(coin, title, note);
  view.replaceChildren(screen);
  const reveal = () => {
    if (mid !== matchId) return;
    title.textContent = youWin ? "You win the toss" : `${botName} wins the toss`;
    note.textContent = youWin ? "You pick first" : `${botName} picks first`;
    advanceTimer = setTimeout(() => {
      if (mid !== matchId) return;
      nextPick();
    }, COIN_HOLD);
  };
  if (COIN_MS === 0) reveal();
  else advanceTimer = setTimeout(reveal, COIN_MS);
}

function nextPick() {
  if (!series || seriesOver(series.setsYou, series.setsOpp, series.round)) {
    showSeriesResult();
    return;
  }
  if (series.kind === "general") {
    showGeneralRound();
    return;
  }
  const choice = roundPick(series.round, series.youFirst, series.setsYou, series.setsOpp, series.pointsYou, series.pointsOpp);
  series.picker = choice.who;
  series.pickNote = pickNote(choice.who, choice.reason, botName, series.pointsYou, series.pointsOpp);
  if (choice.who === "you") showPlayerPick();
  else showOppPick();
}

function showPlayerPick() {
  clearClocks();
  phase = "pick";
  matchId += 1;
  const mid = matchId;
  rails.hidden = true;
  hub.hidden = true;
  document.documentElement.classList.remove("playing");
  brandSub.textContent = `Sets ${series.setsYou}–${series.setsOpp}`;
  const screen = el("section", "stage pick-screen");
  const kicker = el("p", "eyebrow", `Round ${series.round + 1} · your pick`);
  const limit = pickDuration(series.round, FAST);
  const clock = el("p", "pick-clock", String(Math.ceil(limit / 1000)));
  const bar = el("div", "timer pick-bar");
  const fill = el("span", "timer-fill");
  bar.append(fill);
  const select = el("select", "topic-select");
  select.id = "topic-select";
  select.setAttribute("aria-label", "Category");
  fillTopicSelect(select, series.played);
  const lock = el("button", "go", "Lock in");
  lock.type = "button";
  let locked = false;
  const choose = (item) => {
    if (locked || mid !== matchId || !item) return;
    locked = true;
    clearClocks();
    revealCategory(item, "you");
  };
  lock.addEventListener("click", () => {
    const item = bank.topics.find((topicItem) => topicItem.id === select.value);
    if (!item || series.played.has(item.id)) return;
    choose(item);
  });
  const bits = [kicker];
  if (series.pickNote) bits.push(el("p", "stage-note pick-reason", series.pickNote));
  bits.push(clock, bar, select, lock);
  screen.append(...bits);
  view.replaceChildren(screen);
  const started = performance.now();
  const tick = (now) => {
    if (locked || mid !== matchId) return;
    const left = Math.max(0, limit - (now - started));
    fill.style.transform = `scaleX(${left / limit})`;
    clock.textContent = String(Math.ceil(left / 1000));
    if (left <= 0) {
      choose(randomCategory(bank.topics, series.played));
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

function showOppPick() {
  clearClocks();
  phase = "pick";
  matchId += 1;
  const mid = matchId;
  rails.hidden = true;
  hub.hidden = true;
  document.documentElement.classList.remove("playing");
  brandSub.textContent = `Sets ${series.setsYou}–${series.setsOpp}`;
  const screen = el("section", "stage");
  const bits = [
    el("p", "eyebrow", `Round ${series.round + 1}`),
    el("h2", "stage-title", "Opponent is selecting a category..."),
  ];
  if (series.pickNote) bits.push(el("p", "stage-note pick-reason", series.pickNote));
  screen.append(...bits);
  view.replaceChildren(screen);
  advanceTimer = setTimeout(() => {
    if (mid !== matchId) return;
    const item = chooseCategory(rival, bank.topics, series.played);
    revealCategory(item, "opp");
  }, OPP_PICK_MS);
}

function revealCategory(item, who) {
  clearClocks();
  phase = "reveal";
  matchId += 1;
  const mid = matchId;
  series.played.add(item.id);
  rails.hidden = true;
  hub.hidden = true;
  const screen = el("section", "stage reveal-screen");
  const bits = [
    el("p", "ready-kicker", `Round ${series.round + 1}`),
    el("h2", "ready-title", item.name),
    el("p", "stage-note", who === "you" ? "Your pick" : who === "opp" ? "Opponent's pick" : "Random topic"),
  ];
  if (series.pickNote) bits.push(el("p", "stage-note pick-reason", series.pickNote));
  screen.append(...bits);
  view.replaceChildren(screen);
  advanceTimer = setTimeout(() => {
    if (mid !== matchId) return;
    beginRound(item);
  }, REVEAL_MS);
}

function finishSet() {
  clearClocks();
  const call = decideSet(you, opp);
  if (call.winner === "you") series.setsYou += 1;
  else if (call.winner === "opp") series.setsOpp += 1;
  series.pointsYou += you;
  series.pointsOpp += opp;
  series.log.push({
    round: series.round + 1,
    name: topic.name,
    you,
    opp,
    winner: call.winner,
  });
  series.round += 1;
  phase = "set";
  matchId += 1;
  const mid = matchId;
  rails.hidden = true;
  hub.hidden = true;
  document.documentElement.classList.remove("playing");
  brandSub.textContent = `Sets ${series.setsYou}–${series.setsOpp}`;
  const screen = el("section", "stage set-result");
  const who = call.winner === "draw" ? "Round drawn" : call.winner === "you" ? "You take the set" : `${botName} takes the set`;
  screen.append(
    el("p", "eyebrow", topic.name),
    el("h2", "stage-title", who),
    el("p", "stage-score", `${you} – ${opp}`),
    el("p", "stage-note", `Sets ${series.setsYou} – ${series.setsOpp}`),
  );
  view.replaceChildren(screen);
  advanceTimer = setTimeout(() => {
    if (mid !== matchId) return;
    if (seriesOver(series.setsYou, series.setsOpp, series.round)) showSeriesResult();
    else nextPick();
  }, SET_MS);
}

function showSeriesResult() {
  clearClocks();
  phase = "series";
  rails.hidden = true;
  hub.hidden = false;
  document.documentElement.classList.remove("playing");
  const result = matchCall(series.setsYou, series.setsOpp, series.pointsYou, series.pointsOpp);
  const youWon = result.winner === "you";
  brandSub.textContent = "Match";
  const screen = el("section", "result series-end");
  const titleText = result.winner === "draw" ? "Draw" : youWon ? "You win" : "You lose";
  const title = el("h1", `outcome ${youWon ? "win" : ""}`, titleText);
  const scores = el("div", "final");
  const youSide = el("div", `side${youWon ? " ahead" : ""}`);
  const youName = el("span", "who");
  youSide.append(youName, el("strong", "pts", String(series.setsYou)));
  fitName(youName, "You");
  const oppSide = el("div", `side${result.winner === "opp" ? " ahead" : ""}`);
  const oppName = el("span", "who");
  oppSide.append(oppName, el("strong", "pts", String(series.setsOpp)));
  fitName(oppName, botName);
  scores.append(youSide, oppSide);
  const list = el("div", "sets");
  series.log.forEach((row) => {
    const line = el("div", "set-row");
    const pair = el("span", "set-scores");
    pair.append(
      el("span", `set-score${row.winner === "you" ? " won" : ""}`, String(row.you)),
      el("span", "set-dash", "–"),
      el("span", `set-score${row.winner === "opp" ? " won" : ""}`, String(row.opp)),
    );
    line.append(el("span", "set-round", `R${row.round}`), el("span", "set-name", row.name), pair);
    list.append(line);
  });
  const total = el("div", "set-row total");
  const totals = el("span", "set-scores");
  totals.append(
    el("span", "set-score", String(series.pointsYou)),
    el("span", "set-dash", "–"),
    el("span", "set-score", String(series.pointsOpp)),
  );
  total.append(el("span", "set-name", "Total score"), totals);
  list.append(total);
  const actions = el("div", "actions");
  const again = el("button", "go", "Play again");
  again.type = "button";
  again.addEventListener("click", () => startSeries(true, series.kind));
  const menu = el("button", "go ghost", "Main menu");
  menu.type = "button";
  menu.addEventListener("click", showHome);
  actions.append(again, menu);
  const head = [el("p", "eyebrow", "Match"), title, scores];
  if (result.via === "points") head.push(el("p", "series-note", pointsLine(series.pointsYou, series.pointsOpp, result.winner === "draw")));
  head.push(list, actions);
  screen.append(...head);
  view.replaceChildren(screen);
}

function showCountdown(mid, done) {
  let n = 3;
  const step = () => {
    if (mid !== matchId) return;
    const screen = el("section", "count-screen");
    const num = el("p", "count-num", String(n));
    num.setAttribute("aria-live", "assertive");
    screen.append(num);
    view.replaceChildren(screen);
    advanceTimer = setTimeout(() => {
      n -= 1;
      if (n < 1) done();
      else step();
    }, COUNT_MS);
  };
  step();
}

function showQuestion() {
  clearClocks();
  const mine = ++token;
  const mid = matchId;
  const question = round[index];
  const bonus = index === 6;
  let started = 0;
  let clocksOn = false;
  let locked = false;
  let playerDone = false;
  let botDone = false;
  let playerPoints = 0;

  view.replaceChildren();
  const play = el("section", "play");
  const board = el("div", "board");
  const youSide = el("div", "side you");
  const youScore = el("strong", "pts", "0");
  const youName = el("span", "who");
  youScore.id = "you-score";
  const youState = el("span", "status");
  youSide.append(youName, youScore, youState);
  youScore.textContent = String(you);
  fitName(youName, "You");

  const meta = el("div", "qmeta");
  meta.append(el("div", "qcount", `${index + 1} / 7`));
  if (bonus) meta.append(el("div", "bonus", "Bonus round x2"));

  const oppSide = el("div", "side opp");
  const oppScore = el("strong", "pts", String(opp));
  const oppName = el("span", "who");
  const oppState = el("span", "status", "Thinking");
  oppSide.append(oppName, oppScore, oppState);
  fitName(oppName, botName);

  if (series) {
    board.classList.add("match-board");
    board.append(setPips(series.setsYou), youSide, meta, oppSide, setPips(series.setsOpp));
  } else {
    board.append(youSide, meta, oppSide);
  }

  const ask = el("div", "ask");
  ask.append(el("h2", "question", question.q));
  if (question.flag) {
    const figure = el("div", "flag");
    figure.innerHTML = flagSvg(question.flag);
    const drawn = figure.querySelector("svg");
    if (drawn) {
      drawn.setAttribute("role", "img");
      drawn.setAttribute("aria-label", question.alt);
    }
    ask.append(figure);
  }
  const feedback = el("p", "feedback");
  feedback.setAttribute("aria-live", "polite");
  ask.append(feedback);

  const timerRow = el("div", "timer-row");
  const timer = el("div", "timer");
  timer.setAttribute("role", "progressbar");
  timer.setAttribute("aria-valuemin", "0");
  timer.setAttribute("aria-valuemax", String(Math.round(ROUND_MS / 1000)));
  timer.setAttribute("aria-valuenow", String(Math.round(ROUND_MS / 1000)));
  timer.setAttribute("aria-label", "Time left");
  const fill = el("span", "timer-fill");
  timer.append(fill);
  const timerNum = el("span", "timer-num", String(Math.ceil(ROUND_MS / 1000)));
  timerRow.append(timer, timerNum);

  const answers = el("div", "answers");
  const buttons = question.answers.map((answer, answerIndex) => {
    const button = el("button", "answer");
    button.type = "button";
    button.append(el("span", "letter", LETTERS[answerIndex]), el("span", null, answer.text));
    button.addEventListener("click", () => choose(answerIndex));
    answers.append(button);
    return button;
  });

  if (READ_MS > 0) answers.classList.add("is-sealed");
  play.append(board, ask, timerRow, answers);
  play.classList.add("is-enter");
  view.replaceChildren(play);
  view.scrollTop = 0;
  buttons.forEach((button) => { button.disabled = true; });

  const plan = planAnswer(rival, topic.id, question.difficulty, FAST, Math.random, question.q);

  function paintScores(which) {
    youScore.textContent = String(you);
    oppScore.textContent = String(opp);
    setRailHeights();
    const node = which === "you" ? youScore : oppScore;
    node.classList.remove("pop");
    void node.offsetWidth;
    node.classList.add("pop");
  }

  function maybeAdvance() {
    if (mine !== token || !playerDone || !botDone) return;
    advanceTimer = setTimeout(() => {
      if (mine !== token) return;
      const next = index + 1;
      const go = () => {
        if (mine !== token || matchId !== mid) return;
        if (next >= 7) {
          if (finishRound) finishRound();
          else showResult();
          return;
        }
        if (READY_MS === 0) {
          index = next;
          showQuestion();
          return;
        }
        showReady(mid, next + 1, () => {
          if (mine !== token || matchId !== mid) return;
          index = next;
          showQuestion();
        });
      };
      if (OUT_MS === 0) go();
      else {
        ask.classList.add("is-clear");
        answers.classList.add("is-clear");
        timerRow.classList.add("is-clear");
        advanceTimer = setTimeout(go, OUT_MS);
      }
    }, HOLD_MS);
  }

  function finishPlayer(correct, elapsedMs, pickedIndex) {
    if (playerDone || mine !== token) return;
    playerDone = true;
    locked = true;
    const used = Math.round(elapsedMs);
    playerPoints = pointsFor(used, correct, bonus);
    you += playerPoints;
    youState.textContent = playerPoints > 0 ? `+${playerPoints}` : "Miss";
    paintScores("you");
    buttons.forEach((button, buttonIndex) => {
      const answer = question.answers[buttonIndex];
      if (answer.correct) button.classList.add("right");
      else if (buttonIndex === pickedIndex) button.classList.add("wrong");
      else button.classList.add("dim");
      button.disabled = true;
    });
    feedback.classList.add(correct ? "good" : "bad");
    if (pickedIndex == null && !correct) feedback.textContent = "Time's up";
    else feedback.textContent = correct ? `Correct  +${playerPoints}` : "Wrong";
    feedback.dataset.points = String(playerPoints);
    feedback.dataset.elapsed = String(used);
    feedback.dataset.correct = correct ? "1" : "0";
    feedback.dataset.bonus = bonus ? "1" : "0";
    maybeAdvance();
  }

  function choose(answerIndex) {
    if (!clocksOn || locked || mine !== token) return;
    const elapsed = performance.now() - started;
    if (elapsed >= ROUND_MS) return;
    locked = true;
    finishPlayer(question.answers[answerIndex].correct, elapsed, answerIndex);
  }

  function onTimeout() {
    if (mine !== token || playerDone) return;
    locked = true;
    finishPlayer(false, ROUND_MS, null);
  }

  function frame(now) {
    if (mine !== token || playerDone) return;
    const elapsed = now - started;
    const left = Math.max(0, ROUND_MS - elapsed);
    fill.style.transform = `scaleX(${left / ROUND_MS})`;
    const zone = left / ROUND_MS < 0.25 ? "low" : left / ROUND_MS < 0.55 ? "mid" : "high";
    fill.dataset.zone = zone;
    const secs = Math.ceil(left / 1000);
    timerNum.textContent = String(secs);
    timer.setAttribute("aria-valuenow", String(secs));
    if (left <= 0) {
      onTimeout();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function beginClocks() {
    if (mine !== token || clocksOn) return;
    clocksOn = true;
    buttons.forEach((button) => { button.disabled = false; });
    started = performance.now();
    raf = requestAnimationFrame(frame);
    botTimer = setTimeout(() => {
      if (mine !== token || botDone) return;
      botDone = true;
      const gained = pointsFor(plan.elapsedMs, plan.correct, bonus);
      opp += gained;
      oppState.textContent = plan.correct ? `+${gained}` : "Miss";
      paintScores("opp");
      maybeAdvance();
    }, plan.elapsedMs);
  }

  requestAnimationFrame(() => {
    if (mine !== token) return;
    play.classList.add("is-shown");
    const open = () => {
      if (mine !== token) return;
      answers.classList.remove("is-sealed");
      beginClocks();
    };
    if (READ_MS > 0) advanceTimer = setTimeout(open, READ_MS);
    else if (IN_MS === 0) beginClocks();
    else advanceTimer = setTimeout(beginClocks, IN_MS);
  });

  onKey = (event) => {
    if (mine !== token) return;
    const num = Number(event.key);
    if (num >= 1 && num <= 4) choose(num - 1);
  };
  document.addEventListener("keydown", onKey);
}

function showReady(mid, questionNumber, done) {
  if (mid !== matchId) return;
  const screen = el("section", "count-screen");
  const stack = el("div", "ready");
  stack.append(el("p", "ready-kicker", "Get ready"), el("p", "ready-title", `Question ${questionNumber}`));
  screen.append(stack);
  view.replaceChildren(screen);
  advanceTimer = setTimeout(() => {
    if (mid !== matchId) return;
    done();
  }, READY_MS);
}

function showResult() {
  clearClocks();
  phase = "result";
  document.documentElement.classList.add("playing");
  rails.hidden = false;
  setRailHeights();
  hub.hidden = false;
  brandSub.textContent = topic.name;
  const outcome = you > opp ? "You win" : you < opp ? "You lose" : "Draw";
  const kind = you > opp ? "win" : you < opp ? "lose" : "draw";
  view.replaceChildren();
  const screen = el("section", "result");
  const title = el("h1", `outcome ${kind}`, outcome);
  const scores = el("div", "final");
  const youSide = el("div", "side");
  const youName = el("span", "who");
  youSide.append(youName, el("strong", "pts", String(you)));
  fitName(youName, "You");
  const oppSide = el("div", "side");
  const oppName = el("span", "who");
  oppSide.append(oppName, el("strong", "pts", String(opp)));
  fitName(oppName, botName);
  scores.append(youSide, oppSide);
  const actions = el("div", "actions");
  const again = el("button", "go", "Play again");
  again.type = "button";
  again.addEventListener("click", () => startSingle(topic, true));
  const change = el("button", "go ghost", "Change topic");
  change.type = "button";
  change.addEventListener("click", showHome);
  actions.append(again, change);
  screen.append(el("p", "eyebrow", topic.name), title, scores, el("p", "max", "Out of 160"), actions);
  view.append(screen);
}

const bankUrl = new URL("../data/questions.json", import.meta.url);
fetch(bankUrl)
  .then((response) => {
    if (!response.ok) throw new Error("load");
    return response.json();
  })
  .then((data) => {
    bank = data;
    showHome();
  })
  .catch(() => {
    view.replaceChildren(el("p", "error", "Kwiz could not load its questions."));
  });
