// Locks the desktop game: same keys, same layout, and no mobile code. The baseline was recorded before touch controls existed.
// After a deliberate desktop change, record a new one: UPDATE_BASELINE=1 node --test test/desktop.test.mjs
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { launch, skip, sleep } from "./browser.mjs";

const FILE = new URL("./desktop-baseline.json", import.meta.url), record = !!process.env.UPDATE_BASELINE, baseline = record ? {} : JSON.parse(readFileSync(FILE, "utf8"));
const KEYS = ["KeyW", "ArrowUp", "KeyS", "ArrowDown", "KeyA", "ArrowLeft", "KeyD", "ArrowRight", "ShiftLeft", "ShiftRight", "Space", "KeyQ", "KeyE"];
const same = (name, value) => { if (record) baseline[name] = value; else assert.deepEqual(value, baseline[name], name); };
const LAYOUT = `(() => {
  const out = { viewport: document.querySelector("meta[name=viewport]").content, bodyChildren: [...document.body.children].map((e) => e.tagName + (e.id ? "#" + e.id : "")).join(" ") };
  const anchor = { tl: ["left", "top"], tr: ["right", "top"], br: ["right", "bottom"], bars: ["left", "bottom", "width"], toast: ["top"], chain: ["bottom", "width"], meter: ["width", "height"], menu: ["display", "padding"], title: ["fontSize"], sub: ["fontSize"], go: ["fontSize", "padding"], keys: ["display", "fontSize"], score: ["fontSize"], speed: ["fontSize"], names: ["fontSize"], total: ["fontSize"], sector: ["fontSize"], gate: ["display", "fontSize"], boostBar: ["height"] };
  for (const [id, props] of Object.entries(anchor)) { const s = getComputedStyle(document.getElementById(id)); out[id] = Object.fromEntries(["display", ...props].map((p) => [p, s[p]])); }
  return out;
})()`;
let page;
before(async () => { if (!skip) { page = await launch(); await page.open(); } });
after(async () => { if (record) writeFileSync(FILE, JSON.stringify(baseline, null, 1) + "\n"); await page?.close(); });

test("title screen layout and text", { skip }, async () => {
  same("title", await page.js(LAYOUT)); same("help", await page.js("document.getElementById('keys').textContent"));
});
test("riding layout", { skip }, async () => {
  await page.key("keyDown", "Enter"); await page.key("keyUp", "Enter"); await page.until("__run.state === 'play'"); await page.emptyRoad(); await sleep(300);
  same("play", await page.js(LAYOUT));
});
test("every key does what it did, and nothing is pressed by itself", { skip }, async () => {
  const seen = { none: await page.js("__cmd") };
  for (const code of KEYS) { await page.key("keyDown", code); await sleep(60); seen[code] = await page.js("__cmd"); await page.key("keyUp", code); await sleep(60); }
  same("keys", seen); assert.equal(seen.none.gas, false, "desktop has no automatic throttle");
});
test("P pauses and Enter resumes", { skip }, async () => {
  await page.key("keyDown", "KeyP"); await page.key("keyUp", "KeyP"); await sleep(400); same("pause", await page.js(LAYOUT));
  await page.key("keyDown", "Enter"); await page.key("keyUp", "Enter"); await page.until("document.body.classList.contains('play')");
});
test("desktop never downloads or builds the touch controls", { skip }, async () => {
  assert.ok(!page.requested.some((p) => p.includes("touch"))); assert.equal(await page.js("!!document.getElementById('touch') || document.body.classList.contains('touch')"), false);
  assert.deepEqual(page.errors, []);
});
