// Tuning mode for the gap camera, loaded only by ?tune. The bike rides itself through a gap every few seconds while the sliders change the camera live.
const SLIDERS = [
  ["angle", "Angle", 15, 75, 1, "°", "low, looking ahead", "high, looking down"], ["distance", "Distance", 8, 18, 0.5, " m", "close", "far"],
  ["time", "Slow motion", 0.3, 2.5, 0.1, " s", "short", "long"], ["rise", "Swing up", 2, 20, 0.5, "", "slow", "fast"], ["fall", "Swing down", 1, 12, 0.5, "", "slow", "fast"],
];
const PAIRS = [["sedan", "sedan"], ["sedan", "van"], ["truck", "truck"]];
const CSS = `
  #tune { position: fixed; right: 24px; top: 110px; width: 270px; padding: 16px 18px; border-radius: 10px; background: #0a0e1ae6; color: #eef2fa; font: 14px system-ui, sans-serif; display: grid; gap: 14px; } body:not(.play) #tune { display: none; }
  #tune label { display: grid; grid-template-columns: 1fr auto; gap: 4px; font-weight: 700; } #tune output { color: #6dffc4; font-variant-numeric: tabular-nums; } #tune input { grid-column: 1 / 3; width: 100%; margin: 0; accent-color: #6dffc4; } #tune small { color: #b4bfd4; font-weight: 400; } #tune small + small { text-align: right; }
  #tune div { display: flex; gap: 8px; } #tune button { flex: 1; font: 700 14px system-ui, sans-serif; min-height: 36px; border: 0; border-radius: 6px; background: #ffffff24; color: #fff; cursor: pointer; } #tune button:first-child { background: #6dffc4; color: #05070d; } #tune :focus-visible { outline: 2px solid #fff; outline-offset: 2px; }`;

export function mountTune(settings) {
  const start = { ...settings }, panel = document.createElement("div"), rows = {}; panel.id = "tune"; document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  const show = () => { for (const [key, , , , , unit] of SLIDERS) { rows[key].input.value = settings[key]; rows[key].out.textContent = `${settings[key]}${unit}`; } };
  for (const [key, name, min, max, step, , low, high] of SLIDERS) {
    const row = document.createElement("label"), out = document.createElement("output"), input = Object.assign(document.createElement("input"), { type: "range", min, max, step, id: `tune-${key}` });
    row.append(name, out, input, ...[low, high].map((t) => Object.assign(document.createElement("small"), { textContent: t }))); rows[key] = { out, input }; panel.append(row);
    input.oninput = () => { settings[key] = +input.value; show(); };
  }
  const text = () => SLIDERS.map(([key]) => `${key} ${settings[key]}`).join(", "), buttons = document.createElement("div"), copy = Object.assign(document.createElement("button"), { type: "button", textContent: "Copy numbers" }), reset = Object.assign(document.createElement("button"), { type: "button", textContent: "Reset" });
  copy.onclick = async () => { try { await navigator.clipboard.writeText(text()); copy.textContent = "Copied"; } catch { prompt("Copy these numbers", text()); } setTimeout(() => { copy.textContent = "Copy numbers"; }, 1200); };
  reset.onclick = () => { Object.assign(settings, start); show(); };
  buttons.append(copy, reset); panel.append(buttons); document.body.append(panel); show();

  let made = 0, next = 0;
  return {
    text,
    // called before each frame of rules: keeps the road to one gap at a time and returns what the rider would press
    drive(g) {
      g.spawn = () => {}; g.cells = []; g.inv = 0; g.boost = 0; if (made && g.cars.some((c) => c.id < 9e6)) made = 0;   // a new ride
      if (!made) { g.cars = []; next = g.time + 0.8; made = 1; }
      if (!g.cars.length && g.time >= next) {
        const [a, b] = PAIRS[made % PAIRS.length], t = 95 / Math.max(20, g.v - 26.5), car = (id, kind, lane, s, v) => ({ id: 9e6 + id, kind, lane, to: lane, d: (lane - 1.5) * 3.6, s, v, ahead: true, blink: 0, turnT: 0, tint: (id * 0.37) % 1 });
        g.cars = [car(made * 2, a, 1, g.s + 95, 28), car(made * 2 + 1, b, 2, g.s + 95 + 3 * t, 25)]; made++;   // the left lane is 3 m/s faster, so they are side by side when the bike arrives
      }
      if (g.cars.length && g.cars.every((c) => c.s < g.s - 25)) { g.cars = []; next = g.time + 0.6; }
      const k = g.track.curve(g.s), push = 0.28 * Math.min(g.v, 92) ** 2 * k, grip = 5 + 0.12 * g.v, steer = Math.max(-1, Math.min(1, (-g.d * 3 + push) / grip)); return { steer, gas: true, brake: false, boost: false, jump: false, roll: 0 };
    },
  };
}
