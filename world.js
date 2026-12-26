// Everything around the bike: road ribbon, kit props, traffic, sky, light trail and sparks. Reads the game, never changes it.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KINDS, SECTOR, rng, WEAVE } from "./sim.js";

const CHUNK = 96, STEP = 4, AHEAD = 6, GROUND = -16;   // chunk count ahead; metres otherwise
const PALETTES = [   // one per sector: neon, fog and horizon
  { neon: 0x21d4ff, fog: 0x0b1326, glow: 0x24508c }, { neon: 0xff2e88, fog: 0x190c22, glow: 0x7a2262 },
  { neon: 0xffa02e, fog: 0x1c1210, glow: 0x8a4420 }, { neon: 0x4dff9d, fog: 0x08191a, glow: 0x1c6a5c }, { neon: 0x9a6bff, fog: 0x110d28, glow: 0x46309a },
].map((p) => ({ neon: new THREE.Color(p.neon), fog: new THREE.Color(p.fog), glow: new THREE.Color(p.glow) }));
const PAINTS = [0xb8bcc6, 0x15181f, 0x2a4a7c, 0x7a1f28, 0x3d5a4a, 0xc9a13a].map((c) => new THREE.Color(c));

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export async function loadWorld(scene) {
  const kit = (await new GLTFLoader().loadAsync("kit.glb")).scene; kit.updateMatrixWorld(true);
  const neonMats = [], assets = {};
  kit.traverse((o) => { if (o.isMesh) (assets[o.name.split("_")[0]] ||= []).push(o); });
  // re-centre each asset: traffic on its whole footprint, everything else on its `<asset>_base` part
  for (const [name, parts] of Object.entries(assets)) {
    const box = new THREE.Box3();
    for (const p of /sedan|van|truck|ramp/.test(name) ? parts : parts.filter((p) => p.name.endsWith("_base"))) box.expandByObject(p);
    const c = box.getCenter(new THREE.Vector3());
    assets[name] = parts.map((p) => {
      const m = p.material, g = p.geometry.clone().applyMatrix4(p.matrixWorld).translate(-c.x, 0, -c.z);
      if (m.name === "neon" && !neonMats.includes(m)) neonMats.push(m);
      if (m.name.startsWith("win_")) m.emissiveIntensity = 0.75;
      if (/tail|head|blink|lamp|cell|ramp/.test(m.name)) m.emissiveIntensity = 2.2;
      if (m.name === "ramp_glow") m.emissiveIntensity = 0.7;
      if (m.name === "tail_glow") { m.emissive.setRGB(1, 0.004, 0.004); m.color.setRGB(0.3, 0, 0); }
      return { part: p.name.split("_")[1], geometry: g, material: m };
    });
  }

  // ---- road ribbon: extrude a (d, y) profile along the centreline, one flat strip per profile edge
  const asphalt = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.1, map: canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = "#24262d"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { const v = 26 + Math.random() * 26; g.fillStyle = `rgb(${v},${v},${v + 5})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 3); }
    const x = (d) => ((d + 9) / 18) * w;
    g.fillStyle = "#d8dbe2"; for (const d of [-3.6, 0, 3.6]) for (const y of [0, h / 2]) g.fillRect(x(d) - 4, y, 8, h / 4);
    g.fillStyle = "#e8b04a"; g.fillRect(x(-7.45) - 5, 0, 10, h); g.fillStyle = "#d8dbe2"; g.fillRect(x(7.45) - 5, 0, 10, h);
  }) });
  asphalt.map.wrapT = THREE.RepeatWrapping;
  const concrete = new THREE.MeshStandardMaterial({ color: 0x2c2f38, roughness: 0.85 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 1.5, side: THREE.DoubleSide }); neonMats.push(railMat);
  const RIBBONS = [
    [asphalt, [[-9, 0], [9, 0]]],
    [concrete, [[9, 0], [9.15, 0.85], [9.45, 0.85], [9.45, -1.3], [7, -2], [-7, -2], [-9.45, -1.3], [-9.45, 0.85], [-9.15, 0.85], [-9, 0]]],
    [railMat, [[9.03, 0.58], [9.07, 0.74]]], [railMat, [[-9.07, 0.74], [-9.03, 0.58]]],   // just proud of the barrier face
  ];
  function ribbon(track, s0, profile, origin) {
    const n = CHUNK / STEP, pos = [], uv = [], idx = [];
    for (let e = 0; e < profile.length - 1; e++) {
      const base = pos.length / 3;
      for (let i = 0; i <= n; i++) for (const [d, y] of [profile[e], profile[e + 1]]) {
        const s = s0 + i * STEP, p = track.at(s, d); pos.push(p.x - origin.x, p.y + y - origin.y, p.z - origin.z); uv.push((d + 9) / 18, s / 24);
      }
      for (let i = 0; i < n; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  // ---- static props: instanced per kit part, refilled whenever a road chunk is added or dropped
  const CAP = { lamp: 60, pier: 30, rib: 80, towera: 90, towerb: 90, towerc: 90 }, props = {};
  for (const [name, cap] of Object.entries(CAP)) props[name] = assets[name].map(({ geometry, material }) => {
    const m = new THREE.InstancedMesh(geometry, material, cap); m.frustumCulled = false; m.count = 0; scene.add(m); return m;
  });
  const poolMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(17, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({   // light pools under the lamps
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4, map: canvasTexture(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "#ffcf90"); r.addColorStop(0.5, "#6a4a28"); r.addColorStop(1, "#000"); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    }) }), 60);
  poolMesh.frustumCulled = false; scene.add(poolMesh);

  let track = null, chunks = new Map(), gates = new Map();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, "YZX"), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  const inTunnel = (i) => i > 8 && i % 21 >= 13 && i % 21 <= 16;
  function layout(i) {   // props of chunk i as [asset, matrix]; seeded by the index so a chunk always looks the same
    const out = [], r = rng(i * 7919 + 13), s0 = i * CHUNK;
    const put = (name, s, d, { yaw = 0, y = 0, abs = false, scale = [1, 1, 1], tilt = true } = {}) => {
      const p = track.at(s, d); E.set(0, p.h + yaw, tilt ? Math.atan(p.slope) : 0);
      out.push([name, new THREE.Matrix4().compose(P.set(p.x, abs ? y : p.y + y, p.z), Q.setFromEuler(E), S.set(...scale))]);
    };
    for (const s of [s0 + 24, s0 + 72]) put("pier", s, 0, { y: -1.9, tilt: false });
    if (inTunnel(i)) for (let s = s0; s < s0 + CHUNK; s += 12) put("rib", s, 0);
    else for (const [s, side] of [[s0 + 12, 1], [s0 + 60, -1]]) { put("lamp", s, side * 9.9, { yaw: side > 0 ? Math.PI : 0 }); put("pool", s, side * 6.6, { y: 0.02 }); }
    for (const side of [-1, 1]) for (let s = s0 + 10; s < s0 + CHUNK; s += 32) for (const [row, d] of [[0, 34], [1, 72]]) {
      if (r() < (row ? 0.15 : 0.35)) continue;
      const w = 0.8 + r() * 0.5, h = row ? 0.8 + r() * 1.1 : 0.35 + r() * 0.75;
      put(["towera", "towerb", "towerc"][Math.floor(r() * 3)], s + r() * 8, side * (d + r() * 14), { y: GROUND, abs: true, tilt: false, yaw: Math.floor(r() * 4) * Math.PI / 2, scale: [w, h, w] });
    }
    return out;
  }
  function refill() {
    const n = Object.fromEntries([...Object.keys(CAP), "pool"].map((k) => [k, 0]));
    for (const c of chunks.values()) for (const [name, m] of c.props) {
      const meshes = name === "pool" ? [poolMesh] : props[name]; if (n[name] >= meshes[0].instanceMatrix.count) continue;
      for (const mesh of meshes) mesh.setMatrixAt(n[name], m); n[name]++;
    }
    for (const [name, meshes] of Object.entries({ ...props, pool: [poolMesh] })) for (const m of meshes) { m.count = n[name]; m.instanceMatrix.needsUpdate = true; }
  }
  function updateRoad(s) {
    const cur = Math.floor(s / CHUNK); let changed = false;
    for (const [i, c] of chunks) if (i < cur - 1 || i > cur + AHEAD) { for (const m of c.meshes) { m.geometry.dispose(); m.removeFromParent(); } chunks.delete(i); changed = true; }
    for (let i = cur - 1; i <= cur + AHEAD; i++) if (!chunks.has(i)) {
      const origin = track.at(i * CHUNK), meshes = RIBBONS.map(([mat, profile]) => {
        const m = new THREE.Mesh(ribbon(track, i * CHUNK, profile, origin), mat); m.position.set(origin.x, origin.y, origin.z); m.receiveShadow = true; scene.add(m); return m;
      });
      chunks.set(i, { meshes, props: layout(i) }); changed = true;
    }
    if (changed) refill();
    // checkpoint gantries with a painted sign
    for (const [n, g] of gates) if (n * SECTOR < s - 40) { g.traverse((o) => { if (o.name === "sign") { o.material.map.dispose(); o.material.dispose(); o.geometry.dispose(); } }); g.removeFromParent(); gates.delete(n); }
    const n = Math.floor((s + 40) / SECTOR) + 1;
    if (n * SECTOR < s + AHEAD * CHUNK && !gates.has(n)) {
      const g = new THREE.Group(), p = track.at(n * SECTOR); for (const a of assets.gantry) g.add(new THREE.Mesh(a.geometry, a.material));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.9), new THREE.MeshBasicMaterial({ map: canvasTexture(1024, 150, (c) => {
        c.fillStyle = "#070a12"; c.fillRect(0, 0, 1024, 150); c.fillStyle = "#fff"; c.font = "italic 800 92px system-ui, sans-serif"; c.textBaseline = "middle";
        c.fillText(`SECTOR ${n + 1}`, 40, 80); c.textAlign = "right"; c.fillStyle = "#6dffc4"; c.fillText("BOOST +25", 984, 80);
      }) }));
      sign.name = "sign"; sign.rotation.y = -Math.PI / 2; sign.position.set(-0.55, 11.1, 0); g.add(sign);
      g.position.set(p.x, p.y, p.z); g.rotation.y = p.h; scene.add(g); gates.set(n, g);
    }
  }

  // ---- traffic and cells: pooled groups keyed by game id
  const halo = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: canvasTexture(128, 64, (g) => {   // tail light bloom that still reads at 300 m
    g.scale(1, 0.5); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "#ff2a18"); r.addColorStop(0.35, "#7a0c06"); r.addColorStop(1, "#000"); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }) }), haloGeo = new THREE.PlaneGeometry(1, 1).rotateY(-Math.PI / 2), HALO = { sedan: [-2.4, 0.72, 3.4, 1.5], van: [-2.75, 1.3, 3.4, 2], truck: [-5.65, 0.95, 4, 1.8], ramp: [-3.5, 0.6, 4.4, 1.2] };
  const live = new Map(), free = {}, wrecks = [];
  function build(kind) {
    const g = new THREE.Group(); g.rotation.order = "YZX"; g.userData = { kind, parts: {} };
    for (const a of assets[kind]) {
      const m = new THREE.Mesh(a.geometry, a.material.name === "car_paint" ? a.material.clone() : a.material);
      m.castShadow = a.part === "base"; g.add(m); g.userData.parts[a.part] = m; if (a.material.name === "car_paint") g.userData.paint = m.material;
    }
    if (HALO[kind]) { const [x, y, w, h] = HALO[kind], m = new THREE.Mesh(haloGeo, halo); m.position.set(x, y, 0); m.scale.set(1, h, w); g.add(m); }
    return g;
  }
  function sync(game, time) {
    const seen = new Set();
    const show = (id, kind, s, d) => {
      let g = live.get(id); seen.add(id);
      if (!g) { g = (free[kind] ||= []).pop() || build(kind); g.visible = true; scene.add(g); live.set(id, g); }
      const p = track.at(s, d); g.position.set(p.x, p.y, p.z); g.rotation.set(0, p.h, Math.atan(p.slope)); return g;
    };
    const blinkOn = time % 0.5 < 0.28;
    for (const c of game.cars) {
      const g = show(c.id, c.kind, c.s, c.d), u = g.userData;
      u.paint.color.copy(PAINTS[Math.floor(c.tint * PAINTS.length)]);
      if (u.parts.blinkl) u.parts.blinkl.visible = blinkOn && c.blink < 0; if (u.parts.blinkr) u.parts.blinkr.visible = blinkOn && c.blink > 0;
      if (c.to !== c.lane) g.rotation.y -= Math.sign(c.to - c.lane) * 0.06;
    }
    for (const c of game.cells) { const g = show(c.id, "cell", c.s, c.d); g.rotation.y += time * 2.4; g.position.y += Math.sin(time * 3 + c.id) * 0.1; }
    for (const [id, g] of live) if (!seen.has(id)) {
      live.delete(id); const side = game.wrecked.get(id); if (side === undefined) { retire(g); continue; }
      const h = track.heading(game.s), f = game.v * 1.1 + 6, r = side * 13;   // knocked away by an invincible bike: ahead, up and to the side
      wrecks.push({ g, t: 1.6, side, v: new THREE.Vector3(Math.cos(h) * f + Math.sin(h) * r, 10, -Math.sin(h) * f + Math.cos(h) * r) });
    }
  }
  function retire(g) { g.visible = false; g.removeFromParent(); (free[g.userData.kind] ||= []).push(g); }
  function updateWrecks(dt) {
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const w = wrecks[i]; w.t -= dt; w.v.y -= 12 * dt; w.g.position.addScaledVector(w.v, dt); w.g.rotation.x += w.side * 6 * dt; w.g.rotation.z += 3 * dt;
      if (w.t <= 0) { retire(w.g); wrecks.splice(i, 1); }
    }
  }

  // ---- gaps worth shooting: a glowing line on the road from the bike to the gap, and an upright beam between the two cars that reads from far away
  const GN = 40, OPEN = [0.25, 1.5, 0.95], RACE = [2.6, 1.35, 0.1];   // segments, colours
  const gapMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const beamGeo = new THREE.PlaneGeometry(1, 1).rotateY(-Math.PI / 2).translate(0, 0.5, 0), beamMap = canvasTexture(64, 128, (g) => {   // soft at the sides, fading out upward
    for (let y = 0; y < 128; y++) { const r = g.createLinearGradient(0, 0, 64, 0), v = Math.round(255 * (y / 127) ** 1.3); r.addColorStop(0, "#000"); r.addColorStop(0.5, `rgb(${v},${v},${v})`); r.addColorStop(1, "#000"); g.fillStyle = r; g.fillRect(0, y, 64, 1); }
  });
  const gapLines = Array.from({ length: 3 }, () => {
    const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < GN; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((GN + 1) * 6), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array((GN + 1) * 6), 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, gapMat), beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: beamMap, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    for (const o of [m, beam]) { o.frustumCulled = false; o.visible = false; scene.add(o); } m.userData.beam = beam; return m;
  });
  // the road to the nearest gap: arrows between two edge lines, gray while the bike is off line. They light up from the bike outward
  // as it lines up, and the whole lane glows once it is on line. The arrows are fixed to the gap, so they stream toward the rider
  const ARROWS = 32, EVERY = 5, OFF = [0.3, 0.32, 0.36], laneVerts = (GN + 1) * 6 + ARROWS * 6, laneGeo = new THREE.BufferGeometry(), laneIdx = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < GN; i++) { const a = (r * (GN + 1) + i) * 2; laneIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (let i = 0; i < ARROWS; i++) { const a = (GN + 1) * 6 + i * 6; laneIdx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }   // tail: left, tip, right; then the same shifted ahead
  laneGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(laneVerts * 3), 3)); laneGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(laneVerts * 3), 3)); laneGeo.setIndex(laneIdx);
  const lane = new THREE.Mesh(laneGeo, gapMat); lane.frustumCulled = false; lane.visible = false; scene.add(lane); let laneKey = null, lit = 0, full = 0;
  function drawLane(game, dt, pulse) {
    const g = game.shots[0], end = g ? Math.min(g.a.s - KINDS[g.a.kind].hl, g.b.s - KINDS[g.b.kind].hl) : 0, from = game.s + 3, len = end - from; lane.visible = !!g && len > 1; if (!lane.visible) { laneKey = null; return; }
    if (laneKey !== g.key) { laneKey = g.key; lit = full = 0; }
    const k = game.aim(g); lit += (k - lit) * Math.min(1, dt * 12); full += ((k === 1 ? 1 : 0) - full) * Math.min(1, dt * 14);
    const pos = laneGeo.attributes.position, col = laneGeo.attributes.color, tint = g.race ? RACE : OPEN; let v = 0;
    const put = (s, d, c, f) => { const p = track.at(s, d); pos.setXYZ(v, p.x, p.y + 0.05, p.z); col.setXYZ(v++, c[0] * f, c[1] * f, c[2] * f); };
    for (const [a, b, glow] of [[-0.62, 0.62, 0], [-0.72, -0.66, 1], [0.66, 0.72, 1]]) for (let i = 0; i <= GN; i++) {   // the glow, then both edges
      const u = i / GN, s = from + u * len, w = glow ? clamp01((s - game.s) / 150) * 0.12 : 0, f = glow ? 0.35 + 0.65 * full : 0.13 * full * pulse; for (const d of [a - w, b + w]) put(s, g.d + d, glow && lit < 0.35 ? OFF : tint, f);
    }
    for (let i = 0; i < ARROWS; i++) {   // counted back from the gap
      const s = end - 2 - i * EVERY, on = s > from, u = (s - from) / len, bright = on && lit >= 0.12 && u <= (lit > 0.95 ? 1 : lit), grow = 1 + clamp01((s - game.s) / 120) * 1.2, c = bright ? tint : OFF, f = on ? (bright ? 0.9 * pulse : 1) * clamp01((s - from) / 3) : 0;
      for (const x of [0, 1.1 * grow]) for (const d of [-0.5, 0, 0.5]) put(s + x + (d ? 0 : 1.1 * grow), g.d + d, c, f);
    }
    pos.needsUpdate = col.needsUpdate = true;
  }
  // crash warning: the lane to the car ahead turns orange, then red, and green arrows bend toward the way out
  const HOT = [1.7, 0.1, 0.05], WARN = [1.4, 0.5, 0.08], BARS = 5, TURNS = 8, escVerts = (GN + 1) * 2 + BARS * 4, escGeo = new THREE.BufferGeometry(), escIdx = [];
  for (let i = 0; i < GN; i++) { const a = i * 2; escIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (let i = 0; i < BARS; i++) { const a = (GN + 1) * 2 + i * 4; escIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  escGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(escVerts * 3), 3)); escGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(escVerts * 3), 3)); escGeo.setIndex(escIdx);
  const escape = new THREE.Mesh(escGeo, gapMat); escape.frustumCulled = false; escape.visible = false; escape.renderOrder = 1; scene.add(escape); let outD = 0, outCar = null;
  // the way out is painted over the red, not added to it as light: red and green light together turn white. A dark strip under the arrows keeps the red out
  const GO = [0.02, 0.95, 0.42], DARK = [0.004, 0.012, 0.012], wayVerts = (GN + 1) * 6 + TURNS * 6, wayGeo = new THREE.BufferGeometry(), wayIdx = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < GN; i++) { const a = (r * (GN + 1) + i) * 2; wayIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (let i = 0; i < TURNS; i++) { const a = (GN + 1) * 6 + i * 6; wayIdx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }
  wayGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(wayVerts * 3), 3)); wayGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(wayVerts * 4), 4)); wayGeo.setIndex(wayIdx);
  const way = new THREE.Mesh(wayGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); way.frustumCulled = false; way.visible = false; way.renderOrder = 2; scene.add(way);
  function drawDanger(game, dt, time) {
    const w = game.danger, from = game.s + 3, rear = w ? w.car.s - KINDS[w.car.kind].hl : 0, len = rear - from; escape.visible = !!w && game.time - w.since > 0.08 && len > 0.5; way.visible = escape.visible && w.out !== null; if (!escape.visible) { outCar = null; return false; }
    if (outCar !== w.car) { outCar = w.car; outD = w.out ?? game.d; } else if (w.out !== null) outD += (w.out - outD) * Math.min(1, dt * 12);
    const pos = escGeo.attributes.position, col = escGeo.attributes.color, red = w.hot ? HOT : WARN, beat = w.hot ? 0.8 + 0.2 * Math.sin(time * 26) : 1, go = w.hot ? 1 : 0.7, end = len + 12; let v = 0;
    const put = (s, d, c, f) => { const p = track.at(s, d); pos.setXYZ(v, p.x, p.y + 0.05, p.z); col.setXYZ(v++, c[0] * f, c[1] * f, c[2] * f); };
    const turn = (x) => { const u = clamp01(x / Math.max(6, len)), k = u * u * (3 - 2 * u); return game.d + (outD - game.d) * k; };   // clear of the lane by the time the car is there
    for (let i = 0; i <= GN; i++) for (const d of [-0.8, 0.8]) put(from + len * i / GN, w.d + d, red, (w.hot ? 0.4 : 0.14) * beat);
    for (let i = 0; i < BARS; i++) { const s = from + len * (0.12 + 0.86 * i / BARS), deep = 0.35 + (s - game.s) * 0.02; for (const x of [0, deep]) for (const d of [-0.8, 0.8]) put(Math.min(rear, s + x), w.d + d, red, 0.9 * beat); }
    if (way.visible) {
      const at = wayGeo.attributes.position, tint = wayGeo.attributes.color; let n = 0; const paint = (s, d, c, a) => { const p = track.at(s, d); at.setXYZ(n, p.x, p.y + 0.06, p.z); tint.setXYZW(n++, c[0], c[1], c[2], a); };
      const fade = (x) => clamp01((end - x) / 8);   // the far end melts into the road
      for (const [side, half, c, a] of [[0, 0.7, DARK, 0.85], [-0.7, 0.05, GO, 1], [0.7, 0.05, GO, 1]]) for (let i = 0; i <= GN; i++) { const x = end * i / GN, d = turn(x) + side, h = half + (side ? x / 500 : 0); paint(from + x, d - h, c, a * go * fade(x)); paint(from + x, d + h, c, a * go * fade(x)); }
      for (let i = 0; i < TURNS; i++) { const x = end * ((i + (1 - (game.s / 5) % 1)) / TURNS), g = 1.25 + x / 70, a = go * clamp01(x / 2) * fade(x + 2); for (const o of [0, 1.3 * g]) for (const d of [-0.56, 0, 0.56]) { const y = x + o + (d ? 0 : 1.1 * g); paint(from + y, turn(y) + d, GO, a); } }
      at.needsUpdate = tint.needsUpdate = true;
    }
    pos.needsUpdate = col.needsUpdate = true; return true;
  }
  function drawWeave(w, game) {   // the line the bike has picked through the traffic
    const m = gapLines[0], pos = m.geometry.attributes.position, col = m.geometry.attributes.color, tint = INV_COLORS[game.invLevel - 1], span = (w.path.length - 1) * WEAVE.dt; m.visible = true;
    for (let i = 0; i <= GN; i++) {
      const u = i / GN, t = w.t + 4 / w.v + u * (span - w.t - 4 / w.v), s = w.s + w.v * t, d = game.weaveAt(t), half = 0.14 + u * 0.3, f = 1.5 * (1 - u) ** 0.8;
      for (const k of [0, 1]) { const p = track.at(s, d + (k ? half : -half)); pos.setXYZ(i * 2 + k, p.x, p.y + 0.05, p.z); col.setXYZ(i * 2 + k, ...tint.map((c) => c * f)); }
    }
    pos.needsUpdate = col.needsUpdate = true;
  }
  function updateGaps(game, time, dt) {
    const warned = drawDanger(game, dt, time);
    if (game.weave) { lane.visible = false; for (const m of gapLines) m.visible = m.userData.beam.visible = false; return drawWeave(game.weave, game); }
    drawLane(game, dt, game.shots[0]?.race ? 0.75 + 0.25 * Math.sin(time * 14) : 1); if (warned) lane.visible = false;   // the way out leads to the gap when there is one
    gapLines.forEach((m, n) => {
      const shot = game.shots[n], beam = m.userData.beam; m.visible = !!shot && n > 0; beam.visible = !!shot; if (!shot) return;   // the nearest gap has the arrows instead of a line
      const pos = m.geometry.attributes.position, col = m.geometry.attributes.color, pulse = shot.race ? 0.75 + 0.25 * Math.sin(time * 14) : 1, far = clamp01((shot.s - game.s) / 200), from = Math.min(game.s + 5, shot.s), tint = shot.race ? RACE : OPEN, at = track.at(shot.s, shot.d);
      beam.position.set(at.x, at.y, at.z); beam.rotation.y = at.h; beam.scale.set(1, 3 + far * 5, 0.9 + far * 1.6); beam.material.color.setRGB(...tint.map((c) => c * pulse * clamp01((shot.s - game.s) / 30)));   // gone by the time the bike is in the gap
      for (let i = 0; i <= GN; i++) {
        const u = i / GN, s = from + u * (shot.s + 5 - from), f = (0.3 + 0.7 * u) * pulse, w = 0.12 + clamp01((s - game.s) / 200) * 0.45;   // wider far away, so it still reads
        for (const k of [0, 1]) { const p = track.at(s, shot.d + (k ? w : -w)); pos.setXYZ(i * 2 + k, p.x, p.y + 0.05, p.z); col.setXYZ(i * 2 + k, ...tint.map((c) => c * f)); }
      }
      pos.needsUpdate = col.needsUpdate = true;
    });
  }

  // ---- sky dome, ground haze, lights
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { fogC: { value: new THREE.Color() }, glow: { value: new THREE.Color() } },
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 d; uniform vec3 fogC, glow;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main(){ vec3 n = normalize(d); float y = max(n.y, 0.0);
        vec3 c = mix(fogC + glow * 0.55 * exp(-y * 9.0), vec3(0.004, 0.006, 0.016), smoothstep(0.0, 0.55, y));
        vec3 g = n * 170.0; float star = step(0.9975, h(floor(g))) * smoothstep(0.45, 0.1, length(fract(g) - 0.5)) * smoothstep(0.12, 0.4, y);
        gl_FragColor = vec4(c + star * 0.8, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a0c14, roughness: 0.6 }));
  ground.position.y = GROUND; scene.add(ground);
  scene.fog = new THREE.Fog(0x0b1326, 60, AHEAD * CHUNK - 40);
  const hemi = new THREE.HemisphereLight(0x8fb0ff, 0x241a30, 0.9), moon = new THREE.DirectionalLight(0xb8ccff, 1.5);
  moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03;
  const lamp = new THREE.PointLight(0xffc080, 0, 22, 1.4); scene.add(hemi, moon, moon.target, lamp);

  // ---- tail light trail: a ribbon through the last positions, bright at the bike and black at the end (additive)
  const TN = 48, trailPos = new Float32Array(TN * 6), trailCol = new Float32Array(TN * 6), trailIdx = [], hist = [];
  for (let i = 0; i < TN - 1; i++) { const a = i * 2; trailIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3)); trailGeo.setAttribute("color", new THREE.BufferAttribute(trailCol, 3)); trailGeo.setIndex(trailIdx);
  const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  trail.frustumCulled = false; scene.add(trail);
  function updateTrail(pos, strength, boost, heading, level) {
    const wx = Math.sin(heading) * 0.05, wz = Math.cos(heading) * 0.05;   // flat ribbon, so the chase camera sees its width
    if (!hist.length || hist[0].distanceToSquared(pos) > 0.09) { hist.unshift(pos.clone()); if (hist.length > TN) hist.pop(); } else hist[0].copy(pos);
    for (let i = 0; i < TN; i++) {
      const p = hist[Math.min(i, hist.length - 1)], f = (1 - i / (TN - 1)) ** 1.6 * strength;
      trailPos.set([p.x - wx, p.y, p.z - wz, p.x + wx, p.y, p.z + wz], i * 6);
      for (const o of [0, 3]) trailCol.set(level ? INV_COLORS[level - 1].map((c) => c * f) : boost ? [f * 0.1, f * 0.5, f * 1.1] : [f * 0.75, f * 0.015, f * 0.01], i * 6 + o);
    }
    trailGeo.attributes.position.needsUpdate = trailGeo.attributes.color.needsUpdate = true;
  }

  // ---- sparks
  const SN = 260, sp = new Float32Array(SN * 3), sc = new Float32Array(SN * 3), sv = Array.from({ length: SN }, () => ({ v: new THREE.Vector3(), life: 0, c: new THREE.Color() })); let sNext = 0;
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sGeo.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const sparks = new THREE.Points(sGeo, new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sparks.frustumCulled = false; scene.add(sparks);
  function burst(pos, n, color, dir, spread = 6) {
    for (let i = 0; i < n; i++) { const k = sNext++ % SN, q = sv[k]; sp.set([pos.x, pos.y, pos.z], k * 3); q.c.set(color);
      q.v.set((Math.random() - 0.5) * spread, Math.random() * spread * 0.7, (Math.random() - 0.5) * spread).add(dir); q.life = 0.4 + Math.random() * 0.5; }
  }
  function updateSparks(dt) {
    sv.forEach((q, k) => { q.life -= dt; q.v.y -= 12 * dt; for (let a = 0; a < 3; a++) { sp[k * 3 + a] += q.v.getComponent(a) * dt; sc[k * 3 + a] = Math.max(0, q.life) * 2.5 * q.c.toArray()[a]; } });
    sGeo.attributes.position.needsUpdate = sGeo.attributes.color.needsUpdate = true;
  }

  const pal = { neon: PALETTES[0].neon.clone(), fog: PALETTES[0].fog.clone(), glow: PALETTES[0].glow.clone() };
  return {
    burst,
    reset(game) {
      track = game.track; hist.length = 0;
      for (const g of live.values()) { g.removeFromParent(); free[g.userData.kind].push(g); } live.clear(); for (const w of wrecks.splice(0)) retire(w.g);   // ids start over with each game
      for (const c of chunks.values()) for (const m of c.meshes) { m.geometry.dispose(); m.removeFromParent(); }
      for (const g of gates.values()) g.removeFromParent(); chunks = new Map(); gates = new Map();
    },
    neon: pal.neon,
    update(game, time, dt, camera, bikePos, tailWorld, zoom = 0) {
      updateRoad(game.s); sync(game, time); updateGaps(game, time, dt); updateWrecks(dt); updateSparks(dt);
      updateTrail(tailWorld, Math.min(1, game.v / 40) * (game.crashT > 0 ? 0 : 1) * (1 - 0.8 * zoom), game.boosting, track.heading(game.s), game.invLevel);
      const want = PALETTES[(game.sector - 1) % PALETTES.length]; for (const k in pal) pal[k].lerp(want[k], Math.min(1, dt * 1.2));
      for (const m of neonMats) { m.emissive.copy(pal.neon); if (m !== railMat) m.color.copy(pal.neon); }
      scene.fog.color.copy(pal.fog); sky.material.uniforms.fogC.value.copy(pal.fog); sky.material.uniforms.glow.value.copy(pal.glow);
      sky.position.copy(camera.position); ground.position.x = bikePos.x; ground.position.z = bikePos.z;
      moon.position.copy(bikePos).add(P.set(8, 22, 9)); moon.target.position.copy(bikePos);
      // one real light plays whichever street lamp or tunnel strip is closest, so the bike flickers as it passes them
      const i = Math.floor(game.s / CHUNK), tunnel = inTunnel(i), half = CHUNK / 2, n = Math.round((game.s - 12) / half), ls = tunnel ? Math.round(game.s / 12) * 12 : 12 + n * half;
      const lp = track.at(ls, tunnel ? 0 : (n % 2 ? -1 : 1) * 7.4); lamp.position.set(lp.x, lp.y + 6.8, lp.z);
      lamp.color.copy(tunnel ? pal.neon : WARM); lamp.intensity = 90 * Math.max(0, 1 - Math.abs(ls - game.s) / (tunnel ? 9 : 22));
    },
  };
}
const INV_COLORS = [[1.1, 0.7, 0.15], [1.1, 0.2, 0.75], [0.6, 0.35, 1.2]];   // gold, pink, violet: one per invincibility level
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const WARM = new THREE.Color(0xffc080);
