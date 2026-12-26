// The desktop HUD: boost and invincibility curve around the bike, brackets lock onto the next gap, and shooting it is a headline.
// Phones never load this file. It restyles the shared HUD elements in index.html and adds its own.
import * as THREE from "three";
import { KINDS } from "./sim.js";

const LEFT = "M-64.3 76.6 A100 100 0 0 1 -64.3 -76.6", RIGHT = "M64.3 76.6 A100 100 0 0 0 64.3 -76.6", TOP = "M-69.6 -89 A113 113 0 0 1 69.6 -89";   // radius 100 = one --hr
// --hx, --hy, --hr: the bike's place on screen and the radius around it, in px
const CSS = `
  .halo { --mint: #6dffc4; --gold: #ffd24a; }
  .halo #score, .halo #sector { font-size: 34px; }
  .halo #br { right: auto; left: calc(50% + 58px); bottom: 26px; width: 240px; text-align: left; } .halo #br .small { margin-top: 2px; }
  .halo #chain { left: auto; right: calc(50% + 50px); bottom: 30px; width: min(460px, 38vw); transform: none; text-align: right; display: flex; flex-direction: column; }
  .halo #total { order: 1; font-size: 48px; line-height: 1.1; } .halo #chain.banked #total { font-size: 52px; } .halo #names { order: 2; font-size: 15px; } .halo #window { order: 3; width: 170px; margin: 8px 0 0 auto; border-radius: 2px; transform-origin: right; }
  .halo #toast { top: 13%; }
  .halo #meter { left: var(--hx); top: calc(var(--hy) + var(--hr) * .72); } .halo #meter.up { top: var(--hy); transform: translateX(calc(-44px - var(--hr))) rotate(-90deg); }
  .halo #bars { left: 0; top: 0; bottom: auto; width: 0; height: 0; } .halo #bars .bar { display: none; }
  .halo.play #bars { opacity: calc(1 - var(--zoom, 0)); transition: none; }
  .halo #bars .lab { position: absolute; top: calc(var(--hy) + var(--hr) * .82); white-space: nowrap; font-size: 13px; font-weight: 700; }
  .halo #bars .lab:not(#invLab) { right: calc(var(--hr) * .77 - var(--hx)); color: var(--neon); } .halo #invLab { left: calc(var(--hx) + var(--hr) * .77); gap: 8px; align-items: center; color: var(--gold); }
  .halo #bars #pips { margin: 0; } .halo #bars:is(.on, .dying, .ready) #pips { display: flex; }
  #arcs { position: absolute; left: var(--hx); top: var(--hy); width: 1px; height: 1px; overflow: visible; } #arcs path { fill: none; stroke-width: 7.5; }
  #arcs .bed { stroke: #05070d99; stroke-width: 11.5; } #arcs .line { stroke: #ffffff2e; } #arcs .soft { stroke-width: 17; opacity: .22; }
  #arcs .boost { stroke: var(--neon); } #arcs .inv { stroke: var(--gold); } #bars:is(.on, .dying, .ready) #arcs .inv { stroke: var(--lv); stroke-width: 10; } #bars.on #arcs .inv.soft { stroke-width: 26; opacity: .35; }
  #bars.filling #arcs .boost { stroke: color-mix(in srgb, var(--neon) 35%, #fff); stroke-width: 10; } #bars.filling #arcs .boost.soft { stroke: var(--neon); stroke-width: 26; opacity: .45; } #arcs .top { stroke: var(--mint); stroke-width: 4; opacity: 0; }
  #lock { left: 0; top: 0; color: var(--mint); font-size: 22px; font-weight: 800; font-style: italic; transition: none; } #lock.race { color: var(--gold); }
  #lock::before, #lock::after { content: ""; position: absolute; top: 0; bottom: 0; width: 12px; border: 4px solid; } #lock::before { left: 0; border-right: 0; } #lock::after { right: 0; border-left: 0; }
  #threat { left: 0; top: 0; border: 3px solid #ff8a3d; border-radius: 4px; background: #ff8a3d22; transition: none; } #threat.hot { border: 4px solid #ff3b30; background: #ff3b3030; box-shadow: 0 0 22px #ff3b30a0; }
  #safe { left: var(--hx); top: calc(var(--hy) - var(--hr) * 1.2 - 54px); transform: translateX(-50%); padding: 6px 18px; border-radius: 17px; background: #fff; color: #05070d; font-size: 18px; font-weight: 800; font-style: italic; text-shadow: none; opacity: 0; } body:not(.play) #safe { visibility: hidden; }
  #lock span { position: absolute; left: 50%; bottom: calc(100% + 6px); transform: translateX(-50%); white-space: nowrap; }
  #shot { inset: 26% 0 auto; display: grid; grid-template-columns: 1fr 150px 1fr; font-size: min(8.4vw, 15vh); line-height: 1; font-weight: 900; font-style: italic; letter-spacing: -.02em; white-space: nowrap; }
  #shot b:first-child { text-align: right; } #shot b:last-child { grid-column: 3; color: var(--mint); } #shot, #clear { opacity: 0; } body:not(.play) :is(#shot, #clear) { visibility: hidden; }
  #clear { left: 0; top: 0; color: var(--mint); font-weight: 800; font-style: italic; font-size: calc(var(--hr) * .108); line-height: 24px; white-space: nowrap; } #clear > * { position: absolute; }
  #clear i { top: calc(var(--hy) + var(--hr) * .56); display: flex; align-items: center; gap: 8px; } #clear i::after { content: ""; width: calc(var(--hr) * .17); height: 16px; background: linear-gradient(currentColor, currentColor) center / 100% 3px no-repeat, linear-gradient(currentColor, currentColor) left / 3px 100% no-repeat; }
  #clear i:first-child { right: calc(var(--hr) * .17 - var(--hx)); } #clear i:nth-child(2) { left: calc(var(--hx) + var(--hr) * .17); flex-direction: row-reverse; } #clear i:nth-child(2)::after { transform: scaleX(-1); }
  #clear b { left: var(--hx); top: calc(var(--hy) - var(--hr) * 1.13 - 48px); font-size: 34px; line-height: 40px; transform: translateX(-50%); }`;

export function mountHalo() {
  const $ = (id) => document.getElementById(id), root = document.documentElement.style, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const add = (id, html) => { const e = document.createElement("div"); e.id = id; e.className = "hud"; e.innerHTML = html; $("menu").before(e); return e; };
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS })); document.body.classList.add("halo");
  const arc = (d, name) => `<path class="bed" d="${d}"/><path class="line" d="${d}"/><path class="${name} soft" pathLength="1" d="${d}"/><path class="${name}" pathLength="1" d="${d}"/>`;
  $("bars").insertAdjacentHTML("beforeend", `<svg id="arcs" aria-hidden="true"><g>${arc(LEFT, "boost")}${arc(RIGHT, "inv")}<path class="top" d="${TOP}"/></g></svg>`);
  const arcs = $("arcs"), ring = arcs.firstChild, boost = arcs.querySelectorAll(".boost"), inv = arcs.querySelectorAll(".inv"), closing = arcs.querySelector(".top");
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
    update(game, camera, bike, riderView, zoom) {
      const W = innerWidth, H = innerHeight; let x = W / 2, y = H * 0.64, r = H * 0.195; camera.updateMatrixWorld();
      if (!riderView) {   // stay on the bike, but never on top of the numbers below it
        const p = bike.position, low = project(p.x, p.y + 0.1, p.z, camera), high = project(p.x, p.y + 1.1, p.z, camera);
        r = clamp((low[1] - high[1]) * 1.55, H * 0.15, H * 0.2); x = clamp(low[0], r * 1.5, W - r * 1.5); y = clamp((low[1] + high[1]) / 2, r * 1.2, H - r - 130);
      }
      root.setProperty("--hx", `${x.toFixed(1)}px`); root.setProperty("--hy", `${y.toFixed(1)}px`); root.setProperty("--hr", `${r.toFixed(1)}px`);
      ring.setAttribute("transform", `scale(${(r / 100).toFixed(4)})`);
      for (const e of boost) e.style.strokeDasharray = `${game.boost / 100} 2`; for (const e of inv) e.style.strokeDasharray = `${game.inv} 2`;
      root.setProperty("--zoom", zoom.toFixed(3));   // the close-up is about the cars, so the gauges step back
      lockOn(game, camera, zoom); warn(game, camera);
    },
    shot(e) {
      const cm = (m) => `${Math.max(0, Math.round(m * 100))} cm`, sides = clear.querySelectorAll("i span"); sides[0].textContent = cm(e.left); sides[1].textContent = cm(e.right); clear.lastChild.textContent = `+${e.points}`;
      const fade = [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], pop = still.matches ? fade : fade.map((f, i) => ({ ...f, transform: ["scale(1.3)", "scale(1)", "scale(1)", "scale(1.04)"][i] }));
      shot.animate(pop, { duration: 1000, easing: "ease-out" }); for (const el of [clear, closing]) el.animate(fade, 1100);
    },
  };
}
