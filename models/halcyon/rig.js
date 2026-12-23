// Rider rig: a skeleton built from the SPEC section 15 joint table, automatic skin weights, and analytic two-bone IK
// that keeps the hands on the grips and the feet on the pegs while the torso tucks, leans and looks around.
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";

// Sculta coordinates (x forward, y left, z up) -> GLB (x forward, y up, z = -y).
const J = (x, y, z) => new THREE.Vector3(x, z, -y);

// name: [x, y, z, parent] in sculta coordinates. Torso joints follow the jacket/neck limbs in halcyon.sp.
const JOINTS = {
  pelvis: [-0.30, 0, 0.76, null], spine: [-0.06, 0, 0.83, "pelvis"], chest: [0.17, 0, 0.90, "spine"],
  neck: [0.23, 0, 0.94, "chest"], head: [0.36, 0, 1.03, "neck"], headTop: [0.46, 0, 1.07, "head"],
};
for (const [S, s] of [["L", 1], ["R", -1]]) Object.assign(JOINTS, {
  ["shoulder" + S]: [0.195, s * 0.185, 0.90, "chest"], ["elbow" + S]: [0.43, s * 0.27, 0.84, "shoulder" + S],
  ["wrist" + S]: [0.615, s * 0.29, 0.855, "elbow" + S], ["hand" + S]: [0.665, s * 0.29, 0.85, "wrist" + S],
  ["hip" + S]: [-0.30, s * 0.10, 0.74, "pelvis"], ["knee" + S]: [0.14, s * 0.25, 0.65, "hip" + S],
  ["ankle" + S]: [-0.20, s * 0.27, 0.37, "knee" + S], ["toe" + S]: [-0.03, s * 0.26, 0.31, "ankle" + S],
});
// Each skinning bone owns the segment from its joint to this child joint.
const SEG = { pelvis: "spine", spine: "chest", chest: "neck", neck: "head", head: "headTop" };
for (const S of ["L", "R"]) Object.assign(SEG, {
  ["shoulder" + S]: "elbow" + S, ["elbow" + S]: "wrist" + S, ["wrist" + S]: "hand" + S,
  ["hip" + S]: "knee" + S, ["knee" + S]: "ankle" + S, ["ankle" + S]: "toe" + S,
});
const LR = (...names) => names.flatMap((n) => [n + "L", n + "R"]);
// Which bones may move which mesh, so a glove never follows the head and hair stays rigid.
const ALLOWED = {
  rider_jacket: ["pelvis", "spine", "chest", "neck", ...LR("shoulder", "elbow", "wrist")],
  rider_pants: ["pelvis", ...LR("hip", "knee")],
  rider_skin: ["chest", "neck", "head"],
  rider_hair: ["head"],
  rider_gloves: LR("wrist"),
  rider_boots: LR("knee", "ankle"),
};

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

function segDist(p, a, b) {
  _c.subVectors(b, a); const t = THREE.MathUtils.clamp(_a.subVectors(p, a).dot(_c) / _c.lengthSq(), 0, 1);
  return _b.copy(a).addScaledVector(_c, t).distanceTo(p);
}

export function buildRig(root, { scene, camera, renderer, controls }) {
  // ---- bones: all start with identity rotation, so a bone's rest world direction is just child - joint
  const rest = {}, bones = {};
  for (const [n, [x, y, z, parent]] of Object.entries(JOINTS)) {
    rest[n] = J(x, y, z); const b = new THREE.Bone(); b.name = "rig_" + n; bones[n] = b;
    b.position.copy(parent ? rest[n].clone().sub(rest[parent]) : rest[n]);
    if (parent) bones[parent].add(b);
  }
  root.add(bones.pelvis); root.updateMatrixWorld(true);
  const list = Object.values(bones), index = Object.fromEntries(Object.keys(bones).map((n, i) => [n, i]));
  const skeleton = new THREE.Skeleton(list);
  const restDir = (n) => rest[SEG[n]].clone().sub(rest[n]).normalize();
  const restLen = (n) => rest[SEG[n]].distanceTo(rest[n]);

  // ---- skin: two nearest allowed bone segments per vertex, sharp inverse-distance blend
  for (const mesh of [...root.children].filter((o) => o.isMesh && ALLOWED[o.name])) {
    const g = mesh.geometry, pos = g.attributes.position, n = pos.count, allowed = ALLOWED[mesh.name];
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      let b1 = allowed[0], d1 = Infinity, b2 = allowed[0], d2 = Infinity;
      for (const bn of allowed) {
        const d = segDist(p, rest[bn], rest[SEG[bn]]);
        if (d < d1) { b2 = b1; d2 = d1; b1 = bn; d1 = d; } else if (d < d2) { b2 = bn; d2 = d; }
      }
      const w1 = 1 / Math.pow(d1 + 0.004, 6), w2 = allowed.length > 1 ? 1 / Math.pow(d2 + 0.004, 6) : 0;
      si[i * 4] = index[b1]; si[i * 4 + 1] = index[b2]; sw[i * 4] = w1 / (w1 + w2); sw[i * 4 + 1] = w2 / (w1 + w2);
    }
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    const sk = new THREE.SkinnedMesh(g, mesh.material);
    sk.name = mesh.name; sk.castShadow = sk.receiveShadow = true; sk.frustumCulled = false;
    sk.position.copy(mesh.position); sk.quaternion.copy(mesh.quaternion); sk.scale.copy(mesh.scale);
    mesh.parent.add(sk); mesh.removeFromParent(); sk.updateMatrixWorld(true); sk.bind(skeleton);
  }

  // ---- IK targets (draggable in rig mode) and pole hints that pick the bend direction
  const group = new THREE.Group(); group.visible = false; root.add(group);   // targets live in rider space, so they ride and lean with the bike
  const helper = new THREE.SkeletonHelper(bones.pelvis); helper.material.depthTest = false; helper.renderOrder = 10; group.add(helper);
  const handleGeo = new THREE.SphereGeometry(0.028, 20, 12), targets = {}, handles = [];
  const LIMBS = [];
  for (const S of ["L", "R"]) {
    const out = S === "L" ? -1 : 1;   // GLB z sign of this side
    LIMBS.push({ root: "shoulder" + S, mid: "elbow" + S, end: "wrist" + S, target: "hand" + S, color: 0x34d0ff, pole: new THREE.Vector3(0, -0.02, out * 0.04) });
    LIMBS.push({ root: "hip" + S, mid: "knee" + S, end: "ankle" + S, target: "foot" + S, color: 0xffc23a, pole: new THREE.Vector3(0.04, 0.02, out * 0.01) });
  }
  for (const l of LIMBS) {
    // handles are hidden (material.visible = false) but still raycast, so clicking a hand or foot still grabs it
    const h = new THREE.Mesh(handleGeo, new THREE.MeshBasicMaterial({ color: l.color, visible: false }));
    h.renderOrder = 11; h.name = l.target; h.userData.home = rest[l.end].clone(); h.position.copy(h.userData.home);
    group.add(h); targets[l.target] = h; handles.push(h);
  }

  const gizmo = new TransformControls(camera, renderer.domElement); gizmo.setSize(0.6);
  const gizmoHelper = gizmo.getHelper(); gizmoHelper.visible = false; scene.add(gizmoHelper);
  gizmo.addEventListener("dragging-changed", (e) => { controls.enabled = !e.value; });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let downAt = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!group.visible || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4 || gizmo.dragging || gizmo.axis) return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(handles)[0];
    if (hit) { gizmo.attach(hit.object); gizmoHelper.visible = true; } else { gizmo.detach(); gizmoHelper.visible = false; }
  });

  // ---- two-bone IK in rider (root) space, so it works while the bike moves, yaws and leans
  const S0 = new THREE.Vector3(), T = new THREE.Vector3(), E = new THREE.Vector3(), dir = new THREE.Vector3(), perp = new THREE.Vector3(), poleW = new THREE.Vector3();
  const qRoot = new THREE.Quaternion(), qMid = new THREE.Quaternion(), rootInv = new THREE.Quaternion();
  function solve(l) {
    const rb = bones[l.root], mb = bones[l.mid], eb = bones[l.end], a = restLen(l.root), b = restLen(l.mid);
    root.worldToLocal(rb.getWorldPosition(S0)); T.copy(targets[l.target].position);
    const dist = THREE.MathUtils.clamp(S0.distanceTo(T), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    dir.subVectors(T, S0).normalize();
    poleW.copy(rest[l.mid]).add(l.pole).sub(S0);
    perp.copy(poleW).addScaledVector(dir, -poleW.dot(dir)).normalize();
    const cosA = (a * a + dist * dist - b * b) / (2 * a * dist), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    E.copy(S0).addScaledVector(dir, a * cosA).addScaledVector(perp, a * sinA);
    const W = _c.copy(S0).addScaledVector(dir, dist);
    qRoot.setFromUnitVectors(restDir(l.root), _a.subVectors(E, S0).normalize());
    qMid.setFromUnitVectors(restDir(l.mid), _b.subVectors(W, E).normalize());
    rb.parent.getWorldQuaternion(_q).premultiply(rootInv); rb.quaternion.copy(_q.invert().multiply(qRoot));
    mb.quaternion.copy(_q2.copy(qRoot).invert().multiply(qMid));
    eb.quaternion.copy(qMid).invert();   // hands and feet keep their rest orientation on grip and peg
  }

  const pose = { tuck: 0, lean: 0, look: 0 }, D = THREE.MathUtils.degToRad;
  // auto: extra lean/look/tuck (degrees) from riding, added on top of the slider pose
  function update(time, speed, auto = {}) {
    auto = { lean: 0, look: 0, tuck: 0, ...auto };
    root.updateWorldMatrix(true, false); root.getWorldQuaternion(rootInv).invert();
    const tuck = D(pose.tuck + auto.tuck + Math.min(speed, 40) / 40 * 8), lean = D(pose.lean + auto.lean);
    const breathe = Math.sin(time * 1.6) * D(0.8);
    // pelvis slides toward the lean side and rolls; spine and chest share the tuck; neck and head counter it to keep eyes up
    bones.pelvis.position.copy(rest.pelvis).add(_a.set(0, 0, Math.sin(lean) * 0.08));
    bones.pelvis.quaternion.setFromAxisAngle(X, lean);
    bones.spine.quaternion.setFromAxisAngle(Z, -tuck * 0.5 + breathe);
    bones.chest.quaternion.setFromAxisAngle(Z, -tuck * 0.5);
    bones.neck.quaternion.setFromAxisAngle(Z, tuck * 0.45);
    bones.head.quaternion.setFromAxisAngle(Z, tuck * 0.35).multiply(_q.setFromAxisAngle(Y, D(pose.look + auto.look))).multiply(_q2.setFromAxisAngle(X, -lean * 0.7));
    bones.pelvis.updateMatrixWorld(true);
    for (const l of LIMBS) { solve(l); bones[l.root].updateMatrixWorld(true); }
  }

  function setVisible(on) { group.visible = on; if (!on) { gizmo.detach(); gizmoHelper.visible = false; } }
  function reset() { for (const h of handles) h.position.copy(h.userData.home); Object.assign(pose, { tuck: 0, lean: 0, look: 0 }); }
  return { pose, update, setVisible, reset, group };
}
