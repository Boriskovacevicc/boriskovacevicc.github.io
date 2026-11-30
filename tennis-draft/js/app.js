import { achievementLine } from "./achievements.js";
import { avatarFiles, avatarId, avatarMarkup, refreshAvatarList } from "./avatars.js";
import {
  currentUid,
  isTestName,
  loadBoardCache,
  loadLeaderboard,
  rememberedName,
  submitScore,
} from "./board.js";
import { nameProblem } from "./names.js";
import {
  AUTH_PROVIDERS,
  cachedProfile,
  emailLinkNeedsAddress,
  finishEmailLink,
  linkSignIn,
  loadMe,
  loadProfile,
  nameCooldown,
  recordSeasonStats,
  saveProfile,
  sendEmailLink,
} from "./profile.js";
import {
  ATTRS,
  ATTR_META,
  FAMOUS_SEASONS,
  SURFACES,
  makeRng,
  opponentText,
  roundLabel,
  seasonScore,
  simulateSeason,
} from "./engine.js";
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
  CSK: "cz", GDR: "dd", DDR: "dd",
};
const INKS = ["#1b3d34", "#3a2c24", "#1d2e4e", "#3c2434", "#24382a", "#2a2c44", "#3a3424", "#16382f"];
const ERAS = ["Pre-1980s", "1980s", "1990s", "2000s", "2010s", "2020s"];

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const THEME_KEY = "tennis-draft-theme";
const BRAND = "6–0 6–0";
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
  draft: save0.draft || freshDraft(),
  view: "draft",
  result: null,
  board: loadBoardCache(),
  boardTab: "all",
  boardTour: "ATP",
  boardLoading: false,
  sheet: null,
  panel: null,
  busy: false,
  rng: seededRng(),
  simTimer: null,
  me: null,
  signinDismissed: false,
  profile: null,
  profileUid: null,
  profileFrom: "draft",
  profileEditing: false,
  emailLinkPending: false,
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

function persist() {
  state.save.draft = state.draft;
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

function rollOffer(index) {
  const used = new Set(state.draft.slots.filter(Boolean).map((s) => s.playerId));
  const rng = state.rng;
  let era = ERAS[rng.int(ERAS.length)];
  let pool = state.players.filter((p) => p.era === era && !used.has(pid(p)));
  if (pool.length < 8) {
    era = ERAS[rng.int(ERAS.length)];
    pool = state.players.filter((p) => p.era === era && !used.has(pid(p)));
  }
  const bag = pool.slice();
  rng.shuffle(bag);
  const cards = bag.slice(0, 8).map((p) => ({
    playerId: pid(p),
    surface: SURFACES[rng.int(SURFACES.length)],
  }));
  state.draft.offers[index] = { era, cards };
  state.draft.active = index;
}

function openSlot(index) {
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
  const taken = new Set(state.draft.slots.filter(Boolean).map((s) => s.playerId));
  taken.add(playerId);
  for (const offer of state.draft.offers) {
    if (!offer) continue;
    offer.cards = offer.cards.filter((c) => !taken.has(c.playerId));
    const have = new Set(offer.cards.map((c) => c.playerId));
    const pool = state.players.filter((p) => p.era === offer.era && !taken.has(pid(p)) && !have.has(pid(p)));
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
  renderHeader();
  if (state.view === "sim") renderSim();
  else if (state.view === "result") renderResult();
  else if (state.view === "board") renderBoard();
  else if (state.view === "profile") renderProfile();
  else renderDraft();
  renderSheet();
  bindEmailFinish();
  bannerEl.hidden = !!state.save.adsRemoved || state.view === "sim";
}

function renderHeader() {
  const n = filledCount();
  const pips = ATTRS.map((_, i) => `<i class="pip ${state.draft.slots[i] ? "on" : ""}"></i>`).join("");
  headerEl.innerHTML = `
    <div class="brand">
      <svg class="ball-mark" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#dff25a"/><path d="M9 7.5c2.4 3.2 2.4 13.8 0 17M23 7.5c-2.4 3.2-2.4 13.8 0 17" fill="none" stroke="#1c2e12" stroke-width="1.7" stroke-linecap="round"/></svg>
      <div>
        <div class="brand-name" aria-label="${BRAND}"><span>6–0</span><span>6–0</span></div>
        <div class="brand-sub">${state.view === "result" ? "Season" : `${n} of 9`}</div>
      </div>
    </div>
    <div class="pips" aria-hidden="true">${pips}</div>
    <div class="header-tools">
      ${themeSwitchHTML()}
      <button class="icon-btn me-btn" id="me-btn" aria-label="Your profile">${avatarMarkup(state.me)}</button>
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
  document.getElementById("me-btn").onclick = () => openProfile(state.me && state.me.uid);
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
  if (appEl) appEl.inert = true;
  infoPop.focus();
}

function closeInfo() {
  if (infoPop.hidden) return;
  infoPop.hidden = true;
  infoScrim.hidden = true;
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
  const slots = draft.slots.map((slot, i) => {
    const meta = ATTR_META[i];
    const active = draft.active === i ? "active" : "";
    const seen = draft.offers[i] && !slot ? "seen" : "";
    if (!slot) {
      return `<button class="slot ${active} ${seen}" data-slot="${i}" aria-pressed="${draft.active === i}">
        <span class="slot-k">${esc(meta.name)}</span>
        <span class="slot-v dim">—</span>
        <span class="slot-sub">Open</span>
      </button>`;
    }
    return `<button class="slot filled ${active}" data-slot="${i}" data-player-id="${esc(slot.playerId)}" data-surface="${esc(slot.surface)}" data-attr="${esc(slot.attr)}">
      <span class="dot ${slot.surface.toLowerCase()}" aria-hidden="true"></span>
      <span class="slot-k">${esc(meta.name)}</span>
      <span class="slot-v ${slot.rating >= 94 ? "hot" : ""}">${slot.rating}</span>
      <span class="slot-sub">${esc(slot.name)}</span>
    </button>`;
  }).join("");

  let stage = "";
  if (filledCount() === 9) {
    stage = `<div class="stage"><p class="ghost">Nine attributes, nine players. The season is ready when you are.</p>
      <button class="go pulse" id="sim-btn">Simulate season</button></div>`;
  } else if (!offer) {
    stage = `<div class="stage"><p class="ghost">Tap an open attribute. A random era deals eight players, and you take that one number from one of them. Each slot is dealt once. You get one era reroll and one surface reroll for the whole draft.</p></div>`;
  } else {
    const rows = anim === "spin" ? eraRows(offer.era) : [offer.era];
    const strip = rows.map((era) => `<div class="era-row">${esc(era)}</div>`).join("");
    const cards = offer.cards.map((card, i) => cardHTML(card, i, anim === "spin" || anim === "deal")).join("");
    const eraBtn = draft.eraRerollUsed
      ? `<button class="reroll" disabled>Era used</button>`
      : `<button class="reroll" id="era-btn">Reroll era</button>`;
    stage = `<div class="stage">
      <div class="stage-head">
        <div class="era-window" aria-live="polite"><div class="era-strip" id="era-strip">${strip}</div></div>
        ${eraBtn}
      </div>
      <div class="cards">${cards}</div>
    </div>`;
  }

  viewEl.innerHTML = `<section class="draft">${emailPendingHTML()}<div class="slots">${slots}</div>${stage}</section>`;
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
  const h = 36;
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
    <strong class="pcard-rate ${rating >= 94 ? "hot" : ""}">${rating}</strong>
  </button>`;
}

function bindTips(root) {
  root.querySelectorAll("[data-player-id]").forEach((el) => {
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
    return `<div class="tip-row ${key === attr ? "hot" : ""}"><span>${esc(ATTR_META[i].name)}</span><b>${value}</b><small>${sign}</small></div>`;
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
  if (!open) {
    sheetEl.innerHTML = "";
    return;
  }
  if (state.panel === "settings") sheetEl.innerHTML = settingsHTML();
  else if (state.panel === "history") sheetEl.innerHTML = historyHTML();
  else if (state.sheet?.kind === "locked") sheetEl.innerHTML = lockedHTML(state.sheet.index);
  else if (state.sheet?.kind === "pick") sheetEl.innerHTML = pickHTML(state.sheet.card);
  else if (state.sheet?.kind === "submit") sheetEl.innerHTML = submitHTML();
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
        <strong class="${rating >= 94 ? "hot" : ""}">${rating}</strong>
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
    return `<div class="bar ${attr === key ? "hot" : ""}"><span>${esc(ATTR_META[i].name)}</span><i style="--w:${value}%"></i><b>${value}</b></div>`;
  }).join("")}</div>`;
}

function submitHTML() {
  const name = state.me ? state.me.displayName : rememberedName();
  const field = state.me
    ? `<p class="who-sub">Posting as ${esc(name)}</p>`
    : `<input class="name-field" id="name-input" maxlength="20" autocomplete="name" value="${esc(name)}" placeholder="Your name" />`;
  return `${handle()}
    <div class="who">Submit score</div>
    <p class="fine">The board shows your display name. A name containing “test” is stored but left off the board.</p>
    ${field}
    <div class="stack" style="margin-top:12px">
      <button class="btn primary" id="send-btn">Submit ${state.result ? state.result.seasonScore : ""}</button>
      <button class="btn" id="close-btn">Close</button>
    </div>`;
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
  const send = document.getElementById("send-btn");
  if (send) send.onclick = () => sendToBoard();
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
    result = simulateSeason(slots.map((s) => s.rating), state.players, state.rng);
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
  const build = (r.slots || []).map((s) => `<div class="build-card" tabindex="0" data-player-id="${esc(s.playerId)}" data-surface="${esc(s.surface)}" data-attr="${esc(s.attr)}" style="${flagStyle(s.country)}">${flagLayers()}<span>${esc(attrMeta(s.attr).name)} · ${esc(s.name)}</span><b class="${s.rating >= 94 ? "hot" : ""}">${s.rating}</b></div>`).join("");
  viewEl.innerHTML = `<article class="result">
    ${emailPendingHTML()}
    <div class="result-lead">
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
    </div>
    <div class="result-detail">
      <h2 class="section-title">Famous seasons</h2>
      <div class="cmp-list">${rows}</div>
      <h2 class="section-title">Your build</h2>
      <div class="build">${build}</div>
      <details class="summary" id="summary">
        <summary>Season summary</summary>
        ${scoreBreakdown(r)}
        ${r.tournaments.map(stopHTML).join("")}
      </details>
    </div>
    ${signInOfferHTML()}
    <div class="row-actions">
      <button class="btn" id="again-btn">Play again</button>
      <button class="btn" id="submit-btn">${r.submitted ? "Submitted" : "Submit score"}</button>
      <button class="btn primary" id="share-btn">Share result</button>
    </div>
  </article>`;
  document.getElementById("again-btn").onclick = playAgain;
  document.getElementById("share-btn").onclick = () => shareResult(r);
  const submit = document.getElementById("submit-btn");
  if (submit) submit.onclick = () => openSubmit(r);
  bindSignInOffer();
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
    <p>Win rate is 30, the four Slams are 40, the nine Masters are 18 and the Finals are 12. Titles at 500s and 250s can add up to 8, and the total stops at 100. Skipping a 250 or a 500 does not cost anything. 100 means you won every event you entered, including all four Slams, all nine Masters and the Finals, and you did not lose a match.</p>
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

function signInOfferHTML() {
  const guest = !state.me || state.me.anonymous || state.me.local;
  if (!guest || state.signinDismissed) return "";
  const facebook = AUTH_PROVIDERS.facebook
    ? `<button class="btn" id="fb-btn" type="button">Facebook</button>`
    : "";
  return `<aside class="signin-offer" id="signin-offer">
    <p>Sign in to save your stats. You can keep playing either way.</p>
    <div class="signin-actions">
      <button class="btn" id="google-btn" type="button">Google</button>
      ${facebook}
      <button class="btn quiet" id="signin-dismiss" type="button">Not now</button>
    </div>
    ${AUTH_PROVIDERS.email ? `<form class="email-link" id="email-link">
      <input class="name-field" id="email-link-input" type="email" autocomplete="email" placeholder="Email" required />
      <button class="btn" id="email-btn" type="submit">Email me a link</button>
    </form>` : ""}
  </aside>`;
}

function bindSignInOffer() {
  const dismiss = document.getElementById("signin-dismiss");
  if (dismiss) {
    dismiss.onclick = () => {
      state.signinDismissed = true;
      const card = document.getElementById("signin-offer");
      if (card) card.remove();
    };
  }
  const google = document.getElementById("google-btn");
  if (google) google.onclick = () => startSignIn("google", google);
  const facebook = document.getElementById("fb-btn");
  if (facebook) facebook.onclick = () => startSignIn("facebook", facebook);
  const email = document.getElementById("email-link");
  if (email) {
    email.onsubmit = (event) => {
      event.preventDefault();
      const input = document.getElementById("email-link-input");
      sendMagicLink(input ? input.value : "", document.getElementById("email-btn"));
    };
  }
}

function emailPendingHTML() {
  if (!state.emailLinkPending) return "";
  return `<form class="email-link pending" id="email-finish">
    <p class="fine">Enter the email address that received the sign-in link.</p>
    <input class="name-field" id="email-finish-input" type="email" autocomplete="email" required />
    <button class="btn" type="submit">Finish sign-in</button>
  </form>`;
}

function bindEmailFinish() {
  const form = document.getElementById("email-finish");
  if (!form) return;
  form.onsubmit = async (event) => {
    event.preventDefault();
    const input = document.getElementById("email-finish-input");
    try {
      const result = await finishEmailLink(input ? input.value : "");
      if (result && result.profile) {
        state.me = result.profile;
        state.emailLinkPending = false;
        state.signinDismissed = true;
        toast(result.switched ? "Signed in to the account that already used this email" : "Signed in");
        render();
      }
    } catch (error) {
      toast("Couldn’t finish sign-in");
      console.error(error);
    }
  };
}

async function sendMagicLink(address, button) {
  if (button) button.disabled = true;
  try {
    await sendEmailLink(address);
    toast("Check your email for a sign-in link");
  } catch (error) {
    if (button) button.disabled = false;
    toast(error && error.message ? error.message : "Couldn’t send the link");
  }
}

async function startSignIn(kind, button) {
  if (button) button.disabled = true;
  try {
    const result = await linkSignIn(kind);
    if (result.redirect) {
      toast("Continue in the sign-in window");
      return;
    }
    if (result.profile) state.me = result.profile;
    state.signinDismissed = true;
    toast(result.switched ? "Signed in to the account that already used this email" : "Signed in");
    if (state.view === "result" || state.view === "profile") render();
    else renderHeader();
  } catch (error) {
    if (button) button.disabled = false;
    if (error && error.code === "auth/popup-closed-by-user") return;
    toast("Couldn’t sign in");
    console.error(error);
  }
}

function openProfile(uid) {
  state.profileFrom = state.view === "profile" ? state.profileFrom : state.view;
  state.profileUid = uid || (state.me && state.me.uid) || "local";
  state.profileMissing = false;
  state.profile = state.me && state.profileUid === state.me.uid ? state.me : null;
  state.profileEditing = false;
  state.view = "profile";
  render();
  const requested = state.profileUid;
  loadProfile(requested).then((profile) => {
    if (state.view !== "profile" || state.profileUid !== requested) return;
    if (profile) {
      state.profile = profile;
      if (state.me && profile.uid === state.me.uid) state.me = profile;
    } else state.profileMissing = !state.profile;
    render();
  }).catch(() => {
    if (state.view !== "profile" || state.profileUid !== requested) return;
    if (!state.profile) state.profileMissing = true;
    render();
  });
}

function renderProfile() {
  const profile = state.profile;
  const mine = !!(profile && state.me && profile.uid === state.me.uid) || (!profile && state.profileUid === "local");
  const shown = profile || (mine ? state.me : null);
  if (!shown) {
    viewEl.innerHTML = `<section class="profile"><p class="soon">${state.profileMissing ? "Couldn’t load that profile." : "Loading profile…"}</p><button class="btn" id="profile-back">Back</button></section>`;
    document.getElementById("profile-back").onclick = closeProfile;
    return;
  }
  const games = shown.games || 0;
  const average = games ? (shown.totalScore / games).toFixed(1) : "–";
  const since = shown.createdAt ? when(shown.createdAt) : "this device";
  const best = shown.bestRecord
    ? `${esc(shown.bestRecord)}, ${shown.bestSlams}/4 Slams`
    : "No season posted yet";
  const recent = (shown.recent || []).map((item) => `<li><b>${item.score}</b><span>${esc(item.record || "")}${item.slams != null ? ` · ${item.slams}/4` : ""}</span></li>`).join("");
  const cooldown = nameCooldown(shown);
  const edit = mine && state.profileEditing ? profileEditor(shown, cooldown) : "";
  viewEl.innerHTML = `<section class="profile">
    ${emailPendingHTML()}
    <button class="btn quiet" id="profile-back">Back</button>
    <div class="profile-head">
      <div class="profile-avatar">${avatarMarkup(shown)}</div>
      <div>
        <h1 class="profile-name">${esc(shown.displayName)}</h1>
        <p class="fine">Member since ${esc(since)}</p>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${games}</b><span>Games</span></div>
      <div class="stat"><b>${average}</b><span>Average</span></div>
      <div class="stat"><b>${shown.bestScore || 0}</b><span>Best</span></div>
    </div>
    <p class="meta-line">Best season ${best}</p>
    ${recent ? `<h2 class="section-title">Recent scores</h2><ul class="recent">${recent}</ul>` : ""}
    ${mine && !state.profileEditing ? `<button class="btn" id="profile-edit">Edit profile</button>` : ""}
    ${edit}
    ${mine && shown.anonymous ? signInOfferHTML() : ""}
  </section>`;
  document.getElementById("profile-back").onclick = closeProfile;
  const editBtn = document.getElementById("profile-edit");
  if (editBtn) editBtn.onclick = () => { state.profileEditing = true; render(); };
  const save = document.getElementById("profile-save");
  if (save) save.onclick = () => saveOwnProfile(shown);
  viewEl.querySelectorAll("[data-avatar]").forEach((btn) => {
    btn.onclick = () => {
      viewEl.querySelectorAll("[data-avatar]").forEach((item) => item.classList.remove("on"));
      btn.classList.add("on");
    };
  });
  bindSignInOffer();
}

function profileEditor(shown, cooldown) {
  const locked = cooldown > 0;
  const days = Math.ceil(cooldown / (24 * 60 * 60 * 1000));
  const picks = avatarFiles().map((file) => {
    const id = avatarId(file);
    const sample = { ...shown, avatar: { kind: "builtin", id }, photoURL: null };
    const on = shown.avatar && shown.avatar.id === id ? "on" : "";
    return `<button type="button" class="avatar-pick ${on}" data-avatar="${id}" aria-label="Avatar ${id}">${avatarMarkup(sample)}</button>`;
  }).join("");
  return `<form class="profile-edit" id="profile-form">
    <label class="fine" for="profile-name">Display name</label>
    <input class="name-field" id="profile-name" maxlength="20" value="${esc(shown.displayName)}" ${locked ? "disabled" : ""} />
    <p class="fine">${locked ? `You can change your name again in ${days} day${days === 1 ? "" : "s"}.` : "3 to 20 characters. Letters, numbers, spaces, underscores and full stops."}</p>
    <div class="avatar-grid">${picks}</div>
    <button class="btn primary" id="profile-save" type="button">Save</button>
  </form>`;
}

async function saveOwnProfile(shown) {
  const input = document.getElementById("profile-name");
  const picked = viewEl.querySelector("[data-avatar].on");
  const avatarId = picked ? picked.dataset.avatar : (shown.avatar && shown.avatar.id);
  const avatar = { kind: "builtin", id: avatarId || "01" };
  const displayName = input ? input.value : shown.displayName;
  if (displayName.trim() !== shown.displayName) {
    const problem = nameProblem(displayName);
    if (problem) {
      toast(problem);
      return;
    }
  }
  try {
    const me = await saveProfile(shown, { displayName, avatar });
    state.me = me;
    state.profile = me;
    state.profileEditing = false;
    toast("Profile saved");
    render();
  } catch (error) {
    toast(error && error.message ? error.message : "Couldn’t save");
  }
}

function closeProfile() {
  state.view = state.profileFrom === "profile" ? "draft" : (state.profileFrom || "draft");
  state.profileEditing = false;
  render();
}

function openSubmit(result) {
  if (result.submitted) {
    toast("Already on your device’s submitted list");
    return;
  }
  state.sheet = { kind: "submit" };
  renderSheet();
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
  const list = state.boardTour === "WTA"
    ? `<p class="soon">The WTA board is coming soon.</p>`
    : rows.length
      ? rows.map((row, i) => `<article class="board-row ${row.uid && row.uid === mine ? "mine" : ""}" style="animation-delay:${Math.min(i, 12) * 28}ms">
          <span class="board-rank">${i + 1}</span>
          <button class="board-name" type="button" data-uid="${esc(row.uid || "")}" ${row.uid ? "" : "disabled"}>${esc(row.name)}<small>${esc(row.record || "")}${row.slams != null ? ` · ${row.slams}/4 Slams` : ""}</small></button>
          <span class="board-score">${row.score}</span>
        </article>`).join("")
      : `<p class="soon">${data.offline ? "No saved board on this device yet." : "No scores yet."}</p>`;
  viewEl.innerHTML = `<section class="board">
    <p class="kicker">Leaderboard${data.offline ? " · saved on this device" : ""}</p>
    <div class="tabs" role="tablist">
      <button class="tab ${state.boardTour === "ATP" ? "on" : ""}" data-tour="ATP">ATP</button>
      <button class="tab ${state.boardTour === "WTA" ? "on" : ""}" data-tour="WTA">WTA</button>
    </div>
    <div class="tabs">
      <button class="tab ${state.boardTab === "all" ? "on" : ""}" data-span="all" ${state.boardTour === "WTA" ? "disabled" : ""}>All-time</button>
      <button class="tab ${state.boardTab === "week" ? "on" : ""}" data-span="week" ${state.boardTour === "WTA" ? "disabled" : ""}>This week</button>
    </div>
    ${list}
    <button class="btn" id="board-back">Back</button>
  </section>`;
  viewEl.querySelectorAll("[data-tour]").forEach((btn) => {
    btn.onclick = () => {
      state.boardTour = btn.dataset.tour;
      if (state.boardTour === "ATP") refreshBoard();
      else renderBoard();
    };
  });
  viewEl.querySelectorAll("[data-span]").forEach((btn) => {
    btn.onclick = () => { state.boardTab = btn.dataset.span; renderBoard(); };
  });
  viewEl.querySelectorAll(".board-name[data-uid]").forEach((btn) => {
    if (!btn.dataset.uid) return;
    btn.onclick = () => openProfile(btn.dataset.uid);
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

async function sendToBoard() {
  const result = state.result;
  const input = document.getElementById("name-input");
  const name = (state.me ? state.me.displayName : (input ? input.value : "")).trim().replace(/\s+/g, " ");
  if (!result || name.length < 1 || name.length > 20) {
    toast("Enter a name, up to 20 characters");
    return;
  }
  if (!state.me) {
    const problem = nameProblem(name, { allowGenerated: true });
    if (problem && problem !== "Use 3 to 20 characters") {
      toast(problem);
      return;
    }
  }
  const button = document.getElementById("send-btn");
  if (button) button.disabled = true;
  try {
    const sent = await submitScore({
      name,
      score: result.seasonScore,
      wins: result.wins,
      losses: result.losses,
      slams: result.slamsWon,
      masters: result.mastersWon,
      record: `${result.wins}-${result.losses}`,
      resultId: result.id,
      build: (result.slots || []).map((slot) => ({
        attr: slot.attr,
        player: slot.name,
        era: slot.era,
        surface: slot.surface,
        rating: slot.rating,
      })),
    });
    result.submitted = true;
    try {
      const updated = await recordSeasonStats(state.me, {
        score: result.seasonScore,
        record: `${result.wins}-${result.losses}`,
        slams: result.slamsWon,
        masters: result.mastersWon,
      });
      if (updated) state.me = updated;
    } catch (statsError) {
      console.error(statsError);
    }
    persist();
    state.sheet = null;
    render();
    toast(sent.testName ? "Saved. Test names stay off the board." : "Score submitted");
  } catch (error) {
    if (button) button.disabled = false;
    toast("Couldn’t reach the leaderboard");
    console.error(error);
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
    const res = await fetch("./data/atp-players.json");
    if (!res.ok) throw new Error(String(res.status));
    state.players = await res.json();
  } catch (err) {
    viewEl.innerHTML = `<p class="error">The player list didn't load. Check the connection and reload.</p>`;
    console.error(err);
    return;
  }
  for (const player of state.players) state.byId.set(pid(player), player);
  if (!state.draft?.slots || state.draft.slots.length !== 9 || !state.draft.offers) state.draft = freshDraft();
  if (state.save.screen === "result" && state.save.resultId && filledCount() === 0 && !state.draft.offers.some(Boolean)) {
    const found = state.save.history.find((r) => r.id === state.save.resultId);
    if (found) {
      state.result = found;
      state.view = "result";
    }
  }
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
  state.me = cachedProfile();
  refreshAvatarList().then(() => {
    if (state.profileEditing) render();
  }).catch(() => {});
  render();
  requestAnimationFrame(() => document.documentElement.classList.add("theme-ready"));
  loadMe().then((me) => {
    if (!me) return;
    state.me = me;
    state.emailLinkPending = !!emailLinkNeedsAddress();
    if (state.view === "profile" && state.profileUid === me.uid) state.profile = me;
    if (state.emailLinkPending) render();
    else if (state.view !== "sim") renderHeader();
  }).catch(() => {});
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

boot();
