// Serves this folder and drives a throwaway headless Chrome over DevTools. No dependencies.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CHROME = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
export const skip = CHROME ? false : "Chrome not found, set CHROME to its path";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".glb": "model/gltf-binary", ".png": "image/png", ".webmanifest": "application/manifest+json" };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch() {
  const requested = [];
  const server = createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)); if (path === "/") path = "/index.html"; requested.push(path);
    try { const body = await readFile(join(ROOT, path)); res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream", "cache-control": "no-store" }); res.end(body); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const profile = mkdtempSync(join(tmpdir(), "halcyon-")), mac = process.platform === "darwin" ? ["--use-angle=metal"] : [];
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--window-size=1280,720", "--no-first-run", "--mute-audio", ...mac, "about:blank"], { stdio: "ignore" });
  let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {} }
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  const ws = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map(), errors = [], loading = new Map(); await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id); } else if (d.method === "Network.requestWillBeSent") loading.set(d.params.requestId, d.params.request.url); else if (d.method === "Network.loadingFinished" || d.method === "Network.loadingFailed") loading.delete(d.params.requestId); else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  const send = async (method, params = {}) => { const r = await new Promise((done) => { waiting.set(++id, done); ws.send(JSON.stringify({ id, method, params })); }); if (r.error) throw new Error(`${method}: ${r.error.message}`); return r.result; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Network.enable");
  const page = {
    send, errors, requested, origin: `http://127.0.0.1:${server.address().port}`,
    async js(expression) { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    async until(expression, ms = 6000) { const end = Date.now() + ms; while (Date.now() < end) { if (await page.js(`!!(${expression})`)) return; await sleep(25); } throw new Error(`timed out waiting for ${expression}. Page says: ${await page.js("document.getElementById('go')?.textContent + ' / ' + document.getElementById('sub')?.textContent")}. Errors: ${errors.join(' | ') || 'none'}. Requested: ${requested.join(' ')}`); },
    async open(query = "seed=7") {
      const ready = "window.__run && !document.getElementById('go').disabled", go = () => { loading.clear(); return send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/?${query}` }); };
      await go(); try { await page.until(ready, 10000); } catch { console.log(`page stalled, loading it again. Still waiting for: ${[...loading.values()].join(" ") || "nothing"}`); await go(); await page.until(ready, 20000); }   // three.js comes from a CDN, and a download can hang
      await sleep(300);
    },
    // record what the page feeds the rules, and clear the road so nothing interferes
    async emptyRoad() { await page.js("(()=>{const g=__run.game,step=g.step;g.spawn=()=>{};g.cars=[];g.cells=[];g.step=function(c,dt){window.__cmd=c;step.call(g,c,dt)}})()"); await page.until("window.__cmd"); },
    key: (type, code) => send("Input.dispatchKeyEvent", { type, code, key: code, ...(code === "Enter" ? { windowsVirtualKeyCode: 13, ...(type === "keyDown" ? { text: "\r" } : {}) } : {}) }),
    async shot() { return Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"); },
    async close() { ws.close(); const gone = new Promise((r) => chrome.once("exit", r)); chrome.kill(); server.closeAllConnections(); server.close(); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); },
  };
  return page;
}
