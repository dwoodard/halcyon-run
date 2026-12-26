// node --test sim.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { Game, Flick, FLICK, Track, pilot, laneD, KINDS, HALF_ROAD, V_BOOST, INV_POINTS, INV_SPEED, INV_TIMES, INV_LEVELS } from "./sim.js";

const DT = 1 / 60;
const run = (g, input, seconds, each) => { for (let t = 0; t < seconds; t += DT) { g.step(typeof input === "function" ? input(g) : input, DT); each?.(g); } return g; };
const empty = (seed = 1) => { const g = new Game(seed); g.spawn = () => {}; g.cars = []; g.cells = []; g.safeT = 0; return g; };
const car = (o) => ({ id: 1, kind: "sedan", lane: 1, to: 1, d: laneD(1), v: 28, ahead: true, blink: 0, turnT: 0, tint: 0, ...o });

test("track is continuous and never bends tighter than 200 m", () => {
  for (const seed of [1, 2, 3]) {
    const t = new Track(seed); let p = t.at(0);
    for (let s = 1; s < 20000; s++) {
      const q = t.at(s); assert.ok(Math.abs(Math.hypot(q.x - p.x, q.z - p.z) - 1) < 0.02); p = q;
      assert.ok(Math.abs(t.curve(s)) < 1 / 200);
    }
  }
});
test("the centreline agrees with the sign of curve: + bends right", () => {
  const t = new Track(1); let s = 1000; while (t.curve(s) < 0.002) s++;
  const a = t.at(s), b = t.at(s + 20);
  assert.ok((b.x - a.x) * Math.sin(a.h) + (b.z - a.z) * Math.cos(a.h) > 0);
});
test("same seed and input replay identically", () => {
  const a = run(new Game(5), pilot, 40), b = run(new Game(5), pilot, 40);
  assert.deepEqual([a.s, a.d, a.score, a.boost], [b.s, b.d, b.score, b.boost]);
});
test("steering right raises d, and the barrier holds the bike on the road", () => {
  const g = empty(), d0 = g.d; run(g, { steer: 1, gas: true }, 0.5); assert.ok(g.d > d0 + 1);
  run(g, { steer: 1, gas: true }, 5, (x) => assert.ok(Math.abs(x.d) <= HALF_ROAD));
  assert.ok(g.drain().some((e) => e.type === "scrape"));
});
test("hitting a car crashes, loses the chain, and respawns", () => {
  const g = empty(); g.v = 60; g.trick("Near miss", 100); g.cars = [car({ s: 40 })]; run(g, { steer: 0, gas: true }, 2);
  assert.equal(g.crashes, 1); assert.equal(g.chain, null); assert.equal(g.bestChain, 0);
  run(g, { gas: true }, 2); assert.equal(g.crashes, 1); assert.ok(g.v > 20);
});
test("a close pass starts a chain and pays boost; a wide pass pays nothing", () => {
  for (const [gap, hits] of [[0.6, 1], [2.5, 0]]) {
    const g = empty(); g.v = 60; g.cars = [car({ s: 40, d: g.d + KINDS.sedan.hw + 0.32 + gap })]; const boost = g.boost;
    run(g, { gas: true }, 2); assert.equal(g.nearMisses, hits); assert.equal(g.crashes, 0); assert.equal(g.boost > boost, hits === 1);
  }
});
const pair = (o = {}, p = {}) => [car({ id: 1, lane: 1, to: 1, d: laneD(1), s: 35, ...o }), car({ id: 2, lane: 2, to: 2, d: laneD(2), s: 38, v: 25, ...p })];
test("riding between two cars side by side is one gap, not two near misses, and tighter pays more", () => {
  const paid = [{}, { kind: "van" }, { kind: "truck" }].map((kind) => [0, 2, -2].map((stagger) => {
    const g = empty(); g.v = 60; g.d = 0; g.boost = 0; g.cars = pair(kind, { ...kind, s: 38 + stagger }); const ev = []; run(g, { gas: true }, 3, () => ev.push(...g.drain()));
    assert.equal(g.crashes, 0); assert.equal(g.gapsShot, 1); assert.deepEqual(ev.filter((e) => ["near", "gap", "squeeze"].includes(e.type)).map((e) => e.type), ["squeeze", "gap"]);
    const e = ev.find((e) => e.type === "gap"), bank = ev.find((e) => e.type === "bank"); assert.equal(g.chain?.mult ?? bank.mult, 3); return e.points;
  }));
  for (const row of paid) assert.equal(new Set(row).size, 1); assert.ok(paid[0][0] >= 400 && paid[0][0] < paid[1][0] && paid[1][0] < paid[2][0] && paid[2][0] <= 600, String(paid));
});
test("cars that are not alongside each other, or passed on the outside, are not a gap", () => {
  for (const [d, stagger] of [[0, 12], [laneD(0), 0]]) { const g = empty(); g.v = 60; g.d = d; g.cars = pair({}, { s: 38 + stagger }); run(g, { gas: true }, 4); assert.equal(g.gapsShot, 0); assert.equal(g.crashes, 0); }
});
test("a gap is marked only if it will be open on arrival, or as a race if boosting makes it", () => {
  const look = (boost, lead) => { const g = empty(); g.v = 60; g.d = 0; g.boost = boost; g.cars = pair({ s: 100 }, { s: 100 + lead }); g.step({ gas: true }, DT); return g.shots.map((x) => x.race); };
  assert.deepEqual(look(100, 9), [false]); assert.deepEqual(look(100, 4), [true]); assert.deepEqual(look(0, 4), []); assert.deepEqual(look(100, -4), []);   // the left lane gains 3 m/s on the right one
});
test("the bike eases into a gap it is lined up with, but steering always wins", () => {
  const go = (input) => { const g = empty(); g.v = 60; g.d = 0.8; g.cars = pair({ s: 45 }, { s: 49 }); run(g, { gas: true, ...input }, 0.9); return g; };
  assert.ok(Math.abs(go({}).d) < 0.3); assert.ok(go({ steer: 1 }).d > 2);
});
test("reaching the glowing line far from the gap is enough: let go and the bike settles on it, gold or green", () => {
  for (const [lead, boost, race] of [[9, 0, false], [4, 100, true]]) for (const side of [-1, 1]) {
    const g = empty(); g.v = 60; g.d = side * 1.2; g.boost = boost; g.cars = pair({ s: 100 }, { s: 100 + lead }); run(g, { gas: true }, 0.1); assert.equal(g.shots[0].race, race);
    run(g, { gas: true }, 1.2); assert.ok(g.cars[0].s - g.s > 45, "still far away"); assert.ok(Math.abs(g.d) < 0.4, `d ${g.d}`);
  }
});
test("boosting makes the help stronger: it catches from further out and settles sooner, and steering still wins", () => {
  const go = (d, boost, steer = 0) => { const g = empty(); g.v = 60; g.d = d; g.boost = 100; g.cars = pair({ s: 120 }, { s: 126 }); run(g, { gas: true, boost, steer }, 0.6); return g.d; };
  assert.ok(Math.abs(go(1.2, true)) < 0.3); assert.ok(Math.abs(go(1.2, true)) < Math.abs(go(1.2, false)) - 0.2);
  assert.ok(Math.abs(go(1.6, true)) < 0.4); assert.ok(go(1.6, false) > 1.3); assert.ok(go(0.5, true, 1) > 2);
});
test("a gold line stays lit and turns green the moment the rider boosts, and the gap is made", () => {
  const g = empty(); g.v = 60; g.d = 1; g.boost = 100; g.cars = pair({ s: 110 }, { s: 114 }); g.step({ gas: true }, DT); assert.deepEqual(g.shots.map((x) => x.race), [true]);
  run(g, { gas: true, boost: true }, 4, (x) => { if (!x.gapsShot && x.s < x.cars[0].s - 10) assert.deepEqual(x.shots.map((y) => y.race), [false], `t ${x.time}`); });
  assert.equal(g.gapsShot, 1); assert.equal(g.crashes, 0);
});
test("the close-up starts just before a gap on a clean line and ends when the bike is out", () => {
  const g = empty(); g.v = 60; g.d = 0; g.boost = 0; g.cars = pair(); let enter = 0, on = 0, starts = 0, was = false;
  run(g, { gas: true }, 3, (x) => { const nose = x.s + 1.25 - (Math.max(...x.cars.map((c) => c.s)) - 2.25), tail = x.s - 1.25 - (Math.min(...x.cars.map((c) => c.s)) + 2.25); if (x.threading) { on++; assert.ok(tail < 1); if (!was) { starts++; enter = nose; } } was = !!x.threading; });
  assert.equal(starts, 1); assert.ok(enter < 0 && enter > -6, `starts ${enter} m from the gap`); assert.ok(on * DT > 0.1); assert.equal(g.drain().filter((e) => e.type === "squeeze").length, 1); assert.equal(g.gapsShot, 1);
});
test("no close-up for a line that is about to hit a car, and it stops if the rider swerves", () => {
  const bad = empty(); bad.v = 60; bad.d = 1.4; bad.cars = pair(); run(bad, { gas: true, steer: 0.01 }, 1.5, (x) => assert.equal(x.threading, null)); assert.equal(bad.crashes, 1);
  const g = empty(); g.v = 60; g.d = 0; g.cars = pair({ kind: "truck" }, { kind: "truck" }); let seen = false; run(g, (x) => ({ gas: true, steer: x.threading || seen ? 1 : 0 }), 2, (x) => { seen ||= !!x.threading; if (x.crashT > 0) assert.equal(x.threading, null); }); assert.ok(seen); assert.equal(g.crashes, 1);
});
const wild = (seed, level) => { const g = new Game(seed); Object.assign(g, { sector: 3, v: 72, safeT: 0, boost: 100, invOn: true, invLevel: level, inv: 1 }); return g; };
test("an invincible boost weaves: it takes most gaps, hits little, and stays off the barriers", () => {
  let gaps = 0, smashed = 0, scrapes = 0; for (const seed of [1, 2, 3]) { const g = wild(seed, 3); run(g, (x) => { x.inv = 1; return {}; }, 20, (x) => { scrapes += x.drain().filter((e) => e.type === "scrape").length; }); gaps += g.gapsShot; smashed += g.smashed; assert.equal(g.crashes, 0); }
  assert.ok(gaps / 60 > 0.15, `gaps per second ${gaps / 60}`); assert.ok(smashed / 60 < 0.25, `smashed per second ${smashed / 60}`); assert.equal(scrapes, 0);
});
test("steering leans on the weave without taking it over, and it ends with the burst", () => {
  const side = (steer) => { const g = wild(4, 3); let sum = 0, n = 0; run(g, (x) => { x.inv = 1; return { steer }; }, 15, (x) => { sum += x.d; n++; }); return sum / n; };
  assert.ok(side(1) > side(-1) + 2); const g = wild(1, 3); run(g, {}, 0.5); assert.ok(g.weave); run(g, {}, 8); assert.equal(g.weave, null);
});
test("the weave ends in the same step as the burst, so nothing ever draws a weave that has no level", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) { const g = wild(seed, 3); let on = 0; run(g, {}, 9, (x) => { if (x.weave) { on++; assert.ok(x.invLevel > 0, `t ${x.time}`); } }); assert.ok(on > 100); assert.equal(g.invOn, false); }
});
test("levels 1 and 2 leave the steering to the rider, and gaps shot by hand pay in full", () => {
  for (const level of [1, 2]) {
    const g = charged(level); run(g, {}, 0.5, (x) => assert.equal(x.weave, null)); const d = g.d; run(g, { steer: 1 }, 0.4); assert.ok(g.d > d + 1.5); assert.equal(g.weave, null);
    const h = charged(level); h.d = 0; run(h, (x) => ({ steer: Math.max(-1, Math.min(1, -x.d)) }), 1); h.d = 0; h.vd = 0; h.chain = null; h.cars = pair({ s: h.s + 40 }, { s: h.s + 42 }); run(h, {}, 1); assert.equal(h.gapsShot, 1); assert.equal(h.smashed, 0); assert.equal(h.chain.mult, 3);
    const b = charged(level); b.s = 1000; let edge = 0; run(b, (x) => { x.inv = 1; return { steer: Math.max(-1, Math.min(1, -x.d * 0.8 + x.track.curve(x.s) * 150)) }; }, 20, (x) => { edge = Math.max(edge, Math.abs(x.d)); }); assert.ok(edge < HALF_ROAD - 1, `level ${level} edge ${edge}`);
  }
});
test("a burst always comes to an end, and pays a big score, not an endless one", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) { const g = wild(seed, 3); let top = 0; run(g, { gas: true, boost: true }, 9, (x) => { if (x.chain && x.invOn) top = Math.max(top, x.chain.pts * x.chain.mult); }); assert.equal(g.drain().some((e) => e.type === "fade"), true, `seed ${seed}`); assert.ok(top < 100000, `${top}`); }
});
test("aim is full only on a line that clears both cars, and drifting off counts against it", () => {
  const at = (d, vd = 0) => { const g = empty(); g.v = 60; g.d = d; g.cars = pair({ s: 90 }, { s: 98 }); g.step({ gas: true, steer: 0.001 }, DT); g.d = d; g.vd = vd; return g.aim(g.shots[0]); };
  assert.equal(at(0), 1); assert.equal(at(0.4), 1); assert.ok(at(0.4, 5) < 1); assert.ok(at(0.8) < 1 && at(0.8) > at(1.5) && at(1.5) > at(2.5)); assert.equal(at(5), 0);
});
test("a car in the way is warned about in time, orange then red, with a way out that works", () => {
  const g = empty(); g.v = 60; g.d = laneD(1); g.cars = [car({ s: 90 })]; let first = null, colors = "", held = 0;
  run(g, (x) => { const w = x.danger; if (w) { first ??= w.time; if (!colors.endsWith(w.hot ? "R" : "O")) colors += w.hot ? "R" : "O"; } return { gas: true }; }, 3); assert.equal(g.crashes, 1); assert.ok(first > 1.2, `first ${first}`); assert.equal(colors, "OR");
  const h = empty(); h.v = 60; h.d = laneD(1); h.cars = [car({ s: 90 })]; run(h, (x) => { const w = x.danger; held = w && x.time - w.since > 0.3 ? Math.sign(w.out - w.d) : 0; return { gas: true, steer: held }; }, 3); assert.equal(h.crashes, 0);
});
test("the warning stays quiet on a clean line: a free lane, a gap, a ramp truck, invincible", () => {
  const quiet = (setup, input = { gas: true }) => { const g = empty(); g.v = 60; setup(g); run(g, input, 2.2, (x) => assert.equal(x.danger, null, `t ${x.time}`)); };
  quiet((g) => { g.d = laneD(0); g.cars = [car({ s: 90 })]; }); quiet((g) => { g.d = 0; g.cars = pair({ s: 60 }, { s: 64 }); }); quiet((g) => { g.d = laneD(1); g.cars = [car({ kind: "ramp", s: 60 })]; });
  quiet((g) => { g.d = laneD(1); g.invOn = true; g.invLevel = 1; g.inv = 1; g.boost = 100; g.cars = [car({ s: 90 })]; }, { gas: true, boost: true });
});
test("the way out leads into the gap beside the car when there is one, and never into another car", () => {
  const g = empty(); g.v = 60; g.d = laneD(1); g.cars = pair({ s: 80 }, { s: 85 }); let out; run(g, { gas: true }, 1, (x) => { if (x.danger && x.shots.length) out ??= x.danger.out; }); assert.ok(Math.abs(out) < 0.3, `gap ${out}`);
  const h = empty(); h.v = 60; h.d = laneD(1); h.cars = [car({ s: 80 }), car({ id: 2, lane: 2, to: 2, d: laneD(2), s: 74, v: 25, kind: "van" })]; h.findShots = () => []; let way; run(h, { gas: true }, 1, (x) => { if (x.danger) way ??= x.danger.out; }); assert.ok(way < laneD(1) - 1, `way ${way}`);
});
test("riding the lit road to a gap fills boost a little, and only while on it", () => {
  const ride = (d, steer = 0, cars = pair({ s: 100 }, { s: 109 })) => { const g = empty(); g.v = 60; g.d = d; g.boost = 20; g.cars = cars; run(g, { gas: true, steer }, 1.2); return g; };
  const on = ride(0); assert.ok(on.filling); assert.ok(on.boost > 27 && on.boost < 31, `boost ${on.boost}`); assert.equal(on.gapsShot, 0);
  assert.equal(ride(laneD(3)).boost, 20); assert.equal(ride(0, 0, []).boost, 20);
  const full = empty(); full.v = 60; full.d = 0; full.boost = 99; full.cars = pair({ s: 100 }, { s: 109 }); run(full, { gas: true }, 1); assert.equal(full.boost, 100);
});
test("boosting on the lit road to a gap uses no boost and still fills a little; off it, boost drains", () => {
  const ride = (d, tank, cars = pair({ s: 100 }, { s: 109 })) => { const g = empty(); g.v = 60; g.d = d; g.boost = tank; g.cars = cars; run(g, { gas: true }, 0.05); const from = g.boost, lit = g.filling; let low = from; run(g, { gas: true, boost: true }, 1, (x) => { low = Math.min(low, x.boost); }); return { g, lit, low, from, up: g.boost - from }; };
  for (const [tank, cars] of [[15], [50], [50, pair({ s: 120 }, { s: 124, v: 28 })]]) { const on = ride(0, tank, cars);   // the last pair is only made by boosting all the way, on more than the tank holds
    assert.ok(on.lit && on.g.filling && on.g.boosting, `tank ${tank}`); assert.equal(on.low >= on.from, true); assert.ok(on.up > 6 && on.up < 10, `up ${on.up}`); assert.equal(on.g.gapsShot, 0); }
  assert.ok(ride(laneD(3), 50).up < -20); assert.ok(ride(0, 50, []).up < -20);
});
test("holding jump in the air saves a jump that would hit a car", () => {
  const go = (jump) => { const g = empty(); g.v = 72; g.d = laneD(1); g.cars = [car({ s: g.s + 60 })]; g.launch(6.2, false); let t = 0; run(g, () => ({ jump: jump && (t += DT) > 0.4 }), 4); return g; };
  assert.equal(go(false).crashes, 1); const g = go(true); assert.equal(g.crashes, 0);
});
test("a tap of jump in the air dodges to a clear spot only when a car is in the way, and boxed in it leaves the brake to do it", () => {
  const go = (cars, tap = true) => { const g = empty(); g.v = 72; g.d = laneD(1); g.cars = cars; g.launch(6.2, false); let i = 0; run(g, () => ({ jump: tap && i++ >= 24 && i < 30 }), 1.7); return { g, dodged: g.drain().filter((e) => e.type === "dodge").length }; };
  const ahead = (lane, id, o = {}) => car({ id, lane, to: lane, d: laneD(lane), s: 60, ...o });
  assert.equal(go([ahead(1, 1)], false).g.crashes, 1);
  const one = go([ahead(1, 1)]); assert.equal(one.dodged, 1); assert.equal(one.g.crashes, 0); assert.ok(Math.abs(one.g.d - laneD(1)) > 1);
  const row = go([ahead(1, 1), ahead(2, 2), ahead(3, 3)]); assert.equal(row.dodged, 1); assert.equal(row.g.crashes, 0);   // the gap between two cars counts as clear
  const clear = go([ahead(3, 1)]); assert.equal(clear.dodged, 0); assert.ok(Math.abs(clear.g.d - laneD(1)) < 0.5);
  const wall = empty(); wall.v = 72; wall.d = laneD(1); wall.cars = [0, 1, 2, 3].map((l) => ahead(l, l + 1, { kind: "truck", s: 75 })); wall.launch(6.2, false); let t = 0; run(wall, () => ({ jump: (t += DT) > 0.2 }), 2.5); assert.equal(wall.crashes, 0);
});
test("the air brake holds after landing until it is let go, without loading a jump, and a press from before take-off does not count", () => {
  const g = empty(); g.v = 72; g.boost = 100; g.launch(6.2, false); run(g, { jump: true, boost: true }, 0.5); assert.ok(g.air && g.braking && !g.boosting); assert.ok(g.v < 50, `v ${g.v}`); assert.equal(g.boost, 100);
  run(g, { jump: true }, 4); assert.equal(g.air, false); assert.equal(g.v, 0); assert.equal(g.charge, 0); run(g, { gas: true }, 0.5); assert.ok(!g.air && !g.braking && g.v > 3);
  run(g, { gas: true, jump: true }, 0.3); assert.ok(g.charge > 0); run(g, { gas: true }, 0.05); assert.equal(g.air, true);
  const h = empty(); h.v = 60; h.step({ jump: true }, DT); h.launch(8, true); const v = h.v; run(h, { jump: true }, 0.5); assert.equal(h.v, v);
  const slow = empty(); slow.v = 12; slow.launch(6.2, false); run(slow, { jump: true }, 0.5); assert.equal(slow.v, 12);
  const inv = empty(); inv.v = 60; inv.stored = 1; inv.step({ burst: true }, DT); inv.launch(6.2, false); run(inv, { jump: true }, 0.5); assert.ok(inv.invOn && inv.v >= 60);
});
test("a quick down-up is a wheelie, a quick up-down a stoppie, and slow or repeated presses are neither", () => {
  const play = (...presses) => { const f = new Flick(); return presses.map(([dir, ms]) => f.press(dir, ms)); };
  assert.deepEqual(play([-1, 0], [1, 120]), [0, 1]); assert.deepEqual(play([1, 0], [-1, 120]), [0, -1]); assert.deepEqual(play([-1, 0], [1, FLICK + 40]), [0, 0]); assert.deepEqual(play([1, 0], [1, 100]), [0, 0]);
  assert.deepEqual(play([1, 0], [-1, 900], [1, 1020]), [0, 0, 1]); assert.deepEqual(play([-1, 0], [1, 100], [-1, 200]), [0, 1, 0]);   // from a held throttle; and the third press starts over
});
test("leaning the other way sets a wheelie or stoppie down without a crash", () => {
  for (const [key, away] of [["wheelie", "brake"], ["stoppie", "gas"]]) { const g = empty(); g.v = 50; run(g, { [key]: true }, 0.05); run(g, {}, 0.1); run(g, { [away]: true }, 2, (x) => { if (!x.manual) x.v = 50; }); assert.equal(g.manual, null); assert.equal(g.crashes, 0); }
});
test("coming out of a wheelie or stoppie is quick, saves a late tip, keeps the chain and does not brake", () => {
  for (const [kind, key, bad] of [["Wheelie", "brake", 1], ["Stoppie", "gas", -1]]) for (const from of [0, 0.5, 0.97]) {
    const g = empty(); g.v = 50; g.trick("360", 200); g.chain.strain = 8; g.startBalance(kind); g.armed = { up: true, down: true }; g.bal = from * bad; let t = 0; while (g.manual && t < 3) { g.step({ [key]: true }, DT); t += DT; }
    assert.equal(g.crashes, 0); assert.equal(g.manual, null); assert.ok(t < 0.45, `${kind} from ${from}: ${t.toFixed(2)} s`); assert.ok(g.chain.t > 2.3); const v = g.v; run(g, { [key]: true }, 0.4); assert.ok(g.v > v - 3, `slowed from ${v} to ${g.v}`);
  }
  const g = empty(); g.v = 50; g.startBalance("Wheelie"); g.armed = { up: true, down: true }; run(g, { brake: true }, 0.6); run(g, {}, 0.05); const v = g.v; run(g, { brake: true }, 0.4); assert.ok(g.v < v - 8, "a new press brakes");
});
test("losing the balance drops the wheel and keeps the chain; only leaning further over, and keeping at it, is a crash", () => {
  for (const [kind, worse, bad] of [["Wheelie", "gas", 1], ["Stoppie", "brake", -1]]) {
    const tip = () => { const g = empty(); g.v = 50; g.trick("360", 200); g.startBalance(kind); g.armed = { up: true, down: true }; g.bal = 0.95 * bad; return g; };
    const a = tip(); run(a, {}, 1); assert.equal(a.crashes, 0); assert.equal(a.manual, null); assert.ok(a.chain); assert.ok(a.drain().some((e) => e.type === "wobble"));
    const b = tip(); run(b, { [worse]: true }, 0.25); assert.equal(b.crashes, 0); run(b, {}, 0.3); assert.equal(b.crashes, 0); assert.equal(b.manual, null);
    const c = tip(); run(c, { [worse]: true }, 1); assert.equal(c.crashes, 1);
  }
});
test("a stoppie slows the bike slowly and evenly, whatever keys are held; a wheelie keeps its speed", () => {
  for (const from of [40, 70, 90]) for (const boost of [false, true]) {
    const g = empty(); g.v = from; g.boost = 100; g.startBalance("Stoppie"); const lost = []; for (let i = 0; i < 4; i++) { const v = g.v; run(g, (x) => { x.bal = 0; return { boost, gas: true }; }, 0.5); lost.push(v - g.v); }
    for (const l of lost) assert.ok(Math.abs(l - lost[0]) < 0.1 && l > 1.5 && l < 2.6, `from ${from}: ${lost}`); assert.equal(g.boost, 100);
  }
  const w = empty(); w.v = 50; w.startBalance("Wheelie"); run(w, (x) => { x.bal = 0; return {}; }, 2); assert.equal(w.v, 50);
});
test("the help leaves a rider in the middle of a lane alone, and a ramp truck keeps its own pull", () => {
  const ride = (cars) => { const g = empty(); g.v = 60; g.d = laneD(1); g.cars = cars; run(g, { gas: true }, 1); return g; }, g = ride(pair({ s: 130 }, { s: 139 }));
  assert.equal(g.shots.length, 1); assert.equal(g.d, ride([]).d);   // same small drift from the bend as on an empty road
  const r = empty(); r.v = 60; r.d = laneD(1) + 0.9; r.cars = pair({ kind: "ramp", s: 45 }, { s: 49 }); const ev = []; run(r, { gas: true }, 2, () => ev.push(...r.drain())); assert.equal(r.crashes, 0); assert.ok(ev.some((e) => e.type === "launch" && e.ramp));
});
test("traffic behind brakes for a stopped bike", () => {
  const g = empty(); g.v = 0; g.s = 100; g.cars = [car({ s: 20 })]; run(g, { brake: true }, 8); assert.equal(g.crashes, 0);
});
test("cars never drive through each other", () => {
  for (const seed of [1, 2, 3, 4]) run(new Game(seed), pilot, 180, (g) => {
    for (const a of g.cars) for (const b of g.cars) if (a.id < b.id && Math.abs(a.d - b.d) < 1.8)
      assert.ok(Math.abs(a.s - b.s) > KINDS[a.kind].hl + KINDS[b.kind].hl - 0.3, `seed ${seed} t=${g.time.toFixed(1)}`);
  });
});
test("the ride never ends: a parked bike can always ride off again", () => {
  const g = run(new Game(1), {}, 120); assert.ok(g.v < 1); const s = g.s; run(g, { gas: true }, 5); assert.ok(g.s > s + 50);
});
test("cells charge boost", () => {
  const g = empty(); g.boost = 0; g.cells = [{ id: 1, s: 30, d: g.d }]; run(g, { gas: true }, 2); assert.equal(g.cellsTaken, 1); assert.equal(g.boost, 20);
});
test("a ten minute ride stays sane", () => {
  for (const seed of [1, 2, 3]) { const g = run(new Game(seed), pilot, 600); assert.ok(g.s > 20000 && Number.isFinite(g.score)); assert.ok(g.topSpeed <= V_BOOST + 0.01); assert.ok(g.cars.length < 60); }
});
test("traffic leaves open lanes: gaps vary instead of settling on the minimum", () => {
  let looks = 0, open = 0, cars = 0;
  for (let seed = 1; seed <= 6; seed++) { let i = 0; run(new Game(seed), pilot, 28, (g) => {
    if (++i < 600 || i % 30) return; const near = g.cars.filter((c) => c.s > g.s && c.s < g.s + 150); looks++; cars += near.length; open += 4 - new Set(near.map((c) => c.lane)).size;
  }); }
  assert.ok(open / looks > 0.5, `open lanes ${open / looks}`); assert.ok(cars / looks > 2 && cars / looks < 7, `cars ${cars / looks}`);
});

// ---- stunts
const TAU = Math.PI * 2;
const hop = (g, input, seconds = 3) => { run(g, { jump: true, gas: true }, 0.6); run(g, { gas: false }, 0.05); let ev = []; run(g, input, seconds, () => { ev.push(...g.drain()); }); return ev; };
test("a ramp truck launches the bike instead of crashing it", () => {
  const g = empty(); g.v = 60; g.cars = [car({ kind: "ramp", s: 60 })]; let top = 0; run(g, { gas: true }, 4, () => { top = Math.max(top, g.z); });
  assert.equal(g.crashes, 0); assert.ok(top > 5 && top < 9.5, `top ${top}`); assert.equal(g.landings, 1); assert.equal(g.z, 0);
});
test("driving into the side of a ramp truck still crashes", () => {
  const g = empty(); g.v = 28; g.cars = [car({ kind: "ramp", s: g.s, d: g.d + 2.2 })]; run(g, { gas: true, steer: 1 }, 1.5); assert.equal(g.crashes, 1);
});
test("holding the throttle through take-off does not flip the bike", () => {
  const g = empty(); g.v = 60; g.cars = [car({ kind: "ramp", s: 60 })]; run(g, { gas: true }, 5, () => assert.equal(g.flip, 0)); assert.equal(g.crashes, 0);
});
test("a finished spin lands clean and pays boost and starts a chain", () => {
  const g = empty(); g.v = 50; g.boost = 0; const ev = hop(g, (x) => ({ steer: x.air && x.spin < TAU * 0.7 ? 1 : 0 })), land = ev.find((e) => e.type === "land");
  assert.equal(land?.run, "360"); assert.equal(land.sketchy, false); assert.ok(g.boost > 10); assert.equal(g.crashes, 0);
});
test("landing half way round bails", () => {
  const g = empty(); g.v = 50; const ev = hop(g, (x) => ({ brake: x.air && x.vz < -3.1 }), 2);
  assert.ok(ev.some((e) => e.type === "crash" && e.bail)); assert.equal(g.landings, 0);
});
const steady = (x) => ({ gas: x.bal < -0.08, brake: x.bal > 0.08 });
test("a chain banks points x multiplier when the rider stops linking", () => {
  const g = empty(); g.v = 50; const ev = hop(g, (x) => ({ steer: x.air && x.spin < TAU * 0.7 ? 1 : 0, superman: x.air && x.vz > -4 }), 6);
  const land = ev.find((e) => e.type === "land"), bank = ev.find((e) => e.type === "bank");
  assert.equal(land.run, "360 + Superman"); assert.equal(bank.mult, 2); assert.equal(bank.total, land.points * 2); assert.equal(g.bestChain, bank.total); assert.equal(g.chain, null);
});
test("repeats inside one chain are worth less", () => { const g = empty(); assert.equal(g.trick("360", 200), 200); assert.equal(g.trick("360", 200), 100); assert.equal(g.chain.mult, 2); });
test("a balanced wheelie keeps the chain open and adds to it; setting it down lets it bank", () => {
  const g = empty(); g.v = 50; g.trick("Near miss", 100); run(g, { nohands: true }, 0.05); assert.equal(g.manual, "Wheelie");
  run(g, steady, 6); assert.equal(g.manual, "Wheelie"); assert.equal(g.chain.mult, 2); assert.ok(g.chain.pts > 700);
  run(g, { ...steady(g), nohands: true }, 0.05); assert.equal(g.manual, null); run(g, {}, 3); assert.equal(g.chain, null); assert.ok(g.bestChain > 1400);
});
test("tapping the wheelie key is not a trick", () => { const g = empty(); g.v = 50; for (let i = 0; i < 10; i++) { run(g, { nohands: true }, 0.05); run(g, {}, 0.05); } assert.equal(g.chain, null); });
test("nobody balances by doing nothing, and tipping over the back loses the chain", () => {
  const g = empty(); g.v = 50; run(g, { nohands: true }, 0.05); run(g, {}, 6); assert.equal(g.manual, null);
  const h = empty(); h.v = 50; h.trick("360", 200); run(h, { nohands: true }, 0.05); run(h, {}, 0.05); let lost = 0; run(h, { gas: true }, 1.2, () => { for (const e of h.drain()) if (e.type === "crash") lost = e.lost; });
  assert.ok(lost >= 200); assert.equal(h.chain, null); assert.equal(h.crashes, 1);
});
test("holding the throttle into a wheelie does not tip it", () => { const g = empty(); g.v = 50; run(g, { gas: true, nohands: true }, 0.4); assert.equal(g.manual, "Wheelie"); assert.ok(Math.abs(g.bal) < 0.6); });
test("balancing gets harder as the chain goes on", () => {
  const hold = (strain) => { let sum = 0; for (let seed = 1; seed <= 20; seed++) { const g = empty(seed); g.v = 50; g.trick("360", 1); g.chain.strain = strain; run(g, { nohands: true }, 0.02); let t = 0; while (g.manual && t < 20) { g.step({}, DT); t += DT; } sum += t; } return sum / 20; };
  const easy = hold(0), hard = hold(20); assert.ok(easy > 1 && hard < easy * 0.85, `${easy} ${hard}`);
});
test("hopping next to the guard rail grinds it, and jumping off links on", () => {
  const g = empty(); g.v = 50; g.d = 8.1; run(g, { jump: true }, 0.4); run(g, {}, 1.6, (x) => { if (x.grind) x.bal = 0; }); assert.equal(g.grind, 1); assert.equal(g.d, 9.3);
  const v = g.v; run(g, { jump: true }, 0.4, (x) => { x.bal = 0; }); run(g, {}, 0.1); assert.equal(g.grind, 0); assert.ok(g.air); run(g, {}, 1.5); assert.ok(Math.abs(g.d) < 7 && g.crashes === 0 && g.v > v - 5); assert.ok(g.chain.names.includes("Rail grind"));
});
test("coming down on a roof bounces instead of crashing", () => {
  const g = empty(); g.v = 28; g.launch(3, false); g.z = 3; g.cars = [car({ s: g.s, v: 28 })]; run(g, {}, 1.5); assert.equal(g.crashes, 0); assert.ok(g.drain().some((e) => e.type === "bounce"));
});
test("ramps keep coming, and the autopilot can ride them", () => {
  let landed = 0; for (const seed of [1, 2, 3]) landed += run(new Game(seed), pilot, 120).landings; assert.ok(landed > 12, `landings ${landed}`);
});
test("ramps work in the middle of a bend, hands off the steering", () => {
  for (const sign of [1, -1]) {
    const g = empty(); let s = 1000; while (g.track.curve(s) * sign < 0.0028) s++;
    g.s = s - 60; g.v = 65; g.d = laneD(1); g.cars = [car({ kind: "ramp", s: g.s + 40 })]; let top = 0; run(g, { gas: true }, 3, () => { top = Math.max(top, g.z); });
    assert.equal(g.crashes, 0); assert.ok(top > 5, `top ${top}`);
  }
});
test("a trick key pressed right at the lip counts", () => {
  const g = empty(); g.v = 60; g.cars = [car({ kind: "ramp", s: 60 })]; let ev = [];
  run(g, (x) => ({ gas: !x.air, brake: (!!x.ramp || x.air) && x.flip < TAU * 0.7 }), 5, () => ev.push(...g.drain())); assert.equal(ev.find((e) => e.type === "land")?.run, "Backflip");
});
test("a straight hop from the shoulder reaches the rail, from an outer lane it does not", () => {
  for (const [d, want] of [[6.8, 1], [-6.8, -1], [laneD(3), 0]]) { const g = empty(); g.v = 50; g.d = d; run(g, { jump: true }, 0.4); run(g, {}, 1.6, (x) => { if (x.grind) x.bal = 0; }); assert.equal(g.grind, want, `from ${d}`); }
});
test("holding A or D in the air is a barrel roll to that side, and it lands clean", () => {
  for (const side of [-1, 1]) {
    const g = empty(); g.v = 50; let peak = 0; const ev = hop(g, (x) => { if (x.air) peak = Math.abs(x.roll) > Math.abs(peak) ? x.roll : peak; return { roll: x.air && Math.abs(x.roll) < TAU * 0.7 ? side : 0 }; }, 1.7), land = ev.find((e) => e.type === "land");
    assert.equal(land?.run, "Barrel roll"); assert.equal(land.sketchy, false); assert.equal(Math.sign(peak), side); assert.equal(g.roll, 0); assert.equal(g.crashes, 0);
  }
});
test("holding boost speeds up the barrel roll, even with an empty tank", () => {
  const turned = (boost, tank) => { const g = empty(); g.v = 50; g.step({}, DT); g.launch(7, false); g.boost = tank; run(g, { roll: 1, boost }, 0.4); return g.roll; };
  assert.ok(turned(true, 100) > turned(false, 100) * 2); assert.equal(turned(true, 0), turned(true, 100));
});
test("landing half way through a barrel roll bails", () => {
  const g = empty(); g.v = 50; const ev = hop(g, (x) => ({ roll: x.air && x.vz < -3.1 ? 1 : 0 }), 2); assert.ok(ev.some((e) => e.type === "crash" && e.bail)); assert.equal(g.roll, 0);
});
test("the roll keys still start a wheelie and a stoppie on the ground, but not when held through a landing", () => {
  for (const [key, kind] of [["wheelie", "Wheelie"], ["stoppie", "Stoppie"]]) { const g = empty(); g.v = 50; run(g, { [key]: true }, 0.05); assert.equal(g.manual, kind); }
  for (const roll of [-1, 1]) { const g = empty(); g.v = 50; run(g, { roll }, 0.2); assert.equal(g.manual, null, "the roll keys are for the air only"); }
  const g = empty(); g.v = 50; g.launch(0.5, false); g.armed.rollL = false; run(g, { roll: -1 }, 0.5); assert.equal(g.air, false); assert.equal(g.manual, null);
});

// ---- invincibility
const straight = (g) => { g.planWeave = () => null; return g; };   // without the weave, to test what a hit does
const tap = (g, input = {}) => { g.step({ ...input, burst: true }, DT); g.step(input, DT); return g; };
const charged = (level = 1) => { const g = empty(); g.v = 60; g.boost = 0; g.stored = level; return tap(g, { gas: true }); };   // a burst that has just started
test("trick points fill the bar, each level costs more than the one before, and nothing starts by itself", () => {
  const [one, two, three] = INV_POINTS, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`); assert.ok(two > one * 2 && three > two * 2);
  const g = empty(); g.earnInv(one / 2); near(g.inv, 0.5); assert.equal(g.stored, 0); g.earnInv(one / 2 + two / 4); assert.equal(g.stored, 1); near(g.inv, 0.25); g.earnInv(two * 0.75); assert.equal(g.stored, 2); near(g.inv, 0);
  g.earnInv(three * 5); assert.deepEqual([g.inv, g.stored], [1, INV_LEVELS]); assert.deepEqual(g.drain().filter((e) => e.type === "stored").map((e) => e.level), [1, 2, 3]); run(g, { gas: true, boost: true }, 3); assert.equal(g.invOn, false);
});
test("one long wheelie does not fill the levels", () => {
  const g = empty(); g.v = 50; g.startBalance("Wheelie"); run(g, (x) => { x.bal = 0; x.d = 0; return {}; }, 60); assert.equal(g.manual, "Wheelie"); assert.ok(g.stored <= 1, `stored ${g.stored}`); assert.ok(g.inv > 0);
});
test("one tap spends everything stored; each level is faster and lasts longer, with no key held and no boost used", () => {
  for (let level = 1; level <= INV_LEVELS; level++) {
    const g = charged(level); assert.deepEqual([g.invOn, g.invLevel, g.stored], [true, level, 0]); let t = 0, top = 0; while (g.invOn && t < 20) { g.step({}, DT); g.d = 0; t += DT; top = Math.max(top, g.v); }
    assert.ok(Math.abs(t - INV_TIMES[level - 1]) < 0.1, `level ${level} lasted ${t}`); assert.equal(top, V_BOOST * INV_SPEED[level - 1]); assert.equal(g.boost, 0); assert.ok(g.v < V_BOOST * 1.15, `ends at ${g.v}`); assert.ok(g.safeT > 1); assert.equal(g.crashes, 0);
  }
});
test("tricks in a burst cannot stretch it, the part of a bar left over is kept, and a tap with nothing stored does nothing", () => {
  const g = empty(); g.v = 60; g.stored = 1; g.inv = 0.4; tap(g); for (let t = 0; t < INV_TIMES[0] + 0.1 && g.invOn; t += DT) { g.earnInv(INV_POINTS[2]); g.step({}, DT); } assert.equal(g.invOn, false); assert.equal(g.stored, 0); assert.ok(Math.abs(g.inv - 0.4) < 1e-9);
  g.drain(); tap(g); assert.equal(g.invOn, false); assert.deepEqual(g.drain().map((e) => e.type), ["empty"]);
});
test("a tap in the air waits for the landing, and a crash loses everything stored", () => {
  const g = empty(); g.v = 60; g.stored = 2; g.launch(5, false); tap(g); assert.equal(g.invOn, false); run(g, {}, 2); assert.equal(g.invOn, true); assert.equal(g.invLevel, 2);
  const h = empty(); h.v = 60; h.d = laneD(1); h.stored = 3; h.inv = 1; h.cars = [car({ s: 40 })]; run(h, { gas: true }, 1.5); assert.equal(h.crashes, 1); assert.deepEqual([h.stored, h.inv], [0, 0]);
});
test("an invincible bike knocks cars away and cannot bail, and crashes again once it runs out", () => {
  const g = straight(charged()); g.cars = [car({ s: g.s + 30 })]; run(g, {}, 1.5); assert.equal(g.crashes, 0); assert.equal(g.smashed, 1); assert.equal(g.cars.length, 0);
  const h = charged(); h.launch(3, false); h.roll = Math.PI; h.z = 0.01; h.vz = -1; run(h, { boost: true }, 0.1); assert.equal(h.crashes, 0); assert.equal(h.air, false);
  const w = charged(); w.startBalance("Wheelie"); w.bal = 0.999; run(w, { boost: true, gas: true }, 0.8); assert.equal(w.crashes, 0);
  run(g, {}, 7); g.d = laneD(1); g.v = 60; g.vd = 0; g.cars = [car({ s: g.s + 30 })]; run(g, { gas: true }, 1.5); assert.equal(g.crashes, 1); assert.equal(g.inv, 0);
});
test("a boosted backflip does not brake the bike", () => { const g = empty(); g.v = 60; g.boost = 100; g.step({}, DT); g.launch(8, false); run(g, { boost: true, brake: true }, 0.8); assert.ok(g.v > 60); });
test("every bend can still be held at invincible speed", () => {
  const g = straight(charged()); g.s = 1000; let edge = 0; run(g, (x) => { x.inv = 1; return { steer: Math.max(-1, Math.min(1, -x.d * 0.8 + x.track.curve(x.s) * 150)) }; }, 30, (x) => { edge = Math.max(edge, Math.abs(x.d)); });
  assert.ok(edge < HALF_ROAD - 1, `edge ${edge}`); assert.equal(g.crashes, 0); assert.equal(g.v, V_BOOST * INV_SPEED[0]);
});
test("at level three the bike still hits every car, cell and ramp in its way", () => {
  for (let i = 0; i < 12; i++) {
    const g = straight(charged(3)); g.v = V_BOOST * INV_SPEED[2]; g.boost = 50; g.s = 0; g.cars = [car({ s: 150 + i, d: g.d })]; g.cells = [{ id: 7, s: 190 + i, d: g.d }]; run(g, {}, 1.3);
    assert.equal(g.smashed, 1); assert.equal(g.cellsTaken, 1);
    const h = straight(charged(3)); h.v = V_BOOST * INV_SPEED[2]; h.s = 0; h.cars = [car({ kind: "ramp", s: 150 + i, d: h.d })]; run(h, {}, 1.05); assert.equal(h.air, true); assert.equal(h.smashed, 0);
  }
});
