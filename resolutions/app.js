(() => {
  const YEAR = 2027;
  const STORE_KEY = "resolutions-2027-v1";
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

  persistStorage();
  registerWorker();
  render();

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
    return { version: 1, resolutions: [] };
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

  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }

  function normalize(data) {
    const list = Array.isArray(data && data.resolutions) ? data.resolutions : [];
    return {
      version: 1,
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
    };
    if (kind === "avoid") {
      const slips = Array.isArray(item.slips) ? item.slips : [];
      base.slips = [...new Set(slips.map(String).filter(isYearDate))].sort();
    } else if (kind === "count") {
      const target = Math.max(1, Math.round(Number(item.target) || 1));
      const log = Array.isArray(item.log) ? item.log : [];
      base.target = target;
      base.log = log
        .map((entry) => ({
          date: String(entry && entry.date || ""),
          n: Math.round(Number(entry && entry.n) || 0),
        }))
        .filter((entry) => isYearDate(entry.date) && entry.n !== 0);
    } else {
      const done = item.completedAt ? String(item.completedAt).slice(0, 10) : "";
      base.completedAt = isYearDate(done) ? done : null;
    }
    return base;
  }

  function isYearDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  function countTotal(item) {
    return Math.max(0, (item.log || []).reduce((sum, entry) => sum + entry.n, 0));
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

  function paceInfo(item, today = todayDate()) {
    const total = countTotal(item);
    if (total >= item.target) return { label: "Done", state: "done", total };
    const point = today < new Date(YEAR, 0, 1)
      ? new Date(YEAR, 0, 1)
      : (today > new Date(YEAR, 11, 31) ? new Date(YEAR, 11, 31) : today);
    const expected = item.target * dayOfYear(point) / daysInYear(YEAR);
    const delta = Math.round(total - expected);
    if (delta === 0) return { label: "On pace", state: "ok", total };
    if (delta > 0) return { label: `${delta} ahead`, state: "ahead", total };
    return { label: `${-delta} behind`, state: "behind", total };
  }

  function formatDay(value) {
    const date = parseYmd(value);
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function itemsOf(kind) {
    const items = state.resolutions.filter((item) => item.kind === kind);
    if (kind !== "bucket") return items;
    return [
      ...items.filter((item) => !item.completedAt),
      ...items.filter((item) => item.completedAt),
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

  function cardHtml(item) {
    const emoji = item.emoji ? `<span class="emoji">${escapeHtml(item.emoji)}</span>` : "";
    const more = `<button type="button" class="more-btn" data-action="menu" data-id="${item.id}" aria-label="Edit ${escapeHtml(item.name)}">⋯</button>`;
    if (item.kind === "avoid") {
      const stats = avoidStats(item);
      const slipLabel = stats.todaySlip ? "Undo today's slip" : "Log slip";
      const slipClass = stats.todaySlip ? "btn grow" : "btn accent grow";
      return `
        <article class="card" data-id="${item.id}">
          <div class="card-head">
            ${emoji}
            <h3 class="card-title">${escapeHtml(item.name)}</h3>
            ${more}
          </div>
          <div class="stat-row">
            <div class="big-stat">${stats.current} <small>day${stats.current === 1 ? "" : "s"} clean</small></div>
          </div>
          <p class="meta">Longest ${stats.longest} · ${stats.slips} slip${stats.slips === 1 ? "" : "s"}</p>
          <div class="actions">
            <button type="button" class="${slipClass}" data-action="slip" data-id="${item.id}">${slipLabel}</button>
            <button type="button" class="btn" data-action="slip-date" data-id="${item.id}">Date</button>
          </div>
        </article>`;
    }
    if (item.kind === "count") {
      const pace = paceInfo(item);
      const pct = Math.max(0, Math.min(100, (pace.total / item.target) * 100));
      return `
        <article class="card" data-id="${item.id}">
          <div class="card-head">
            ${emoji}
            <h3 class="card-title">${escapeHtml(item.name)}</h3>
            ${more}
          </div>
          <div class="stat-row">
            <div class="big-stat">${pace.total} <small>/ ${item.target}</small></div>
            <div class="pace ${pace.state}">${pace.label}</div>
          </div>
          <div class="bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
          <div class="actions">
            <button type="button" class="btn square" data-action="dec" data-id="${item.id}" aria-label="Minus one">−</button>
            <button type="button" class="btn accent grow" data-action="inc" data-id="${item.id}">+1</button>
            <button type="button" class="btn" data-action="edit-count" data-id="${item.id}">Edit</button>
          </div>
        </article>`;
    }
    const done = Boolean(item.completedAt);
    return `
      <article class="card${done ? " done" : ""}" data-id="${item.id}">
        <div class="card-head">
          <button type="button" class="bucket-row" data-action="toggle-bucket" data-id="${item.id}">
            <span class="check">${done ? "✓" : ""}</span>
            ${emoji}
            <span class="card-title">${escapeHtml(item.name)}</span>
          </button>
          ${more}
        </div>
        ${done ? `<p class="meta">Done ${formatDay(item.completedAt)}</p>` : ""}
      </article>`;
  }

  function onAction(event) {
    const el = event.currentTarget;
    const id = el.getAttribute("data-id");
    const action = el.getAttribute("data-action");
    const item = findItem(id);
    if (!item) return;
    if (action === "menu") openItemMenu(item);
    if (action === "slip") toggleTodaySlip(item);
    if (action === "slip-date") openSlipDate(item);
    if (action === "inc") bumpCount(item, 1);
    if (action === "dec") bumpCount(item, -1);
    if (action === "edit-count") openCountEdit(item);
    if (action === "toggle-bucket") toggleBucket(item);
  }

  function toggleTodaySlip(item) {
    const today = ymd(clampDateToYear(todayDate()));
    const slips = new Set(item.slips);
    if (slips.has(today)) slips.delete(today);
    else slips.add(today);
    item.slips = [...slips].sort();
    save();
    render();
  }

  function bumpCount(item, delta) {
    const next = countTotal(item) + delta;
    if (next < 0) return;
    item.log.push({ date: ymd(clampDateToYear(todayDate())), n: delta });
    save();
    render();
  }

  function toggleBucket(item) {
    item.completedAt = item.completedAt ? null : ymd(clampDateToYear(todayDate()));
    save();
    render();
  }

  function openAdd(existing) {
    const draft = existing
      ? { ...existing }
      : { kind: "avoid", name: "", emoji: "", target: 12 };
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

  function openCountEdit(item) {
    sheet = { type: "count-edit", id: item.id, value: String(countTotal(item)), showLog: false };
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

  function sheetBody() {
    if (sheet.type === "settings") {
      return `
        <div class="handle"></div>
        <h2>Settings</h2>
        <p class="hint">Everything stays on this device.</p>
        <div class="menu-list">
          <button type="button" class="btn" data-sheet="export">Export backup</button>
          <button type="button" class="btn" data-sheet="import">Import backup</button>
          <button type="button" class="btn ghost" data-sheet="close">Close</button>
        </div>
        <input type="file" id="importFile" accept="application/json,.json" hidden />`;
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
          ${item.kind === "avoid" ? `<button type="button" class="btn" data-sheet="slips">Slip history</button>` : ""}
          ${item.kind === "count" ? `<button type="button" class="btn" data-sheet="log">Dated log</button>` : ""}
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
        ${d.kind === "count" ? `
          <div class="field">
            <label for="targetInput">Target for 2027</label>
            <input id="targetInput" type="number" min="1" inputmode="numeric" value="${escapeAttr(String(d.target || 12))}" />
          </div>` : ""}
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save">Save</button>
        </div>`;
    }
    if (sheet.type === "slip-date") {
      const item = findItem(sheet.id);
      return `
        <div class="handle"></div>
        <h2>Log a slip</h2>
        <p class="hint">${escapeHtml(item ? item.name : "")}</p>
        <div class="field">
          <label for="slipDate">Date</label>
          <input id="slipDate" type="date" min="${YEAR}-01-01" max="${YEAR}-12-31" value="${escapeAttr(sheet.date)}" />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save-slip">Save slip</button>
        </div>`;
    }
    if (sheet.type === "slips") {
      const item = findItem(sheet.id);
      const slips = (item && item.slips) || [];
      return `
        <div class="handle"></div>
        <h2>Slip history</h2>
        ${slips.length ? `<ul class="log">${slips.slice().reverse().map((day) => `
          <li><span>${formatDay(day)}</span><button type="button" data-undo-slip="${day}">Undo</button></li>
        `).join("")}</ul>` : `<p class="hint">No slips yet.</p>`}
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Close</button>
        </div>`;
    }
    if (sheet.type === "count-edit") {
      const item = findItem(sheet.id);
      const log = (item && item.log) || [];
      return `
        <div class="handle"></div>
        <h2>Edit count</h2>
        <div class="field">
          <label for="countInput">Current count</label>
          <input id="countInput" type="number" min="0" inputmode="numeric" value="${escapeAttr(sheet.value)}" />
        </div>
        ${sheet.showLog ? (log.length ? `<ul class="log">${log.slice().reverse().map((entry, i) => `
          <li><span>${formatDay(entry.date)} · ${entry.n > 0 ? "+" : ""}${entry.n}</span></li>
        `).join("")}</ul>` : `<p class="hint">No entries yet.</p>`) : ""}
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Cancel</button>
          <button type="button" class="btn accent" data-sheet="save-count">Save</button>
        </div>`;
    }
    if (sheet.type === "log") {
      const item = findItem(sheet.id);
      const log = (item && item.log) || [];
      return `
        <div class="handle"></div>
        <h2>Dated log</h2>
        ${log.length ? `<ul class="log">${log.slice().reverse().map((entry) => `
          <li><span>${formatDay(entry.date)}</span><span>${entry.n > 0 ? "+" : ""}${entry.n}</span></li>
        `).join("")}</ul>` : `<p class="hint">No entries yet.</p>`}
        <div class="sheet-actions">
          <button type="button" class="btn" data-sheet="close">Close</button>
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
        sheet.draft.kind = btn.getAttribute("data-kind");
        const name = sheetRoot.querySelector("#nameInput");
        const emoji = sheetRoot.querySelector("#emojiInput");
        if (name) sheet.draft.name = name.value;
        if (emoji) sheet.draft.emoji = emoji.value;
        drawSheet();
      });
    });
    sheetRoot.querySelectorAll("[data-sheet]").forEach((btn) => {
      btn.addEventListener("click", () => onSheet(btn.getAttribute("data-sheet")));
    });
    sheetRoot.querySelectorAll("[data-undo-slip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = findItem(sheet.id);
        if (!item) return;
        item.slips = item.slips.filter((day) => day !== btn.getAttribute("data-undo-slip"));
        save();
        render();
        drawSheet();
      });
    });
    const nameInput = sheetRoot.querySelector("#nameInput");
    if (nameInput) nameInput.focus();
  }

  function onSheet(action) {
    if (action === "close") return closeSheet();
    if (action === "export") return exportBackup();
    if (action === "import") {
      const input = sheetRoot.querySelector("#importFile");
      input.onchange = () => importBackup(input.files && input.files[0]);
      input.click();
      return;
    }
    if (action === "save") return saveForm();
    if (action === "save-slip") return saveSlipDate();
    if (action === "save-count") return saveCountEdit();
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
    if (action === "slips") {
      sheet = { type: "slips", id: item.id };
      return drawSheet();
    }
    if (action === "log") {
      sheet = { type: "log", id: item.id };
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
    const name = (sheetRoot.querySelector("#nameInput").value || "").trim();
    const emoji = (sheetRoot.querySelector("#emojiInput").value || "").trim();
    if (!name) {
      sheetRoot.querySelector("#nameInput").focus();
      return;
    }
    const kind = sheet.draft.kind;
    let target = sheet.draft.target;
    if (kind === "count") {
      target = Math.max(1, Math.round(Number(sheetRoot.querySelector("#targetInput").value) || 1));
    }
    if (sheet.editing) {
      const item = findItem(sheet.draft.id);
      if (item) {
        item.name = name;
        item.emoji = emoji.slice(0, 4);
        if (item.kind === "count") item.target = target;
      }
    } else {
      const item = { id: uid(), kind, name, emoji: emoji.slice(0, 4) };
      if (kind === "avoid") item.slips = [];
      if (kind === "count") {
        item.target = target;
        item.log = [];
      }
      if (kind === "bucket") item.completedAt = null;
      state.resolutions.push(item);
    }
    save();
    closeSheet();
    render();
  }

  function saveSlipDate() {
    const item = findItem(sheet.id);
    const value = sheetRoot.querySelector("#slipDate").value;
    if (!item || !isYearDate(value) || !value.startsWith(String(YEAR))) return;
    const slips = new Set(item.slips);
    slips.add(value);
    item.slips = [...slips].sort();
    save();
    closeSheet();
    render();
  }

  function saveCountEdit() {
    const item = findItem(sheet.id);
    if (!item) return;
    const next = Math.max(0, Math.round(Number(sheetRoot.querySelector("#countInput").value) || 0));
    const current = countTotal(item);
    const delta = next - current;
    if (delta !== 0) item.log.push({ date: ymd(clampDateToYear(todayDate())), n: delta });
    save();
    closeSheet();
    render();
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
          save();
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
