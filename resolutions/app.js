(() => {
  const YEAR = 2027;
  const STORE_KEY = "resolutions-2027-v1";
  const BOARD_KEY = "resolutions-2027-board";
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const KINDS = [
    { id: "avoid", title: "Avoid", blurb: "Don't do this" },
    { id: "count", title: "Count goal", blurb: "Hit a number this year" },
    { id: "bucket", title: "Bucket list", blurb: "A one-off to tick off" },
  ];
  const GROUP_LABEL = { avoid: "Avoid", count: "Count goals", bucket: "Bucket list" };

  const main = document.getElementById("main");
  const yearFill = document.getElementById("yearFill");
  const yearLabel = document.getElementById("yearLabel");
  const sheetRoot = document.getElementById("sheetRoot");
  const addBtn = document.getElementById("addBtn");
  const menuBtn = document.getElementById("menuBtn");

  let state = load();
  let sheet = null;
  let boardId = loadBoardId();
  let cloud = null;
  let applyingRemote = false;
  let pushTimer = null;

  persistStorage();
  registerWorker();
  render();
  startCloud();

  addBtn.addEventListener("click", () => openAdd());
  menuBtn.addEventListener("click", () => openMenu());
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSheet();
  });

  function persistStorage() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (e) {}
  }

  function registerWorker() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  function uid() {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  function newBoardId() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  function loadBoardId() {
    try {
      const existing = localStorage.getItem(BOARD_KEY);
      if (existing && existing.length >= 24) return existing;
    } catch (e) {}
    const id = newBoardId();
    localStorage.setItem(BOARD_KEY, id);
    return id;
  }

  function todayDate() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function ymd(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseYmd(value) {
    const [y, m, d] = String(value).split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(date, n) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  }

  function daysInYear(year) {
    return ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 366 : 365;
  }

  function dayOfYear(date) {
    const start = new Date(date.getFullYear(), 0, 0);
    return Math.round((date - start) / 86400000);
  }

  function clampDateToYear(date) {
    const start = new Date(YEAR, 0, 1);
    const end = new Date(YEAR, 11, 31);
    if (date < start) return start;
    if (date > end) return end;
    return date;
  }

  function yearProgress(now = new Date()) {
    const start = new Date(YEAR, 0, 1).getTime();
    const end = new Date(YEAR + 1, 0, 1).getTime();
    if (now.getTime() <= start) return 0;
    if (now.getTime() >= end) return 1;
    return (now.getTime() - start) / (end - start);
  }

  function formatPct(value) {
    const pct = value * 100;
    if (pct <= 0) return "0% of the year";
    if (pct >= 100) return "Year complete";
    if (pct < 10) return `${pct.toFixed(1)}% of the year`;
    return `${Math.round(pct)}% of the year`;
  }

  function emptyState() {
    return { version: 2, updatedAt: 0, resolutions: [] };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return emptyState();
      return normalize(JSON.parse(raw));
    } catch (e) {
      return emptyState();
    }
  }

  function save(options = {}) {
    if (!options.keepStamp) state.updatedAt = Date.now();
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    if (!options.skipCloud) queuePush();
  }

  function normalize(data) {
    const list = Array.isArray(data && data.resolutions) ? data.resolutions : [];
    return {
      version: 2,
      updatedAt: Number(data && data.updatedAt) || 0,
      resolutions: list.map(normalizeItem).filter(Boolean),
    };
  }

  function normalizeItem(item) {
    if (!item || typeof item !== "object") return null;
    const kind = item.kind;
    if (kind !== "avoid" && kind !== "count" && kind !== "bucket") return null;
    const name = String(item.name || "").trim();
    if (!name) return null;
    const base = {
      id: String(item.id || uid()),
      kind,
      name,
      emoji: String(item.emoji || "").trim().slice(0, 4),
      note: String(item.note || "").trim().slice(0, 180),
    };
    if (kind === "avoid") {
      const slips = Array.isArray(item.slips) ? item.slips : [];
      base.slips = [...new Set(slips.map(String).filter(isYearDate))].sort();
      const allowed = Number(item.allowedPerMonth);
      base.allowedPerMonth = Number.isFinite(allowed) && allowed > 0 ? Math.round(allowed) : null;
    } else if (kind === "count") {
      const target = Number(item.target);
      const log = Array.isArray(item.log) ? item.log : [];
      base.target = Number.isFinite(target) && target > 0 ? roundAmount(target) : 1;
      const start = item.start === "" || item.start == null ? 0 : Number(item.start);
      base.start = Number.isFinite(start) ? roundAmount(start) : 0;
      base.step = readStep(item);
      base.unit = String(item.unit || "").trim().slice(0, 16);
      base.log = log
        .map((entry) => ({
          date: String(entry && entry.date || ""),
          n: roundAmount(Number(entry && entry.n)),
        }))
        .filter((entry) => isYearDate(entry.date) && Number.isFinite(entry.n) && entry.n !== 0);
    } else {
      const doneDate = item.completedAt ? String(item.completedAt).slice(0, 10) : "";
      base.completedAt = isYearDate(doneDate) ? doneDate : null;
      base.done = Boolean(item.done) || Boolean(base.completedAt);
      if (base.done && !base.completedAt) base.completedAt = ymd(clampDateToYear(todayDate()));
      if (!base.done) base.completedAt = null;
      const target = item.target === "" || item.target == null ? NaN : Number(item.target);
      base.target = Number.isFinite(target) ? target : (item.id === "bucket-padel-top-250" ? 250 : null);
      base.direction = item.direction === "lower" ? "lower" : (item.direction === "higher" ? "higher" : (item.id === "bucket-padel-top-250" ? "lower" : null));
      base.valueLabel = String(item.valueLabel || "").trim().slice(0, 24);
      base.history = normalizeHistory(item);
      base.start = readBucketStart(item);
    }
    return base;
  }

  function normalizeHistory(item) {
    const rows = Array.isArray(item.history) ? item.history : [];
    const map = new Map();
    for (const entry of rows) {
      const date = String(entry && entry.date || "").slice(0, 10);
      const value = Number(entry && entry.value);
      if (!isYearDate(date) || !Number.isFinite(value)) continue;
      map.set(date, { date, value });
    }
    if (!map.size && item.currentValue != null && item.currentValue !== "") {
      const value = Number(item.currentValue);
      if (Number.isFinite(value)) {
        const date = ymd(clampDateToYear(todayDate()));
        map.set(date, { date, value });
      }
    }
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  function isYearDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && String(value).startsWith(String(YEAR));
  }

  function roundAmount(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  function formatAmount(n) {
    const x = roundAmount(n);
    return Number.isInteger(x) ? String(x) : String(x);
  }

  function countStart(item) {
    const start = Number(item && item.start);
    return Number.isFinite(start) ? start : 0;
  }

  function countTotal(item) {
    const logged = (item.log || []).reduce((sum, entry) => sum + entry.n, 0);
    return Math.max(0, roundAmount(countStart(item) + logged));
  }

  function latestValue(item) {
    const history = item.history || [];
    return history.length ? history[history.length - 1] : null;
  }

  function readBucketStart(item) {
    const missing = !item || item.start === "" || item.start == null;
    if (missing) return defaultBucketStart(item && item.id);
    const start = Number(item.start);
    if (!Number.isFinite(start)) return defaultBucketStart(item.id);
    return start;
  }

  function defaultBucketStart(id) {
    if (id === "bucket-chess-blitz-1400") return 1250;
    if (id === "bucket-padel-top-250") return 498;
    return null;
  }

  function usesValueProgress(item) {
    return tracksValue(item) && item.start != null && Number.isFinite(Number(item.start)) && item.target != null;
  }

  function valueCurrent(item) {
    const latest = latestValue(item);
    if (latest) return latest.value;
    return Number(item.start);
  }

  function valueProgress(item) {
    const start = Number(item.start);
    const current = valueCurrent(item);
    const target = Number(item.target);
    const span = item.direction === "lower" ? start - target : target - start;
    const moved = item.direction === "lower" ? start - current : current - start;
    if (!span) return current === target ? 1 : 0;
    return Math.max(0, Math.min(1, moved / span));
  }

  function valuePace(item, today = todayDate()) {
    const current = valueCurrent(item);
    const start = Number(item.start);
    const target = Number(item.target);
    const reached = item.direction === "lower" ? current <= target : current >= target;
    if (reached) return { label: "Done", state: "done", current };
    const point = today < new Date(YEAR, 0, 1)
      ? new Date(YEAR, 0, 1)
      : (today > new Date(YEAR, 11, 31) ? new Date(YEAR, 11, 31) : today);
    const expected = start + (target - start) * dayOfYear(point) / daysInYear(YEAR);
    const delta = item.direction === "lower" ? expected - current : current - expected;
    const shown = Math.abs(delta) >= 10 ? Math.round(delta) : roundAmount(delta);
    if (Math.abs(delta) < 0.5) return { label: "On pace", state: "ok", current };
    if (delta > 0) return { label: `${formatAmount(Math.abs(shown))} ahead`, state: "ahead", current };
    return { label: `${formatAmount(Math.abs(shown))} behind`, state: "behind", current };
  }

  function setButtonLabel(item) {
    if (item.id === "bucket-chess-blitz-1400") return "Set rating";
    if (item.id === "bucket-padel-top-250") return "Set rank";
    const label = String(item.valueLabel || "").trim();
    if (!label) return "Set value";
    return /^set\s/i.test(label) ? label : `Set ${label}`;
  }

  function tracksValue(item) {
    return item.kind === "bucket" && (
      (item.history && item.history.length)
      || item.target != null
      || item.direction
      || item.valueLabel
    );
  }

  function targetReached(item, value) {
    if (item.target == null || !Number.isFinite(value)) return false;
    if (item.direction === "lower") return value <= item.target;
    return value >= item.target;
  }

  function avoidStats(item, today = todayDate()) {
    const slips = new Set((item.slips || []).filter((d) => d.startsWith(String(YEAR))));
    const start = new Date(YEAR, 0, 1);
    const yearEnd = new Date(YEAR, 11, 31);
    if (today < start) {
      return { current: 0, longest: 0, slips: slips.size, todaySlip: false };
    }
    const end = today > yearEnd ? yearEnd : today;
    let longest = 0;
    let run = 0;
    for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
      if (slips.has(ymd(d))) run = 0;
      else {
        run += 1;
        if (run > longest) longest = run;
      }
    }
    let current = 0;
    for (let d = new Date(end); d >= start; d = addDays(d, -1)) {
      if (slips.has(ymd(d))) break;
      current += 1;
    }
    return {
      current,
      longest,
      slips: slips.size,
      todaySlip: slips.has(ymd(end)) && today.getFullYear() === YEAR,
    };
  }

  function monthUsed(item, today = todayDate()) {
    const point = clampDateToYear(today);
    const prefix = `${point.getFullYear()}-${String(point.getMonth() + 1).padStart(2, "0")}`;
    return (item.slips || []).filter((day) => day.startsWith(prefix)).length;
  }

  function paceInfo(item, today = todayDate()) {
    const total = countTotal(item);
    if (total >= item.target) return { label: "Done", state: "done", total };
    const point = today < new Date(YEAR, 0, 1)
      ? new Date(YEAR, 0, 1)
      : (today > new Date(YEAR, 11, 31) ? new Date(YEAR, 11, 31) : today);
    const start = countStart(item);
    const expected = start + (item.target - start) * dayOfYear(point) / daysInYear(YEAR);
    const delta = total - expected;
    const shown = Math.abs(delta) >= 10 ? Math.round(delta) : roundAmount(delta);
    if (Math.abs(delta) < 0.5) return { label: "On pace", state: "ok", total };
    if (delta > 0) return { label: `${formatAmount(Math.abs(shown))} ahead`, state: "ahead", total };
    return { label: `${formatAmount(Math.abs(shown))} behind`, state: "behind", total };
  }

  function formatDay(value) {
    const date = parseYmd(value);
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function itemsOf(kind) {
    const items = state.resolutions.filter((item) => item.kind === kind);
    if (kind !== "bucket") return items;
    return [
      ...items.filter((item) => !item.done),
      ...items.filter((item) => item.done),
    ];
  }

  function findItem(id) {
    return state.resolutions.find((item) => item.id === id);
  }

  function render() {
    const progress = yearProgress();
    yearFill.style.width = `${Math.max(0, Math.min(100, progress * 100))}%`;
    yearLabel.textContent = formatPct(progress);

    if (!state.resolutions.length) {
      main.innerHTML = `
        <section class="empty">
          <h2>Start clean</h2>
          <p>Add a resolution for 2027. Avoid something, hit a number, or tick off a bucket-list item.</p>
        </section>`;
      return;
    }

    main.innerHTML = ["avoid", "count", "bucket"].map((kind) => {
      const items = itemsOf(kind);
      if (!items.length) return "";
      return `
        <section class="group">
          <h2>${GROUP_LABEL[kind]}</h2>
          <div class="cards">${items.map(cardHtml).join("")}</div>
        </section>`;
    }).join("");

    main.querySelectorAll("[data-action]").forEach((el) => {
      el.addEventListener("click", onAction);
    });
  }

  function noteHtml(item) {
    return "";
  }

  function cardHtml(item) {
    const emoji = item.emoji ? `<span class="emoji">${escapeHtml(item.emoji)}</span>` : "";
    const more = `<button type="button" class="more-btn" data-action="menu" data-id="${item.id}" aria-label="Edit ${escapeHtml(item.name)}">⋯</button>`;
    if (item.kind === "avoid") {
      const allowance = item.allowedPerMonth;
      if (allowance) {
        const used = monthUsed(item);
        const over = used > allowance;
        const today = ymd(clampDateToYear(todayDate()));
        const loggedToday = (item.slips || []).includes(today);
        return `
          <article class="card${over ? " warn" : ""}" data-id="${item.id}">
            <div class="card-head">
              <button type="button" class="card-open" data-action="detail" data-id="${item.id}">
                ${emoji}
                <span>
                  <span class="card-title">${escapeHtml(item.name)}</span>
                </span>
              </button>
              ${more}
            </div>
            <div class="stat-row">
              <div class="big-stat">${used} <small>of ${allowance} used this month</small></div>
            </div>
            <div class="actions">
              <button type="button" class="${loggedToday ? "btn grow" : "btn accent grow"}" data-action="slip" data-id="${item.id}">${loggedToday ? "Undo today's use" : "Log use"}</button>
              <button type="button" class="btn" data-action="slip-date" data-id="${item.id}">Date</button>
            </div>
          </article>`;
      }
      const stats = avoidStats(item);
      const slipLabel = stats.todaySlip ? "Undo today's slip" : "Log slip";
      const slipClass = stats.todaySlip ? "btn grow" : "btn accent grow";
      return `
        <article class="card" data-id="${item.id}">
          <div class="card-head">
            <button type="button" class="card-open" data-action="detail" data-id="${item.id}">
              ${emoji}
              <span>
                <span class="card-title">${escapeHtml(item.name)}</span>
              </span>
            </button>
            ${more}
          </div>
          <div class="stat-row">
            <div class="big-stat">${stats.current} <small>day${stats.current === 1 ? "" : "s"} clean</small></div>
          </div>
          <div class="actions">
            <button type="button" class="${slipClass}" data-action="slip" data-id="${item.id}">${slipLabel}</button>
            <button type="button" class="btn" data-action="slip-date" data-id="${item.id}">Date</button>
          </div>
        </article>`;
    }
    if (item.kind === "count") {
      const pace = paceInfo(item);
      const start = countStart(item);
      const span = item.target - start;
      const pct = span === 0
        ? (pace.total >= item.target ? 100 : 0)
        : Math.max(0, Math.min(100, ((pace.total - start) / span) * 100));
      const unit = item.unit ? ` ${escapeHtml(item.unit)}` : "";
      return `
        <article class="card" data-id="${item.id}">
          <div class="card-head">
            <button type="button" class="card-open" data-action="detail" data-id="${item.id}">
              ${emoji}
              <span>
                <span class="card-title">${escapeHtml(item.name)}</span>
              </span>
            </button>
            ${more}
          </div>
          <div class="stat-row">
            <div class="big-stat">${formatAmount(pace.total)}${unit} <small>/ ${formatAmount(item.target)}${unit}</small></div>
            <div class="pace ${pace.state}">${pace.label}</div>
          </div>
          <div class="bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
          <div class="actions">
            <button type="button" class="btn square" data-action="dec" data-id="${item.id}" aria-label="Minus ${formatAmount(countStep(item))}">−</button>
            <button type="button" class="btn accent grow" data-action="inc" data-id="${item.id}">+${formatAmount(countStep(item))}</button>
            <button type="button" class="btn" data-action="amount" data-id="${item.id}">Amount</button>
          </div>
        </article>`;
    }
    if (usesValueProgress(item)) {
      const pace = valuePace(item);
      const pct = valueProgress(item) * 100;
      return `
        <article class="card" data-id="${item.id}">
          <div class="card-head">
            <button type="button" class="card-open" data-action="detail" data-id="${item.id}">
              ${emoji}
              <span>
                <span class="card-title">${escapeHtml(item.name)}</span>
              </span>
            </button>
            ${more}
          </div>
          <div class="stat-row">
            <div class="big-stat">${formatAmount(pace.current)} <small>/ ${formatAmount(item.target)}</small></div>
            <div class="pace ${pace.state}">${pace.label}</div>
          </div>
          <div class="bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
          <div class="actions">
            <button type="button" class="btn accent grow" data-action="set-value" data-id="${item.id}">${escapeHtml(setButtonLabel(item))}</button>
          </div>
        </article>`;
    }
    const done = Boolean(item.done);
    return `
      <article class="card${done ? " done" : ""}" data-id="${item.id}">
        <div class="card-head">
          <button type="button" class="check" data-action="toggle-bucket" data-id="${item.id}" aria-label="${done ? "Mark not done" : "Mark done"}">${done ? "✓" : ""}</button>
          <button type="button" class="card-open" data-action="detail" data-id="${item.id}">
            ${emoji}
            <span>
              <span class="card-title">${escapeHtml(item.name)}</span>
            </span>
          </button>
          ${more}
        </div>
      </article>`;
  }

  function onAction(event) {
    event.stopPropagation();
    const el = event.currentTarget;
    const id = el.getAttribute("data-id");
    const action = el.getAttribute("data-action");
    const item = findItem(id);
    if (!item) return;
    if (action === "menu") openItemMenu(item);
    if (action === "slip") toggleTodaySlip(item);
    if (action === "slip-date") openSlipDate(item);
    if (action === "calendar") openCalendar(item);
    if (action === "inc") bumpCount(item, countStep(item));
    if (action === "dec") bumpCount(item, -countStep(item));
    if (action === "amount") openAmount(item);
    if (action === "toggle-bucket") toggleBucket(item);
    if (action === "chart") openChart(item);
    if (action === "detail") openDetail(item);
    if (action === "set-value") openSetValue(item);
  }

  function toggleDay(item, day) {
    if (!isYearDate(day)) return;
    const slips = new Set(item.slips || []);
    if (slips.has(day)) slips.delete(day);
    else slips.add(day);
    item.slips = [...slips].sort();
    save();
    render();
  }

  function toggleTodaySlip(item) {
    toggleDay(item, ymd(clampDateToYear(todayDate())));
  }

  function bumpCount(item, delta) {
    const next = roundAmount(countTotal(item) + delta);
    if (next < 0) return;
    item.log.push({ date: ymd(clampDateToYear(todayDate())), n: roundAmount(delta) });
    save();
    render();
  }

  function toggleBucket(item) {
    item.done = !item.done;
    item.completedAt = item.done ? ymd(clampDateToYear(todayDate())) : null;
    save();
    render();
  }

  function setCurrentValue(item, value, date) {
    const day = isYearDate(date) ? date : ymd(clampDateToYear(todayDate()));
    const history = (item.history || []).filter((entry) => entry.date !== day);
    history.push({ date: day, value: Number(value) });
    history.sort((a, b) => a.date.localeCompare(b.date));
    item.history = history;
    const latest = latestValue(item);
    if (latest && targetReached(item, latest.value)) {
      item.done = true;
      item.completedAt = item.completedAt || day;
    }
    save();
    render();
  }

  function openAdd(existing) {
    const draft = existing
      ? { ...existing, history: existing.history ? existing.history.slice() : [] }
      : {
        kind: "avoid",
        name: "",
        emoji: "",
        note: "",
        target: 12,
        start: "",
        step: "",
        unit: "",
        allowedPerMonth: "",
        valueLabel: "",
        direction: "higher",
        trackValue: false,
      };
    if (existing && existing.kind === "bucket") {
      draft.trackValue = tracksValue(existing);
      draft.target = existing.target == null ? "" : existing.target;
      draft.direction = existing.direction || "higher";
    }
    if (existing && existing.kind === "avoid") {
      draft.allowedPerMonth = existing.allowedPerMonth || "";
    }
    sheet = { type: "form", draft, editing: Boolean(existing) };
    drawSheet();
  }

  function openMenu() {
    sheet = { type: "settings" };
    drawSheet();
  }

  function openItemMenu(item) {
    sheet = { type: "item", id: item.id };
    drawSheet();
  }

  function openSlipDate(item) {
    sheet = { type: "slip-date", id: item.id, date: ymd(clampDateToYear(todayDate())) };
    drawSheet();
  }

  function openAmount(item) {
    sheet = { type: "amount", id: item.id, amount: "", date: ymd(clampDateToYear(todayDate())) };
    drawSheet();
  }

  function openCalendar(item) {
    const today = clampDateToYear(todayDate());
    sheet = { type: "calendar", id: item.id, month: today.getMonth() };
    drawSheet();
  }

  function openChart(item) {
    sheet = { type: "chart", id: item.id, value: "", date: ymd(clampDateToYear(todayDate())) };
    drawSheet();
  }

  function openDetail(item) {
    const today = clampDateToYear(todayDate());
    sheet = { type: "detail", id: item.id, month: today.getMonth() };
    drawSheet();
  }

  function openSetValue(item) {
    sheet = { type: "set-value", id: item.id, value: "" };
    drawSheet();
  }

  function openConfirm(message, onYes, labels = {}) {
    sheet = {
      type: "confirm",
      message,
      onYes,
      title: labels.title || "Delete?",
      yes: labels.yes || "Delete",
      no: labels.no || "Keep",
    };
    drawSheet();
  }

  function closeSheet() {
    sheet = null;
    sheetRoot.hidden = true;
    sheetRoot.innerHTML = "";
  }

  function drawSheet() {
    if (!sheet) return closeSheet();
    sheetRoot.hidden = false;
    sheetRoot.innerHTML = `<div class="backdrop" data-close="1"></div><div class="sheet" role="dialog" aria-modal="true">${sheetBody()}</div>`;
    sheetRoot.querySelector("[data-close]").addEventListener("click", closeSheet);
    bindSheet();
  }

  function calendarHtml(item, month) {
    const first = new Date(YEAR, month, 1);
    const pad = (first.getDay() + 6) % 7;
    const days = new Date(YEAR, month + 1, 0).getDate();
    const logged = new Set(item.slips || []);
    const today = ymd(todayDate());
    const cells = [];
    for (let i = 0; i < pad; i += 1) cells.push(`<span class="cal-empty"></span>`);
    for (let day = 1; day <= days; day += 1) {
      const key = `${YEAR}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const on = logged.has(key);
      cells.push(`<button type="button" class="cal-day${on ? " on" : ""}${key === today ? " today" : ""}" data-day="${key}">${day}</button>`);
    }
    return `
      <div class="cal-nav">
        <button type="button" class="btn square" data-sheet="prev-month" ${month <= 0 ? "disabled" : ""} aria-label="Previous month">‹</button>
        <strong>${MONTHS[month]} 2027</strong>
        <button type="button" class="btn square" data-sheet="next-month" ${month >= 11 ? "disabled" : ""} aria-label="Next month">›</button>
      </div>
      <div class="cal-week"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
      <div class="cal-grid" id="calGrid">${cells.join("")}</div>`;
  }

  function countChartSvg(item) {
    const start = countStart(item);
    const byDate = new Map();
    for (const entry of item.log || []) {
      byDate.set(entry.date, roundAmount((byDate.get(entry.date) || 0) + entry.n));
    }
    let total = start;
    const history = [];
    if (!byDate.has(`${YEAR}-01-01`)) history.push({ date: `${YEAR}-01-01`, value: start });
    for (const date of [...byDate.keys()].sort()) {
      total = Math.max(0, roundAmount(total + byDate.get(date)));
      history.push({ date, value: total });
    }
    const w = 320;
    const h = 160;
    const padL = 36;
    const padR = 10;
    const padT = 12;
    const padB = 24;
    const values = history.map((entry) => entry.value).concat([item.target, start]);
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const span = max - min;
    min -= span * 0.18;
    max += span * 0.18;
    const xOfDay = (day) => padL + ((day - 1) / (daysInYear(YEAR) - 1)) * (w - padL - padR);
    const xOf = (date) => xOfDay(dayOfYear(parseYmd(date)));
    const yOf = (value) => padT + (1 - (value - min) / (max - min)) * (h - padT - padB);
    const points = history.map((entry) => `${xOf(entry.date).toFixed(1)},${yOf(entry.value).toFixed(1)}`).join(" ");
    const targetLine = `<line x1="${padL}" x2="${w - padR}" y1="${yOf(item.target).toFixed(1)}" y2="${yOf(item.target).toFixed(1)}" class="chart-target" />`;
    const pace = `<line x1="${xOfDay(1).toFixed(1)}" y1="${yOf(start).toFixed(1)}" x2="${xOfDay(daysInYear(YEAR)).toFixed(1)}" y2="${yOf(item.target).toFixed(1)}" class="chart-target" />`;
    const dots = history.map((entry) => `<circle cx="${xOf(entry.date).toFixed(1)}" cy="${yOf(entry.value).toFixed(1)}" r="3.5" class="chart-dot" />`).join("");
    const line = history.length > 1 ? `<polyline points="${points}" class="chart-line" />` : "";
    return `
      <svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Progress for 2027">
        <text x="4" y="${(yOf(max) + 4).toFixed(1)}" class="chart-label">${formatAmount(Math.round(max))}</text>
        <text x="4" y="${yOf(min).toFixed(1)}" class="chart-label">${formatAmount(Math.round(min))}</text>
        <text x="${padL}" y="${h - 6}" class="chart-label">Jan</text>
        <text x="${w - padR}" y="${h - 6}" text-anchor="end" class="chart-label">Dec</text>
        ${targetLine}
        ${pace}
        ${line}
        ${dots}
      </svg>`;
  }

  function chartSvg(item) {
    const history = item.history || [];
    const w = 320;
    const h = 160;
    const padL = 36;
    const padR = 10;
    const padT = 12;
    const padB = 24;
    const values = history.map((entry) => entry.value);
    if (item.target != null) values.push(item.target);
    if (!values.length) values.push(0, 1);
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const span = max - min;
    min -= span * 0.18;
    max += span * 0.18;
    const xOf = (date) => {
      const t = (dayOfYear(parseYmd(date)) - 1) / (daysInYear(YEAR) - 1);
      return padL + t * (w - padL - padR);
    };
    const lowerBetter = item.direction === "lower";
    const yOf = lowerBetter
      ? (value) => padT + ((value - min) / (max - min)) * (h - padT - padB)
      : (value) => padT + (1 - (value - min) / (max - min)) * (h - padT - padB);
    const topValue = lowerBetter ? min : max;
    const bottomValue = lowerBetter ? max : min;
    const points = history.map((entry) => `${xOf(entry.date).toFixed(1)},${yOf(entry.value).toFixed(1)}`).join(" ");
    const target = item.target == null ? "" : `<line x1="${padL}" x2="${w - padR}" y1="${yOf(item.target).toFixed(1)}" y2="${yOf(item.target).toFixed(1)}" class="chart-target" />`;
    const dots = history.map((entry) => `<circle cx="${xOf(entry.date).toFixed(1)}" cy="${yOf(entry.value).toFixed(1)}" r="3.5" class="chart-dot" />`).join("");
    const line = history.length > 1 ? `<polyline points="${points}" class="chart-line" />` : "";
    return `
      <svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Value history for 2027">
        <text x="4" y="${(yOf(topValue) + 4).toFixed(1)}" class="chart-label">${formatAmount(Math.round(topValue))}</text>
        <text x="4" y="${yOf(bottomValue).toFixed(1)}" class="chart-label">${formatAmount(Math.round(bottomValue))}</text>
        <text x="${padL}" y="${h - 6}" class="chart-label">Jan</text>
        <text x="${w - padR}" y="${h - 6}" text-anchor="end" class="chart-label">Dec</text>
        ${target}
        ${line}
        ${dots}
      </svg>`;
  }

  function sheetBody() {
    if (sheet.type === "settings") {
      return `
        <div class="handle"></div>
        <h2>Settings</h2>
        <p class="hint">Everything stays on this device, and syncs with your sync code.</p>
        <div class="sync-box">
          <p class="meta">Sync code</p>
          <p class="sync-code" id="syncCode">${escapeHtml(boardId)}</p>
          <button type="button" class="btn" data-sheet="copy">Copy</button>
        </div>
        <div class="menu-list">
          <button type="button" class="btn" data-sheet="enter-code">Enter sync code</button>
          <button type="button" class="btn" data-sheet="export">Export backup</button>
          <button type="button" class="btn" data-sheet="import">Import backup</button>
          <button type="button" class="btn ghost" data-sheet="close">Close</button>
        </div>
        <input type="file" id="importFile" accept="application/json,.json" hidden />`;
    }
    if (sheet.type === "enter-code") {
      return `
        <div class="handle"></div>
        <h2>Enter sync code</h2>
        <p class="hint">Use the code from the other device. The newer copy wins.</p>
        <div class="field">
          <label for="codeInput">Sync code</label>
          <input id="codeInput" maxlength="80" autocomplete="off" spellcheck="false" />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save-code">Link</button>
        </div>`;
    }
    if (sheet.type === "item") {
      const item = findItem(sheet.id);
      if (!item) return "";
      const group = itemsOf(item.kind);
      const index = group.findIndex((entry) => entry.id === item.id);
      return `
        <div class="handle"></div>
        <h2>${escapeHtml(item.name)}</h2>
        <div class="menu-list">
          <button type="button" class="btn" data-sheet="edit">Edit</button>
          <button type="button" class="btn" data-sheet="up" ${index <= 0 ? "disabled" : ""}>Move up</button>
          <button type="button" class="btn" data-sheet="down" ${index >= group.length - 1 ? "disabled" : ""}>Move down</button>
          ${item.kind === "avoid" ? `<button type="button" class="btn" data-sheet="calendar">Calendar</button>` : ""}
          ${item.kind === "count" ? `<button type="button" class="btn" data-sheet="log">Dated log</button>` : ""}
          ${item.kind === "count" ? `<button type="button" class="btn" data-sheet="edit-count">Set total</button>` : ""}
          ${tracksValue(item) ? `<button type="button" class="btn" data-sheet="chart">Value history</button>` : ""}
          <button type="button" class="btn danger" data-sheet="delete">Delete</button>
          <button type="button" class="btn ghost" data-sheet="close">Close</button>
        </div>`;
    }
    if (sheet.type === "form") {
      const d = sheet.draft;
      return `
        <div class="handle"></div>
        <h2>${sheet.editing ? "Edit resolution" : "New resolution"}</h2>
        ${sheet.editing ? "" : `
          <div class="kinds">
            ${KINDS.map((kind) => `
              <button type="button" class="kind${d.kind === kind.id ? " on" : ""}" data-kind="${kind.id}">
                <strong>${kind.title}</strong>
                <span>${kind.blurb}</span>
              </button>`).join("")}
          </div>`}
        <div class="field">
          <label for="nameInput">Name</label>
          <input id="nameInput" maxlength="80" value="${escapeAttr(d.name)}" placeholder="No fast food" />
        </div>
        <div class="field">
          <label for="emojiInput">Emoji (optional)</label>
          <input id="emojiInput" maxlength="4" value="${escapeAttr(d.emoji || "")}" placeholder="🍔" />
        </div>
        <div class="field">
          <label for="noteInput">Note (optional)</label>
          <input id="noteInput" maxlength="180" value="${escapeAttr(d.note || "")}" />
        </div>
        ${d.kind === "avoid" ? `
          <div class="field">
            <label for="allowInput">Allowed per month (optional)</label>
            <input id="allowInput" type="number" min="1" inputmode="numeric" value="${escapeAttr(d.allowedPerMonth || "")}" placeholder="Leave empty for a streak" />
          </div>` : ""}
        ${d.kind === "count" ? `
          <div class="field">
            <label for="targetInput">Target for 2027</label>
            <input id="targetInput" type="number" min="0.01" step="any" inputmode="decimal" value="${escapeAttr(String(d.target || 12))}" />
          </div>
          <div class="field">
            <label for="unitInput">Unit (optional)</label>
            <input id="unitInput" maxlength="16" value="${escapeAttr(d.unit || "")}" placeholder="km" />
          </div>
          <div class="field">
            <label for="startInput">Starting value (optional)</label>
            <input id="startInput" type="number" step="any" inputmode="decimal" value="${escapeAttr(d.start == null || d.start === "" ? "" : String(d.start))}" placeholder="0" />
          </div>
          <div class="field">
            <label for="stepInput">Step (optional)</label>
            <input id="stepInput" type="number" min="0.01" step="any" inputmode="decimal" value="${escapeAttr(d.step == null || d.step === "" ? "" : String(d.step))}" placeholder="1" />
          </div>` : ""}
        ${d.kind === "bucket" ? `
          <label class="check-line"><input id="trackInput" type="checkbox" ${d.trackValue ? "checked" : ""} /> Track a current value</label>
          ${d.trackValue ? `
            <div class="field">
              <label for="labelInput">Value label</label>
              <input id="labelInput" maxlength="24" value="${escapeAttr(d.valueLabel || "")}" placeholder="Current rank" />
            </div>
            <div class="field">
              <label for="bucketTarget">Target (optional)</label>
              <input id="bucketTarget" type="number" step="any" inputmode="decimal" value="${escapeAttr(d.target == null ? "" : String(d.target))}" />
            </div>
            <div class="field">
              <label for="bucketStartInput">Start value (optional)</label>
              <input id="bucketStartInput" type="number" step="any" inputmode="decimal" value="${escapeAttr(d.start == null || d.start === "" ? "" : String(d.start))}" />
            </div>
            <div class="field">
              <label for="directionInput">Direction</label>
              <select id="directionInput">
                <option value="higher" ${d.direction !== "lower" ? "selected" : ""}>Higher is better</option>
                <option value="lower" ${d.direction === "lower" ? "selected" : ""}>Lower is better</option>
              </select>
            </div>` : ""}` : ""}
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save">Save</button>
        </div>`;
    }
    if (sheet.type === "slip-date") {
      const item = findItem(sheet.id);
      const use = item && item.allowedPerMonth;
      return `
        <div class="handle"></div>
        <h2>${use ? "Log a use" : "Log a slip"}</h2>
        <p class="hint">${escapeHtml(item ? item.name : "")}</p>
        <div class="field">
          <label for="slipDate">Date</label>
          <input id="slipDate" type="date" min="${YEAR}-01-01" max="${YEAR}-12-31" value="${escapeAttr(sheet.date)}" />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save-slip">${use ? "Save use" : "Save slip"}</button>
        </div>`;
    }
    if (sheet.type === "detail") {
      const item = findItem(sheet.id);
      if (!item) return "";
      const note = item.note ? `<p class="hint">${escapeHtml(item.note)}</p>` : "";
      let body = "";
      if (item.kind === "avoid") body = calendarHtml(item, sheet.month);
      else if (item.kind === "count") body = countChartSvg(item);
      else if (tracksValue(item)) body = chartSvg(item);
      return `
        <div class="handle"></div>
        <h2>${escapeHtml(item.name)}</h2>
        ${note}
        ${body}
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Close</button>
        </div>`;
    }
    if (sheet.type === "calendar") {
      const item = findItem(sheet.id);
      if (!item) return "";
      return `
        <div class="handle"></div>
        <h2>${escapeHtml(item.name)}</h2>
        <p class="hint">Tap a day to log or undo it.</p>
        ${calendarHtml(item, sheet.month)}
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Close</button>
        </div>`;
    }
    if (sheet.type === "amount") {
      const item = findItem(sheet.id);
      return `
        <div class="handle"></div>
        <h2>Log amount</h2>
        <p class="hint">${escapeHtml(item ? item.name : "")}</p>
        <div class="field">
          <label for="amountInput">Amount</label>
          <input id="amountInput" type="number" step="any" inputmode="decimal" value="${escapeAttr(sheet.amount)}" placeholder="3.2" />
        </div>
        <div class="field">
          <label for="amountDate">Date</label>
          <input id="amountDate" type="date" min="${YEAR}-01-01" max="${YEAR}-12-31" value="${escapeAttr(sheet.date)}" />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save-amount">Save</button>
        </div>`;
    }
    if (sheet.type === "count-edit") {
      return `
        <div class="handle"></div>
        <h2>Set total</h2>
        <div class="field">
          <label for="countInput">Current total</label>
          <input id="countInput" type="number" min="0" step="any" inputmode="decimal" value="${escapeAttr(sheet.value)}" />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save-count">Save</button>
        </div>`;
    }
    if (sheet.type === "log") {
      const item = findItem(sheet.id);
      const log = (item && item.log) || [];
      const unit = item && item.unit ? ` ${item.unit}` : "";
      return `
        <div class="handle"></div>
        <h2>Dated log</h2>
        ${log.length ? `<ul class="log">${log.slice().reverse().map((entry) => `
          <li><span>${formatDay(entry.date)}</span><span>${entry.n > 0 ? "+" : ""}${formatAmount(entry.n)}${escapeHtml(unit)}</span></li>
        `).join("")}</ul>` : `<p class="hint">No entries yet.</p>`}
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Close</button>
        </div>`;
    }
    if (sheet.type === "set-value") {
      const item = findItem(sheet.id);
      return `
        <div class="handle"></div>
        <h2>${escapeHtml(item ? setButtonLabel(item) : "Set value")}</h2>
        <div class="field">
          <label for="setValueInput">Value</label>
          <input id="setValueInput" type="number" step="any" inputmode="decimal" value="${escapeAttr(sheet.value)}" />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save-set-value">Save</button>
        </div>`;
    }
    if (sheet.type === "chart") {
      const item = findItem(sheet.id);
      if (!item) return "";
      const latest = latestValue(item);
      return `
        <div class="handle"></div>
        <h2>${escapeHtml(item.name)}</h2>
        <p class="hint">${escapeHtml(item.valueLabel || "Current")}: ${latest ? formatAmount(latest.value) : "—"}</p>
        ${chartSvg(item)}
        <div class="field">
          <label for="valueInput">New value</label>
          <input id="valueInput" type="number" step="any" inputmode="decimal" value="${escapeAttr(sheet.value)}" />
        </div>
        <div class="field">
          <label for="valueDate">Date</label>
          <input id="valueDate" type="date" min="${YEAR}-01-01" max="${YEAR}-12-31" value="${escapeAttr(sheet.date)}" />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Close</button>
          <button type="button" class="btn accent" data-sheet="save-value">Save value</button>
        </div>`;
    }
    if (sheet.type === "confirm") {
      return `
        <div class="handle"></div>
        <h2>${escapeHtml(sheet.title)}</h2>
        <p class="hint">${escapeHtml(sheet.message)}</p>
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">${escapeHtml(sheet.no)}</button>
          <button type="button" class="btn danger" data-sheet="confirm-yes">${escapeHtml(sheet.yes)}</button>
        </div>`;
    }
    return "";
  }

  function bindSheet() {
    sheetRoot.querySelectorAll("[data-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        captureDraft();
        sheet.draft.kind = btn.getAttribute("data-kind");
        drawSheet();
      });
    });
    const track = sheetRoot.querySelector("#trackInput");
    if (track) {
      track.addEventListener("change", () => {
        captureDraft();
        sheet.draft.trackValue = track.checked;
        drawSheet();
      });
    }
    sheetRoot.querySelectorAll("[data-sheet]").forEach((btn) => {
      btn.addEventListener("click", () => onSheet(btn.getAttribute("data-sheet")));
    });
    sheetRoot.querySelectorAll("[data-day]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = findItem(sheet.id);
        if (!item) return;
        toggleDay(item, btn.getAttribute("data-day"));
        drawSheet();
      });
    });
    const grid = sheetRoot.querySelector("#calGrid");
    if (grid) {
      let startX = 0;
      grid.addEventListener("touchstart", (event) => {
        startX = event.changedTouches[0].clientX;
      }, { passive: true });
      grid.addEventListener("touchend", (event) => {
        const dx = event.changedTouches[0].clientX - startX;
        if (Math.abs(dx) < 40) return;
        if (dx < 0) onSheet("next-month");
        else onSheet("prev-month");
      });
    }
    const nameInput = sheetRoot.querySelector("#nameInput");
    if (nameInput) nameInput.focus();
  }

  function captureDraft() {
    if (!sheet || sheet.type !== "form") return;
    const name = sheetRoot.querySelector("#nameInput");
    const emoji = sheetRoot.querySelector("#emojiInput");
    const note = sheetRoot.querySelector("#noteInput");
    const allow = sheetRoot.querySelector("#allowInput");
    const target = sheetRoot.querySelector("#targetInput");
    const unit = sheetRoot.querySelector("#unitInput");
    const start = sheetRoot.querySelector("#startInput");
    const step = sheetRoot.querySelector("#stepInput");
    const track = sheetRoot.querySelector("#trackInput");
    const label = sheetRoot.querySelector("#labelInput");
    const bucketTarget = sheetRoot.querySelector("#bucketTarget");
    const bucketStart = sheetRoot.querySelector("#bucketStartInput");
    const direction = sheetRoot.querySelector("#directionInput");
    if (name) sheet.draft.name = name.value;
    if (emoji) sheet.draft.emoji = emoji.value;
    if (note) sheet.draft.note = note.value;
    if (allow) sheet.draft.allowedPerMonth = allow.value;
    if (target) sheet.draft.target = target.value;
    if (unit) sheet.draft.unit = unit.value;
    if (start) sheet.draft.start = start.value;
    if (step) sheet.draft.step = step.value;
    if (track) sheet.draft.trackValue = track.checked;
    if (label) sheet.draft.valueLabel = label.value;
    if (bucketTarget) sheet.draft.target = bucketTarget.value;
    if (bucketStart) sheet.draft.start = bucketStart.value;
    if (direction) sheet.draft.direction = direction.value;
  }

  function onSheet(action) {
    if (action === "close") return closeSheet();
    if (action === "export") return exportBackup();
    if (action === "copy") return copyCode();
    if (action === "enter-code") {
      sheet = { type: "enter-code" };
      return drawSheet();
    }
    if (action === "save-code") return applySyncCode();
    if (action === "import") {
      const input = sheetRoot.querySelector("#importFile");
      input.onchange = () => importBackup(input.files && input.files[0]);
      input.click();
      return;
    }
    if (action === "save") return saveForm();
    if (action === "save-slip") return saveSlipDate();
    if (action === "save-amount") return saveAmount();
    if (action === "save-count") return saveCountEdit();
    if (action === "save-value") return saveValue();
    if (action === "save-set-value") return saveSetValue();
    if (action === "prev-month" && sheet && (sheet.type === "calendar" || sheet.type === "detail")) {
      sheet.month = Math.max(0, sheet.month - 1);
      return drawSheet();
    }
    if (action === "next-month" && sheet && (sheet.type === "calendar" || sheet.type === "detail")) {
      sheet.month = Math.min(11, sheet.month + 1);
      return drawSheet();
    }
    if (action === "confirm-yes") {
      const fn = sheet.onYes;
      closeSheet();
      if (fn) fn();
      return;
    }
    const item = sheet.id ? findItem(sheet.id) : null;
    if (!item) return;
    if (action === "edit") return openAdd(item);
    if (action === "up") return moveItem(item, -1);
    if (action === "down") return moveItem(item, 1);
    if (action === "calendar") return openCalendar(item);
    if (action === "chart") return openChart(item);
    if (action === "log") {
      sheet = { type: "log", id: item.id };
      return drawSheet();
    }
    if (action === "edit-count") {
      sheet = { type: "count-edit", id: item.id, value: String(countTotal(item)) };
      return drawSheet();
    }
    if (action === "delete") {
      openConfirm(`Delete “${item.name}”? This cannot be undone.`, () => {
        state.resolutions = state.resolutions.filter((entry) => entry.id !== item.id);
        save();
        render();
      });
    }
  }

  function saveForm() {
    captureDraft();
    const name = String(sheet.draft.name || "").trim();
    if (!name) {
      const input = sheetRoot.querySelector("#nameInput");
      if (input) input.focus();
      return;
    }
    const kind = sheet.draft.kind;
    const emoji = String(sheet.draft.emoji || "").trim().slice(0, 4);
    const note = String(sheet.draft.note || "").trim().slice(0, 180);
    if (sheet.editing) {
      const item = findItem(sheet.draft.id);
      if (item) {
        item.name = name;
        item.emoji = emoji;
        item.note = note;
        if (item.kind === "avoid") {
          const allowed = Number(sheet.draft.allowedPerMonth);
          item.allowedPerMonth = Number.isFinite(allowed) && allowed > 0 ? Math.round(allowed) : null;
        }
        if (item.kind === "count") {
          const target = Number(sheet.draft.target);
          item.target = Number.isFinite(target) && target > 0 ? roundAmount(target) : item.target;
          item.unit = String(sheet.draft.unit || "").trim().slice(0, 16);
          item.start = readStart(sheet.draft.start);
          item.step = readStep({ id: item.id, step: sheet.draft.step });
        }
        if (item.kind === "bucket") applyBucketDraft(item, sheet.draft);
      }
    } else {
      const item = { id: uid(), kind, name, emoji, note };
      if (kind === "avoid") {
        item.slips = [];
        const allowed = Number(sheet.draft.allowedPerMonth);
        item.allowedPerMonth = Number.isFinite(allowed) && allowed > 0 ? Math.round(allowed) : null;
      }
      if (kind === "count") {
        const target = Number(sheet.draft.target);
        item.target = Number.isFinite(target) && target > 0 ? roundAmount(target) : 1;
        item.unit = String(sheet.draft.unit || "").trim().slice(0, 16);
        item.start = readStart(sheet.draft.start);
        item.step = readStep({ id: item.id, step: sheet.draft.step });
        item.log = [];
      }
      if (kind === "bucket") {
        item.completedAt = null;
        item.done = false;
        item.history = [];
        applyBucketDraft(item, sheet.draft);
      }
      state.resolutions.push(item);
    }
    save();
    closeSheet();
    render();
  }

  function readStart(value) {
    if (value === "" || value == null) return 0;
    const start = Number(value);
    return Number.isFinite(start) ? roundAmount(start) : 0;
  }

  function readStep(item) {
    const missing = !item || item.step === "" || item.step == null;
    if (missing) return item && item.id === "count-duolingo-spanish" ? 0.1 : 1;
    const step = roundAmount(Number(item.step));
    if (!Number.isFinite(step) || step <= 0) return item.id === "count-duolingo-spanish" ? 0.1 : 1;
    return step;
  }

  function countStep(item) {
    return readStep(item);
  }

  function applyBucketDraft(item, draft) {
    if (!draft.trackValue) {
      item.target = null;
      item.direction = null;
      item.valueLabel = "";
      item.start = null;
      return;
    }
    item.valueLabel = String(draft.valueLabel || "").trim().slice(0, 24);
    const target = Number(draft.target);
    item.target = draft.target === "" || draft.target == null || !Number.isFinite(target) ? null : target;
    item.direction = draft.direction === "lower" ? "lower" : "higher";
    item.start = readBucketStart({ id: item.id, start: draft.start });
    if (!Array.isArray(item.history)) item.history = [];
  }

  function saveSlipDate() {
    const item = findItem(sheet.id);
    const value = sheetRoot.querySelector("#slipDate").value;
    if (!item || !isYearDate(value)) return;
    const slips = new Set(item.slips || []);
    slips.add(value);
    item.slips = [...slips].sort();
    save();
    closeSheet();
    render();
  }

  function saveAmount() {
    const item = findItem(sheet.id);
    if (!item) return;
    const amount = roundAmount(Number(sheetRoot.querySelector("#amountInput").value));
    const date = sheetRoot.querySelector("#amountDate").value;
    if (!Number.isFinite(amount) || amount === 0 || !isYearDate(date)) return;
    if (countTotal(item) + amount < 0) return;
    item.log.push({ date, n: amount });
    save();
    closeSheet();
    render();
  }

  function saveCountEdit() {
    const item = findItem(sheet.id);
    if (!item) return;
    const next = Math.max(0, roundAmount(Number(sheetRoot.querySelector("#countInput").value) || 0));
    const delta = roundAmount(next - countTotal(item));
    if (delta !== 0) item.log.push({ date: ymd(clampDateToYear(todayDate())), n: delta });
    save();
    closeSheet();
    render();
  }

  function saveValue() {
    const item = findItem(sheet.id);
    if (!item) return;
    const value = Number(sheetRoot.querySelector("#valueInput").value);
    const date = sheetRoot.querySelector("#valueDate").value;
    if (!Number.isFinite(value) || !isYearDate(date)) return;
    setCurrentValue(item, value, date);
    sheet.value = "";
    drawSheet();
  }

  function saveSetValue() {
    const item = findItem(sheet.id);
    if (!item) return;
    const value = Number(sheetRoot.querySelector("#setValueInput").value);
    if (!Number.isFinite(value)) return;
    setCurrentValue(item, value, ymd(clampDateToYear(todayDate())));
    closeSheet();
  }

  function moveItem(item, dir) {
    const group = itemsOf(item.kind);
    const index = group.findIndex((entry) => entry.id === item.id);
    const swapWith = group[index + dir];
    if (!swapWith) return;
    const a = state.resolutions.findIndex((entry) => entry.id === item.id);
    const b = state.resolutions.findIndex((entry) => entry.id === swapWith.id);
    const tmp = state.resolutions[a];
    state.resolutions[a] = state.resolutions[b];
    state.resolutions[b] = tmp;
    save();
    render();
    drawSheet();
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "resolutions-2027-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const next = normalize(JSON.parse(String(reader.result)));
        openConfirm("Replace everything on this device with the backup?", () => {
          state = next;
          state.updatedAt = Date.now();
          save({ keepStamp: true });
          render();
        }, { title: "Import backup?", yes: "Replace", no: "Cancel" });
      } catch (e) {
        openConfirm("That file could not be read as a backup.", () => {}, {
          title: "Import failed",
          yes: "OK",
          no: "Close",
        });
      }
    };
    reader.readAsText(file);
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(boardId);
    } catch (e) {
      const area = document.createElement("textarea");
      area.value = boardId;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
  }

  async function applySyncCode() {
    const input = sheetRoot.querySelector("#codeInput");
    const code = String(input && input.value || "").trim();
    if (code.length < 24) {
      if (input) input.focus();
      return;
    }
    boardId = code;
    localStorage.setItem(BOARD_KEY, boardId);
    closeSheet();
    await connectBoard();
  }

  function queuePush() {
    if (applyingRemote) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushBoard(); }, 250);
  }

  async function startCloud() {
    try {
      cloud = await import("./cloud.js");
      await connectBoard();
    } catch (e) {
      cloud = null;
    }
  }

  async function connectBoard() {
    if (!cloud) return;
    try {
      const remote = await cloud.pullBoard(boardId);
      if (!remote) {
        if (state.resolutions.length || state.updatedAt) await cloud.pushBoard(boardId, cloudPayload());
      } else if ((Number(remote.updatedAt) || 0) > (state.updatedAt || 0)) {
        applyRemote(remote);
      } else if ((state.updatedAt || 0) > (Number(remote.updatedAt) || 0)) {
        await cloud.pushBoard(boardId, cloudPayload());
      }
      await cloud.listenBoard(boardId, applyRemote);
    } catch (e) {}
  }

  function cloudPayload() {
    return {
      version: 2,
      updatedAt: state.updatedAt || Date.now(),
      resolutions: state.resolutions,
    };
  }

  function applyRemote(remote) {
    const next = normalize(remote);
    if ((next.updatedAt || 0) <= (state.updatedAt || 0)) return;
    applyingRemote = true;
    state = next;
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    applyingRemote = false;
    render();
    if (sheet && sheet.id && !findItem(sheet.id) && sheet.type !== "settings") closeSheet();
    else if (sheet) drawSheet();
  }

  async function pushBoard() {
    if (!cloud || applyingRemote) return;
    try {
      await cloud.pushBoard(boardId, cloudPayload());
    } catch (e) {}
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/'/g, "&#39;");
  }
})();
