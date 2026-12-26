// Locks the desktop game: same keys, same layout, and no mobile code. The baseline was recorded before touch controls existed.
// After a deliberate desktop change, record a new one: UPDATE_BASELINE=1 node --test test/desktop.test.mjs
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { launch, skip, sleep } from "./browser.mjs";

const FILE = new URL("./desktop-baseline.json", import.meta.url), record = !!process.env.UPDATE_BASELINE, baseline = record ? {} : JSON.parse(readFileSync(FILE, "utf8"));
const KEYS = ["ArrowUp", "KeyW", "KeyS", "KeyA", "ArrowLeft", "KeyD", "ArrowRight", "ShiftLeft", "ShiftRight", "Space", "KeyQ", "KeyE", "ArrowDown"];   // up and down are kept apart: close together they are a stoppie
const same = (name, value) => { if (record) baseline[name] = value; else assert.deepEqual(value, baseline[name], name); };
// the speed and the bars glide with the bike, so where they are from side to side is checked in halo.test.mjs
const LAYOUT = `(() => {
  const out = { viewport: document.querySelector("meta[name=viewport]").content, bodyChildren: [...document.body.children].map((e) => e.tagName + (e.id ? "#" + e.id : "")).join(" ") };
  const anchor = { tl: ["left", "top"], tr: ["right", "top"], br: ["bottom", "width"], bars: ["bottom", "width"], toast: ["top"], chain: ["bottom", "width"], meter: ["width", "height"], menu: ["display", "padding"], title: ["fontSize"], sub: ["fontSize"], go: ["fontSize", "padding"], keys: ["display", "fontSize"], score: ["fontSize"], speed: ["fontSize"], names: ["fontSize"], total: ["fontSize"], sector: ["fontSize"], gate: ["display", "fontSize"], boostBar: ["height"] };
  for (const [id, props] of Object.entries(anchor)) { const s = getComputedStyle(document.getElementById(id)); out[id] = Object.fromEntries(["display", ...props].map((p) => [p, s[p]])); }
  return out;
})()`;
const FRAMES = "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r(0)))))";   // the page has seen the key, however slow the machine is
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
  for (const code of KEYS) { await page.key("keyDown", code); await page.js(FRAMES); seen[code] = await page.js("__cmd"); await page.key("keyUp", code); await page.js(FRAMES); }
  same("keys", seen); assert.equal(seen.none.gas, false, "desktop has no automatic throttle");
});
test("speed is shown in mph", { skip }, async () => {
  await page.js("(()=>{const g=__run.game,step=g.step;g.__step=step;g.step=function(c,dt){step.call(g,c,dt);g.v=50}})()"); await page.js(FRAMES); assert.equal(await page.js("document.getElementById('br').textContent"), "112mph"); await page.js("__run.game.step=__run.game.__step;0");   // 50 m/s
});
test("P pauses and Enter resumes", { skip }, async () => {
  await page.key("keyDown", "KeyP"); await page.key("keyUp", "KeyP"); await sleep(400); same("pause", await page.js(LAYOUT));
  await page.key("keyDown", "Enter"); await page.key("keyUp", "Enter"); await page.until("document.body.classList.contains('play')");
});
test("desktop never downloads or builds the touch controls", { skip }, async () => {
  assert.ok(!page.requested.some((p) => p.includes("touch") || p.includes("tune"))); assert.equal(await page.js("!!document.getElementById('touch') || document.body.classList.contains('touch')"), false);
  assert.deepEqual(page.errors, []);
});

// ---- the gap camera tuning mode. It shares this browser, because more than three at once slow each other down
const inGap = () => page.until("__run.closeUp.zoom > 0.93", 9000);
const slide = (key, value) => page.js(`(()=>{const e=document.getElementById("tune-${key}");e.value=${value};e.dispatchEvent(new Event("input"))})()`);
test("?tune: gaps keep coming by themselves, without a crash", { skip }, async () => {
  await page.open("seed=7&tune"); await page.key("keyDown", "Enter"); await page.key("keyUp", "Enter"); await page.until("__run.state === 'play'"); await page.until("__run.game.gapsShot >= 2", 25000); assert.equal(await page.js("__run.game.crashes"), 0); });
test("?tune: the angle slider turns the camera, and the rider stays in view", { skip }, async () => {
  const seen = []; for (const angle of [5, 25, 50]) { await page.until("__run.closeUp.zoom < 0.05", 5000); await slide("angle", angle); await inGap(); const v = await page.js("__run.view"); seen.push(v.down); assert.ok(v.helmetY > 0.4 && v.helmetY < 0.9, `${angle}: helmet at ${v.helmetY}`); }
  assert.ok(seen[0] < 0.3 && seen[1] > seen[0] + 0.2 && seen[2] > seen[1] + 0.2, String(seen));
});
test("?tune: the slow motion slider changes how long it lasts, and Reset puts it back", { skip }, async () => {
  const last = async (time) => { await page.until("__run.closeUp.slow === 0 && !__run.game.threading", 5000); await slide("time", time); await page.until("__run.game.threading", 9000); const t = Date.now(); await page.until("!__run.game.threading", 6000); return Date.now() - t; };
  const short = await last(0.4), long = await last(2); assert.ok(long > short * 2, `${short} ms, ${long} ms`);
  await page.js("[...document.querySelectorAll('#tune button')].at(-1).click()"); assert.equal(await page.js("document.getElementById('tune-time').value + '/' + document.getElementById('tune-angle').value"), "1.2/5"); await sleep(50); assert.deepEqual(page.errors, []);
});
