// Rebuilds the icon files from the 3D bike: node icon/build.mjs (needs Chrome)
import { writeFileSync } from "node:fs";
import { launch } from "../test/browser.mjs";

const LOOK = { back: "disc", pos: [1.5, 0.42, 2.35], look: [-0.06, 0.85, 0], fov: 49, lean: 0.18, tilt: 0.1, wheelie: 0.85, bloomPower: 0.3 };
const FILES = [["icon-512.png", 512, {}], ["icon-192.png", 192, {}], ["apple-touch-icon.png", 180, {}], ["favicon-32.png", 32, {}], ["icon-maskable-512.png", 512, { fov: 62 }]];   // maskable: Android may crop to a circle
const page = await launch();
try {
  await page.send("Page.navigate", { url: `${page.origin}/icon/render.html` }); await page.until("window.ready", 20000);
  for (const [file, size, change] of FILES) {
    const url = await page.js(`(async () => { const i = new Image(); i.src = shoot(${JSON.stringify({ ...LOOK, ...change })}); await i.decode(); let c = i, s = 1024;
      while (s > ${size}) { s = Math.max(${size}, s / 2); const n = document.createElement("canvas"); n.width = n.height = s; const g = n.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, s, s); c = n; } return c.toDataURL(); })()`);
    writeFileSync(new URL(file, import.meta.url), Buffer.from(url.split(",")[1], "base64")); console.log(file);
  }
  if (page.errors.length) throw new Error(page.errors.join("\n"));
} finally { await page.close(); }
