// The touch mapping, and whole moves played through it against the real rules.
import test from "node:test";
import assert from "node:assert/strict";
import { mapTouch } from "./touch.js";
import { Game, laneD } from "./sim.js";

const DT = 1 / 60, TAU = Math.PI * 2, ground = {}, air = { air: true }, manual = { manual: "Wheelie" }, rail = { grind: 1 };
const pick = (o, ...k) => k.map((n) => o[n]);
const empty = () => { const g = new Game(1); g.spawn = () => {}; g.cars = []; g.cells = []; g.safeT = 0; g.v = 60; return g; };
const run = (g, thumbs, seconds) => { const ev = []; for (let t = 0; t < seconds; t += DT) { g.step(mapTouch(typeof thumbs === "function" ? thumbs(g) : thumbs, g), DT); ev.push(...g.drain()); } return ev; };

test("riding: automatic throttle, analog lean, pull down to brake", () => {
  assert.deepEqual(pick(mapTouch({}, ground), "gas", "brake", "steer"), [true, false, 0]);
  assert.equal(mapTouch({ x: 0.1 }, ground).steer, 0); assert.ok(Math.abs(mapTouch({ x: 1 }, ground).steer - 1) < 1e-9);
  const half = mapTouch({ x: -0.5 }, ground).steer; assert.ok(half < -0.3 && half > -0.6);
  assert.deepEqual(pick(mapTouch({ y: -0.9 }, ground), "gas", "brake"), [false, true]);
  assert.equal(mapTouch({ x: 0.75, y: -0.65 }, ground).brake, false, "a hard lean with a sagging thumb is not a brake");
});
test("in the air the stick spins and flips, and a resting thumb does nothing", () => {
  assert.deepEqual(pick(mapTouch({ x: 0.3, y: -0.3 }, air), "steer", "gas", "brake"), [0, false, false]);
  assert.equal(mapTouch({ x: 0.8 }, air).steer, 1); assert.equal(mapTouch({ y: 0.8 }, air).gas, true); assert.equal(mapTouch({ y: -0.8 }, air).brake, true);
});
test("wheelies balance with up and down, rails with left and right", () => {
  assert.deepEqual(pick(mapTouch({}, manual), "gas", "brake"), [false, false]); assert.equal(mapTouch({ y: 0.5 }, manual).gas, true); assert.equal(mapTouch({ y: -0.5 }, manual).brake, true);
  assert.equal(mapTouch({ x: -0.5 }, rail).steer, -1);
});
test("buttons map to jump, boost and the two trick keys", () => assert.deepEqual(pick(mapTouch({ jump: true, boost: true, q: true }, ground), "jump", "boost", "roll"), [true, true, -1]) || assert.equal(mapTouch({ e: true }, ground).roll, 1));
test("played: a ramp backflip lands, and the automatic throttle does not flip the bike", () => {
  const ramp = (g) => ({ id: 1, kind: "ramp", lane: 1, to: 1, s: g.s + 60, d: laneD(1), v: 28, ahead: true, blink: 0, turnT: 0, tint: 0 });
  const g = empty(); g.cars = [ramp(g)]; assert.equal(run(g, (x) => ({ y: x.air && x.flip < TAU * 0.7 ? -1 : 0 }), 5).find((e) => e.type === "land")?.run, "Backflip"); assert.equal(g.crashes, 0);
  const h = empty(); h.cars = [ramp(h)]; let flip = 0; run(h, (x) => { flip = Math.max(flip, Math.abs(x.flip)); return {}; }, 5); assert.equal(flip, 0); assert.equal(h.landings, 1);
});
test("played: tap for a wheelie, balance it, set it down, chain banks", () => {
  const g = empty(); run(g, { q: true }, 0.05); assert.equal(g.manual, "Wheelie"); run(g, (x) => ({ y: x.bal > 0.08 ? -0.7 : x.bal < -0.08 ? 0.7 : 0 }), 5); assert.equal(g.manual, "Wheelie");
  run(g, { q: true }, 0.05); assert.equal(g.manual, null); assert.ok(run(g, {}, 3).some((e) => e.type === "bank"));
});
test("played: the trick buttons barrel roll in the air, and boost makes it faster", () => {
  const turned = (o) => { const g = empty(); g.boost = 100; run(g, {}, 0.05); g.launch(8, false); run(g, o, 0.3); return g.roll; };
  assert.ok(turned({ q: true }) < -1.5); assert.ok(turned({ e: true }) > 1.5); assert.ok(turned({ e: true, boost: true }) > turned({ e: true }) * 2);
});
test("played: the jump button jumps, and pressed again in the air it brakes", () => {
  const g = empty(); run(g, { jump: true }, 0.4); run(g, {}, 0.1); assert.equal(g.air, true); assert.equal(g.v > 55, true); run(g, { jump: true }, 0.4); assert.ok(g.braking && g.v < 45, `v ${g.v}`);
});
