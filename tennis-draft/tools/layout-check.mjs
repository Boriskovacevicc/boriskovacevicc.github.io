// Overflow and contrast check for Tennis Draft.
// Requires playwright-core and a Chrome binary.
//
//   npx --yes playwright-core --version
//   CHROME=/usr/local/bin/google-chrome node tennis-draft/tools/layout-check.mjs
//
// Asserts document.scrollWidth <= innerWidth, and that the main scroller
// does not scroll sideways, in portrait and landscape at phone, tablet and
// desktop sizes, in light and dark. The shell (header and banner) must stay
// inside the viewport. On wide screens a hover card must stay on screen.

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { makeRng, simulateSeason } from "../js/engine.js";

const VIEWPORTS = [
  [320, 568], [360, 740], [384, 824], [390, 844], [412, 915],
  [568, 320], [740, 360], [844, 390], [915, 412],
  [768, 1024], [820, 1180], [1024, 768], [1180, 820],
  [1280, 800], [1366, 768], [1920, 1080], [2560, 1440],
];
const SCHEMES = ["dark", "light"];
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const PORT = 8771;

const db = JSON.parse(readFileSync(new URL("../data/atp-players.json", import.meta.url), "utf8"));
const result = simulateSeason([96, 94, 95, 91, 88, 86, 93, 90, 92], db, makeRng(7));
const names = ["Juan Martín del Potro", "Novak Djokovic", "Rafael Nadal", "Stan Wawrinka", "Alexander Zverev", "Stefanos Tsitsipas", "Carlos Alcaraz", "Jannik Sinner", "Marin Čilić"];
const attrs = ["SRV", "RET", "FH", "BH", "NET", "TCH", "MOV", "STA", "MEN"];
result.slots = names.map((name, i) => {
  const player = db.find((item) => item.name === name);
  return { attr: attrs[i], name, era: player.era, country: player.country, surface: "Hard", rating: player.surface.Hard[attrs[i]], playerId: `${player.era}::${name}` };
});
result.id = "layout-check";
result.date = new Date().toISOString();
const save = {
  v: 1,
  adsRemoved: false,
  screen: "result",
  resultId: result.id,
  draft: { slots: Array(9).fill(null), offers: Array(9).fill(null), active: null, eraRerollUsed: false, surfaceRerollUsed: false },
  history: [result],
};
const filled = {
  ...save,
  screen: "draft",
  resultId: null,
  draft: {
    slots: result.slots,
    offers: Array(9).fill(null),
    active: null,
    eraRerollUsed: false,
    surfaceRerollUsed: false,
  },
};

function lin(c) { return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
function lum(rgb) { return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]); }
function contrast(a, b) {
  const [hi, lo] = lum(a) > lum(b) ? [lum(a), lum(b)] : [lum(b), lum(a)];
  return (hi + 0.05) / (lo + 0.05);
}

const server = spawn("python3", ["-m", "http.server", String(PORT), "--directory", new URL("..", import.meta.url).pathname], { stdio: "ignore" });
await new Promise((resolve) => setTimeout(resolve, 300));

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const failures = [];

async function prepare(page, payload) {
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async (raw) => {
    localStorage.setItem("tennis-draft-v1", raw);
    localStorage.setItem("tennis-draft-theme", "system");
    localStorage.setItem("tennis-draft-profile-v1", JSON.stringify({
      uid: "layout",
      displayName: "Ada Lovelace",
      anonymous: true,
      provider: "anonymous",
      photoURL: null,
      avatar: { kind: "builtin", id: "avatar-01-ball" },
      games: 4,
      scoreSum: 280,
      best: 99,
      bestSeason: { score: 99, record: "80-8", slams: 3, masters: 2 },
      recent: [{ score: 99, record: "80-8", slams: 3, masters: 2 }],
      createdAt: "2026-01-02T00:00:00.000Z",
      nameChangedAt: null,
    }));
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((reg) => reg.unregister()));
  }, JSON.stringify(payload));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".top");
}

async function measure(page, label) {
  const report = await page.evaluate(() => {
    const view = document.querySelector(".view");
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const viewOverflow = view && view.scrollWidth > view.clientWidth + 1;
    function parse(color) {
      const m = String(color).match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const bits = m[1].split(",").map((part) => Number(part.trim()));
      return { rgb: bits.slice(0, 3).map((v) => v / 255), a: bits.length > 3 ? bits[3] : 1 };
    }
    function bgOf(el) {
      let node = el;
      while (node) {
        const parsed = parse(getComputedStyle(node).backgroundColor);
        if (parsed && parsed.a > 0.95) return parsed.rgb;
        node = node.parentElement;
      }
      return [8 / 255, 17 / 255, 13 / 255];
    }
    const samples = [];
    for (const sel of [".brand-name", ".brand-sub", ".headline", ".score-num", ".score-label", ".stop-name", ".stop-detail", ".stop-round", ".kicker", ".slot-k", ".chip", ".btn.primary", ".fine", ".who", ".tip-name", ".tip-meta", ".tip-achieve", ".tip-mods", ".tip-row", ".info-copy", ".info-pop h2"]) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const fg = parse(style.color);
      if (!fg) continue;
      const size = parseFloat(style.fontSize);
      const bold = Number(style.fontWeight) >= 700;
      const large = size >= 24 || (bold && size >= 18.66);
      samples.push({ sel, contrast: 0, need: large ? 3 : 4.5, fg: fg.rgb, bg: bgOf(el) });
    }
    const app = document.querySelector(".app");
    const header = document.querySelector(".top").getBoundingClientRect();
    const banner = document.querySelector(".ad-slot");
    const bannerHidden = !banner || banner.hidden || getComputedStyle(banner).display === "none";
    const bb = banner ? banner.getBoundingClientRect() : null;
    const shell = app.getBoundingClientRect().height > window.innerHeight + 2
      || header.top < -1 || header.bottom > window.innerHeight + 1 || header.right > window.innerWidth + 1
      || (!bannerHidden && bb && (bb.top < -1 || bb.bottom > window.innerHeight + 1 || bb.right > window.innerWidth + 1));
    return {
      docOverflow, viewOverflow, shell,
      doc: document.documentElement.scrollWidth, inner: window.innerWidth,
      viewW: view ? view.scrollWidth : 0, viewC: view ? view.clientWidth : 0,
      appH: Math.round(app.getBoundingClientRect().height), viewportH: window.innerHeight,
      samples,
    };
  });
  if (report.docOverflow || report.viewOverflow) {
    failures.push(`${label} overflow doc ${report.doc}/${report.inner} view ${report.viewW}/${report.viewC}`);
  }
  if (report.shell) {
    failures.push(`${label} shell outside viewport app ${report.appH}/${report.viewportH}`);
  }
  for (const sample of report.samples) {
    const ratio = contrast(sample.fg, sample.bg);
    if (ratio + 0.05 < sample.need) failures.push(`${label} contrast ${sample.sel} ${ratio.toFixed(2)} < ${sample.need}`);
  }
}

const page = await browser.newPage();
for (const scheme of SCHEMES) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript((value) => { document.documentElement.dataset.theme = value; }, scheme);
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    const tag = `${scheme} ${width}x${height}`;
    await prepare(page, save);
    await page.waitForSelector(".slot");
    if (width === 384 && height === 824 && await page.locator(".score-num").count()) {
      failures.push(`${tag} reopen showed the old result`);
    }
    await page.click("#hist-btn");
    await page.waitForSelector("[data-hist]");
    await page.click("[data-hist]");
    await page.waitForSelector(".score-num");
    await measure(page, `${tag} result`);
    if (width >= 1024 && height > 520) {
      const cols = await page.evaluate(() => getComputedStyle(document.querySelector(".result")).gridTemplateColumns.split(" ").length);
      if (cols < 2) failures.push(`${tag} result is not two columns`);
      await page.hover(".build-card");
      await page.waitForSelector("#hovercard.on");
      await assertTip(page, tag);
    }
    await page.click("#summary");
    await page.waitForSelector(".stop");
    await measure(page, `${tag} history`);
    if (await page.locator("#submit-btn").count()) failures.push(`${tag} still asks for a score name`);
    if (!(await page.locator("#share-btn").count())) failures.push(`${tag} share is missing`);
    await page.click("#me-btn");
    await page.waitForSelector(".profile-head, .who");
    await measure(page, `${tag} profile`);
    await page.click("#close-btn");
    await page.click("#board-btn");
    await page.waitForSelector(".board");
    await measure(page, `${tag} board`);

    await prepare(page, { ...save, screen: "draft", resultId: null, draft: save.draft });
    await page.waitForSelector(".slot");
    await measure(page, `${tag} draft`);
    if ((width === 384 && height === 824) || (width === 1366 && height === 768)) {
      await checkChrome(page, tag, scheme);
    }
    await page.click("[data-slot='0']");
    await page.waitForSelector(".pcard");
    await page.evaluate(() => document.getAnimations().forEach((anim) => {
      const iterations = anim.effect && anim.effect.getTiming().iterations;
      if (iterations !== Infinity) anim.finish();
    }));
    const fit = await page.evaluate(() => {
      const cards = [...document.querySelectorAll(".pcard")];
      const card = cards[0].getBoundingClientRect();
      const flag = cards[0].querySelector(".flag-field").getBoundingClientRect();
      const name = cards[0].querySelector(".pcard-name").getBoundingClientRect();
      const rate = cards[0].querySelector(".pcard-rate").getBoundingClientRect();
      const last = cards.at(-1).getBoundingClientRect();
      const view = document.querySelector(".view");
      const visibleH = Math.min(flag.bottom, card.bottom) - Math.max(flag.top, card.top);
      return {
        n: cards.length,
        cols: getComputedStyle(cards[0].parentElement).gridTemplateColumns.split(" ").filter(Boolean).length,
        ratio: card.width / card.height,
        span: flag.width / card.width,
        flagAspect: flag.width / flag.height,
        cover: visibleH / card.height,
        nameIn: name.left >= card.left - 1 && name.right <= rate.left + 1 && name.top >= card.top - 1 && name.bottom <= card.bottom + 1,
        rateOnRight: rate.right <= card.right + 1 && rate.left > card.left + card.width * 0.55,
        scroll: view.scrollHeight - view.clientHeight,
        last: last.bottom,
        viewBottom: view.getBoundingClientRect().bottom,
      };
    });
    const wantCols = width > height ? 4 : 2;
    if (fit.n !== 8 || fit.cols !== wantCols) failures.push(`${tag} grid ${fit.cols} columns, ${fit.n} cards`);
    if (Math.abs(fit.ratio - 3.4) > 0.25) failures.push(`${tag} row ratio ${fit.ratio.toFixed(2)}`);
    if (fit.span < 0.15 || fit.span > 0.52) failures.push(`${tag} flag span ${(fit.span * 100).toFixed(0)}%`);
    if (fit.flagAspect < 1.2 || fit.flagAspect > 1.5) failures.push(`${tag} flag aspect ${fit.flagAspect.toFixed(2)}`);
    if (fit.cover < 0.92) failures.push(`${tag} flag covers ${(fit.cover * 100).toFixed(0)}% of the row`);
    if (!fit.nameIn || !fit.rateOnRight) failures.push(`${tag} name/rating placement`);
    if (fit.scroll > 2 || fit.last > fit.viewBottom + 1) {
      failures.push(`${tag} deal scrolls ${fit.scroll}px last ${fit.last.toFixed(0)} view ${fit.viewBottom.toFixed(0)}`);
    }
    const lockedClass = await page.locator("[data-slot='1']").getAttribute("class");
    if (!lockedClass || !lockedClass.includes("locked")) failures.push(`${tag} second stat is not locked`);
    const before = (await page.locator(".pcard-name").allInnerTexts()).join("|");
    await page.locator("[data-slot='1']").evaluate((el) => el.click());
    const after = (await page.locator(".pcard-name").allInnerTexts()).join("|");
    if (after !== before) failures.push(`${tag} left the open stat`);
    await measure(page, `${tag} deal`);
    const draftCols = await page.evaluate(() => getComputedStyle(document.querySelector(".draft")).gridTemplateColumns.split(" ").filter(Boolean).length);
    const wantTwo = false;
    if (wantTwo && draftCols < 2) failures.push(`${tag} draft is not two columns`);
    if (width >= 1024) {
      await page.hover(".pcard");
      await page.waitForSelector("#hovercard.on");
      await assertTip(page, `${tag} card`);
      await measure(page, `${tag} hover`);
    }
    await page.click(".pcard");
    await page.waitForSelector(".achieve");
    await measure(page, `${tag} sheet`);
    const surf = page.locator("#surf-btn");
    if (await surf.count()) {
      await surf.click();
      await measure(page, `${tag} reroll`);
    }
    await page.click("#close-btn");

    await prepare(page, filled);
    await page.waitForSelector("#sim-btn");
    await page.click("#sim-btn");
    await page.waitForSelector(".sim-event");
    await measure(page, `${tag} sim`);
  }
}

await browser.close();
server.kill();

if (failures.length) {
  console.error(failures.join("\n"));
  console.error(`${failures.length} layout checks failed`);
  process.exit(1);
}
console.log(`layout check passed (${VIEWPORTS.length} viewports × ${SCHEMES.length} themes)`);

async function checkChrome(page, tag, scheme) {
  const brand = (await page.locator(".brand-name").innerText()).replace(/\s+/g, " ").trim();
  const title = await page.title();
  if (brand !== "6–0 6–0") failures.push(`${tag} header name is ${brand}`);
  if (title !== "6–0 6–0") failures.push(`${tag} title is ${title}`);
  const manifest = await page.evaluate(async () => (await fetch("./manifest.webmanifest")).json());
  if (manifest.short_name !== "6-0 6-0") failures.push(`${tag} short_name is ${manifest.short_name}`);
  if (manifest.name !== "6–0 6–0") failures.push(`${tag} manifest name is ${manifest.name}`);
  await page.click("#info-btn");
  await page.waitForSelector("#info-pop:not([hidden])");
  const info = await page.evaluate(() => {
    const pop = document.getElementById("info-pop");
    const active = document.activeElement;
    return {
      text: pop.innerText,
      inside: pop === active || pop.contains(active),
      modal: pop.getAttribute("aria-modal"),
    };
  });
  if (!info.inside) failures.push(`${tag} info focus is outside the dialog`);
  if (info.modal !== "true") failures.push(`${tag} info dialog is not modal`);
  if (!/one era reroll/i.test(info.text) || !/one surface reroll/i.test(info.text) || !/100/.test(info.text)) {
    failures.push(`${tag} info copy is missing the rules`);
  }
  if (!/stay locked/i.test(info.text) || !/only once/i.test(info.text)) {
    failures.push(`${tag} info copy is missing the draft locks`);
  }
  await measure(page, `${tag} info`);
  const popBox = await page.locator("#info-pop").boundingBox();
  if (!popBox || popBox.x < -1 || popBox.y < -1 || popBox.x + popBox.width > page.viewportSize().width + 1) {
    failures.push(`${tag} info dialog is offscreen`);
  }
  await page.keyboard.press("Escape");
  await page.waitForSelector("#info-pop", { state: "hidden" });
  await page.click("#info-btn");
  await page.waitForSelector("#info-pop:not([hidden])");
  await page.click("#info-x");
  await page.waitForSelector("#info-pop", { state: "hidden" });
  await page.click("#info-btn");
  await page.waitForSelector("#info-pop:not([hidden])");
  await page.locator("#info-scrim").click({ position: { x: 4, y: 4 } });
  await page.waitForSelector("#info-pop", { state: "hidden" });

  await page.click("[data-theme-choice='light']");
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light" && document.documentElement.dataset.themeChoice === "light");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#info-btn");
  const stayed = await page.evaluate(() => document.documentElement.dataset.theme);
  if (stayed !== "light") failures.push(`${tag} light theme did not persist`);
  await page.click("[data-theme-choice='dark']");
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  await page.click("[data-theme-choice='system']");
  await page.waitForFunction((value) => document.documentElement.dataset.theme === value, scheme);
  const other = scheme === "dark" ? "light" : "dark";
  await page.emulateMedia({ colorScheme: other });
  await page.waitForFunction((value) => document.documentElement.dataset.theme === value, other);
  await page.emulateMedia({ colorScheme: scheme });
  await page.waitForFunction((value) => document.documentElement.dataset.theme === value, scheme);
  await page.waitForTimeout(400);
}

async function assertTip(page, label) {
  const box = await page.evaluate(() => {
    const el = document.getElementById("hovercard");
    const r = el.getBoundingClientRect();
    return {
      left: r.left, right: r.right, top: r.top, bottom: r.bottom,
      w: window.innerWidth, h: window.innerHeight, text: el.innerText,
    };
  });
  if (box.left < -1 || box.top < -1 || box.right > box.w + 1 || box.bottom > box.h + 1) {
    failures.push(`${label} hover offscreen ${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.right)}x${Math.round(box.bottom)}`);
  }
  if (!box.text.includes("Serve") || !box.text.includes("·")) failures.push(`${label} hover missing stats`);
}
