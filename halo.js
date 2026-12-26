// The desktop HUD: the speed sits under the bike with boost and the stored levels spreading out from it like wings, brackets lock onto
// the next gap, and shooting it is a headline.
// Phones never load this file. It restyles the shared HUD elements in index.html and adds its own.
import * as THREE from "three";
import { KINDS } from "./sim.js";

// --hx, --hy, --hr: the bike's place on screen and the radius around it, in px. --cx: the centre line of the wings, which glides after the bike
const CSS = `
  .halo { --mint: #6dffc4; --gold: #ffd24a; }
  .halo #score, .halo #sector { font-size: 34px; }
  .halo #br { right: auto; left: var(--cx, 50%); bottom: 20px; width: 220px; margin-left: -110px; text-align: center; } .halo #speed { font-size: 88px; } .halo #br .small { margin-top: 0; }
  .halo #chain { left: 50%; bottom: auto; top: 10%; transform: translateX(-50%); width: min(620px, 48vw); display: flex; flex-direction: column; align-items: center; }
  .halo #total { order: 1; font-size: 42px; line-height: 1.1; } .halo #chain.banked #total { font-size: 46px; } .halo #names { order: 2; font-size: 15px; } .halo #window { order: 3; width: 170px; margin: 7px 0 0; border-radius: 2px; }
  .halo #toast { top: max(23%, 185px); }
  .halo #meter { left: var(--hx); top: calc(var(--hy) + var(--hr) * .72); } .halo #meter.up { top: var(--hy); transform: translateX(calc(-44px - var(--hr))) rotate(-90deg); }
  .halo #bars { --wing: min(250px, 20vw); left: var(--cx, 50%); bottom: 0; width: 0; height: 0; } .halo.play :is(#bars, #br) { opacity: calc(1 - var(--zoom, 0)); transition: none; }
  .halo #bars::before { content: ""; position: absolute; left: -430px; bottom: -40px; width: 860px; height: 210px; background: radial-gradient(closest-side, #05070dc4, transparent); }
  .halo #bars > *, .halo #pips { position: absolute; margin: 0; } .halo #bars .lab > span:not(#pips) { display: none; } .halo #invLab { left: 0; bottom: 0; height: 0; }
  .halo #bars .bar, .halo #bars:is(.on, .dying) #invBar { bottom: 74px; width: var(--wing); height: 14px; margin: 0; border-radius: 1px; } .halo #boostBar { right: 118px; transform: skewX(35deg); } .halo #boostBar i { transform-origin: right; }
  .halo #invBar { left: 118px; transform: skewX(-35deg); visibility: hidden; } .halo #bars:is(.on, .dying) #invBar { visibility: visible; }
  .halo #pips, .halo #bars:is(.on, .dying, .ready) #pips { left: 118px; bottom: 74px; width: var(--wing); display: flex; gap: 6px; transform: skewX(-35deg); --lv: var(--gold); } .halo #pips i { flex: 1; width: auto; height: 14px; border-radius: 1px; background: linear-gradient(90deg, var(--gold) var(--p, 0%), #ffffff2b var(--p, 0%)); } .halo #bars:is(.on, .dying) #pips { visibility: hidden; }
  .halo #bars.ready #pips { filter: drop-shadow(0 0 7px #ffd24a90); }
  #wing-boost, #wing-level { bottom: 50px; font-size: 13px; font-weight: 700; line-height: 18px; letter-spacing: .02em; white-space: nowrap; } #wing-boost { right: 118px; color: var(--neon); } #wing-level { left: 118px; color: var(--gold); } #bars:is(.on, .dying) #wing-level { color: var(--lv); }
  #wing-key { left: calc(118px + var(--wing) + 26px); bottom: 66px; width: 30px; height: 30px; border-radius: 6px; background: #eef2fa; color: #05070d; box-shadow: 0 0 16px #ffd24ab0; font: 800 18px/30px system-ui, sans-serif; text-align: center; text-shadow: none; visibility: hidden; } #bars.ready #wing-key { visibility: visible; }
  #lock { left: 0; top: 0; color: var(--mint); font-size: 22px; font-weight: 800; font-style: italic; transition: none; } #lock.race { color: var(--gold); }
  #lock::before, #lock::after { content: ""; position: absolute; top: 0; bottom: 0; width: 12px; border: 4px solid; } #lock::before { left: 0; border-right: 0; } #lock::after { right: 0; border-left: 0; }
  #threat { left: 0; top: 0; border: 3px solid #ff8a3d; border-radius: 4px; background: #ff8a3d22; transition: none; } #threat.hot { border: 4px solid #ff3b30; background: #ff3b3030; box-shadow: 0 0 22px #ff3b30a0; }
  #safe { left: var(--hx); top: calc(var(--hy) - var(--hr) * 1.2 - 54px); transform: translateX(-50%); padding: 6px 18px; border-radius: 17px; background: #fff; color: #05070d; font-size: 18px; font-weight: 800; font-style: italic; text-shadow: none; opacity: 0; } body:not(.play) #safe { visibility: hidden; }
  #lock span { position: absolute; left: 50%; bottom: calc(100% + 6px); transform: translateX(-50%); white-space: nowrap; }
  #shot { inset: max(26%, 175px) 0 auto; display: grid; grid-template-columns: 1fr 150px 1fr; font-size: min(8.4vw, 15vh); line-height: 1; font-weight: 900; font-style: italic; letter-spacing: -.02em; white-space: nowrap; }
  #shot b:first-child { text-align: right; } #shot b:last-child { grid-column: 3; color: var(--mint); } #shot, #clear { opacity: 0; } body:not(.play) :is(#shot, #clear) { visibility: hidden; }
  #clear { left: 0; top: 0; color: var(--mint); font-weight: 800; font-style: italic; font-size: calc(var(--hr) * .108); line-height: 24px; white-space: nowrap; } #clear > * { position: absolute; }
  #clear i { top: calc(var(--hy) + var(--hr) * .56); display: flex; align-items: center; gap: 8px; } #clear i::after { content: ""; width: calc(var(--hr) * .17); height: 16px; background: linear-gradient(currentColor, currentColor) center / 100% 3px no-repeat, linear-gradient(currentColor, currentColor) left / 3px 100% no-repeat; }
  #clear i:first-child { right: calc(var(--hr) * .17 - var(--hx)); } #clear i:nth-child(2) { left: calc(var(--hx) + var(--hr) * .17); flex-direction: row-reverse; } #clear i:nth-child(2)::after { transform: scaleX(-1); }
  #clear b { left: var(--hx); top: calc(var(--hy) - var(--hr) * 1.13 - 48px); font-size: 34px; line-height: 40px; transform: translateX(-50%); }`;

export function mountHalo() {
  const $ = (id) => document.getElementById(id), root = document.documentElement.style, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const add = (id, html) => { const e = document.createElement("div"); e.id = id; e.className = "hud"; e.innerHTML = html; $("menu").before(e); return e; };
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS })); document.body.classList.add("halo");
  $("bars").insertAdjacentHTML("beforeend", `<div id="wing-boost">BOOST</div><div id="wing-level"></div><div id="wing-key">W</div>`); const level = $("wing-level"); let cx = null;
  const lock = add("lock", "<span></span>"), threat = add("threat", ""), safe = add("safe", "CLEAR"), shot = add("shot", "<b>SHOT</b><b>THE GAP</b>"), clear = add("clear", "<i><span></span></i><i><span></span></i><b></b>");
  const v = new THREE.Vector3(), still = matchMedia("(prefers-reduced-motion: reduce)");
  const project = (x, y, z, camera) => { v.set(x, y, z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, v.z < 1]; };

  function lockOn(game, camera, zoom) {   // brackets around the two cars of the nearest gap
    const g = game.weave ? null : game.shots[0], s = g && Math.min(g.a.s - KINDS[g.a.kind].hl, g.b.s - KINDS[g.b.kind].hl), dist = g ? s - game.s : 0; let show = 0;
    if (g && dist > 4) {
      const l = game.track.at(s, g.a.d - KINDS[g.a.kind].hw), r = game.track.at(s, g.b.d + KINDS[g.b.kind].hw), [x0, y0, a] = project(l.x, l.y, l.z, camera), [x1, y1, b] = project(r.x, r.y + 2.2, r.z, camera);
      if (a && b) {
        const w = Math.max(48, x1 - x0 + 20), h = Math.max(30, y0 - y1 + 12); show = clamp((dist - 4) / 12, 0, 1) * (1 - zoom);   // gone before the cars fill the view
        lock.style.transform = `translate(${(x0 + x1 - w) / 2}px, ${(y0 + y1 - h) / 2}px)`; lock.style.width = `${w}px`; lock.style.height = `${h}px`;
        lock.classList.toggle("race", g.race); lock.firstChild.textContent = `${g.race ? "Boost  " : ""}${Math.round(dist)} m`;
      }
    }
    lock.style.visibility = show ? "" : "hidden"; lock.style.opacity = show || "";
  }
  function warn(game, camera) {   // a box around the car the bike is about to hit
    const w = game.danger, c = w?.car, show = w && game.time - w.since > 0.08; threat.style.visibility = show ? "" : "hidden"; if (!show) return;
    const k = KINDS[c.kind], l = game.track.at(c.s - k.hl, c.d - k.hw), r = game.track.at(c.s - k.hl, c.d + k.hw), [x0, y0] = project(l.x, l.y + 0.2, l.z, camera), [x1, y1] = project(r.x, r.y + { sedan: 1.4, van: 2.1, truck: 3.5 }[c.kind], r.z, camera);
    threat.classList.toggle("hot", w.hot); threat.style.transform = `translate(${x0 - 8}px, ${y1 - 8}px)`; threat.style.width = `${Math.max(8, x1 - x0 + 10)}px`; threat.style.height = `${Math.max(8, y0 - y1 + 10)}px`;
  }
  return {
    clear() { const fade = [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }]; safe.animate(fade, 700); },
    update(game, camera, bike, riderView, zoom, dt) {
      const W = innerWidth, H = innerHeight; let x = W / 2, y = H * 0.64, r = H * 0.195; camera.updateMatrixWorld();
      if (!riderView) {   // stay on the bike, but never on top of the numbers below it
        const p = bike.position, low = project(p.x, p.y + 0.1, p.z, camera), high = project(p.x, p.y + 1.1, p.z, camera);
        r = clamp((low[1] - high[1]) * 1.55, H * 0.15, H * 0.2); x = clamp(low[0], r * 1.5, W - r * 1.5); y = clamp((low[1] + high[1]) / 2, r * 1.2, H - r - 130);
      }
      root.setProperty("--hx", `${x.toFixed(1)}px`); root.setProperty("--hy", `${y.toFixed(1)}px`); root.setProperty("--hr", `${r.toFixed(1)}px`);
      cx = cx === null ? x : zoom > 0.03 ? cx : cx + (x - cx) * Math.min(1, dt * 5);   // the close-up moves the bike on screen, which is not worth chasing
       const edge = Math.min(W / 2, 450); root.setProperty("--cx", `${clamp(cx, edge, W - edge).toFixed(1)}px`);
      const text = game.invOn ? `INVINCIBLE  ${game.burstLeft.toFixed(1)} s` : game.stored ? `LEVEL ${game.stored}` : "LEVEL"; if (level.textContent !== text) level.textContent = text;
      root.setProperty("--zoom", zoom.toFixed(3));   // the close-up is about the cars, so the gauges step back
      lockOn(game, camera, zoom); warn(game, camera);
    },
    shot(e) {
      const cm = (m) => `${Math.max(0, Math.round(m * 100))} cm`, sides = clear.querySelectorAll("i span"); sides[0].textContent = cm(e.left); sides[1].textContent = cm(e.right); clear.lastChild.textContent = `+${e.points}`;
      const fade = [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], pop = still.matches ? fade : fade.map((f, i) => ({ ...f, transform: ["scale(1.3)", "scale(1)", "scale(1)", "scale(1.04)"][i] }));
      shot.animate(pop, { duration: 1000, easing: "ease-out" }); clear.animate(fade, 1100);
    },
  };
}
