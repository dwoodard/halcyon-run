// Touch controls for phones and tablets. index.html imports this file only when the main pointer is a finger, so
// nothing in here can affect desktop. One floating stick on the left half, four buttons on the right and a fifth when a level is stored, automatic throttle.

// Pure: turns stick and buttons into the same input object the keyboard makes. stick x: + right, y: + up, both -1..1.
export function mapTouch({ x = 0, y = 0, boost = false, jump = false, q = false, e = false, burst = false }, game) {
  const past = (v, t) => (v > t ? 1 : v < -t ? -1 : 0), out = { steer: 0, gas: false, brake: false, boost, jump, roll: (e ? 1 : 0) - (q ? 1 : 0) };
  if (game.air) { out.steer = past(x, 0.5); out.gas = past(y, 0.5) > 0; out.brake = past(y, 0.5) < 0; }   // spin and flip are on or off
  else if (game.grind) out.steer = past(x, 0.3);
  else {
    out.steer = Math.sign(x) * Math.max(0, Math.abs(x) - 0.15) / 0.85;   // analog lean with a small dead zone
    if (game.manual) { out.gas = y > 0.35; out.brake = y < -0.35; } else { out.brake = y < -0.6 && -y > Math.abs(x); out.gas = !out.brake; }
  }
  if (burst) out.burst = true;
  if (!game.air && !game.grind) { if (q) out.wheelie = true; if (e) out.stoppie = true; }
  return out;
}

const RADIUS = 56;   // px from the stick centre to full tilt
const CSS = `
  body.touch { touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: none; position: fixed; inset: 0;
    --l: max(16px, env(safe-area-inset-left)); --r: max(16px, env(safe-area-inset-right)); --b: max(14px, env(safe-area-inset-bottom)); --t: max(10px, env(safe-area-inset-top)); }
  #touch { position: fixed; inset: 0; touch-action: none; } body:not(.play) #touch { display: none; }
  #touch button { position: absolute; display: grid; place-items: center; padding: 0; border: 2px solid #ffffff66; border-radius: 50%; background: #0a0e1a80; color: #fff; font: 800 12px/1.1 system-ui, sans-serif; touch-action: none; -webkit-tap-highlight-color: transparent; }
  #touch button.on { background: var(--neon); color: #05070d; border-color: #fff; }
  #t-jump { width: 96px; height: 96px; right: var(--r); bottom: var(--b); font-size: 18px !important; } #t-boost { width: 72px; height: 72px; right: calc(var(--r) + 12px); bottom: calc(var(--b) + 110px); }
  #t-burst { width: 52px; height: 52px; right: calc(var(--r) + 22px); bottom: calc(var(--b) + 190px); background: #ffd24a !important; color: #140c00 !important; border-color: #fff !important; } #touch #t-burst:not(.ready) { display: none; }
  #t-q { width: 72px; height: 72px; right: calc(var(--r) + 110px); bottom: var(--b); } #t-e { width: 72px; height: 72px; right: calc(var(--r) + 98px); bottom: calc(var(--b) + 84px); }
  #t-pause, #t-cam { width: 44px; height: 44px; top: var(--t); } #t-pause { right: var(--r); } #t-cam { right: calc(var(--r) + 54px); }
  #touch svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
  #t-stick { position: absolute; width: 112px; height: 112px; margin: -56px; border-radius: 50%; border: 2px solid #ffffff55; background: #0a0e1a55; left: calc(var(--l) + 80px); top: calc(100% - var(--b) - 76px); pointer-events: none; }
  #t-stick i { position: absolute; left: 50%; top: 50%; width: 48px; height: 48px; margin: -24px; border-radius: 50%; background: #ffffffb0; }
  .touch #tl { left: var(--l); top: var(--t); } .touch #tr { right: calc(var(--r) + 112px); top: var(--t); } .touch #gate { display: none; }
  .touch #br { right: calc(var(--r) + 112px); top: calc(var(--t) + 26px); bottom: auto; display: flex; gap: 5px; align-items: baseline; } .touch #br .small { margin: 0; }
  .touch #bars { left: 50%; bottom: auto; top: var(--t); width: 24vw; transform: translateX(-50%); } .touch .lab { font-size: 12px; } .touch .bar { height: 8px; margin-top: 3px; }
  .touch #invLab { height: 14px; } .touch #invBar { margin: 2px 0 3px; } .touch #bars:is(.on, .dying, .ready) #invLab { font-size: 12px; } .touch #bars.on #invBar, .touch #bars.dying #invBar { height: 8px; margin-bottom: 3px; } .touch #pips { gap: 2px; margin: 0 auto 3px 6px; } .touch #pips i { width: 9px; height: 5px; }
  .touch .big { font-size: 24px; } .touch #speed { font-size: 26px; } .touch .small { font-size: 12px; margin-top: 3px; }
  .touch #toast { font-size: 22px; top: 20%; } .touch #chain { bottom: 5%; width: 30vw; } .touch #names { font-size: 14px; } .touch #total, .touch #chain.banked #total { font-size: 26px; } .touch #window { width: 130px; }
  .touch #meter { width: 150px; margin: -6px -75px; } .touch #meter.up { transform: translateX(-120px) rotate(-90deg); }
  .touch #menu { gap: 10px; padding: 0 0 max(18px, env(safe-area-inset-bottom)) max(28px, env(safe-area-inset-left)); } .touch h1 { font-size: clamp(34px, 12vh, 72px); } .touch #sub { font-size: 14px; line-height: 1.4; } .touch #keys { display: none; }
  #t-help { margin: 0; font-size: 13px; line-height: 1.5; color: #b4bfd4; max-width: 62ch; } #t-help b { color: #fff; }
  #t-row { display: flex; gap: 12px; } #t-mute { font: 700 16px system-ui, sans-serif; min-height: 48px; padding: 0 20px; border: 2px solid #ffffff55; border-radius: 6px; background: #0a0e1a80; color: #fff; }
  #t-turn { display: none; position: fixed; inset: 0; z-index: 5; background: #070a12; place-content: center; justify-items: center; gap: 20px; font: italic 800 24px system-ui, sans-serif; text-align: center; }
  #t-turn i { width: 84px; height: 48px; border: 4px solid var(--red); border-radius: 9px; } @media (orientation: portrait) { #t-turn { display: grid; } }`;

// hooks: { pause(), camera(), mute() -> muted }
export function mountTouch(hooks) {
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  document.head.append(el("style", { textContent: CSS })); document.body.classList.add("touch");
  document.querySelector("meta[name=viewport]").content = "width=device-width, initial-scale=1, viewport-fit=cover";
  const button = (id, text, label = text) => { const b = el("button", { id: `t-${id}`, type: "button", tabIndex: -1, textContent: text }); b.setAttribute("aria-label", label); return b; };
  const icon = (id, label, path) => { const b = button(id, "", label); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`; return b; };
  const pad = { boost: button("boost", "BOOST"), jump: button("jump", "JUMP"), q: button("q", "WHEELIE"), e: button("e", "STOPPIE"), burst: button("burst", "GO", "Go invincible") };
  const pauseB = icon("pause", "Pause", "M8 5v14M16 5v14"), camB = icon("cam", "Change camera", "M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7");
  const knob = el("i"), stick = el("div", { id: "t-stick" }, knob), root = el("div", { id: "touch" }, stick, ...Object.values(pad), camB, pauseB);
  document.getElementById("menu").before(root);
  const help = el("p", { id: "t-help" }); help.innerHTML = "<b>Left thumb</b> leans, and pulls down to brake. In the air it spins and flips. In a wheelie it balances.<br><b>Right thumb</b> jumps, boosts and does tricks. In the air, the jump button dodges a car, and holding it brakes. The gold GO button makes you invincible once a level is stored. Hold BOOST in a roll to spin faster. The throttle is automatic.";
  const mute = el("button", { id: "t-mute", type: "button", textContent: "Mute" }), go = document.getElementById("go"), row = el("div", { id: "t-row" }); go.before(row); row.append(go, mute); row.after(help);
  document.body.append(el("div", { id: "t-turn" }, el("i"), "Turn your phone sideways"));
  mute.onclick = () => { mute.textContent = hooks.mute() ? "Unmute" : "Mute"; };

  const s = { x: 0, y: 0, boost: false, jump: false, q: false, e: false, burst: false }, tapped = new Set(), owner = {}; let stickId = null, cx = 0, cy = 0;
  // a button is held by the finger that pressed it; a tap shorter than one frame is remembered until the game has seen it
  for (const [name, b] of Object.entries(pad)) {
    b.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); try { b.setPointerCapture(ev.pointerId); } catch {} owner[name] = ev.pointerId; s[name] = true; tapped.add(name); b.classList.add("on"); });
    const up = (ev) => { if (owner[name] !== ev.pointerId) return; owner[name] = null; s[name] = false; b.classList.remove("on"); };
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, up);
  }
  for (const [b, act] of [[pauseB, hooks.pause], [camB, hooks.camera]]) b.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); act(); });
  const tilt = (ev) => {
    const dx = ev.clientX - cx, dy = ev.clientY - cy, k = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
    s.x = dx * k / RADIUS; s.y = -dy * k / RADIUS; knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  };
  const drop = (ev) => { if (ev && ev.pointerId !== stickId) return; stickId = null; s.x = s.y = 0; knob.style.transform = stick.style.left = stick.style.top = ""; };
  root.addEventListener("pointerdown", (ev) => {   // the stick appears under the thumb, anywhere on the left half
    ev.preventDefault(); if (stickId !== null || ev.clientX > innerWidth / 2) return;
    stickId = ev.pointerId; cx = ev.clientX; cy = ev.clientY; stick.style.left = `${cx}px`; stick.style.top = `${cy}px`; try { root.setPointerCapture(stickId); } catch {}
  });
  root.addEventListener("pointermove", (ev) => { if (ev.pointerId === stickId) tilt(ev); });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) root.addEventListener(t, drop);
  document.addEventListener("contextmenu", (ev) => ev.preventDefault());
  function release() { drop(); tapped.clear(); for (const n in pad) { owner[n] = null; s[n] = false; pad[n].classList.remove("on"); } }

  const portrait = matchMedia("(orientation: portrait)"); portrait.addEventListener("change", () => { if (portrait.matches) hooks.pause(); });
  const label = (b, text) => { if (b.textContent !== text) { b.textContent = text; b.setAttribute("aria-label", text); } };
  return {
    release,
    input(game) {
      label(pad.q, game.air ? "ROLL LEFT" : "WHEELIE"); label(pad.e, game.air ? "ROLL RIGHT" : "STOPPIE"); label(pad.jump, game.air || game.airBrake ? "DODGE" : "JUMP");
      pad.burst.classList.toggle("ready", game.stored > 0 && !game.invOn);
      const now = { ...s }; for (const n of tapped) now[n] = true; tapped.clear(); return mapTouch(now, game);
    },
  };
}
