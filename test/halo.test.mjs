// The desktop HUD in a real browser: it follows the bike, marks gaps, and fits every window size.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { launch, skip, sleep } from "./browser.mjs";

const SIZES = [[1024, 600], [1280, 720], [1440, 810], [1920, 1080], [2560, 1080], [1200, 1000]];
let page;
const size = (width, height) => page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
const gap = (dist, lead, boost) => page.js(`(()=>{const g=__run.game,n=9000+Math.floor(g.s)*4,c=(id,lane,s,v)=>({id,kind:"sedan",lane,to:lane,d:(lane-1.5)*3.6,s:g.s+s,v,ahead:true,blink:0,turnT:0,tint:.1});Object.assign(g,{v:60,d:0,vd:0,safeT:0,boost:${boost},cars:[c(n,1,${dist},28),c(n+1,2,${dist + lead},25)]})})()`);
const lock = () => page.js("(()=>{const e=document.getElementById('lock');return [e.style.visibility !== 'hidden', e.classList.contains('race'), e.textContent]})()");
before(async () => { if (skip) return; page = await launch(); await size(1280, 720); await page.open(); await page.key("keyDown", "Enter"); await page.key("keyUp", "Enter"); await page.until("__run.state === 'play'"); await page.emptyRoad(); });
after(async () => { await page?.close(); });

test("brackets mark a gap with its distance, gold asks for boost, and an empty road has none", { skip }, async () => {
  assert.equal((await lock())[0], false);
  await gap(100, 9, 0); await sleep(80); let [on, race, text] = await lock(); assert.deepEqual([on, race], [true, false]); assert.match(text, /^\d+ m$/);
  await gap(100, 4, 100); await sleep(80); [on, race, text] = await lock(); assert.deepEqual([on, race], [true, true]); assert.match(text, /^Boost\s+\d+ m$/);
});
test("shooting the gap shows the headline, the points and the room on each side", { skip }, async () => {
  await gap(60, 5, 0); await page.until("__run.game.threading"); await page.until("__run.closeUp.zoom > 0.9 && __run.closeUp.slow > 0.9", 1500);
  assert.equal(await page.js("+getComputedStyle(document.getElementById('shot')).opacity"), 0, "the headline waits for the close-up"); assert.ok(await page.js("__run.view.toHelmet < 2.4 && Math.abs(__run.view.down) < 0.3"), "the camera is right behind the helmet and looks forward");
  await page.js("(()=>{window.__low=0;const f=()=>{__low=Math.max(__low,__run.view.helmetY);__run.closeUp.zoom>0.02&&requestAnimationFrame(f)};f()})()"); await page.until("+getComputedStyle(document.getElementById('shot')).opacity > 0.9", 2500); assert.equal(await page.js("__run.game.gapsShot"), 1); assert.equal(await page.js("__run.game.threading"), null); const text = await page.js("document.getElementById('clear').textContent"); assert.match(text, /^\d+ cm\d+ cm\+4\d\d$/);
  await sleep(1200); assert.ok(await page.js("__run.closeUp.zoom < 0.05 && __run.closeUp.slow === 0")); assert.ok(await page.js("__low") < 0.8, `the rider stays in view on the way out, lowest ${await page.js("__low")}`); assert.equal(await page.js("+getComputedStyle(document.getElementById('shot')).opacity"), 0);
});
test("a car in the way gets an orange box, then red, and steering out of it says CLEAR", { skip }, async () => {
  await page.js("(()=>{const g=__run.game,box=document.getElementById('threat'),safe=document.getElementById('safe');window.__seen=[];window.__safe=0;const f=()=>{const s=box.style.visibility==='hidden'?'none':box.classList.contains('hot')?'red':'orange';if(__seen.at(-1)!==s)__seen.push(s);__safe=Math.max(__safe,+getComputedStyle(safe).opacity);window.__watch&&requestAnimationFrame(f)};window.__watch=true;f();Object.assign(g,{s:0,v:60,d:1.8,vd:0,safeT:0,boost:0,shots:[],cars:[{id:7001,kind:'sedan',lane:2,to:2,d:1.8,s:85,v:25,ahead:true,blink:0,turnT:0,tint:.3}]})})()");
  await page.until("__run.game.danger?.hot", 4000); const crashes = await page.js("__run.game.crashes"), key = await page.js("__run.game.danger.out < __run.game.danger.d ? 'ArrowLeft' : 'ArrowRight'");
  await page.key("keyDown", key); await page.until("!__run.game.danger", 2000); await sleep(250); await page.key("keyUp", key); await sleep(500);
  assert.deepEqual(await page.js("(window.__watch=false,__seen)"), ["none", "orange", "red", "none"]); assert.ok(await page.js("__safe") > 0.9); assert.equal(await page.js("__run.game.crashes"), crashes);
});
test("an invincible boost weaves: gaps are counted in the toast, with no brackets, headline or close-up", { skip }, async () => {
  await page.js("(()=>{const g=__run.game;Object.assign(g,{v:90,safeT:0,boost:0,stored:3,chain:null,cars:[]});window.__toasts=new Set();new MutationObserver(()=>__toasts.add(document.getElementById('toast').textContent)).observe(document.getElementById('toast'),{childList:true})})()"); await sleep(60); assert.equal(await page.js("document.getElementById('invText').textContent"), "Full, press W"); await page.key("keyDown", "KeyW"); await page.key("keyUp", "KeyW"); await page.until("__run.game.weave"); assert.equal(await page.js("__run.game.invLevel"), 3);
  await gap(160, 8, 100); await page.until("__run.game.weaveGaps === 1"); await sleep(80); assert.equal(await page.js("__toasts.has('Gap')"), true); assert.equal((await lock())[0], false);
  assert.equal(await page.js("+getComputedStyle(document.getElementById('shot')).opacity"), 0); assert.ok(await page.js("__run.closeUp.zoom < 0.05"));
  await page.js("Object.assign(__run.game,{invOn:false,inv:0,invLevel:0,v:60,safeT:9});0");
});
test("the game keeps running when a burst ends", { skip }, async () => {
  await page.js("Object.assign(__run.game,{v:60,safeT:0,stored:3,inv:0,cars:[]});0"); await page.key("keyDown", "KeyW"); await page.key("keyUp", "KeyW"); await page.until("__run.game.weave"); await page.js("__run.game.inv=0.15;0"); await page.until("!__run.game.invOn", 7000);
  const t = await page.js("__run.game.time"); await sleep(400); assert.ok(await page.js("__run.game.time") > t + 0.2, "frozen"); assert.deepEqual(page.errors, []);
});
test("Space in the air dodges a car, and holding it brakes", { skip }, async () => {
  await page.js("(()=>{const g=__run.game;Object.assign(g,{v:72,vd:0,d:-1.8,safeT:0,invOn:false,invLevel:0,stored:0,crashT:0,manual:null,grind:0,ramp:null,cells:[],cars:[{id:7101,kind:'sedan',lane:1,to:1,d:-1.8,s:g.s+60,v:28,ahead:true,blink:0,turnT:0,tint:.3}]});window.__c=g.crashes;g.launch(7,false)})()");
  await page.key("keyDown", "Space"); await page.until("__run.game.dodge !== null && __run.game.braking", 1500); await page.until("__run.game.v < 40", 2500); await page.key("keyUp", "Space"); await page.until("!__run.game.braking && !__run.game.air", 2500);
  assert.equal(await page.js("__run.game.crashes - __c"), 0); assert.deepEqual(page.errors, []);
});
test("flicking down-up on the arrows is a wheelie, up-down a stoppie, and A and D do nothing on the road", { skip }, async () => {
  const tap = async (code) => { await page.key("keyDown", code); await sleep(40); await page.key("keyUp", code); }, reset = () => page.js("Object.assign(__run.game,{v:50,d:0,vd:0,manual:null,safeT:0,crashT:0,cars:[]});0");
  for (const [keys, kind] of [[["ArrowDown", "ArrowUp"], "Wheelie"], [["ArrowUp", "ArrowDown"], "Stoppie"], [["KeyA"], null], [["KeyD"], null]]) { await reset(); await sleep(350); for (const k of keys) await tap(k); await sleep(80); assert.equal(await page.js("__run.game.manual"), kind, keys.join()); }
  await reset();
});
test("at every window size the displays are on screen and clear of each other, riding, balancing and jumping", { skip }, async () => {
  await page.js(`(()=>{const g=__run.game,step=g.step;Object.assign(g,{cars:[],score:1234567,s:22500,sector:12});g.step=function(c,dt){Object.assign(g,{v:90,inv:.8,invOn:true,invLevel:2,chain:{pts:123456,mult:24,names:["Double Backflip","Rail grind","Over the top","Shot the gap","Triple barrel roll","Roof bounce"],seen:{},strain:0,t:2.5}},window.__force);step.call(g,c,dt)}})()`);
  const poses = { riding: "{}", wheelie: "{manual:'Wheelie',bal:0}", grind: "{grind:1,bal:0}", jump: "{air:true,z:6,vz:0}" };
  for (const [w, h] of SIZES) {
    await size(w, h);
    for (const [pose, force] of Object.entries(poses)) {
      await page.js(`window.__force=${force};Object.assign(__run.game,{manual:null,grind:0,air:false,z:0,d:0,vd:0});0`); await sleep(550);   // let the camera catch up
      const bad = await page.js(`(() => {
        const box = (id, r = document.getElementById(id).getBoundingClientRect()) => ({ id, l: r.left, t: r.top, r: r.right, b: r.bottom }), out = [], word = (id) => { const g = document.createRange(); g.selectNodeContents(document.getElementById(id)); return box(id, g.getBoundingClientRect()); };
        const all = [...["score", "sector", "gate", "speed", "names", "total", "wing-boost", "wing-level"].map(word), ...["window", "boostBar", "invBar"].map((id) => box(id))]; if (!document.getElementById("meter").hidden) all.push(box("meter"));
        for (const b of all) if (b.l < 0 || b.t < 0 || b.r > innerWidth + 0.5 || b.b > innerHeight + 0.5) out.push(b.id + " off screen");
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 5 && b.t < a.b - 5) out.push(a.id + " overlaps " + b.id); }
        const s = getComputedStyle(document.documentElement), n = (k) => parseFloat(s.getPropertyValue(k)); if (Math.abs((document.getElementById("br").getBoundingClientRect().left + 110) - n("--cx")) > 1 || n("--hx") < n("--hr") || n("--hx") > innerWidth - n("--hr")) out.push("the wings are off centre");
        return out; })()`);
      assert.deepEqual(bad, [], `${w}x${h} ${pose}`);
    }
  }
});
test("no errors", { skip }, () => assert.deepEqual(page.errors, []));
