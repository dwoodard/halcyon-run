// Loads the Halcyon and its rider from models/halcyon and wires up wheels, steering, lights and the rider rig.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildRig } from "./models/halcyon/rig.js";

const DIR = "models/halcyon/", WHEEL_R = 0.37, AXLE_X = 0.9;   // must match halcyon.sp

// the GLB holds both wheels in one mesh per material: split by x and re-centre each half on its axle
function splitWheels(mesh, front, rear) {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, pos = geo.attributes.position;
  for (const [pivot, sign] of [[front, 1], [rear, -1]]) {
    const tris = []; for (let t = 0; t < pos.count; t += 3) if ((pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) * sign > 0) tris.push(t);
    const g = new THREE.BufferGeometry();
    for (const [name, src] of Object.entries(geo.attributes)) {
      const n = src.itemSize * 3, out = new src.array.constructor(tris.length * n);
      tris.forEach((t, i) => out.set(src.array.subarray(t * src.itemSize, t * src.itemSize + n), i * n));
      g.setAttribute(name, new THREE.BufferAttribute(out, src.itemSize, src.normalized));
    }
    g.translate(-AXLE_X * sign, -WHEEL_R, 0);
    const m = new THREE.Mesh(g, mesh.material); m.castShadow = m.receiveShadow = true; pivot.add(m);
  }
  mesh.removeFromParent();
}

export async function loadBike(ctx) {
  const loader = new GLTFLoader();
  const [bikeGltf, riderGltf] = await Promise.all([loader.loadAsync(DIR + "halcyon.glb"), loader.loadAsync(DIR + "rider.glb")]);
  const vehicle = new THREE.Group(), leaner = new THREE.Group(); vehicle.rotation.order = "YZX";
  const tumble = new THREE.Group(), inner = new THREE.Group(); tumble.rotation.order = "YZX"; inner.position.y = -0.6; vehicle.add(tumble); tumble.add(inner); inner.add(leaner);   // spins and flips turn about the centre of mass

  const bike = bikeGltf.scene, steerPivot = new THREE.Group(), front = new THREE.Group(), rear = new THREE.Group(), spinning = [];
  steerPivot.position.x = AXLE_X; front.position.y = WHEEL_R; rear.position.set(-AXLE_X, WHEEL_R, 0); steerPivot.add(front); bike.add(steerPivot, rear);
  bike.updateMatrixWorld(true);
  const centre = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  const spot = new THREE.SpotLight(0xfff0d8, 260, 90, 0.42, 0.7, 1.3), tail = new THREE.PointLight(0xff2010, 2.5, 5, 1.5);
  let tailMat = null;
  bike.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (/^(tires|rims|hubs|stripes)$/.test(o.name)) spinning.push(o);
    if (o.name === "screen") { o.material.side = THREE.DoubleSide; o.material.depthWrite = false; }
    if (o.name === "headlight") { spot.position.copy(centre(o)); spot.target.position.set(spot.position.x + 16, 0, 0); }
    if (o.name === "taillight") { tail.position.copy(centre(o)); tail.position.x -= 0.1; tailMat = o.material = o.material.clone(); }
  });
  bike.add(spot, spot.target, tail);
  for (const o of spinning) splitWheels(o, front, rear);
  leaner.add(bike);

  // rig built while everything is still at the origin, so bind pose and world space agree
  const rider = riderGltf.scene;
  rider.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const face = new THREE.Box3().setFromObject(rider.getObjectByName("rider_skin"));
  const eye = new THREE.Vector3(face.max.x + 0.02, face.min.y + (face.max.y - face.min.y) * 0.65 + 0.08, 0);   // raised to look over the smoked screen
  leaner.add(rider);
  const rig = buildRig(rider, { ...ctx, controls: {} });

  // stunt poses: hand and foot targets of the rig, blended from their rest place
  const limb = Object.fromEntries(["handL", "handR", "footL", "footR"].map((n) => [n, rig.group.getObjectByName(n)])), POSE = {
    "No-hander": { handL: [0.0, 1.2, -0.8], handR: [0.0, 1.2, 0.8] }, Superman: { footL: [-1.2, 1.0, -0.17], footR: [-1.2, 1.0, 0.17] },
  }, blend = { "No-hander": 0, Superman: 0 }, to = new THREE.Vector3();
  let tuck = 0, look = 0, pitch = 0, squat = 0, slide = 0, needle = 0;
  return {
    vehicle, leaner, eye, tailPos: tail.position,
    // p: { v, lean, steer, accel, brake, boost, crash 0..1, crashSide, lookIn, air, vz, spin, flip, roll, grab, charge, wheelie -1..1, manual, grind, bal, onRamp }
    update(time, dt, p) {
      const roll = p.lean * (1 - p.crash) + p.crash * 1.35 * p.crashSide;
      leaner.rotation.x = roll; squat += (p.charge * 0.07 - squat) * Math.min(1, dt * 14); leaner.position.y = p.crash * 0.28 - squat;
      pitch += ((p.onRamp ? 0.27 : p.air ? THREE.MathUtils.clamp(p.vz * 0.025, -0.16, 0.24) : 0) - pitch) * Math.min(1, dt * (p.air ? 5 : 16));
      slide += ((p.grind ? 0.45 * p.grind : 0) - slide) * Math.min(1, dt * 10); needle += ((p.manual || p.grind ? p.bal : 0) - needle) * Math.min(1, dt * 14);
      const w = p.wheelie * (p.wheelie > 0 ? 0.55 : 0.42) + (p.manual ? needle * 0.28 : 0), px = p.wheelie < 0 ? 0.9 : -0.9;   // a wheelie pivots on the rear tyre, a stoppie on the front
      tumble.rotation.set((p.grind ? needle * 0.5 : 0) + p.roll, -p.spin + slide, p.flip + pitch + w);
      tumble.position.set(px - px * Math.cos(w) - 0.6 * Math.sin(w), -px * Math.sin(w) + 0.6 * Math.cos(w), 0);
      for (const [name, pose] of Object.entries(POSE)) blend[name] += ((p.grab === name ? 1 : 0) - blend[name]) * Math.min(1, dt * 12);
      for (const [name, pose] of Object.entries(POSE)) for (const n in pose) limb[n].position.copy(limb[n].userData.home).lerp(to.fromArray(pose[n]), blend[name]);
      front.rotation.z -= (p.v / WHEEL_R) * dt; rear.rotation.z -= (p.v / WHEEL_R) * dt;
      steerPivot.rotation.y = -THREE.MathUtils.clamp(p.steer * 0.05 + p.lean * 0.05, -0.15, 0.15);
      tuck += ((p.boost ? 14 : p.brake ? -12 : THREE.MathUtils.clamp(p.accel * 0.6, -6, 6)) - tuck) * Math.min(1, dt * 4);
      look += (-p.lookIn * 28 - look) * Math.min(1, dt * 5);
      rig.update(time, p.v, { lean: THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(p.lean) * 0.42, -22, 22), look, tuck });
      tailMat.emissiveIntensity = p.brake ? 6 : 2.5; tail.intensity = p.brake ? 7 : 2.5;
    },
  };
}
