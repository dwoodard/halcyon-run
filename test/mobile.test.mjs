// The touch controls in a real browser with an emulated phone.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { launch, skip, sleep } from "./browser.mjs";

const SIZES = { "small phone": [667, 375], "phone": [844, 390], "big phone": [932, 430], "phone with browser bars": [740, 320], "tablet": [1024, 768] };
let page;
const size = (width, height) => page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true, screenWidth: width, screenHeight: height, screenOrientation: width > height ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
const fingers = new Map();
const touch = (type) => page.send("Input.dispatchTouchEvent", { type, touchPoints: [...fingers.values()] });
const down = async (id, x, y) => { fingers.set(id, { id, x, y }); await touch("touchStart"); };
const move = async (id, x, y) => { fingers.set(id, { id, x, y }); await touch("touchMove"); };
const up = async (id) => { const p = fingers.get(id); fingers.delete(id); await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [p] }); };   // DevTools wants the finger being lifted
const mid = (id) => page.js(`(()=>{const r=document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
const press = async (finger, id) => down(finger, ...(await mid(id)));
const tap = async (id) => { await press(9, id); await sleep(40); await up(9); };
const start = async () => { await page.open(); await tap("go"); await page.until("__run.state === 'play'"); await page.emptyRoad(); await sleep(350); };
before(async () => { if (skip) return; page = await launch(); await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }); await size(844, 390); });
after(async () => { await page?.close(); });

test("a phone gets the touch controls and starts by tapping Ride", { skip }, async () => { await start(); assert.equal(await page.js("document.body.classList.contains('touch') && matchMedia('(pointer: coarse)').matches"), true); });
test("the bike rides off by itself, and the stick leans it wherever the thumb lands", { skip }, async () => {
  const v = await page.js("__run.game.v"); await sleep(700); assert.ok(await page.js("__run.game.v") > v + 2);
  await down(1, 300, 200); await move(1, 356, 200); await sleep(60); assert.equal(await page.js("__cmd.steer"), 1);
  await move(1, 260, 200); await sleep(60); assert.ok(await page.js("__cmd.steer") < -0.5); await move(1, 300, 256); await sleep(60); assert.equal(await page.js("__cmd.brake"), true);
  await up(1); await sleep(60); assert.deepEqual(await page.js("[__cmd.steer, __cmd.brake, __cmd.gas]"), [0, false, true]);
});
test("two thumbs work together, and lifting one leaves the other alone", { skip }, async () => {
  await down(1, 200, 250); await move(1, 256, 250); await press(2, "t-boost"); await sleep(60); assert.deepEqual(await page.js("[__cmd.steer, __cmd.boost]"), [1, true]);
  await up(1); await sleep(60); assert.deepEqual(await page.js("[__cmd.steer, __cmd.boost]"), [0, true]); await up(2); await sleep(60); assert.equal(await page.js("__cmd.boost"), false);
});
test("jump, backflip with the stick, and land", { skip }, async () => {
  await page.js("__run.game.d = 0; __run.game.vd = 0; 0"); await press(2, "t-jump"); await sleep(600); await up(2); await page.until("__run.game.air"); await sleep(60);
  assert.equal(await page.js("document.getElementById('t-q').textContent"), "ROLL LEFT");
  await down(1, 200, 200); await move(1, 200, 256); await page.until("__run.game.flip > 4.2"); await up(1); await page.until("!__run.game.air"); assert.deepEqual(await page.js("[__run.game.crashes, __run.game.chain?.names.join()]"), [0, "Backflip"]);
});
test("a tap shorter than a frame still starts a wheelie", { skip }, async () => {
  await page.js("(()=>{const g=__run.game;g.v=50;for(const type of ['pointerdown','pointerup'])document.getElementById('t-q').dispatchEvent(new PointerEvent(type,{pointerId:77,bubbles:true}))})()");
  await page.until("__run.game.manual === 'Wheelie'", 1500);
});
test("pause lets go of everything, and Resume carries on", { skip }, async () => {
  await press(2, "t-boost"); await tap("t-pause"); await sleep(200); assert.equal(await page.js("document.body.classList.contains('play')"), false); await up(2);
  assert.equal(await page.js("document.getElementById('t-mute').getBoundingClientRect().height >= 44"), true); await tap("go"); await page.until("document.body.classList.contains('play')"); await sleep(80); assert.equal(await page.js("__cmd.boost"), false);
});
test("turning to portrait pauses and asks to turn back", { skip }, async () => {
  await size(390, 844); await sleep(400); assert.deepEqual(await page.js("[document.body.classList.contains('play'), getComputedStyle(document.getElementById('t-turn')).display]"), [false, "grid"]);
  await size(844, 390); await sleep(300); assert.equal(await page.js("getComputedStyle(document.getElementById('t-turn')).display"), "none"); await tap("go"); await page.until("document.body.classList.contains('play')");
});
test("on every screen size the buttons are big enough, on screen, and clear of each other and the displays", { skip }, async () => {
  // fill the displays with their longest realistic content first
  await page.js("(()=>{const g=__run.game,step=g.step;g.step=function(c,dt){Object.assign(g,{inv:.8,invOn:true,invLevel:2},window.__force);step.call(g,c,dt)}})(); __run.game.score = 1234567; __run.game.sector = 12; __run.game.s = 22500; 0");
  for (const [name, [w, h]] of Object.entries(SIZES)) for (const force of ["{}", "{invOn:false,invLevel:0,stored:3,inv:1}"]) {   // in a burst, then with the GO button showing
    await page.js(`window.__force=${force};0`); await size(w, h); await sleep(250);
    const bad = await page.js(`(() => {
      __run.game.chain = { pts: 12345, mult: 12, names: ["Double Backflip", "No-hander", "Rail grind", "Over the top", "Near miss", "Superman"], seen: {}, strain: 0, t: 2.5 };
      const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { id, l: r.left, t: r.top, r: r.right, b: r.bottom }; }, out = [];
      const buttons = ["t-jump", "t-boost", "t-q", "t-e", "t-pause", "t-cam", ...(__run.game.stored && !__run.game.invOn ? ["t-burst"] : [])].map(box), all = [...buttons, ...["t-stick", "tl", "tr", "br", "bars", "chain"].map(box)];
      for (const b of all) if (b.l < 0 || b.t < 0 || b.r > innerWidth + 0.5 || b.b > innerHeight + 0.5) out.push(b.id + " off screen");
      const words = box("invText"), bars = box("bars"); if (!document.getElementById("invText").textContent || words.b - words.t > 18 || words.t < bars.t - 2 || words.r > bars.r + 1 || words.l < box("pips").r) out.push("invText does not fit");
      for (const b of buttons) if (b.r - b.l < 44 || b.b - b.t < 44) out.push(b.id + " too small");
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5) out.push(a.id + " overlaps " + b.id); }
      return out; })()`);
    assert.deepEqual(bad, [], name);
  }
});
test("the menu fits on the smallest screen", { skip }, async () => {
  for (const [w, h] of [[740, 320], [667, 375]]) { await size(w, h); await page.open(); const r = await page.js("(()=>{const t=document.getElementById('title').getBoundingClientRect(),g=document.getElementById('go').getBoundingClientRect(),p=document.getElementById('t-help').getBoundingClientRect();return [t.top,g.height,p.bottom-innerHeight]})()"); assert.ok(r[0] >= 0 && r[1] >= 44 && r[2] <= 0, `${w}x${h}: ${r}`); }
});
test("screenshots", { skip: skip || !process.env.SHOTS }, async () => {
  const { writeFileSync } = await import("node:fs"), save = async (n) => writeFileSync(`${process.env.SHOTS}/${n}.png`, await page.shot());
  await size(844, 390); await start(); await save("menu-gone"); await tap("t-q"); await sleep(700); await down(1, 180, 230); await move(1, 200, 215); await press(2, "t-boost"); await sleep(250); await save("wheelie"); await up(1); await up(2);
  await tap("t-pause"); await sleep(400); await save("pause"); await page.open(); await sleep(500); await save("title"); await size(390, 844); await sleep(400); await save("portrait");
});
test("the picture always fills the screen, even when the page grows without telling", { skip }, async () => {
  const gap = () => page.js("(()=>{const c=__run.renderer.domElement.getBoundingClientRect(),d=document.getElementById('touch').getBoundingClientRect();return [c.left-d.left,c.top-d.top,d.right-c.right,d.bottom-c.bottom].map(Math.round)})()");
  await size(844, 390); await start();
  await page.js("__run.renderer.setSize(innerWidth - 47, innerHeight - 20); 0"); await sleep(120); assert.deepEqual(await gap(), [0, 0, 0, 0]);
  await size(740, 320); await sleep(250); assert.deepEqual(await gap(), [0, 0, 0, 0]); await size(844, 390); await sleep(250); assert.deepEqual(await gap(), [0, 0, 0, 0]);
});
test("sound plays with the silent switch on, and a touch brings it back after a call", { skip }, async () => {
  const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(navigator,'audioSession',{value:{type:'auto'}});window.__ctx=[];const A=AudioContext;window.AudioContext=class extends A{constructor(){super();__ctx.push(this)}}" });
  await size(844, 390); await start(); assert.equal(await page.js("navigator.audioSession.type"), "playback"); assert.equal(await page.js("__ctx.length + __ctx[0].state"), "1running");
  await page.js("__ctx[0].suspend()"); assert.equal(await page.js("__ctx[0].state"), "suspended"); await down(1, 300, 200); await up(1); await page.until("__ctx[0].state === 'running'", 2000);
  await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
});
test("a phone never downloads the desktop HUD", { skip }, async () => { assert.ok(!page.requested.some((p) => p.includes("halo"))); assert.equal(await page.js("document.body.classList.contains('halo')"), false); });
test("no errors", { skip }, () => assert.deepEqual(page.errors, []));
