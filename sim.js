// Halcyon Night Run rules. No rendering, no DOM, no wall clock: step(input, dt) advances the game and queues events.
// Road coordinates: s = metres along the centreline, d = metres right of it. World is Y-up; heading 0 drives along +X.
export const LANE_W = 3.6, LANES = 4, HALF_ROAD = 8.3, SECTOR = 2000, V_MAX = 72, V_BOOST = 92;
export const BIKE = { hw: 0.32, hl: 1.25 };
export const KINDS = { sedan: { hw: 0.93, hl: 2.25 }, van: { hw: 1.0, hl: 2.6 }, truck: { hw: 1.25, hl: 5.5 }, ramp: { hw: 1.25, hl: 5.5 } };
const ROOF = { sedan: 1.36, van: 2.14, truck: 3.5, ramp: 2.4 };
// ramp truck deck: rises from z0 at the tail (x0) to z1 at the lip (x1), measured from the truck centre
export const RAMP = { x0: -5.5, x1: 2.6, z0: 0.15, z1: 2.4 };
export const AIR_G = 10, SPIN_RATE = 7.4, FLIP_RATE = 7, ROLL_RATE = 7.4, ROLL_BOOST = 3.2;   // m/s^2, rad/s x3, roll speed-up while the boost key is held
export const AIR_BRAKE = 60, AIR_SLOWEST = 15, DODGE_V = 18;   // m/s lost per second while jump is held in the air, the speed it stops at, and how fast a dodge goes sideways
export const NOSE_SLOW = 4;   // m/s lost per second in a stoppie, the whole way
export const TIP_GRACE = 0.4;   // seconds of leaning the wrong way at the very edge before a wheelie or stoppie is a crash
export const RAIL = { d: 9.3, z: 0.87 }, CHAIN_TIME = 2.5;   // guard rail line; seconds on the ground before a chain banks
export const INV_POINTS = [2500, 6000, 15000], INV_HELD = 0.25, INV_LEVELS = 3, INV_TIMES = [4, 6, 8], INV_SPEED = [1.25, 1.5, 2];   // trick points for each level on top of the one before, so level 1 comes often and level 3 hardly ever; how much of the points for holding a wheelie or grind count, or one long wheelie would fill it all; levels that can be stored; seconds a burst lasts and what it multiplies boost speed by, for each level
export const GAP_POINTS = 400, GAP_TIGHT = 200, GAP_VIEW = 260, GAP_LEAD = 0.13, GAP_FILL = 8, GAP_CATCH = 1.4, GAP_CATCH_BOOST = 1.7;   // shooting a gap: base points, extra for the tightest, metres ahead a gap is marked, metres from its line where the steering help starts, and the same while boosting (a lane centre is 1.8 away); GAP_LEAD: seconds before a gap that a clean line starts the close-up; GAP_FILL: boost per second for riding the lit road to a gap, where boosting uses none
export const WEAVE = { dt: 0.05, steps: 24, cell: 0.5, half: 15, moves: 3, every: 0.04 };   // the invincible weave: plan step (s), steps ahead, grid (m), cells each side, cells per step sideways, seconds between plans
export const DANGER = { warn: 1.5, now: 0.7 };   // seconds before a hit that the lane turns orange, then red
const TAU = Math.PI * 2;
export const laneD = (lane) => (lane - (LANES - 1) / 2) * LANE_W;
const LANE_V = [31, 28, 25, 22];   // fast lane on the left
const VIEW = 420, BEHIND = 70, G = 9.81;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const near = (x, to, step) => x + clamp(to - x, -step, step);

export function rng(seed) {   // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Endless centreline. Heading is a bounded sum of sines, so the road can never curl back over itself.
export class Track {
  constructor(seed) {
    const r = rng(seed); this.p = [0, 1, 2].map(() => r() * 6.28); this.DS = 4;
    this.xs = [0]; this.zs = [0];
  }
  heading(s) {
    const t = clamp(s / 700, 0, 1), w = t * t * (3 - 2 * t);   // straight at the start line
    return w * (0.6 * Math.sin(s / 300 + this.p[0]) + 0.28 * Math.sin(s / 140 + this.p[1]));
  }
  curve(s) { return this.heading(s - 0.5) - this.heading(s + 0.5); }   // 1/m, + bends right
  height(s) { const w = clamp(s / 500, 0, 1); return w * (5 * Math.sin(s / 170 + this.p[2]) + 3 * Math.sin(s / 95)); }
  at(s, d = 0) {
    const DS = this.DS, i = Math.max(0, Math.floor(s / DS));
    while (this.xs.length < i + 2) {
      const n = this.xs.length - 1, h = this.heading((n + 0.5) * DS);
      this.xs.push(this.xs[n] + Math.cos(h) * DS); this.zs.push(this.zs[n] - Math.sin(h) * DS);
    }
    const u = s / DS - i, h = this.heading(s);   // u < 0 extrapolates behind the start line
    return {
      x: this.xs[i] + (this.xs[i + 1] - this.xs[i]) * u + Math.sin(h) * d,
      z: this.zs[i] + (this.zs[i + 1] - this.zs[i]) * u + Math.cos(h) * d,
      y: this.height(s), h, slope: (this.height(s + 1) - this.height(s - 1)) / 2,
    };
  }
}

export class Game {
  constructor(seed = 1) {
    this.track = new Track(seed); this.rand = rng(seed ^ 0x9e3779b9);
    Object.assign(this, {
      time: 0, s: 0, d: laneD(1), v: 24, vd: 0, lean: 0, accel: 0, steer: 0,
      boost: 30, boosting: false, score: 0, holds: {}, chain: null, manual: null, grind: 0, bal: 0, balT: 0, wasManual: false, wasNose: false, sector: 1,
      nearMisses: 0, cellsTaken: 0, crashes: 0, topSpeed: 0, bestChain: 0,
      inv: 0, invOn: false, invLevel: 0, stored: 0, kept: 0, coast: false, wantBurst: false, wasBurst: false, wasJump: false, airBrake: false, dodge: null, dodgeT: 0, smashed: 0, wrecked: new Map(),
      shots: [], squeeze: null, slowId: null, threading: null, filling: false, danger: null, weave: null, weaveT: 0, weaveGaps: 0, gapsShot: 0, crashT: 0, safeT: 2, scrapeT: 0, cars: [], cells: [], events: [], nextCell: 220, nextId: 1, gaps: [],
      air: false, z: 0, vz: 0, charge: 0, spin: 0, flip: 0, roll: 0, grabs: {}, grab: null, armed: {}, ramp: null, wheelie: 0, nextRamp: 160, landings: 0,
    });
    this.spawn();
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  spawn() {
    const r = this.rand, hard = Math.min(1, (this.sector - 1) / 6);
    for (let lane = 0; lane < LANES; lane++) {
      let front = this.s + 60;
      for (const c of this.cars) if (c.lane === lane) front = Math.max(front, c.s);
      for (; ;) {
        // roll each gap once and keep it until it is used: re-rolling every step would always settle on the shortest gap
        const s = front + (this.gaps[lane] ??= (60 - 15 * hard) + r() * (210 - 60 * hard));
        if (s > this.s + VIEW) break;
        this.gaps[lane] = undefined;
        const roll = r(), isRamp = s > this.nextRamp, kind = isRamp ? "ramp" : roll < 0.6 ? "sedan" : roll < 0.83 || lane === 0 ? "van" : "truck";
        if (isRamp) this.nextRamp = s + 260 + r() * 260;
        this.cars.push({ id: this.nextId++, kind, lane, s, d: laneD(lane), v: LANE_V[lane], tint: r(), ahead: true, blink: 0, turnT: 0, to: lane });
        front = s;
      }
    }
    while (this.nextCell < this.s + VIEW) {
      this.cells.push({ id: this.nextId++, s: this.nextCell, d: laneD(Math.floor(r() * LANES)) });
      this.nextCell += 170 + r() * 130;
    }
  }

  // ---- the chain: every trick adds its points and one step of multiplier. Points x multiplier are banked when the rider
  // goes CHAIN_TIME without linking anything, and lost in a crash. Air time, manuals and grinds stop the clock.
  trick(name, points, { mult = 1 } = {}) {
    const c = (this.chain ||= { pts: 0, mult: 0, names: [], seen: {}, strain: 0, t: 0 }), times = (c.seen[name] = (c.seen[name] || 0) + 1);
    const worth = Math.round(points / times);   // repeats inside one chain are worth less each time
    c.pts += worth; c.mult += mult; c.names.push(name); c.t = CHAIN_TIME; this.earnInv(worth); return worth;
  }
  // ---- invincibility: trick points fill the bar (inv 0..1), and each full bar is stored as a level, up to INV_LEVELS. A tap of
  // burst spends everything stored at once: the higher the level, the faster and the longer. It needs no key held and cannot be
  // stretched or refilled, so inv then counts down from 1. Crashing loses the bar and everything stored.
  earnInv(points) {
    if (this.invOn || this.stored >= INV_LEVELS) return;
    while (points > 0 && this.stored < INV_LEVELS) {
      const cost = INV_POINTS[this.stored], need = (1 - this.inv) * cost; if (points < need) { this.inv += points / cost; break; }
      points -= need; this.inv = 0; this.stored++; this.emit("stored", { level: this.stored });
    }
    if (this.stored >= INV_LEVELS) this.inv = 1;
  }
  askBurst(tapped) {   // a tap in the air, on a ramp or on a rail waits until the bike is back on the road
    if (tapped && !this.invOn && this.crashT <= 0) { if (this.stored) this.wantBurst = true; else this.emit("empty"); }
    if (!this.wantBurst || this.air || this.ramp || this.grind || this.crashT > 0) return;
    this.wantBurst = false; this.endBalance(); this.kept = this.stored < INV_LEVELS ? this.inv : 0; this.invLevel = this.stored; this.stored = 0; this.invOn = true; this.inv = 1; this.emit("invincible", { level: this.invLevel });
  }
  get burstLeft() { return this.invOn ? this.inv * INV_TIMES[this.invLevel - 1] : 0; }   // seconds
  drainInv(dt) {
    if (!this.invOn) return;
    this.inv = Math.max(0, this.inv - dt / INV_TIMES[this.invLevel - 1]); if (!this.inv) { this.invOn = false; this.invLevel = 0; this.weave = null; this.inv = this.kept; this.kept = 0; this.safeT = Math.max(this.safeT, 1.5); this.emit("fade"); }
  }
  bank() {
    const c = this.chain; if (!c) return; this.chain = null; if (!c.mult) c.mult = 1;
    const total = Math.round(c.pts * c.mult); this.score += total; this.bestChain = Math.max(this.bestChain, total);
    const boost = Math.min(40, Math.round(total / 250)); this.boost = Math.min(100, this.boost + boost); this.emit("bank", { total, mult: c.mult, count: c.names.length, boost });
  }

  // Manuals ("Wheelie" / "Stoppie") and rail grinds share one balance needle, bal -1..1. It runs away from the middle by
  // itself, faster the longer this chain has been balancing. Wheelie and stoppie: gas pushes it up, brake pulls it down.
  // Grind: steering moves it. Falling to the safe side just ends the move, falling to the other side is a bail.
  startBalance(kind, side = 0) {
    this.manual = side ? null : kind; this.grind = side; this.balT = 0; this.bal = (this.rand() - 0.5) * 0.3; this.phase = this.rand() * TAU; this.armed = {}; this.counted = false; this.held = 0; this.tip = 0;
    if (side) { this.trick(kind, 200); this.counted = true; this.emit("grind", { side }); }
  }
  endBalance() { this.manual = null; this.grind = 0; if (this.chain) this.chain.t = CHAIN_TIME; }
  balance(input, dt) {
    const kind = this.manual || "Rail grind", keys = { up: this.grind ? input.steer > 0 : input.gas, down: this.grind ? input.steer < 0 : input.brake };
    for (const k in keys) { if (!keys[k]) this.armed[k] = true; keys[k] &&= !!this.armed[k]; }
    const safe = this.manual === "Wheelie" ? -1 : 1, out = !this.grind && (safe < 0 ? keys.down : keys.up);   // coming out is meant to be easy: the key that sets the wheel down pulls hard, needs only a little past level, and always saves a tip
    this.balT += dt; if (this.chain) this.chain.strain += dt;
    const hard = Math.min(1.6, (this.chain ? this.chain.strain : this.balT) * 0.07), wobble = Math.sin(this.time * 2.3 + this.phase) + 0.6 * Math.sin(this.time * 5.1 + this.phase * 2);
    this.bal += (this.bal * (0.9 + hard) + wobble * (0.3 + 0.25 * hard) + ((keys.up ? 1 : 0) - (keys.down ? 1 : 0)) * (2.4 + hard) * (out ? 1.8 : 1)) * dt;
    this.boost = Math.min(100, this.boost + (this.grind ? 10 : 6) * dt);
    // a manual joins the chain once it has been held for a moment, so tapping the key is not a trick
    this.held += dt; if (!this.counted && this.held > 0.5) { this.trick(kind, 100); this.counted = true; }
    if (this.counted && this.chain) { const pts = (this.grind ? 220 : 120) * dt; this.chain.pts += pts; this.earnInv(pts * INV_HELD); }
    if (out && this.bal * safe > 0.3) { this.endBalance(); this.coast = safe < 0; return; }
    if (out) this.bal = clamp(this.bal, -0.98, 0.98);
    if (Math.abs(this.bal) >= 1) {
      const bad = this.grind || -safe;   // over the back, over the bars, off the outside of the rail
      if (!this.grind && Math.sign(this.bal) === bad && !this.invOn) {   // a lost wheelie favours the rider: the wheel drops back down. Only leaning further over, and keeping at it, is a crash
        if (!(safe < 0 ? keys.up : keys.down)) { this.endBalance(); this.emit("wobble"); return; }
        this.bal = 0.99 * bad; if ((this.tip += dt) < TIP_GRACE) return;
      }
      if (Math.sign(this.bal) === bad && !this.invOn) this.crash({ v: this.v }, true);
      else if (this.grind) this.hopOff(1.5); else this.endBalance();
    } else if (this.manual && this.v < 8) this.endBalance();
  }
  hopOff(vz) { const side = this.grind; this.endBalance(); this.launch(vz, false); this.d = side * HALF_ROAD; this.vd = -side * 7; }

  // ---- stunts. In the air the steering and throttle keys turn into spin and flip; a key only counts once it has been
  // let go since shortly before take-off, so holding the throttle over a ramp does not throw a front flip.
  launch(vz, ramp) {
    const armed = {}; for (const k in this.holds) armed[k] = this.holds[k] < 0.35;   // a press just before the lip still counts
    Object.assign(this, { air: true, vz, spin: 0, flip: 0, roll: 0, grabs: {}, grab: null, armed, ramp: null, charge: 0, wheelie: 0 }); this.emit("launch", { ramp });
  }
  tricks() {   // names and points of what has been completed in this jump
    const out = [], turns = (a) => Math.floor((Math.abs(a) + 0.35) / TAU), n = turns(this.spin), f = turns(this.flip), r = turns(this.roll);
    if (n) out.push([`${n * 360}`, 200 * n * n]);
    if (f) out.push([(f > 1 ? ["", "", "Double ", "Triple "][Math.min(f, 3)] : "") + (this.flip > 0 ? "Backflip" : "Frontflip"), 300 * f * f]);
    if (r) out.push([["Barrel roll", "Double barrel roll", "Triple barrel roll", "Quad barrel roll"][r - 1] || `${r}× barrel roll`, 250 * r * r]);
    for (const [name, t] of Object.entries(this.grabs)) if (t > 0.25) out.push([name, Math.round((100 + 250 * t) / 10) * 10]);
    return out;
  }
  fly(input, dt) {
    const keys = { left: input.steer < 0, right: input.steer > 0, gas: input.gas, brake: input.brake, rollL: input.roll < 0, rollR: input.roll > 0 }, on = {};
    for (const k in keys) { if (!keys[k]) this.armed[k] = true; on[k] = keys[k] && this.armed[k]; }
    // hold to rotate; let go and the bike settles: past a third of a turn it finishes the turn, otherwise it comes back
    const turn = (a, dir, rate) => {
      if (dir) return a + dir * rate * dt;
      const whole = Math.trunc(a / TAU), part = a / TAU - whole, goal = (whole + (Math.abs(part) > 1 / 3 ? Math.sign(part) : 0)) * TAU;
      return near(a, goal, rate * 0.9 * dt);
    };
    this.spin = turn(this.spin, (on.right ? 1 : 0) - (on.left ? 1 : 0), SPIN_RATE);
    this.flip = turn(this.flip, (on.brake ? 1 : 0) - (on.gas ? 1 : 0), FLIP_RATE);
    this.roll = turn(this.roll, (on.rollR ? 1 : 0) - (on.rollL ? 1 : 0), ROLL_RATE * (input.boost ? ROLL_BOOST : 1));   // the key alone is enough, even with an empty tank
    this.grab = input.superman ? "Superman" : input.nohands ? "No-hander" : null;
    if (this.grab) this.grabs[this.grab] = (this.grabs[this.grab] || 0) + dt;
    this.vz -= AIR_G * dt; this.z += this.vz * dt;
    // coming down along the guard rail: land on it and grind
    if (this.vz < 0 && this.z <= RAIL.z + 0.15 && this.z > 0.3 && Math.abs(this.d) > 7.6 && this.v > 12) { const side = Math.sign(this.d); if (this.land()) this.startBalance("Rail grind", side); }
    else if (this.z <= 0) this.land();
  }
  land() {   // false when it ends in a bail
    const off = (a) => Math.abs(a - Math.round(a / TAU) * TAU), miss = Math.max(off(this.spin), off(this.flip), off(this.roll)), list = this.tricks();
    const grab = this.grab; this.air = false; this.z = 0; this.vz = 0; this.grab = null; this.spin = this.flip = this.roll = 0;
    if (miss > 0.85 && !this.invOn) { this.crash({ v: this.v }, true); return false; }
    this.landings++; if (this.chain) this.chain.t = CHAIN_TIME;
    if (!list.length) { this.emit("touch"); return true; }
    const sketchy = miss > 0.4 || !!grab;   // messy landing: half the points and no multiplier
    let base = 0; for (const [name, points] of list) base += this.trick(name, points * (sketchy ? 0.5 : 1), { mult: sketchy ? 0 : 1 });
    const boost = Math.round(Math.min(50, 8 + base * list.length / 30)); this.boost = Math.min(100, this.boost + boost); if (!sketchy) this.v = Math.max(this.v, Math.min(V_BOOST, this.v + 5));
    this.emit("land", { run: list.map((t) => t[0]).join(" + "), points: base, boost, sketchy }); return true;
  }

  // input: { steer -1..1 (+ right), gas, brake, boost, jump, roll -1..1 (+ right), nohands, superman }. On the
  // ground a tap of wheelie or nohands starts or ends a wheelie, and a tap of stoppie or superman a stoppie.
  step(input, dt) {   // very fast rides are cut into short steps, so the bike cannot jump past a car, a cell or a ramp
    const n = Math.max(1, Math.ceil(this.v * dt / 2)); for (let i = 0; i < n; i++) this.tick(input, dt / n);
  }
  tick(input, dt) {
    if (!input.brake) this.coast = false; else if (this.coast) input = { ...input, brake: false };   // the press that set a wheelie down is not also the brake
    this.time += dt; this.askBurst(!!input.burst && !this.wasBurst); this.wasBurst = !!input.burst;
    const down = { left: input.steer < 0, right: input.steer > 0, gas: input.gas, brake: input.brake, rollL: input.roll < 0, rollR: input.roll > 0 };
    for (const k in down) this.holds[k] = down[k] ? (this.holds[k] || 0) + dt : 0;
    const power = this.crashT <= 0;
    // jump pressed in the air darts aside if a car is in the way. It is also the brake, and it stays the brake after landing until it is let go. A press from before take-off does not count
    if (!input.jump || !power) this.airBrake = false; else if (this.air && !this.wasJump) { this.airBrake = true; if (!this.invOn && this.safeT <= 0) { this.dodge = this.findDodge(); if (this.dodge !== null) this.dodgeT = 0.6, this.emit("dodge", { side: Math.sign(this.dodge - this.d) }); } }
    this.wasJump = !!input.jump; const braking = this.braking = this.airBrake && !this.invOn && !this.grind;
    this.safeT = Math.max(0, this.safeT - dt); this.scrapeT = Math.max(0, this.scrapeT - dt);

    // speed
    const v0 = this.v;
    const wasBoosting = this.boosting;
    const nose = this.manual === "Stoppie" && !this.invOn;   // the front brake is on, so no boost
    this.boosting = !!(power && !nose && !braking && (input.boost || this.invOn) && (this.air || this.manual || this.grind || !input.brake) && (this.invOn || this.boost > (wasBoosting ? 0 : 10)));
    if (this.boosting && !wasBoosting) this.emit("boost");
    const surge = this.invOn && this.boosting ? 1 + (INV_SPEED[this.invLevel - 1] - 1) * Math.min(1, this.burstLeft) : 1, top = V_BOOST * surge;
    if (this.crashT <= 0 && this.v > top) this.v = Math.max(top, this.v - Math.max(35, (this.v - V_BOOST) / 0.3) * dt);   // a burst slows down over its last second
    if (this.crashT > 0) {
      this.v = Math.max(0, this.v - 60 * dt); this.crashT -= dt;
      if (this.crashT <= 0) this.respawn();
    } else if (braking) this.v = Math.min(this.v, Math.max(this.air ? AIR_SLOWEST : 0, this.v - (this.air ? AIR_BRAKE : 33.8) * dt));
    else if (nose) this.v = Math.max(0, this.v - NOSE_SLOW * dt);
    else if ((this.air || this.manual || this.grind) && !this.boosting) {   // the throttle and brake keys are busy; a rail pulls the bike along
      if (this.grind) this.v = near(this.v, Math.max(this.v, V_MAX), 5 * dt);
    } else if (input.brake && !this.air && !this.manual && !this.grind) this.v = Math.max(0, this.v - 33.8 * dt);
    else if (this.boosting) { this.v = Math.max(this.v, Math.min(top, this.v + (this.invOn ? 40 : 26) * surge * dt)); if (!this.invOn && !this.filling) this.boost = Math.max(0, this.boost - 26 * dt); }   // boosting is free on the lit road to a gap
    else if (this.v > V_MAX) this.v = Math.max(V_MAX, this.v - 9 * dt);
    else if (power && input.gas) this.v = Math.min(V_MAX, this.v + 17 * (1 - 0.8 * this.v / V_MAX) * dt);
    else this.v = Math.max(0, this.v - (1.5 + 0.002 * this.v * this.v) * dt);
    this.accel = (this.v - v0) / dt; this.topSpeed = Math.max(this.topSpeed, this.v);

    // the last level only: the bike picks its own line through the traffic, and the steering keys just lean on that choice. Below it the rider steers
    const steerKey = this.crashT > 0 ? 0 : clamp(input.steer || 0, -1, 1), weaving = this.invLevel >= INV_LEVELS && this.crashT <= 0 && !this.air && !this.grind && !this.ramp && (this.boosting || this.v > V_BOOST);
    if (!this.invOn) this.weaveGaps = 0; if (!weaving) this.weave = null; else if (!this.weave || (this.weaveT -= dt) <= 0) { this.weave = this.planWeave(steerKey); this.weaveT = WEAVE.every; } else this.weave.t += dt;
    // steering: a lateral speed target, plus the push toward the outside of the bend that the player has to hold against
    const k = this.track.curve(this.s), steer = this.crashT > 0 || this.air || this.grind ? 0 : clamp(input.steer || 0, -1, 1);
    this.steer = near(this.steer, steer, 6 * dt);
    const grip = (5 + 0.12 * Math.min(this.v, V_BOOST * 2)) * Math.min(1, this.v / 12) * (this.manual ? 0.7 : 1), push = this.air ? 0 : 0.28 * Math.min(this.v, V_BOOST) ** 2 * k;   // capped, or no bend could be held at invincible speed
    this.vd += (this.steer * grip - push + (this.air ? this.railPull() : this.gapPull(push) ?? this.rampPull(push)) - this.vd) * Math.min(1, (this.air ? 1.5 : 7) * dt);
    if (this.weave) { this.vd += (clamp((this.weaveAt(this.weave.t + 0.07) - this.d) / 0.07, -34, 34) - this.vd) * Math.min(1, 26 * dt); this.steer = near(this.steer, clamp(this.vd / 14, -1, 1), 14 * dt); }
    // a dodge holds its line until shortly after landing, so a bend does not push the bike back into the car. Steering takes over at once
    if (this.dodge !== null && (!power || this.grind || this.ramp || (!this.air && (input.steer || (this.dodgeT -= dt) <= 0)))) this.dodge = null;
    if (this.dodge !== null) { const left = this.dodge - this.d; this.vd += (clamp(left / 0.06, -DODGE_V, DODGE_V) - this.vd) * Math.min(1, 25 * dt); }
    this.d += this.vd * dt;
    const lean = this.dodge !== null ? clamp(this.vd * 0.04, -0.7, 0.7) : this.air ? 0 : this.weave ? clamp(this.vd * 0.055, -0.95, 0.95) : clamp(Math.atan(this.v * this.v * k / (1.7 * G)) + this.steer * 0.55 * Math.min(1, this.v / 15), -0.95, 0.95);
    this.lean += (lean - this.lean) * Math.min(1, (this.weave ? 16 : 7) * dt);
    if (this.grind) { this.d = this.grind * RAIL.d; this.vd = 0; this.z = RAIL.z; }
    else if (this.air) this.d = clamp(this.d, -RAIL.d, RAIL.d);
    else if (Math.abs(this.d) > HALF_ROAD) {
      const side = Math.sign(this.d); this.d = side * HALF_ROAD; this.vd = -side * 1.5;
      this.v *= Math.exp(-1.6 * dt);
      if (this.scrapeT <= 0 && this.v > 8) { this.v *= 0.9; this.scrapeT = 0.35; if (this.manual) this.endBalance(); this.emit("scrape", { side }); }
    }
    const ds = this.v * dt / (1 - this.d * k); this.s += ds;

    // stunts: hold jump to load the suspension, let go to pop
    const grounded = !this.air && !this.ramp && this.crashT <= 0, keyQ = !!(input.nohands || input.wheelie), keyE = !!(input.superman || input.stoppie), tapQ = keyQ && !this.wasManual, tapE = keyE && !this.wasNose;
    this.wasManual = keyQ; this.wasNose = keyE;
    if (this.air) this.fly(input, dt);
    else if (grounded && input.jump && !this.airBrake) this.charge = Math.min(1, this.charge + dt / 0.5);
    else if (grounded && this.charge > 0) { const vz = 4.8 + 2.8 * this.charge; if (this.grind) this.hopOff(vz); else { this.endBalance(); this.launch(vz, false); } }
    if (grounded && !this.air && !this.grind && (tapQ || tapE)) {
      const kind = tapQ ? "Wheelie" : "Stoppie"; if (this.manual === kind) this.endBalance(); else if (this.v > 10) { this.endBalance(); this.startBalance(kind); }
    }
    if (this.manual || this.grind) this.balance(input, dt);
    this.wheelie = near(this.wheelie, this.manual === "Wheelie" ? 1 : this.manual === "Stoppie" ? -1 : 0, 5 * dt);

    // chain clock and distance score
    if (this.chain && !this.air && !this.ramp && !this.manual && !this.grind && this.crashT <= 0 && (this.chain.t -= dt) <= 0) this.bank();
    this.score += ds * (this.boosting ? 2 : 1);

    this.traffic(dt); this.trackGaps(dt); this.fillBoost(dt); this.trackDanger(input); this.drainInv(dt);
    for (const c of this.cells) if (!c.taken && Math.abs(c.s - this.s) < 2 && Math.abs(c.d - this.d) < 1.3 && this.crashT <= 0 && this.z < 2.2) {
      c.taken = true; this.cellsTaken++; this.boost = Math.min(100, this.boost + 20); this.score += 50; this.emit("cell", { s: c.s, d: c.d });
    }
    if (this.s >= this.sector * SECTOR) {
      this.sector++; this.boost = Math.min(100, this.boost + 25); this.score += 500; this.emit("sector", { sector: this.sector });
    }
    this.cars = this.cars.filter((c) => !c.gone && c.s > this.s - BEHIND); this.cells = this.cells.filter((c) => !c.taken && c.s > this.s - 20);
    this.spawn();
  }

  // The weave: the best line through the next 1.2 s of traffic. Every car passed close is worth points, a gap is worth more, and a
  // hit costs the most, so it threads what it can and smashes only what it cannot avoid. Looks at every place across the road at
  // every step, together with how fast the bike is already moving sideways, because it cannot turn on the spot.
  planWeave(bias) {
    const { dt, steps, cell, half, moves } = WEAVE, W = 2 * half + 1, K = 2 * moves + 1, N = W * K, at = Array.from({ length: steps }, () => []);
    const put = (t, e) => { const i = Math.floor(t / dt); if (i >= 0 && i < steps) at[i].push({ f: t / dt - i, ...e }); };
    const cars = this.cars.filter((c) => !c.gone && c.s > this.s - 8);
    for (const c of cars) {
      const size = KINDS[c.kind], close = Math.max(8, this.v - c.v), reach = (size.hl + BIKE.hl) / close, t = (c.s - this.s) / close, w = size.hw + BIKE.hw;
      for (const k of reach > dt ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1]) put(t + k * reach, { d: c.d, w, pass: k === 0 });
      for (const o of cars) if (o.d - c.d > 2.5 && o.d - c.d < 4.7 && Math.abs(o.s - c.s) < size.hl + KINDS[o.kind].hl) put((Math.max(o.s, c.s) - this.s) / close, { l: c.d + w, r: o.d - KINDS[o.kind].hw - BIKE.hw });
    }
    for (const c of this.cells) put((c.s - this.s) / Math.max(8, this.v), { cell: c.d });
    const worth = (e, d) => {
      if (e.cell !== undefined) return Math.abs(d - e.cell) < 1.1 ? 80 : 0;
      if (e.l !== undefined) return d > e.l && d < e.r ? 400 : 0;
      const across = Math.abs(d - e.d) - e.w; return across < 0.08 ? -900 : e.pass && across < 1 ? 100 : 0;
    };
    let best = new Float64Array(N).fill(-Infinity); const from = [], i0 = clamp(Math.round(this.d / cell), -half, half) + half, m0 = clamp(Math.round(this.vd * dt / cell), -moves, moves) + moves; best[i0 * K + m0] = 0;
    for (let n = 0; n < steps; n++) {
      const next = new Float64Array(N).fill(-Infinity), back = new Int32Array(N).fill(-1);
      for (let i = 0; i < W; i++) for (let j = i + 0; j < W && j <= i + moves; j++) for (const [a, b] of j === i ? [[i, i]] : [[i, j], [j, i]]) {   // every sideways move a to b in this step
        const m = b - a + moves; let gain = -Math.abs(b - a) * 5 + bias * (b - half) * cell * 5; for (const e of at[n]) gain += worth(e, (a - half + (b - a) * e.f) * cell);
        for (let p = Math.max(0, m - 2); p <= Math.min(K - 1, m + 2); p++) { const v = best[a * K + p] + gain - Math.abs(m - p) * 4; if (v > next[b * K + m]) { next[b * K + m] = v; back[b * K + m] = a * K + p; } }
      }
      from.push(back); best = next;
    }
    let k = 0; for (let i = 1; i < N; i++) if (best[i] > best[k]) k = i;
    const path = new Array(steps + 1); for (let n = steps; n >= 0; n--) { path[n] = (Math.floor(k / K) - half) * cell; if (n) k = from[n - 1][k]; }
    return { t: 0, s: this.s, v: this.v, path };
  }
  weaveAt(t) { const { path } = this.weave, x = clamp(t / WEAVE.dt, 0, path.length - 1), i = Math.min(path.length - 2, Math.floor(x)); return path[i] + (path[i + 1] - path[i]) * (x - i); }
  railPull() {   // a jump from the shoulder that is not heading inward drifts out onto the guard rail
    const side = Math.sign(this.d); return Math.abs(this.d) > 6.4 && this.vd * side > -1 ? side * 11 : 0;
  }
  // ---- shooting the gap: two cars side by side in neighbouring lanes, with the bike between them.
  // shots lists the gaps ahead that will still be open when the bike gets there, nearest first: { key, a, b, s, d, free, race }.
  // a is the left car, d the middle of the space, free the room on each side of the bike, and race means only boosting gets there in time.
  findShots() {
    const old = new Set(this.shots.map((g) => g.key)), out = [], cars = this.cars.filter((c) => !c.gone && c.to === c.lane && !c.blink && c.s > this.s - 12 && c.s < this.s + GAP_VIEW);
    for (const a of cars) for (const b of cars) {
      if (b.lane !== a.lane + 1) continue;
      const A = KINDS[a.kind], B = KINDS[b.kind], reach = A.hl + B.hl, vc = (a.v + b.v) / 2, close = this.v - vc; if (Math.abs(a.s - b.s) > reach + 30) continue;
      const lo = Math.max(a.s - A.hl, b.s - B.hl), hi = Math.min(a.s + A.hl, b.s + B.hl), s = (lo + hi) / 2, dist = Math.max(0, s - this.s); if (this.s - BIKE.hl > Math.max(hi, s)) continue;
      const key = `${a.id}-${b.id}`, spare = dist < 12 ? 0 : old.has(key) ? 0.3 : 1.5, open = (t) => reach - Math.abs(a.s - b.s + (a.v - b.v) * t) > spare;   // needs more room to appear than to stay, so the mark does not flicker
      const tb = this.boostTime(dist, vc), free = this.boosting && this.filling && this.shots[0]?.key === key, canBoost = !this.invOn && (free || tb <= this.boost / 26), t = this.boosting && canBoost ? tb : dist / close;   // while boosting, count the speed still to come; on the lit road the tank cannot run out
      let race = false;
      if (!(close > 8 && t < 5 && open(t))) { if (this.boosting || !canBoost || this.boost < 10 || !open(tb)) continue; race = true; }
      const left = a.d + A.hw, right = b.d - B.hw; out.push({ key, a, b, s, d: (left + right) / 2, free: (right - left) / 2 - BIKE.hw, race });
    }
    return out.sort((p, q) => p.s - q.s);
  }
  boostTime(dist, vc) {   // seconds to close dist on traffic at vc if the boost starts now
    const v = Math.min(this.v, V_BOOST), t = (V_BOOST - v) / 26, d = ((v + V_BOOST) / 2 - vc) * t; if (d < dist) return t + (dist - d) / (V_BOOST - vc);
    const c = v - vc; return (Math.sqrt(Math.max(0, c * c + 52 * dist)) - c) / 26;
  }
  between(a, b) {   // the bike is low enough and in the space between these two
    const l = a.d < b.d ? a : b, r = l === a ? b : a;
    return this.z < Math.min(ROOF[a.kind], ROOF[b.kind]) && this.d - BIKE.hw > l.d + KINDS[l.kind].hw && this.d + BIKE.hw < r.d - KINDS[r.kind].hw;
  }
  partner(c) {   // the car on the other side of the bike, if it is alongside c and not passed yet
    return this.cars.find((o) => o.ahead && !o.gone && Math.abs(o.lane - c.lane) === 1 && Math.abs(o.s - c.s) < KINDS[o.kind].hl + KINDS[c.kind].hl && this.between(c, o));
  }
  gapPull(push) {   // light help onto the glowing line: reach it anywhere along its length, let go of the steering, and the bike settles on it. Null when there is none
    if (this.steer || this.crashT > 0) return null;
    const g = this.pullGap(); return g ? (g.d - this.d) * this.pullRate(g) + push : null;
  }
  pullGap() { return this.shots.find((g) => Math.abs(g.d - this.d) < (g.a.kind === "ramp" || g.b.kind === "ramp" ? 0.6 : this.boosting ? GAP_CATCH_BOOST : GAP_CATCH)); }   // narrow beside a ramp truck, which has its own pull
  pullRate(g) {   // strong all the way while boosting
    const near = clamp(1 - (g.s - this.s) / Math.max(1, this.v - g.a.v) / 2, 0, 1);   // 0 far away, rising to 1 over the last two seconds
    return this.boosting ? 5 : 1.5 + 1.5 * near;
  }
  passClose(c, across) {   // the bike has just gone past the middle of c
    const q = this.squeeze;
    if (q && q.to === c.id) {
      const from = this.cars.find((o) => o.id === q.from); this.squeeze = null;
      if (from && this.between(c, from)) {
        const free = (Math.abs(c.d - from.d) - KINDS[c.kind].hw - KINDS[from.kind].hw) / 2 - BIKE.hw, points = this.trick("Shot the gap", GAP_POINTS + Math.round(GAP_TIGHT * clamp((0.55 - free) / 0.32, 0, 1) / 10) * 10, { mult: this.weave ? 1 : 3 });   // the weave finds gaps by itself, so they pay less there
        this.gapsShot++; this.nearMisses += 2; this.boost = Math.min(100, this.boost + (this.weave ? 0 : 28)); if (this.weave) this.weaveGaps++; const l = c.d < from.d ? c : from, r = l === c ? from : c;
        this.emit("gap", { free, points, streak: this.weave ? this.weaveGaps : 0, left: this.d - BIKE.hw - l.d - KINDS[l.kind].hw, right: r.d - KINDS[r.kind].hw - this.d - BIKE.hw }); return;
      }
      if (q.miss) this.nearMiss(q.miss);
    }
    const miss = across < 1 ? { side: Math.sign(c.d - this.d), gap: across, over: this.air && across < 0 } : null, other = this.partner(c);
    if (other) this.squeeze = { from: c.id, to: other.id, t: 1, miss };   // hold the near miss until the second car decides it
    else if (miss) this.nearMiss(miss);
  }
  nearMiss(m) {
    this.nearMisses++; const points = this.trick(m.over ? "Over the top" : "Near miss", m.over ? 150 : 100, { mult: this.weave ? 0 : 1 });
    this.boost = Math.min(100, this.boost + (this.weave ? 0 : 14)); this.emit("near", { ...m, points });
  }
  trackGaps(dt) {
    if (this.squeeze && (this.squeeze.t -= dt) <= 0) { const { miss } = this.squeeze; this.squeeze = null; if (miss) this.nearMiss(miss); }
    this.shots = this.crashT > 0 ? [] : this.findShots();
    const g = this.crashT > 0 || this.weave ? undefined : this.shots.find((g) => this.threads(g)); this.threading = g ? g.key : null;
    if (g && g.key !== this.slowId) { this.slowId = g.key; this.emit("squeeze", { seconds: this.gapTimes(g)[1] }); }
  }
  aim(g) {   // 0..1, how well the bike is lined up with a gap; 1 only when its line, drift included, clears both cars
    const off = Math.max(Math.abs(this.d - g.d), Math.abs(this.d + this.vd * 0.12 - g.d)), room = g.free * 0.85; return off <= room ? 1 : clamp(0.9 - (off - room) / 1.5, 0, 0.9);
  }
  findDodge() {   // the nearest clear place across the road when this jump is about to hit a car, or null when it is not, or nowhere is clear
    const land = (this.vz + Math.sqrt(this.vz * this.vz + 2 * AIR_G * this.z)) / AIR_G, until = land + 0.8, step = 0.04, high = (t) => t < land ? this.z + this.vz * t - AIR_G * t * t / 2 : 0;
    const cars = this.cars.filter((c) => !c.gone && Math.abs(c.s - this.s) < 160).map((c) => ({ c, w: KINDS[c.kind].hw + BIKE.hw, reach: KINDS[c.kind].hl + BIKE.hl }));
    const hits = (at, room) => { for (let t = 0; t <= until; t += step) for (const { c, w, reach } of cars) {
      const side = c.to === c.lane ? c.d : near(c.d, laneD(c.to), 2.4 * t); if (Math.abs(c.s - this.s + (c.v - this.v) * t) < reach + room && Math.abs(side - at(t)) < w + room && high(t) < ROOF[c.kind] + 0.1) return true; } return false; };
    if (!hits((t) => this.d + this.vd * Math.min(t, land), 0.05)) return null;
    let best = null; for (let d = -7.2; d <= 7.21; d += 0.3) if ((best === null || Math.abs(d - this.d) < Math.abs(best - this.d)) && !hits((t) => near(this.d, d, DODGE_V * Math.max(0, t - 0.05)), 0.2)) best = d;
    return best;
  }
  // ---- crash warning: where the bike is heading with the keys as they are now, the first car that is in the way, and the way out.
  // danger: { car, time, hot, d (the lane it is in), out (where to steer, null when boxed in) }
  trackDanger(input) {
    const was = this.danger; this.danger = null;
    if (this.crashT > 0 || this.invOn || this.safeT > 0 || this.air || this.grind || this.ramp || this.threading) return;
    const step = 0.05, steer = clamp(input.steer || 0, -1, 1), side = (c, t) => c.to === c.lane ? c.d : near(c.d, laneD(c.to), 2.4 * t);
    const cars = this.cars.filter((c) => !c.gone && c.s > this.s - 8 && c.s < this.s + 140).map((c) => { const close = Math.max(0.1, this.v - c.v), reach = KINDS[c.kind].hl + BIKE.hl; return { c, w: KINDS[c.kind].hw + BIKE.hw, from: (c.s - this.s - reach) / close, to: (c.s - this.s + reach) / close }; });
    const scan = (line, only) => {
     let hit = null; const at = (t) => { const x = Math.min(line.length - 1.001, t / step), i = Math.floor(x); return line[i] + (line[i + 1] - line[i]) * (x - i); };
     for (const o of cars) {
      if (only && o.c !== only) continue; const w = o.w + (was?.car === o.c ? 0.2 : 0);   // a car already warned about has to be cleared by more, so a close pass does not flicker
      if (o.c.kind === "ramp" || o.to < 0 || o.from > DANGER.warn) continue;   // a car alongside counts too: the bike can drift into its side
      for (let t = Math.max(0, o.from); t <= Math.min(o.to, DANGER.warn); t += step) if (Math.abs(side(o.c, t) - at(t)) < w) { if (!hit || t < hit.time) { hit = o; o.time = t; } break; }
     }
     return hit;
    };
    const hit = scan(this.heading(steer, step)) || (steer && was ? scan(this.heading(0, step), was.car) : null);   // once warned, the way out stays until letting go of the key would be safe
    if (!hit) { if (was?.hot && this.time - was.since > 0.1) this.emit("clear"); return; }
    const same = was?.car === hit.c; this.danger = { car: hit.c, time: hit.time, hot: hit.time < DANGER.now || (same && was.hot), d: side(hit.c, hit.time), out: this.wayOut(cars, hit, side, same ? was.out : null), since: same ? was.since : this.time };
  }
  heading(steer, step) {   // the bike's place across the road over the next 2 s
    const grip = (5 + 0.12 * Math.min(this.v, V_BOOST * 2)) * Math.min(1, this.v / 12) * (this.manual ? 0.7 : 1), g = steer ? null : this.pullGap(), ramp = steer || g ? null : this.pullRamp(), out = [this.d]; let d = this.d, vd = this.vd, st = this.steer;
    for (let t = step; t <= 2; t += step) {
      const push = 0.28 * Math.min(this.v, V_BOOST) ** 2 * this.track.curve(this.s + this.v * t), pull = g ? (g.d - d) * this.pullRate(g) + push : ramp ? (ramp.d - d) * 3 + push : 0;   // the bend changes on the way
      st = near(st, t < 0.3 ? steer : 0, 6 * step); const want = st * grip - push + pull;   // a key is taken to be held a little longer, not forever
      vd += (want - vd) * Math.min(1, 7 * step); d = clamp(d + vd * step, -HALF_ROAD, HALF_ROAD); out.push(d); }
    return out;
  }
  wayOut(cars, hit, side, last) {   // the nearest place across the road that stays clear past this car; a gap beside it comes first
    const speed = (5 + 0.12 * this.v) * 0.85, reach = (d) => Math.abs(d - this.d) / speed + 0.12, gap = this.shots.find((g) => !g.race && (g.a === hit.c || g.b === hit.c)); if (gap && reach(gap.d) < hit.from) return gap.d;
    let best = null, cost = Infinity;
    for (let d = -7.2; d <= 7.21; d += 0.6) {
      const t = reach(d), late = Math.max(0, t - hit.from);
      const blocked = cars.some((o) => { if (o.to < 0 || o.from > hit.to + 0.6) return false; const c = side(o.c, Math.max(0, o.from)); return Math.abs(c - d) < o.w + 0.25 || (o !== hit && o.from < t && (c - this.d) * (c - d) < 0); });
      const room = Math.abs(side(hit.c, hit.time) - d) - hit.w, price = Math.abs(d - this.d) + late * 20 + Math.max(0, 0.9 - room) * 4 - (last !== null && Math.abs(last - d) < 0.7 ? 1.2 : 0) - ((d - this.d) * this.vd > 1 ? 0.8 : 0); if (!blocked && price < cost) { cost = price; best = d; }
    }
    return best;
  }
  fillBoost(dt) {   // the road to the nearest gap is lit, and the bike is on it
    const g = this.shots[0]; this.filling = !!g && !this.weave && !this.air && !this.grind && this.crashT <= 0 && this.aim(g) === 1; if (this.filling) this.boost = Math.min(100, this.boost + GAP_FILL * dt);
  }
  gapTimes(g) {   // seconds until the front wheel is in the gap, and until the back wheel is out
    const A = KINDS[g.a.kind], B = KINDS[g.b.kind], close = Math.max(1, this.v - (g.a.v + g.b.v) / 2);
    return [Math.max(0, Math.max(g.a.s - A.hl, g.b.s - B.hl) - BIKE.hl - this.s) / close, Math.max(0, Math.min(g.a.s + A.hl, g.b.s + B.hl) + BIKE.hl - this.s) / close];
  }
  threads(g) {   // about to go through, or in it, and holding a line that stays clear of both cars
    if (this.v - Math.max(g.a.v, g.b.v) <= 8 || !this.between(g.a, g.b)) return false;
    const [enter, exit] = this.gapTimes(g); return enter < GAP_LEAD && [enter, Math.min(exit, enter + 0.15)].every((t) => Math.abs(this.d + this.vd * t - g.d) < g.free);
  }
  rampPull(push) {   // gentle magnet toward a ramp truck the rider is already lined up with; it also cancels the push of the bend
    if (this.steer) return 0;
    const c = this.pullRamp(); return c ? (c.d - this.d) * 3 + push : 0;
  }
  pullRamp() {
    return this.cars.find((c) => c.kind === "ramp" && (c.id === this.ramp || (c.s > this.s && c.s - this.s < 45)) && Math.abs(c.d - this.d) < 1.9 && this.v - c.v > 6);
  }
  // returns true while this ramp truck is something to ride rather than something to hit
  rideRamp(c, across) {
    const x = this.s - c.s, over = across < 0 && x > RAMP.x0 - 0.5;
    if (this.ramp === c.id) {
      if (this.air) return true;
      if (x >= RAMP.x1) { this.z = RAMP.z1; this.launch(8.5 + clamp((this.v - c.v - 20) * 0.04, 0, 1.5) + (this.boosting ? 1.5 : 0), true); this.ramp = null; this.cleared = c.id; return true; }
      if (!over) { this.ramp = null; if (this.z > 0.5) { this.launch(1, false); this.cleared = c.id; } else this.z = 0; return true; }   // slid off the side or back
      this.z = this.deck(x); return true;
    }
    if (this.cleared === c.id) return x < KINDS.ramp.hl + BIKE.hl + 1 && this.z > 0.4;
    if (this.air) {   // dropping onto the deck counts as a landing on it
      if (over && x < RAMP.x1 && this.z <= this.deck(x)) { this.land(); if (this.crashT <= 0) { this.ramp = c.id; this.z = this.deck(x); } return true; }
      return over && x < RAMP.x1;
    }
    if (across < 0 && x > RAMP.x0 - BIKE.hl && x < RAMP.x0 + 2 && this.v - c.v > 4) { if (x > RAMP.x0) { this.endBalance(); this.ramp = c.id; this.charge = 0; this.z = this.deck(x); } return true; }
    return false;
  }
  deck(x) { return RAMP.z0 + (RAMP.z1 - RAMP.z0) * clamp((x - RAMP.x0) / (RAMP.x1 - RAMP.x0), 0, 1); }

  traffic(dt) {
    const lanes = Array.from({ length: LANES }, () => []);
    for (const c of this.cars) { lanes[c.lane].push(c); if (c.to !== c.lane) lanes[c.to].push(c); }
    for (const l of lanes) l.sort((a, b) => a.s - b.s);
    for (const c of this.cars) {
      // follow whoever is in front, including the player, so nobody rear-ends a slow or parked bike
      let want = LANE_V[c.to];
      for (const lane of c.to === c.lane ? [c.lane] : [c.lane, c.to]) {
        const lead = lanes[lane][lanes[lane].indexOf(c) + 1];
        if (lead) { const gap = lead.s - c.s - KINDS[lead.kind].hl - KINDS[c.kind].hl; if (gap < 6 + c.v * 0.6) want = Math.min(want, gap < 5 ? lead.v * 0.8 : lead.v); }
      }
      const pg = this.s - c.s - KINDS[c.kind].hl - BIKE.hl;
      if (pg > -1 && pg < 8 + c.v * 1.2 && Math.abs(this.d - c.d) < 2) want = Math.min(want, pg < 6 ? 0 : this.v);
      c.v = near(c.v, want, (want < c.v ? 22 : 5) * dt); c.s += c.v * dt;

      // lane changes from sector 2 on: indicate for 1.2 s, then move over
      if (c.to === c.lane && !c.blink && this.sector >= 2 && c.kind !== "truck" && c.kind !== "ramp" && c.s > this.s + 90 && this.rand() < 0.02 * Math.min(4, this.sector) * dt) {
        const to = c.lane + (this.rand() < 0.5 ? -1 : 1);
        if (to >= 0 && to < LANES && lanes[to].every((o) => Math.abs(o.s - c.s) > 26)) { c.blink = to - c.lane; c.turnT = 1.2; }
      }
      if (c.blink && c.to === c.lane && (c.turnT -= dt) <= 0) {
        const to = c.lane + c.blink;
        if (lanes[to].every((o) => Math.abs(o.s - c.s) > 18)) { c.to = to; lanes[to].push(c); lanes[to].sort((a, b) => a.s - b.s); } else c.blink = 0;
      }
      if (c.to !== c.lane) { c.d = near(c.d, laneD(c.to), 2.4 * dt); if (c.d === laneD(c.to)) { c.lane = c.to; c.blink = 0; } }

      const size = KINDS[c.kind], along = Math.abs(c.s - this.s) - size.hl - BIKE.hl, across = Math.abs(c.d - this.d) - size.hw - BIKE.hw;
      const riding = c.kind === "ramp" && this.crashT <= 0 && this.rideRamp(c, across);
      if (!riding && this.crashT <= 0 && along < 0 && across < 0 && this.z < ROOF[c.kind]) {
        if (this.air && this.vz < 0 && this.z > ROOF[c.kind] - 0.9) { this.z = ROOF[c.kind]; this.vz = 6; const points = this.trick("Roof bounce", 200); this.boost = Math.min(100, this.boost + 10); this.emit("bounce", { points }); }
        else if (this.invOn) { const side = Math.sign(c.d - this.d) || 1; c.gone = true; this.wrecked.set(c.id, side); this.smashed++; this.score += 100; this.emit("smash", { side }); continue; }
        else if (this.safeT <= 0) { this.crash(c); continue; }
      }
      const ahead = c.s > this.s;
      if (c.ahead && !ahead && !riding && this.cleared !== c.id && this.crashT <= 0 && this.v - c.v > 8) this.passClose(c, across);
      c.ahead = ahead;
    }
  }

  crash(car, bail = false) {
    this.crashes++; this.crashT = 1.5; this.squeeze = this.threading = this.danger = this.weave = null; this.shots = []; this.inv = 0; this.invOn = false; this.invLevel = this.stored = this.kept = 0; this.wantBurst = false; Object.assign(this, { air: false, z: 0, vz: 0, spin: 0, flip: 0, roll: 0, grab: null, ramp: null, charge: 0, manual: null, grind: 0 });
    const lost = this.chain ? Math.round(this.chain.pts * Math.max(1, this.chain.mult)) : 0; this.chain = null; this.d = clamp(this.d, -HALF_ROAD, HALF_ROAD); this.boosting = false;
    this.v = Math.min(this.v, Math.max(8, car.v * 0.9 * (bail ? 0.5 : 1))); this.vd = 0; this.emit("crash", { s: this.s, d: this.d, bail, lost });
  }
  respawn() {
    this.cars = this.cars.filter((c) => Math.abs(c.s - this.s) > 45);
    this.v = 24; this.safeT = 2.5; this.crashT = 0; this.lean = 0; this.d = clamp(this.d, -6, 6); this.emit("respawn");
  }
}

// A quick down-up on the throttle and brake keys is a wheelie, a quick up-down a stoppie. Only presses count, and only two in a row
// within FLICK ms, so braking and then getting back on the throttle is not one. press takes +1 for up, -1 for down, and gives back
// 1 for a wheelie, -1 for a stoppie, 0 for neither.
export const FLICK = 260;
export class Flick {
  press(dir, ms) { const p = this.last, hit = !!p && p.dir === -dir && ms - p.ms <= FLICK; this.last = hit ? null : { dir, ms }; return hit ? dir : 0; }
}

// Autopilot for the title screen and for balance tests: picks the line with the best mix of free road and energy cells.
export function pilot(g) {
  if (g.air) {   // start a turn whenever there is time to finish it, alternating between spins and flips
    const left = (g.vz + Math.sqrt(g.vz * g.vz + 2 * AIR_G * g.z)) / AIR_G, part = (a) => Math.abs(a / TAU - Math.round(a / TAU)) > 0.01;
    const mode = g.landings % 3, go = mode < 2 && (part(g.spin) || part(g.flip) ? left > 0.35 : left > 1.05), key = mode ? g.armed.brake : g.armed.right;
    return { steer: go && mode === 0 && key ? 1 : 0, gas: false, brake: !!(go && mode === 1 && key), boost: false, superman: mode === 2 && left > 0.4 };
  }
  let best = -1e9, goal = g.d;
  for (let d = -7; d <= 7; d += 0.5) {
    let score = -Math.abs(d - g.d) * 1.5;
    for (const c of g.cars) {
      const gap = c.s - g.s; if (gap < -4 || gap > 170) continue;
      if (c.kind === "ramp" && gap > 12 && g.v - c.v > 10) { if (Math.abs(c.d - d) < 0.6) score += 600; else if (Math.abs(c.d - d) < 1.9) score -= 300; continue; }
      const w = KINDS[c.kind].hw + BIKE.hw + 0.45, lo = Math.min(c.d, laneD(c.lane + c.blink)) - w, hi = Math.max(c.d, laneD(c.lane + c.blink)) + w;
      const t = Math.max(0, gap - 8) / Math.max(1, g.v - c.v);
      if (d > lo && d < hi) score -= 400 / (0.4 + t);
      else if (gap < 14 && ((c.d > g.d && d > hi) || (c.d < g.d && d < lo))) score -= 500;   // the car is in the way of getting there
    }
    for (const c of g.cells) { const gap = c.s - g.s; if (gap > 0 && gap < 160 && Math.abs(c.d - d) < 0.9) score += 300; }
    if (score > best) { best = score; goal = d; }
  }
  const push = 0.28 * g.v * g.v * g.track.curve(g.s), grip = 5 + 0.12 * g.v;
  const blocked = !g.ramp && g.cars.some((c) => !(c.kind === "ramp" && Math.abs(c.d - g.d) < 1.2) && c.s > g.s && c.s - g.s < (g.v - c.v) * 1.1 + 8 && Math.abs(c.d - g.d) < KINDS[c.kind].hw + 0.6);
  if (g.grind) return { steer: -Math.sign(g.bal) * (Math.abs(g.bal) > 0.1), jump: g.balT < 2.5 && g.balT > 2 };
  if (g.manual) return { steer: clamp(((goal - g.d) * 3 + push) / grip, -1, 1), gas: g.bal < -0.1, brake: g.bal > 0.1, nohands: blocked || g.balT > 4 };
  return { nohands: !blocked && !!g.chain && g.chain.t < 2 && g.chain.mult < 5, steer: clamp(((goal - g.d) * 3 + push) / grip, -1, 1), gas: !blocked, brake: blocked, boost: false };
}
