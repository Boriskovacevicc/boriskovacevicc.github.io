import { achievementLine } from "./achievements.js";
import {
  currentUid,
  loadBoardCache,
  loadLeaderboard,
} from "./board.js";
import { refreshAvatarList, avatarFiles, avatarId, fileToAvatar } from "./avatars.js";
import {
  FACEBOOK_ENABLED,
  GOOGLE_ENABLED,
  avatarMarkup as profileAvatar,
  cachedProfile,
  finishRedirect,
  linkSignIn,
  signInAccount,
  unlinkSignIn,
  loadMe,
  loadProfile,
  tourSplit,
  nameCooldown,
  publishSeason,
  saveProfile,
} from "./profile.js";
import {
  ATTRS,
  ATTR_META,
  FAMOUS_SEASONS,
  SURFACES,
  makeRng,
  WTA_CALENDAR,
  WTA_WEIGHTS,
  opponentText,
  roundLabel,
  hasDuplicatePlayer,
  personKey,
  seasonScore,
  simulateSeason,
} from "./engine.js";
import { publicName } from "./names.js";
import { loadSave, writeSave } from "./storage.js";

const ISO = {
  USA: "US", ESP: "ES", FRA: "FR", AUS: "AU", SWE: "SE", ARG: "AR", CZE: "CZ", GER: "DE",
  RUS: "RU", GBR: "GB", ITA: "IT", CRO: "HR", SUI: "CH", RSA: "ZA", SRB: "RS", ECU: "EC",
  POL: "PL", AUT: "AT", CHI: "CL", CAN: "CA", NED: "NL", BRA: "BR", UKR: "UA", BUL: "BG",
  BEL: "BE", GRE: "GR", PER: "PE", ROU: "RO", MEX: "MX", IND: "IN", SVK: "SK", CYP: "CY",
  THA: "TH", JPN: "JP", LAT: "LV", NOR: "NO", DEN: "DK", GEO: "GE", URS: null,
};
const COUNTRY = {
  USA: "United States", ESP: "Spain", FRA: "France", AUS: "Australia", SWE: "Sweden",
  ARG: "Argentina", CZE: "Czechia", GER: "Germany", RUS: "Russia", GBR: "Great Britain",
  ITA: "Italy", CRO: "Croatia", SUI: "Switzerland", RSA: "South Africa", SRB: "Serbia",
  ECU: "Ecuador", POL: "Poland", AUT: "Austria", CHI: "Chile", CAN: "Canada",
  NED: "Netherlands", BRA: "Brazil", UKR: "Ukraine", BUL: "Bulgaria", BEL: "Belgium",
  GRE: "Greece", PER: "Peru", ROU: "Romania", MEX: "Mexico", IND: "India", SVK: "Slovakia",
  CYP: "Cyprus", THA: "Thailand", JPN: "Japan", LAT: "Latvia", NOR: "Norway", DEN: "Denmark",
  GEO: "Georgia", URS: "Soviet Union", YUG: "Yugoslavia", TCH: "Czechoslovakia",
  CSK: "Czechoslovakia", FRG: "West Germany", GDR: "East Germany", DDR: "East Germany",
};
const FLAG_FILE = {
  USA: "us", ESP: "es", FRA: "fr", AUS: "au", SWE: "se", ARG: "ar", CZE: "cz",
  GER: "de", FRG: "de", RUS: "ru", GBR: "gb", ITA: "it", CRO: "hr", SUI: "ch",
  RSA: "za", SRB: "rs", ECU: "ec", POL: "pl", AUT: "at", CHI: "cl", CAN: "ca",
  NED: "nl", BRA: "br", UKR: "ua", BUL: "bg", BEL: "be", GRE: "gr", PER: "pe",
  ROU: "ro", MEX: "mx", IND: "in", SVK: "sk", CYP: "cy", THA: "th", JPN: "jp",
  LAT: "lv", NOR: "no", DEN: "dk", GEO: "ge", URS: "su", YUG: "yu", TCH: "cz",
  CSK: "cz", GDR: "dd", DDR: "dd", CHN: "cn", BLR: "by", KAZ: "kz", TUN: "tn",
  HUN: "hu", POR: "pt", KOR: "kr", NZL: "nz", TUR: "tr", TPE: "tw", EGY: "eg", ISR: "il",
};
const INKS = ["#1b3d34", "#3a2c24", "#1d2e4e", "#3c2434", "#24382a", "#2a2c44", "#3a3424", "#16382f"];
const ERAS = ["Pre-1980s", "1980s", "1990s", "2000s", "2010s", "2020s"];

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const THEME_KEY = "tennis-draft-theme";
const BRAND = "6–0 6–0";
const STAT_HIGHLIGHT = 90;
function statHot(value) {
  return Number(value) >= STAT_HIGHLIGHT ? "hot" : "";
}
const headerEl = document.getElementById("header");
const viewEl = document.getElementById("view");
const appEl = document.querySelector(".app");
const infoPop = document.getElementById("info-pop");
const infoScrim = document.getElementById("info-scrim");
const hoverEl = document.getElementById("hovercard");
const fineHover = window.matchMedia("(hover: hover) and (pointer: fine)");
let hoverAnchor = null;
let hoverHideTimer = 0;
let viewScroll = 0;
const bannerEl = document.getElementById("banner");
const scrimEl = document.getElementById("scrim");
const sheetEl = document.getElementById("sheet");
const toastEl = document.getElementById("toast");

const save0 = loadSave();
const state = {
  players: [],
  byId: new Map(),
  eras: ERAS,
  save: save0,
  draft: (save0.drafts && save0.drafts[save0.tour === "WTA" ? "WTA" : "ATP"]) || (save0.tour === "WTA" ? freshDraft() : (save0.draft || freshDraft())),
  view: "draft",
  result: null,
  board: loadBoardCache(),
  boardTab: "all",
  boardTour: "COMBINED",
  tour: save0.tour === "WTA" ? "WTA" : "ATP",
  atpPlayers: [],
  wtaPlayers: [],
  me: cachedProfile(),
  boardLoading: false,
  sheet: null,
  panel: null,
  busy: false,
  rng: seededRng(),
  simTimer: null,
};

function freshDraft() {
  return {
    slots: Array(9).fill(null),
    offers: Array(9).fill(null),
    active: null,
    eraRerollUsed: false,
    surfaceRerollUsed: false,
  };
}

function seededRng() {
  const q = new URLSearchParams(location.search).get("seed");
  const seed = q ? Number(q) >>> 0 : (Math.random() * 0x100000000) >>> 0;
  return makeRng(seed);
}

function achievementHTML(name) {
  return esc(achievementLine(name)).replace(/(\d+)\s+(AO|RG|Wimbledon|US(?: Open)?)/g, "$1&nbsp;$2");
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function pid(player) {
  return `${player.era}::${player.name}`;
}

function monogram(name) {
  const clean = name.normalize("NFD").replace(/\p{M}/gu, "");
  const skip = new Set(["de", "del", "van", "von", "da", "di", "la", "le", "st"]);
  const parts = clean.replace(/[.'’]/g, "").split(/[\s-]+/).filter((p) => p && !skip.has(p.toLowerCase()));
  const a = parts[0]?.[0] || "?";
  const b = parts.length > 1 ? parts[parts.length - 1][0] : (parts[0]?.[1] || "");
  return (a + b).toUpperCase();
}

function ink(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 33 + name.charCodeAt(i)) >>> 0;
  return INKS[h % INKS.length];
}

function flagFile(code) {
  if (FLAG_FILE[code]) return FLAG_FILE[code];
  const iso = ISO[code];
  return iso ? iso.toLowerCase() : "";
}

function flagStyle(code) {
  const file = flagFile(code);
  if (!file) return "";
  return `--flag:url('../flags/4x3/${file}.svg')`;
}

function flagLayers() {
  return `<span class="flag-field" aria-hidden="true"></span><span class="flag-wash" aria-hidden="true"></span><span class="flag-sheen" aria-hidden="true"></span>`;
}

function attrMeta(key) {
  return ATTR_META[ATTRS.indexOf(key)];
}

function filledCount() {
  return state.draft.slots.filter(Boolean).length;
}

function tourOptions() {
  if (state.tour !== "WTA") return { tour: "ATP" };
  return { tour: "WTA", calendar: WTA_CALENDAR, weights: WTA_WEIGHTS, mastersTarget: 10, mastersName: "WTA 1000s", scale: 1.16 };
}

function useTourPlayers() {
  state.players = state.tour === "WTA" ? state.wtaPlayers : state.atpPlayers;
  state.byId = new Map();
  for (const player of state.players) state.byId.set(pid(player), player);
  document.documentElement.dataset.tour = state.tour === "WTA" ? "WTA" : "ATP";
}

function setTour(next) {
  if (next !== "ATP" && next !== "WTA") return;
  if (next === state.tour) return;
  state.save.drafts = state.save.drafts || { ATP: null, WTA: null };
  state.save.drafts[state.tour] = state.draft;
  state.tour = next;
  state.save.tour = next;
  state.draft = state.save.drafts[next] || freshDraft();
  state.view = "draft";
  state.result = null;
  state.sheet = null;
  state.panel = null;
  try { localStorage.setItem("tennis-draft-tour", next); } catch { /* private mode */ }
  useTourPlayers();
  persist();
  if (viewEl) {
    viewEl.classList.remove("tour-swap");
    void viewEl.offsetWidth;
    viewEl.classList.add("tour-swap");
  }
  render();
}

function persist() {
  state.save.draft = state.draft;
  state.save.tour = state.tour;
  state.save.drafts = state.save.drafts || { ATP: null, WTA: null };
  state.save.drafts[state.tour] = state.draft;
  state.save.adsRemoved = !!state.save.adsRemoved;
  writeSave(state.save);
  bannerEl.hidden = !!state.save.adsRemoved;
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { toastEl.hidden = true; }, 1600);
}

function playerOf(id) {
  return state.byId.get(id);
}

function takenPeople() {
  const taken = new Set();
  for (const slot of state.draft.slots) {
    if (slot) taken.add(personKey(slot));
  }
  return taken;
}

function rollOffer(index) {
  const taken = takenPeople();
  const rng = state.rng;
  const start = rng.int(ERAS.length);
  let era = ERAS[start];
  let pool = [];
  for (let attempt = 0; attempt < ERAS.length; attempt++) {
    era = ERAS[(start + attempt) % ERAS.length];
    pool = state.players.filter((p) => p.era === era && !taken.has(personKey(p)));
    if (pool.length >= 8) break;
  }
  const bag = pool.slice();
  rng.shuffle(bag);
  const cards = bag.slice(0, 8).map((p) => ({
    playerId: pid(p),
    surface: SURFACES[rng.int(SURFACES.length)],
  }));
  state.draft.offers[index] = { era, cards };
  state.draft.active = index;
  for (let i = 0; i < 9; i++) {
    if (i !== index && !state.draft.slots[i]) state.draft.offers[i] = null;
  }
}

function sealDraft() {
  const draft = state.draft;
  if (!draft?.offers || !draft.slots) return;
  const active = draft.active;
  for (let i = 0; i < 9; i++) {
    if (draft.slots[i] || i !== active) draft.offers[i] = null;
  }
  if (active != null && draft.slots[active]) draft.active = null;
}

function offerIsOpen() {
  const active = state.draft.active;
  return active != null && !state.draft.slots[active] && !!state.draft.offers[active];
}

function openSlot(index) {
  if (offerIsOpen() && state.draft.active !== index) {
    toast("Pick a player for this stat first");
    return;
  }
  const slot = state.draft.slots[index];
  if (slot) {
    state.sheet = { kind: "locked", index };
    renderSheet();
    return;
  }
  const fresh = !state.draft.offers[index];
  if (fresh) rollOffer(index);
  else state.draft.active = index;
  state.draft.anim = fresh && !reduceMotion ? "spin" : null;
  persist();
  render();
}

function confirmCard(cardIndex) {
  const offer = currentOffer();
  if (!offer) return;
  const card = offer.cards[cardIndex];
  const player = playerOf(card.playerId);
  if (!player || takenPeople().has(personKey(player))) return;
  const key = ATTRS[state.draft.active];
  state.draft.slots[state.draft.active] = {
    playerId: card.playerId,
    name: player.name,
    era: player.era,
    country: player.country,
    style: player.style,
    surface: card.surface,
    rating: player.surface[card.surface][key],
    attr: key,
  };
  state.draft.offers[state.draft.active] = null;
  scrubPlayer(card.playerId);
  state.draft.active = null;
  state.sheet = null;
  state.draft.anim = null;
  if (navigator.vibrate && !reduceMotion) navigator.vibrate(10);
  persist();
  render();
}

function rerollEra() {
  if (state.draft.eraRerollUsed || state.draft.active == null) return;
  state.draft.eraRerollUsed = true;
  rollOffer(state.draft.active);
  state.draft.anim = reduceMotion ? null : "spin";
  state.sheet = null;
  persist();
  render();
}

function rerollSurface(cardIndex) {
  if (state.draft.surfaceRerollUsed) return;
  const offer = currentOffer();
  if (!offer) return;
  const card = offer.cards[cardIndex];
  const others = SURFACES.filter((s) => s !== card.surface);
  card.surface = others[state.rng.int(2)];
  state.draft.surfaceRerollUsed = true;
  state.draft.flip = cardIndex;
  persist();
  render();
}

function scrubPlayer(playerId) {
  const taken = takenPeople();
  const picked = playerOf(playerId);
  if (picked) taken.add(personKey(picked));
  for (const offer of state.draft.offers) {
    if (!offer) continue;
    offer.cards = offer.cards.filter((c) => {
      const player = playerOf(c.playerId);
      return player && !taken.has(personKey(player));
    });
    const have = new Set(offer.cards.map((c) => c.playerId));
    const pool = state.players.filter((p) => p.era === offer.era && !taken.has(personKey(p)) && !have.has(pid(p)));
    state.rng.shuffle(pool);
    while (offer.cards.length < 8 && pool.length) {
      const player = pool.pop();
      offer.cards.push({ playerId: pid(player), surface: SURFACES[state.rng.int(3)] });
    }
  }
}

function currentOffer() {
  const i = state.draft.active;
  if (i == null) return null;
  return state.draft.offers[i];
}

function render() {
  closeTip();
  document.documentElement.classList.toggle("drafting", state.view === "draft");
  renderHeader();
  if (state.view === "sim") renderSim();
  else if (state.view === "result") renderResult();
  else if (state.view === "board") renderBoard();
  else renderDraft();
  renderSheet();
  bannerEl.hidden = !!state.save.adsRemoved || state.view === "sim";
}

function renderHeader() {
  const n = filledCount();
  const pips = ATTRS.map((_, i) => `<i class="pip ${state.draft.slots[i] ? "on" : ""}"></i>`).join("");
  headerEl.innerHTML = `
    <div class="tour-switch" role="tablist" aria-label="Tour">
      <button type="button" class="tour-tab ${state.tour === "ATP" ? "on" : ""}" data-tour-pick="ATP">ATP</button>
      <button type="button" class="tour-tab ${state.tour === "WTA" ? "on" : ""}" data-tour-pick="WTA">WTA</button>
    </div>
    <button type="button" class="brand" id="home-btn">
      <svg class="ball-mark" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="var(--accent)"/><path d="M9 7.5c2.4 3.2 2.4 13.8 0 17M23 7.5c-2.4 3.2-2.4 13.8 0 17" fill="none" stroke="#1c2e12" stroke-width="1.7" stroke-linecap="round"/></svg>
      <div>
        <div class="brand-name" aria-label="${BRAND}"><span>6–0</span><span>6–0</span></div>
        <div class="brand-sub">${state.view === "result" ? "Season" : `${n} of 9`}</div>
      </div>
    </button>
    <div class="pips" aria-hidden="true">${pips}</div>
    <div class="header-tools">
      <button type="button" class="me-btn" id="me-btn" aria-label="Your profile">${state.me ? profileAvatar(state.me) : `<span class="me-fallback">?</span>`}</button>
      ${themeSwitchHTML()}
      <button class="icon-btn" id="info-btn" aria-label="How to play">${iconInfo()}</button>
      <button class="icon-btn" id="board-btn" aria-label="Leaderboard">${iconTrophy()}</button>
      <button class="icon-btn" id="hist-btn" aria-label="Past seasons">${iconClock()}</button>
      <button class="icon-btn" id="set-btn" aria-label="Settings">${iconGear()}</button>
    </div>
  `;
  document.getElementById("board-btn").onclick = openBoard;
  document.getElementById("hist-btn").onclick = () => { state.panel = "history"; renderSheet(); };
  document.getElementById("set-btn").onclick = () => { state.panel = "settings"; renderSheet(); };
  document.getElementById("info-btn").onclick = openInfo;
  document.getElementById("home-btn").onclick = goHome;
  headerEl.querySelectorAll("[data-tour-pick]").forEach((btn) => {
    btn.onclick = () => setTour(btn.dataset.tourPick);
  });
  document.getElementById("me-btn").onclick = () => openOwnProfile();
  headerEl.querySelectorAll("[data-theme-choice]").forEach((btn) => {
    btn.onclick = () => applyTheme(btn.dataset.themeChoice, true);
  });
  const themeGroup = headerEl.querySelector(".theme-switch");
  if (themeGroup) themeGroup.onkeydown = onThemeKey;
}

function themeChoice() {
  const value = localStorage.getItem(THEME_KEY);
  return value === "light" || value === "dark" ? value : "system";
}

function resolvedTheme(choice) {
  if (choice === "light" || choice === "dark") return choice;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(choice, persist) {
  const pick = choice === "light" || choice === "dark" ? choice : "system";
  if (persist) localStorage.setItem(THEME_KEY, pick);
  const theme = resolvedTheme(pick);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.themeChoice = pick;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#f6f4ef" : "#08110d");
  document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
    const on = btn.dataset.themeChoice === pick;
    btn.setAttribute("aria-checked", String(on));
    btn.tabIndex = on ? 0 : -1;
  });
}

function onThemeKey(event) {
  const order = ["light", "dark", "system"];
  const index = order.indexOf(themeChoice());
  let next = index;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % 3;
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index + 2) % 3;
  else return;
  event.preventDefault();
  applyTheme(order[next], true);
  const chosen = headerEl.querySelector(`[data-theme-choice="${order[next]}"]`);
  if (chosen) chosen.focus();
}

function themeSwitchHTML() {
  const choice = themeChoice();
  const btn = (id, label, icon) => `<button type="button" role="radio" data-theme-choice="${id}" aria-checked="${choice === id}" aria-label="${label}" tabindex="${choice === id ? "0" : "-1"}">${icon}</button>`;
  return `<div class="theme-switch" role="radiogroup" aria-label="Colour theme">
    ${btn("light", "Light", iconSun())}
    ${btn("dark", "Dark", iconMoon())}
    ${btn("system", "System", iconSystem())}
  </div>`;
}

function openInfo() {
  closeTip();
  infoScrim.hidden = false;
  infoPop.hidden = false;
  document.documentElement.classList.add("modal-open");
  if (appEl) appEl.inert = true;
  infoPop.focus();
}

function closeInfo() {
  if (infoPop.hidden) return;
  infoPop.hidden = true;
  infoScrim.hidden = true;
  document.documentElement.classList.toggle("modal-open", !!(state.sheet || state.panel));
  if (appEl) appEl.inert = false;
  const back = document.getElementById("info-btn");
  if (back) back.focus();
}

function infoFocusables() {
  return [infoPop, ...infoPop.querySelectorAll("button")];
}

function renderDraft() {
  const draft = state.draft;
  const offer = currentOffer();
  const anim = draft.anim;
  draft.anim = null;
  const committed = offerIsOpen();
  const slots = draft.slots.map((slot, i) => {
    const meta = ATTR_META[i];
    const active = draft.active === i ? "active" : "";
    const locked = committed && draft.active !== i ? "locked" : "";
    const seen = draft.offers[i] && !slot ? "seen" : "";
    if (!slot) {
      return `<button class="slot ${active} ${seen} ${locked}" data-slot="${i}" aria-pressed="${draft.active === i}" ${locked ? "aria-disabled=\"true\"" : ""}>
        <span class="slot-k">${esc(meta.name)}</span>
        <span class="slot-v dim">—</span>
        <span class="slot-sub">${locked ? "Locked" : active ? "Pick" : "Open"}</span>
      </button>`;
    }
    return `<button class="slot filled ${active} ${locked}" data-slot="${i}" ${locked ? "aria-disabled=\"true\"" : `data-player-id="${esc(slot.playerId)}" data-surface="${esc(slot.surface)}" data-attr="${esc(slot.attr)}"`}>
      <span class="dot ${slot.surface.toLowerCase()}" aria-hidden="true"></span>
      <span class="slot-k">${esc(meta.name)}</span>
      <span class="slot-v ${statHot(slot.rating)}">${slot.rating}</span>
      <span class="slot-sub">${esc(slot.name)}</span>
    </button>`;
  }).join("");

  let stage = "";
  if (filledCount() === 9) {
    stage = `<div class="stage"><p class="ghost">Nine attributes, nine players. The season is ready when you are.</p>
      <button class="go pulse" id="sim-btn">Simulate season</button></div>`;
  } else if (!offer) {
    stage = `<div class="stage"><p class="ghost">Tap an open attribute. A random era deals eight players, and you take that one number from one of them. Once those eight are showing, the other stats stay locked until you pick. You get one era reroll and one surface reroll for the whole draft.</p></div>`;
  } else {
    const rows = anim === "spin" ? eraRows(offer.era) : [offer.era];
    const strip = rows.map((era) => `<div class="era-row">${esc(era)}</div>`).join("");
    const cards = offer.cards.map((card, i) => cardHTML(card, i, anim === "spin" || anim === "deal")).join("");
    const eraBtn = draft.eraRerollUsed
      ? `<button class="reroll" disabled>Era used</button>`
      : `<button class="reroll" id="era-btn">Reroll era</button>`;
    stage = `<div class="stage">
      ${commitHint()}
      <div class="stage-head">
        <div class="era-window" aria-live="polite"><div class="era-strip" id="era-strip">${strip}</div></div>
        ${eraBtn}
      </div>
      <div class="cards">${cards}</div>
    </div>`;
  }

  viewEl.innerHTML = `<section class="draft"><div class="slots">${slots}</div>${stage}</section>`;
  viewEl.querySelectorAll("[data-slot]").forEach((btn) => {
    btn.onclick = () => openSlot(Number(btn.dataset.slot));
  });
  viewEl.querySelectorAll("[data-card]").forEach((btn) => {
    btn.onclick = () => {
      state.sheet = { kind: "pick", card: Number(btn.dataset.card) };
      renderSheet();
    };
  });
  const sim = document.getElementById("sim-btn");
  if (sim) sim.onclick = startSim;
  const era = document.getElementById("era-btn");
  if (era) era.onclick = rerollEra;
  bindTips(viewEl);
  if (anim === "spin" && !reduceMotion) spinEra(rowsCount(offer));
  const flip = draft.flip;
  draft.flip = null;
  if (flip != null) {
    const card = viewEl.querySelector(`[data-card="${flip}"]`);
    if (card) card.classList.add("flipping");
  }
}

function rowsCount(offer) {
  return reduceMotion || !offer ? 1 : 18;
}

function eraRows(finalEra) {
  if (reduceMotion) return [finalEra];
  const rows = [];
  for (let i = 0; i < 17; i++) rows.push(ERAS[state.rng.int(ERAS.length)]);
  rows.push(finalEra);
  return rows;
}

function spinEra() {
  const strip = document.getElementById("era-strip");
  if (!strip) return;
  const rows = strip.children.length;
  const row = strip.firstElementChild;
  const h = row ? row.getBoundingClientRect().height : 36;
  strip.style.transition = "none";
  strip.style.transform = "translateY(0)";
  requestAnimationFrame(() => {
    strip.style.transition = "transform 900ms cubic-bezier(.12,.72,.08,1)";
    strip.style.transform = `translateY(-${(rows - 1) * h}px)`;
  });
}

function cardHTML(card, index, deal) {
  const player = playerOf(card.playerId);
  const key = ATTRS[state.draft.active];
  const rating = player.surface[card.surface][key];
  const line = achievementLine(player.name);
  const style = [flagStyle(player.country), deal && !reduceMotion ? `animation-delay:${index * 42}ms` : ""].filter(Boolean).join(";");
  return `<button class="pcard ${deal && !reduceMotion ? "deal" : ""}" data-card="${index}" data-player-id="${esc(card.playerId)}" data-surface="${esc(card.surface)}" data-attr="${esc(key)}" style="${style}" aria-label="${esc(`${player.name}, ${player.country}, ${card.surface}, ${rating}. ${line}`)}">
    ${flagLayers()}
    <span class="mono" style="background:${ink(player.name)}">${esc(monogram(player.name))}</span>
    <span class="pcard-name">${esc(player.name)}</span>
    <span class="pcard-meta"><span class="chip ${card.surface.toLowerCase()}">${esc(card.surface)}</span></span>
    <strong class="pcard-rate ${statHot(rating)}">${rating}<i class="dot ${esc(card.surface.toLowerCase())}" aria-hidden="true"></i></strong>
  </button>`;
}

function commitHint() {
  if (state.commitHintSeen) return "";
  state.commitHintSeen = true;
  try {
    if (localStorage.getItem("tennis-draft-commit-hint")) return "";
    localStorage.setItem("tennis-draft-commit-hint", "1");
  } catch { /* show the line once anyway */ }
  return `<p class="hint">Pick one of these eight. The other stats stay locked until you do.</p>`;
}

function bindTips(root) {
  root.querySelectorAll("[data-player-id]").forEach((el) => {
    if (el.classList.contains("locked")) return;
    el.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      if (!fineHover.matches) return;
      openTip(el);
    });
    el.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "touch") return;
      if (hoverAnchor === el) closeTip();
    });
    el.addEventListener("focus", () => {
      if (el.matches(":focus-visible")) openTip(el);
    });
    el.addEventListener("blur", () => {
      if (hoverAnchor === el) closeTip();
    });
  });
}

function openTip(el) {
  const player = playerOf(el.dataset.playerId);
  const surface = el.dataset.surface;
  if (!player || !surface || !player.surface?.[surface]) return;
  clearTimeout(hoverHideTimer);
  if (hoverAnchor && hoverAnchor !== el) hoverAnchor.removeAttribute("aria-describedby");
  hoverAnchor = el;
  el.setAttribute("aria-describedby", "hovercard");
  hoverEl.innerHTML = tipHTML(player, surface, el.dataset.attr || "");
  hoverEl.style.left = "8px";
  hoverEl.style.top = "8px";
  hoverEl.hidden = false;
  placeTip(el);
  if (reduceMotion) hoverEl.classList.add("on");
  else requestAnimationFrame(() => { if (hoverAnchor === el) hoverEl.classList.add("on"); });
}

function closeTip() {
  if (hoverAnchor) hoverAnchor.removeAttribute("aria-describedby");
  hoverAnchor = null;
  if (!hoverEl) return;
  hoverEl.classList.remove("on");
  const hide = () => { if (!hoverAnchor) hoverEl.hidden = true; };
  if (reduceMotion) hide();
  else {
    clearTimeout(hoverHideTimer);
    hoverHideTimer = setTimeout(hide, 180);
  }
}

function placeTip(el) {
  const margin = 8;
  const box = el.getBoundingClientRect();
  const width = hoverEl.offsetWidth;
  const height = hoverEl.offsetHeight;
  let left = box.right + margin;
  let top = box.top;
  if (left + width > window.innerWidth - margin) left = box.left - width - margin;
  if (left < margin) left = Math.max(margin, window.innerWidth - width - margin);
  if (top + height > window.innerHeight - margin) top = window.innerHeight - height - margin;
  if (top < margin) top = margin;
  hoverEl.style.left = `${Math.round(left)}px`;
  hoverEl.style.top = `${Math.round(top)}px`;
}

function tipHTML(player, surface, attr) {
  const line = achievementLine(player.name);
  const mods = ATTRS.map((key, i) => {
    const delta = player.surface[surface][key] - player.base[key];
    if (!delta) return "";
    const sign = delta > 0 ? `+${delta}` : String(delta);
    return `${ATTR_META[i].name} ${sign}`;
  }).filter(Boolean).join(" · ");
  const rows = ATTRS.map((key, i) => {
    const value = player.surface[surface][key];
    const delta = value - player.base[key];
    const sign = delta === 0 ? "0" : delta > 0 ? `+${delta}` : String(delta);
    return `<div class="tip-row ${key === attr ? "hot" : ""}"><span>${esc(ATTR_META[i].name)}</span><b class="${statHot(value)}">${value}</b><small>${sign}</small></div>`;
  }).join("");
  return `<p class="tip-name">${esc(player.name)}</p>
    <p class="tip-meta">${esc(player.era)} · ${esc(surface)}</p>
    ${line ? `<p class="tip-achieve">${achievementHTML(player.name)}</p>` : ""}
    <p class="tip-mods">${mods ? esc(mods) : "Even across every attribute"}</p>
    <div class="tip-rows">${rows}</div>`;
}

function renderSheet() {
  const open = state.sheet || state.panel;
  scrimEl.hidden = !open;
  sheetEl.hidden = !open;
  document.body.classList.toggle("sheet-open", !!open);
  document.documentElement.classList.toggle("modal-open", !!open || !infoPop.hidden);
  if (!open) {
    sheetEl.innerHTML = "";
    return;
  }
  if (state.panel === "settings") sheetEl.innerHTML = settingsHTML();
  else if (state.panel === "history") sheetEl.innerHTML = historyHTML();
  else if (state.sheet?.kind === "locked") sheetEl.innerHTML = lockedHTML(state.sheet.index);
  else if (state.sheet?.kind === "pick") sheetEl.innerHTML = pickHTML(state.sheet.card);
  else if (state.sheet?.kind === "profile") sheetEl.innerHTML = profileHTML(state.sheet.profile, state.sheet.mine);
  bindSheet();
  const focus = sheetEl.querySelector(".btn.primary, .btn");
  if (focus) focus.focus();
}

function pickHTML(cardIndex) {
  const offer = currentOffer();
  const card = offer.cards[cardIndex];
  const player = playerOf(card.playerId);
  const key = ATTRS[state.draft.active];
  const meta = attrMeta(key);
  const rating = player.surface[card.surface][key];
  const reroll = state.draft.surfaceRerollUsed
    ? `<button class="btn" disabled>Surface reroll used</button>`
    : `<button class="btn" id="surf-btn">Reroll surface</button>`;
  return `${handle()}
    <div class="sheet-top">
      <span class="mono" style="background:${ink(player.name)}">${esc(monogram(player.name))}</span>
      <div>
        <div class="who">${esc(player.name)}</div>
        <div class="who-sub">${esc(COUNTRY[player.country] || player.country)} · ${esc(player.era)} · ${esc(player.style)}</div>
        ${achievementLine(player.name) ? `<p class="achieve">${achievementHTML(player.name)}</p>` : ""}
      </div>
    </div>
    <div class="rate-block ${state.draft.flip === cardIndex ? "flipping" : ""}">
      <div>
        <div class="rate-label">${esc(meta.name)} on ${esc(card.surface)}</div>
        <strong class="${statHot(rating)}">${rating}</strong>
      </div>
      <span class="chip ${card.surface.toLowerCase()}">${esc(card.surface)}</span>
    </div>
    ${bars(player, card.surface, key)}
    <p class="note">${esc(player.note || "")}</p>
    <div class="stack">
      <button class="btn primary" id="confirm-btn">Confirm ${esc(meta.name.toLowerCase())}</button>
      ${reroll}
      <button class="btn" id="close-btn">Close</button>
    </div>`;
}

function lockedHTML(index) {
  const slot = state.draft.slots[index];
  const meta = ATTR_META[index];
  return `${handle()}
    <p class="locked-tag">Locked in</p>
    <div class="who">${esc(meta.name)} ${slot.rating}</div>
    <p class="who-sub">${esc(slot.name)} · ${esc(slot.era)} · ${esc(slot.surface)}</p>
    ${achievementLine(slot.name) ? `<p class="achieve">${achievementHTML(slot.name)}</p>` : ""}
    <div class="stack" style="margin-top:16px">
      <button class="btn" id="close-btn">Close</button>
    </div>`;
}

function bars(player, surface, key) {
  return `<div class="bars">${ATTRS.map((attr, i) => {
    const value = player.surface[surface][attr];
    return `<div class="bar ${attr === key ? "hot" : ""}"><span>${esc(ATTR_META[i].name)}</span><i style="--w:${value}%"></i><b class="${statHot(value)}">${value}</b></div>`;
  }).join("")}</div>`;
}

function whenDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

function accountHTML() {
  const me = state.me;
  if (me && !me.anonymous && (me.linked || []).length) return "";
  const google = GOOGLE_ENABLED ? `<button class="btn" id="google-btn" type="button">Continue with Google</button>` : "";
  const facebook = FACEBOOK_ENABLED ? `<button class="btn" id="facebook-btn" type="button">Continue with Facebook</button>` : "";
  if (!google && !facebook) return "";
  const who = me ? `Playing as ${esc(me.displayName)}.` : "Play first. Sign in when you want the name to follow you.";
  return `<div class="account-row"><p>${who}</p>${google}${facebook}</div>`;
}

function connectHTML(profile) {
  const linked = new Set(profile && profile.linked || []);
  const row = (kind, label, on, enabled) => {
    if (!enabled) {
      return `<div class="connect"><div><b>${label}</b><div class="fine">Off until the Meta app is added</div></div></div>`;
    }
    const word = on ? "Disconnect" : "Connect";
    const action = on ? "unlink" : "link";
    const sign = on ? "" : `<button type="button" class="btn" data-auth="${kind}" data-auth-action="signin">Sign in</button>`;
    return `<div class="connect"><div><b>${label}</b><div class="fine">${on ? "Connected" : "Not connected"}</div></div><div class="connect-actions"><button type="button" class="btn" data-auth="${kind}" data-auth-action="${action}">${word}</button>${sign}</div></div>`;
  };
  return `<div class="connects">
    ${row("google", "Google", linked.has("google.com"), GOOGLE_ENABLED)}
    ${FACEBOOK_ENABLED ? row("facebook", "Facebook", linked.has("facebook.com"), true) : ""}
  </div>`;
}

function bindAccount(root) {
  const google = root.querySelector("#google-btn");
  const facebook = root.querySelector("#facebook-btn");
  if (google) google.onclick = () => signIn("google", google);
  if (facebook) facebook.onclick = () => signIn("facebook", facebook);
  root.querySelectorAll("[data-auth]").forEach((btn) => {
    btn.onclick = () => {
      if (btn.dataset.authAction === "unlink") disconnect(btn.dataset.auth, btn);
      else if (btn.dataset.authAction === "signin") signIn(btn.dataset.auth, btn, true);
      else signIn(btn.dataset.auth, btn, false);
    };
  });
}

function applyMe(me) {
  if (!me) return;
  state.me = me;
  if (state.sheet && state.sheet.kind === "profile" && state.sheet.mine) state.sheet.profile = me;
  render();
  if (state.view === "board") refreshBoard();
}

async function disconnect(kind, button) {
  if (button) button.disabled = true;
  try {
    applyMe(await unlinkSignIn(kind));
    toast("Disconnected");
  } catch (error) {
    if (button) button.disabled = false;
    toast(error && error.message ? error.message : "Couldn’t disconnect");
  }
}

async function signIn(kind, button, existing) {
  if (button) button.disabled = true;
  try {
    const result = existing ? await signInAccount(kind) : await linkSignIn(kind);
    if (result.redirect) return;
    applyMe(result.profile);
    toast(result.switched ? "Signed in to the account that already uses this login" : "Signed in. This device’s seasons stay with you.");
  } catch (error) {
    if (button) button.disabled = false;
    const code = error && error.code;
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
    toast(error && error.message ? error.message : "Couldn’t sign in");
  }
}

function profileHTML(profile, mine) {
  if (!profile) {
    return `${handle()}<div class="who">Profile</div><p class="fine">This player doesn’t have a profile yet.</p><button class="btn" id="close-btn">Close</button>`;
  }
  const games = profile.games || 0;
  const avg = games ? Math.round(profile.scoreSum / games) : 0;
  const best = profile.bestSeason || {};
  const recent = (profile.recent || []).map((item) => `<li><b>${item.score}</b> ${esc(item.record)} · ${item.slams}/4 Slams</li>`).join("");
  const since = whenDate(profile.createdAt);
  const editor = mine ? profileEditor(profile) : "";
  return `${handle()}
    <div class="profile-head">${profileAvatar(profile)}<div><div class="who-line"><div class="who" id="profile-name">${esc(profile.displayName)}</div>${mine ? `<button type="button" class="name-edit" id="name-edit" aria-label="Change name"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/></svg></button>` : ""}</div><p class="fine" id="name-wait" hidden></p><p class="fine">${since ? `Member since ${esc(since)}` : "Member"}</p></div></div>
    <div class="profile-stats">
      <div><b>${games}</b><span>Games</span></div>
      <div><b>${avg}</b><span>Average</span></div>
      <div><b>${profile.best || 0}</b><span>Best</span></div>
    </div>
    <p class="fine">Best season ${best.record ? `${esc(best.record)} · ${best.slams}/4 Slams · ${best.score}` : "not played yet"}</p>
    ${profile.tours ? `<p class="fine">ATP ${profile.tours.ATP.games} games, avg ${profile.tours.ATP.games ? Math.round(profile.tours.ATP.scoreSum / profile.tours.ATP.games) : 0}. WTA ${profile.tours.WTA.games} games, avg ${profile.tours.WTA.games ? Math.round(profile.tours.WTA.scoreSum / profile.tours.WTA.games) : 0}.</p>` : ""}
    ${recent ? `<ul class="recent">${recent}</ul>` : ""}
    ${editor}
    ${mine ? connectHTML(profile) : ""}
    <div class="stack" style="margin-top:12px"><button class="btn" id="close-btn">Close</button></div>`;
}

function profileEditor(profile) {
  const wait = nameCooldown(profile);
  const days = wait ? Math.ceil(wait / 86400000) : 0;
  const picks = avatarFiles().map((file) => {
    const id = avatarId(file);
    const on = profile.avatar && profile.avatar.kind === "builtin" && profile.avatar.id === id;
    return `<button type="button" class="avatar-choice ${on ? "on" : ""}" data-avatar="${esc(id)}" aria-label="${esc(id)}"><img alt="" src="${esc(new URL(`../assets/avatars/${file}`, import.meta.url).href)}" /></button>`;
  }).join("");
  const provider = profile.photoURL ? `<button type="button" class="btn" id="provider-photo">Use sign-in photo</button>` : "";
  return `<form class="profile-form" id="profile-form">
    <label class="fine" for="name-input">Display name</label>
    <input class="name-field" id="name-input" maxlength="20" value="${esc(profile.displayName)}" ${wait ? "disabled" : ""} />
    ${wait ? `<p class="fine">You can change your name again in ${days} day${days === 1 ? "" : "s"}.</p>` : ""}
    <button type="button" class="btn" id="photo-toggle" aria-expanded="false">Change photo</button>
    <div class="photo-panel" id="photo-panel">
      <div class="photo-panel-inner">
        <div class="avatar-pick">${picks}</div>
        ${provider}
        <label class="btn" for="photo-file">Upload a photo</label>
        <input id="photo-file" type="file" accept="image/*" hidden />
      </div>
    </div>
    <button class="btn primary" id="save-profile" type="submit">Save profile</button>
  </form>`;
}

async function openOwnProfile() {
  state.panel = null;
  state.sheet = { kind: "profile", profile: state.me, mine: true };
  renderSheet();
  try {
    const me = await loadMe();
    if (me) {
      state.me = me;
      me.tours = await tourSplit(me.uid);
      if (state.sheet?.kind === "profile" && state.sheet.mine) {
        state.sheet.profile = me;
        renderSheet();
      } else renderHeader();
    }
  } catch { /* the cached card stays */ }
}

async function openProfile(uid) {
  const mine = !!(state.me && state.me.uid === uid) || currentUid() === uid;
  state.panel = null;
  state.sheet = { kind: "profile", profile: mine ? state.me : null, mine };
  renderSheet();
  try {
    const profile = mine ? (await loadMe()) : await loadProfile(uid);
    if (mine && profile) state.me = profile;
    if (profile) profile.tours = await tourSplit(uid);
    if (state.sheet?.kind === "profile") {
      state.sheet.profile = profile;
      state.sheet.mine = mine;
      renderSheet();
    }
  } catch {
    toast("Couldn’t open that profile");
  }
}

async function publishResult(result) {
  if (!result || result.submitted) return;
  try {
    const me = state.me || await loadMe();
    if (!me) return;
    state.me = me;
    const sent = await publishSeason(me, {
      score: result.seasonScore,
      wins: result.wins,
      losses: result.losses,
      slams: result.slamsWon,
      masters: result.mastersWon,
      record: `${result.wins}-${result.losses}`,
      resultId: result.id,
      tour: state.tour,
      build: (result.slots || []).map((slot) => ({
        attr: slot.attr,
        player: slot.name,
        era: slot.era,
        surface: slot.surface,
        rating: slot.rating,
      })),
    });
    result.submitted = true;
    state.me = sent.profile;
    persist();
    toast(sent.testName ? "Saved. Test names stay off the board." : "Saved to the leaderboard");
  } catch (error) {
    console.error(error);
  }
}

function settingsHTML() {
  const on = !!state.save.adsRemoved;
  return `${handle()}
    <div class="who">Settings</div>
    <div class="toggle">
      <div>
        <strong>Remove ads</strong>
        <div class="fine">Hides the banner spot. Nothing is sold from this screen yet.</div>
      </div>
      <button class="switch ${on ? "on" : ""}" id="ads-btn" role="switch" aria-checked="${on}" aria-label="Remove ads"><i></i></button>
    </div>
    <p class="fine" style="margin-top:14px"><a href="./privacy.html">Privacy policy</a></p>
    <div class="stack" style="margin-top:12px"><button class="btn" id="close-btn">Close</button></div>`;
}

function historyHTML() {
  const rows = state.save.history.length
    ? state.save.history.map((r) => `<button data-hist="${esc(r.id)}"><strong>${esc(r.headline)}</strong><br><small>${esc(when(r.date))}</small></button>`).join("")
    : `<p class="fine">No seasons yet. Finish a draft to keep one here.</p>`;
  return `${handle()}
    <div class="who">Past seasons</div>
    <div class="history-list">${rows}</div>
    <div class="stack" style="margin-top:12px"><button class="btn" id="close-btn">Close</button></div>`;
}

function bindSheet() {
  const close = () => { state.sheet = null; state.panel = null; renderSheet(); };
  scrimEl.onclick = close;
  const c = document.getElementById("close-btn");
  if (c) c.onclick = close;
  const confirm = document.getElementById("confirm-btn");
  if (confirm) confirm.onclick = () => confirmCard(state.sheet.card);
  const surf = document.getElementById("surf-btn");
  if (surf) surf.onclick = () => rerollSurface(state.sheet.card);
  bindAccount(sheetEl);
  const form = document.getElementById("profile-form");
  if (form) form.onsubmit = (event) => { event.preventDefault(); saveOwnProfile(); };
  const nameEdit = document.getElementById("name-edit");
  if (nameEdit) nameEdit.onclick = startNameEdit;
  const photoToggle = document.getElementById("photo-toggle");
  const photoPanel = document.getElementById("photo-panel");
  const closePhotos = () => {
    if (!photoPanel || !photoToggle) return;
    photoPanel.classList.remove("open");
    photoToggle.setAttribute("aria-expanded", "false");
  };
  if (photoToggle && photoPanel) {
    photoToggle.onclick = () => {
      const open = !photoPanel.classList.contains("open");
      photoPanel.classList.toggle("open", open);
      photoToggle.setAttribute("aria-expanded", String(open));
    };
  }
  sheetEl.querySelectorAll("[data-avatar]").forEach((btn) => {
    btn.onclick = () => {
      state.avatarPick = { kind: "builtin", id: btn.dataset.avatar };
      sheetEl.querySelectorAll("[data-avatar]").forEach((el) => el.classList.toggle("on", el === btn));
      const head = sheetEl.querySelector(".profile-head img");
      const chosen = btn.querySelector("img");
      if (head && chosen) head.src = chosen.src;
      closePhotos();
    };
  });
  const providerPhoto = document.getElementById("provider-photo");
  if (providerPhoto) providerPhoto.onclick = () => {
    state.avatarPick = { kind: "provider" };
    const head = sheetEl.querySelector(".profile-head img");
    if (head && state.me && state.me.photoURL) head.src = state.me.photoURL;
    closePhotos();
    toast("Photo ready. Save to keep it.");
  };
  const photo = document.getElementById("photo-file");
  if (photo) photo.onchange = async () => {
    const file = photo.files && photo.files[0];
    if (!file) return;
    try {
      state.avatarPick = await fileToAvatar(file);
      const head = sheetEl.querySelector(".profile-head img");
      if (head) head.src = state.avatarPick.data;
      closePhotos();
      toast("Photo ready. Save to keep it.");
    } catch (error) {
      toast(error.message || "Could not use that photo");
    }
  };
  const ads = document.getElementById("ads-btn");
  if (ads) ads.onclick = () => {
    state.save.adsRemoved = !state.save.adsRemoved;
    persist();
    renderSheet();
  };
  sheetEl.querySelectorAll("[data-hist]").forEach((btn) => {
    btn.onclick = () => {
      const found = state.save.history.find((r) => String(r.id) === btn.dataset.hist);
      if (!found) return;
      state.result = found;
      state.view = "result";
      state.save.screen = "result";
      state.save.resultId = found.id;
      state.panel = null;
      state.sheet = null;
      persist();
      render();
    };
  });
}

function handle() {
  return `<div class="handle" aria-hidden="true"></div>`;
}

async function startSim() {
  if (state.busy || filledCount() < 9) return;
  if (hasDuplicatePlayer(state.draft.slots)) {
    toast("Each player can be drafted once");
    return;
  }
  state.busy = true;
  state.view = "sim";
  state.sheet = null;
  state.panel = null;
  const slots = state.draft.slots.map((s) => ({ ...s }));
  render();
  await frame();
  const t0 = performance.now();
  let result;
  try {
    result = simulateSeason(slots.map((s) => s.rating), state.players, state.rng, tourOptions());
  } catch (err) {
    console.error(err);
    state.busy = false;
    state.view = "draft";
    render();
    toast("The season could not be simulated");
    return;
  }
  result.slots = slots;
  result.id = `${Date.now()}`;
  result.date = new Date().toISOString();
  result.computeMs = Math.round(performance.now() - t0);
  state.pending = result;
  const hold = reduceMotion ? 480 : 5000;
  const started = performance.now();
  const marks = runningMarks(result.tournaments);
  const tick = () => {
    const p = Math.min(1, (performance.now() - started) / hold);
    const idx = Math.min(marks.length - 1, Math.floor(p * marks.length));
    const row = marks[idx];
    const name = document.getElementById("sim-event");
    const sub = document.getElementById("sim-sub");
    const record = document.getElementById("sim-record");
    if (name && row) name.textContent = row.name;
    if (sub && row) sub.textContent = row.line;
    if (record && row) record.textContent = `${row.w}–${row.l}`;
    if (p < 1) state.simTimer = requestAnimationFrame(tick);
    else finishSim();
  };
  const overlay = document.getElementById("sim-overlay");
  if (overlay) overlay.onclick = () => skipSim();
  state.simTimer = requestAnimationFrame(tick);
}

function eventTally(row) {
  if (!row || row.skipped || row.round === "DNQ") return { w: 0, l: 0 };
  if (row.tier === "F" && row.rr) {
    const [rw, rl] = String(row.rr).split("-").map((n) => Number(n) || 0);
    let w = rw;
    let l = rl;
    if (row.round === "W") w += 2;
    else if (row.round === "F") { w += 1; l += 1; }
    else if (row.round === "SF") l += 1;
    return { w, l };
  }
  const matches = Number(row.matches) || 0;
  if (row.round === "W") return { w: matches, l: 0 };
  return { w: Math.max(0, matches - 1), l: matches > 0 ? 1 : 0 };
}

function runningMarks(events) {
  let w = 0;
  let l = 0;
  return events.map((row) => {
    const add = eventTally(row);
    w += add.w;
    l += add.l;
    return { name: row.name, line: simLine(row), w, l };
  });
}

function skipSim() {
  if (!state.pending) return;
  if (state.simTimer) cancelAnimationFrame(state.simTimer);
  state.simTimer = null;
  finishSim();
}

function simLine(row) {
  if (row.skipped) return "Rest";
  if (row.round === "DNQ") return "Did not qualify";
  if (row.round === "W") return "Champion";
  return roundLabel(row.round, row.tier);
}

function finishSim() {
  const result = state.pending;
  if (!result) return;
  state.pending = null;
  state.busy = false;
  state.result = result;
  state.view = "result";
  state.draft = freshDraft();
  state.save.history = [result, ...state.save.history].slice(0, 24);
  state.save.screen = "result";
  state.save.resultId = result.id;
  state.save.draft = state.draft;
  persist();
  render();
  publishResult(result);
}

function renderSim() {
  viewEl.innerHTML = "";
  let overlay = document.getElementById("sim-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "sim-overlay";
    overlay.className = "sim";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");
    overlay.innerHTML = `<div class="aurora" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div class="sim-wave" aria-hidden="true"></div>
      <button type="button" class="sim-skip" id="sim-skip">Skip</button>
      <div class="sim-card">
        <p class="sim-kicker">The season</p>
        <p class="sim-event" id="sim-event">Australian Open</p>
        <p class="sim-sub" id="sim-sub"></p>
        <p class="sim-record" id="sim-record">0–0</p>
      </div>`;
    document.body.appendChild(overlay);
  }
}

function clearSim() {
  document.getElementById("sim-overlay")?.remove();
  if (state.simTimer) cancelAnimationFrame(state.simTimer);
}

function renderResult() {
  clearSim();
  const r = state.result;
  if (!r) {
    state.view = "draft";
    renderDraft();
    return;
  }
  const rate = r.wins + r.losses ? r.wins / (r.wins + r.losses) : 0;
  const rows = comparisonRows(r, rate);
  if (r.seasonScore == null && r.tournaments) {
    const scoredNow = seasonScore(r);
    r.seasonScore = scoredNow.score;
    r.scoreLabel = scoredNow.label;
    r.scoreParts = scoredNow.parts;
  }
  const scored = { score: r.seasonScore ?? 0, label: r.scoreLabel || "Rough year", parts: r.scoreParts };
  const animate = state.animatedScoreId !== r.id && !reduceMotion;
  const build = (r.slots || []).map((s) => `<div class="build-card" tabindex="0" data-player-id="${esc(s.playerId)}" data-surface="${esc(s.surface)}" data-attr="${esc(s.attr)}" style="${flagStyle(s.country)}">${flagLayers()}<span>${esc(attrMeta(s.attr).name)} · ${esc(s.name)}</span><b class="${statHot(s.rating)}">${s.rating}</b></div>`).join("");
  viewEl.innerHTML = `<article class="result">
    <div class="result-top">
      <p class="kicker">Season complete</p>
      <div class="score-hero">
        <p class="score-num" id="score-num" data-score="${scored.score}">${animate ? "0" : scored.score}</p>
        <p class="score-label">${esc(scored.label || "")}</p>
      </div>
      <h1 class="headline">${esc(r.headline)}</h1>
      <div class="stats">
        <div class="stat"><b>${r.slamsWon}/4</b><span>Slams</span></div>
        <div class="stat"><b>${r.mastersWon}/9</b><span>Masters</span></div>
        <div class="stat"><b>${r.wins}–${r.losses}</b><span>Record</span></div>
      </div>
      <p class="rank-line">${r.rank === 1 ? `Year-end <em>No. 1</em>` : `Year-end <em>No. ${r.rank}</em>`}</p>
      <p class="meta-line">${r.titles} titles · best streak ${r.bestStreak} · ${Number(r.points).toLocaleString("en-US")} pts</p>
      <div class="row-actions">
        <button class="btn" id="again-btn">Play again</button>
        <button class="btn primary" id="share-btn">Share result</button>
      </div>
    </div>
    <details class="summary" id="summary">
      <summary>Season summary</summary>
      ${scoreBreakdown(r)}
      ${(r.tournaments || []).map(stopHTML).join("")}
    </details>
    <details class="summary">
      <summary>Your build</summary>
      <div class="build">${build}</div>
    </details>
    <details class="summary">
      <summary>Famous seasons</summary>
      <div class="cmp-list">${rows}</div>
    </details>
    ${accountHTML()}
  </article>`;
  document.getElementById("again-btn").onclick = playAgain;
  document.getElementById("share-btn").onclick = () => shareResult(r);
  bindAccount(viewEl);
  if (animate) {
    state.animatedScoreId = r.id;
    animateScore(document.getElementById("score-num"), scored.score);
  }
  bindTips(viewEl);
}

function scoreBreakdown(r) {
  const p = r.scoreParts;
  if (!p) return "";
  const line = (label, value, max) => `<div class="score-line"><span>${esc(label)}</span><b>${value} / ${max}</b></div>`;
  return `<div class="score-math">
    <p>${state.tour === "WTA"
      ? "Win rate is 30, the four Slams are 40, the ten WTA 1000s are 18 and the WTA Finals are 12. Titles at 500s, 250s and 125s can add up to 8, and the total stops at 100. Skipping a smaller event does not cost anything."
      : "Win rate is 30, the four Slams are 40, the nine Masters are 18 and the Finals are 12. Titles at 500s and 250s can add up to 8, and the total stops at 100. Skipping a 250 or a 500 does not cost anything. 100 means you won every event you entered, including all four Slams, all nine Masters and the Finals, and you did not lose a match."}</p>
    ${line(`Win rate ${r.wins}–${r.losses}`, p.win, p.winMax)}
    ${line(`Slams, ${p.slamTitles}/4 titles`, p.slams, p.slamMax)}
    ${line(`Masters, ${p.masterTitles}/9 titles`, p.masters, p.masterMax)}
    ${line(`ATP Finals, ${p.finalsText}`, p.finals, p.finalsMax)}
    ${line(`500s and 250s, ${p.smallTitles} titles`, p.small, p.smallMax)}
    <div class="score-line total"><span>Season score</span><b>${r.seasonScore}</b></div>
    ${p.raw !== r.seasonScore ? `<p>Those pieces add up to ${p.raw}. The score is ${r.seasonScore}${p.raw > 100 ? ", because it stops at 100" : ", the nearest whole number"}.</p>` : ""}
  </div>`;
}

function animateScore(el, target) {
  if (!el) return;
  const start = performance.now();
  const dur = 1000;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = String(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function openBoard() {
  state.view = "board";
  state.sheet = null;
  state.panel = null;
  clearSim();
  render();
  refreshBoard();
}

async function refreshBoard() {
  state.boardLoading = true;
  const cached = loadBoardCache();
  if (cached) state.board = cached;
  try {
    state.board = await loadLeaderboard(state.boardTour);
  } catch {
    if (cached) state.board = { ...cached, offline: true };
  }
  state.boardLoading = false;
  if (state.view === "board") renderBoard();
}

function renderBoard() {
  clearSim();
  const data = state.board || { allTime: [], week: [], offline: true, tour: "ATP" };
  const rows = state.boardTab === "week" ? (data.week || []) : (data.allTime || []);
  const mine = currentUid();
  const list = rows.length
      ? rows.map((row, i) => `<button type="button" class="board-row ${row.uid && row.uid === mine ? "mine" : ""}" data-uid="${esc(row.uid || "")}" style="animation-delay:${Math.min(i, 12) * 28}ms">
          <span class="board-rank">${i + 1}</span>
          <span class="board-name">${esc(publicName(row.name))}<small>${esc(row.record || "")}${row.slams != null ? ` · ${row.slams}/4 Slams` : ""}</small></span>
          <span class="board-score ${row.tour === "WTA" ? "wta" : "atp"}">${row.score}</span>
        </button>`).join("")
      : `<p class="soon">${data.offline ? "No saved board on this device yet." : "No scores yet."}</p>`;
  viewEl.innerHTML = `<section class="board" data-board="${esc(state.boardTour || "COMBINED")}">
    <p class="kicker">Leaderboard${data.offline ? " · saved on this device" : ""}</p>
    <div class="tabs" role="tablist">
      <button class="tab ${state.boardTour === "COMBINED" ? "on" : ""}" data-tour="COMBINED">Combined</button>
      <button class="tab ${state.boardTour === "ATP" ? "on" : ""}" data-tour="ATP">ATP</button>
      <button class="tab ${state.boardTour === "WTA" ? "on" : ""}" data-tour="WTA">WTA</button>
    </div>
    <div class="tabs">
      <button class="tab ${state.boardTab === "all" ? "on" : ""}" data-span="all">All-time</button>
      <button class="tab ${state.boardTab === "week" ? "on" : ""}" data-span="week">This week</button>
    </div>
    ${list}
    <button class="btn" id="board-back">Back</button>
  </section>`;
  viewEl.querySelectorAll("[data-tour]").forEach((btn) => {
    btn.onclick = () => {
      state.boardTour = btn.dataset.tour;
      refreshBoard();
    };
  });
  viewEl.querySelectorAll("[data-span]").forEach((btn) => {
    btn.onclick = () => { state.boardTab = btn.dataset.span; renderBoard(); };
  });
  viewEl.querySelectorAll("[data-uid]").forEach((btn) => {
    btn.onclick = () => { if (btn.dataset.uid) openProfile(btn.dataset.uid); };
  });
  document.getElementById("board-back").onclick = () => {
    state.view = state.result ? "result" : "draft";
    render();
  };
}

function comparisonRows(result, rate) {
  const mine = {
    label: "You",
    sub: "This season",
    wins: result.wins,
    losses: result.losses,
    rate,
    slams: `${result.slamsWon} Slams`,
    you: true,
  };
  const famous = FAMOUS_SEASONS.map((s) => ({
    label: `${s.player.split(" ").slice(-1)[0]} ${s.year}`,
    sub: s.slams,
    wins: s.wins,
    losses: s.losses,
    rate: s.wins / (s.wins + s.losses),
    slams: s.note,
    you: false,
  }));
  return [mine, ...famous].sort((a, b) => b.rate - a.rate).map((row) => `
    <div class="cmp ${row.you ? "you" : ""}">
      <div class="who">${esc(row.label)}<small>${esc(row.sub)}</small></div>
      <div class="wl">${row.wins}–${row.losses}</div>
      <div class="track" title="${(row.rate * 100).toFixed(1)}%"><span class="fill" style="width:${(row.rate * 100).toFixed(1)}%"></span></div>
    </div>`).join("");
}

function stopHTML(t) {
  const cls = t.skipped ? "skip" : t.round === "W" ? "won" : "lost";
  const round = t.skipped ? "Rest" : roundLabel(t.round, t.tier);
  return `<div class="stop ${cls}">
    <div class="stop-top">
      <span class="stop-name">${esc(t.name)}</span>
      <span class="chip ${t.surface.toLowerCase()}">${esc(t.surface)}</span>
      <span class="stop-round">${esc(round)}</span>
    </div>
    <p class="stop-detail">${esc(detailLine(t))}</p>
  </div>`;
}

function detailLine(t) {
  if (t.skipped) return "Skipped to rest";
  if (t.round === "DNQ") return "Did not qualify";
  const who = opponentText(t.opponent);
  if (t.round === "W") return who ? `def. ${who} ${t.score || ""}`.trim() : "Champion";
  if (t.round === "RR") {
    const record = t.rr ? `${t.rr} in the group` : "Round robin";
    return who ? `${record}, lost to ${who} ${t.score || ""}`.trim() : record;
  }
  return who ? `lost to ${who} ${t.score || ""}`.trim() : roundLabel(t.round, t.tier);
}

function draftInProgress() {
  const draft = state.draft;
  if (!draft) return false;
  return (draft.slots || []).some(Boolean) || (draft.offers || []).some(Boolean);
}

function goHome() {
  if (state.view === "draft" && !draftInProgress()) return;
  if (draftInProgress() && !window.confirm("Start a fresh draft? This one will be cleared.")) return;
  playAgain();
}

function playAgain() {
  clearSim();
  state.view = "draft";
  state.result = null;
  state.draft = freshDraft();
  state.sheet = null;
  state.panel = null;
  state.save.screen = "draft";
  state.save.resultId = null;
  state.rng = seededRng();
  persist();
  render();
}

async function shareResult(result) {
  const text = shareText(result);
  if (navigator.share) {
    try {
      await navigator.share({ title: BRAND, text });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast("Result copied");
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    toast("Result copied");
  }
}

function startNameEdit() {
  const profile = state.sheet && state.sheet.profile;
  if (!profile) return;
  const wait = nameCooldown(profile);
  const note = document.getElementById("name-wait");
  if (wait) {
    const days = Math.max(1, Math.ceil(wait / 86400000));
    if (note) {
      note.hidden = false;
      note.textContent = `You can change your name again in ${days} day${days === 1 ? "" : "s"}.`;
    }
    return;
  }
  const who = document.getElementById("profile-name");
  if (!who || who.querySelector("input")) return;
  who.outerHTML = `<form class="name-inline" id="name-inline"><input class="name-field" id="name-inline-input" maxlength="20" value="${esc(profile.displayName)}" aria-label="Display name" /><button class="btn" type="submit">Save</button></form>`;
  const inline = document.getElementById("name-inline");
  inline.onsubmit = (event) => { event.preventDefault(); saveOwnProfile(); };
  const field = document.getElementById("name-inline-input");
  if (field) field.focus();
}

async function saveOwnProfile() {
  const input = document.getElementById("name-inline-input") || document.getElementById("name-input");
  const button = document.getElementById("save-profile");
  if (button) button.disabled = true;
  try {
    const me = await saveProfile(state.me, {
      displayName: input ? input.value : state.me.displayName,
      avatar: state.avatarPick || state.me.avatar,
    });
    state.me = me;
    state.avatarPick = null;
    state.sheet = { kind: "profile", profile: me, mine: true };
    render();
    toast("Profile saved");
  } catch (error) {
    if (button) button.disabled = false;
    toast(error && error.message ? error.message : "Could not save");
  }
}

function shareText(result) {
  const lines = [BRAND, `${result.seasonScore ?? ""} · ${result.scoreLabel || ""}`.trim(), result.headline, "", "Build"];
  for (const slot of result.slots || []) {
    lines.push(`${attrMeta(slot.attr).name} ${slot.rating} — ${slot.name} (${slot.era}), ${slot.surface.toLowerCase()}`);
  }
  return lines.join("\n");
}

function when(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function frame() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function iconGear() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18"/></svg>`;
}
function iconTrophy() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 4h8v4a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 12v3M9 20h6M10 17h4"/></svg>`;
}
function iconClock() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 2"/></svg>`;
}
function iconInfo() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 11v5"/><circle cx="12" cy="8" r="0.8" fill="currentColor" stroke="none"/></svg>`;
}
function iconSun() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6.1 6.1l1.6 1.6M16.3 16.3l1.6 1.6M17.9 6.1l-1.6 1.6M7.7 16.3l-1.6 1.6"/></svg>`;
}
function iconMoon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M15 4.5A7 7 0 1 0 19.5 14 5.5 5.5 0 0 1 15 4.5Z"/></svg>`;
}
function iconSystem() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="5" width="16" height="11" rx="2"/><path d="M9 19.5h6M12 16v3.5"/></svg>`;
}

document.addEventListener("keydown", (event) => {
  if (!infoPop.hidden) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeInfo();
      return;
    }
    if (event.key === "Tab") {
      const nodes = infoFocusables();
      const index = nodes.indexOf(document.activeElement);
      const next = event.shiftKey
        ? (index <= 0 ? nodes.length - 1 : index - 1)
        : (index === nodes.length - 1 || index < 0 ? 0 : index + 1);
      event.preventDefault();
      nodes[next].focus();
      return;
    }
  }
  if (event.key === "Escape") {
    if (hoverAnchor) closeTip();
    state.sheet = null;
    state.panel = null;
    renderSheet();
  }
});

async function boot() {
  try {
    const [atpRes, wtaRes] = await Promise.all([
      fetch("./data/atp-players.json"),
      fetch("./data/wta-players.json"),
    ]);
    if (!atpRes.ok || !wtaRes.ok) throw new Error("players");
    state.atpPlayers = await atpRes.json();
    state.wtaPlayers = await wtaRes.json();
  } catch (err) {
    viewEl.innerHTML = `<p class="error">The player list didn't load. Check the connection and reload.</p>`;
    console.error(err);
    return;
  }
  try {
    const remembered = localStorage.getItem("tennis-draft-tour");
    if (!state.save.tour && (remembered === "WTA" || remembered === "ATP")) state.tour = remembered;
  } catch { /* keep the saved tour */ }
  useTourPlayers();
  if (!state.draft?.slots || state.draft.slots.length !== 9 || !state.draft.offers) state.draft = freshDraft();
  sealDraft();
  state.view = "draft";
  state.result = null;
  state.save.screen = "draft";
  state.save.resultId = null;
  bannerEl.hidden = !!state.save.adsRemoved;
  viewEl.addEventListener("scroll", () => {
    viewScroll = viewEl.scrollTop;
    if (!hoverAnchor) return;
    const box = hoverAnchor.getBoundingClientRect();
    const frame = viewEl.getBoundingClientRect();
    if (box.bottom < frame.top || box.top > frame.bottom) closeTip();
    else placeTip(hoverAnchor);
  }, { passive: true });
  let lastHeight = window.innerHeight;
  window.addEventListener("resize", () => {
    const next = window.innerHeight;
    const turned = Math.abs(next - lastHeight) > 80;
    lastHeight = next;
    if (turned) {
      const y = viewScroll;
      requestAnimationFrame(() => { viewEl.scrollTop = y; });
    }
    if (hoverAnchor) placeTip(hoverAnchor);
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (themeChoice() === "system") applyTheme("system", false);
  });
  infoScrim.onclick = closeInfo;
  document.getElementById("info-x").onclick = closeInfo;
  const redirected = await finishRedirect().catch(() => null);
  if (redirected && redirected.profile) applyMe(redirected.profile);
  render();
  requestAnimationFrame(() => document.documentElement.classList.add("theme-ready"));
  refreshAvatarList().catch(() => {});
  loadMe().then((me) => {
    if (!me) return;
    const uid = currentUid();
    if (uid && me.uid !== uid) return;
    applyMe(me);
  }).catch(() => {});
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

boot();
