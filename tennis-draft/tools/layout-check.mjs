// Overflow and contrast check for Tennis Draft.
// Requires playwright-core and a Chrome binary.
//
//   npx --yes playwright-core --version
//   CHROME=/usr/local/bin/google-chrome node tennis-draft/tools/layout-check.mjs
//
// Asserts document.scrollWidth <= innerWidth, and that the main scroller
// does not scroll sideways, at phone and desktop widths in light and dark.

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { makeRng, simulateSeason } from "../js/engine.js";

const WIDTHS = [320, 360, 384, 390, 412, 768, 1024, 1280];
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
    for (const sel of [".brand-name", ".brand-sub", ".headline", ".score-num", ".score-label", ".stop-name", ".stop-detail", ".stop-round", ".kicker", ".slot-k", ".chip", ".btn.primary", ".fine", ".who"]) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const style = getComputedStyle(el);
      const fg = parse(style.color);
      if (!fg) continue;
      const size = parseFloat(style.fontSize);
      const bold = Number(style.fontWeight) >= 700;
      const large = size >= 24 || (bold && size >= 18.66);
      samples.push({ sel, contrast: 0, need: large ? 3 : 4.5, fg: fg.rgb, bg: bgOf(el) });
    }
    return { docOverflow, viewOverflow, doc: document.documentElement.scrollWidth, inner: window.innerWidth, viewW: view ? view.scrollWidth : 0, viewC: view ? view.clientWidth : 0, samples };
  });
  if (report.docOverflow || report.viewOverflow) {
    failures.push(`${label} overflow doc ${report.doc}/${report.inner} view ${report.viewW}/${report.viewC}`);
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
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width >= 768 ? 900 : 820 });
    const tag = `${scheme} ${width}`;
    await prepare(page, save);
    await page.waitForSelector(".score-num");
    await measure(page, `${tag} result`);
    await page.click("#summary");
    await page.waitForSelector(".stop");
    await measure(page, `${tag} history`);
    await page.click("#submit-btn");
    await page.waitForSelector("#name-input");
    await measure(page, `${tag} submit`);
    await page.click("#close-btn");
    await page.click("#board-btn");
    await page.waitForSelector(".board");
    await measure(page, `${tag} board`);

    await prepare(page, { ...save, screen: "draft", resultId: null, draft: save.draft });
    await page.waitForSelector(".slot");
    await measure(page, `${tag} draft`);
    await page.click("[data-slot='0']");
    await page.waitForSelector(".pcard");
    await measure(page, `${tag} deal`);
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
console.log(`layout check passed (${WIDTHS.length} widths × ${SCHEMES.length} themes)`);
