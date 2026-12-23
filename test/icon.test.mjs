import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url));
const side = (f) => { const b = read(f); assert.equal(b.toString("latin1", 1, 4), "PNG", f); assert.equal(b.readUInt32BE(16), b.readUInt32BE(20), f); return b.readUInt32BE(16); };
test("every icon the page and the manifest point to exists at the size it claims", () => {
  const html = read("index.html").toString(), links = [...html.matchAll(/<link rel="icon"[^>]*sizes="(\d+)x\d+" href="([^"]+)"/g)]; assert.equal(links.length, 2);
  for (const [, size, file] of links) assert.equal(side(file), +size, file);
  assert.equal(side(html.match(/rel="apple-touch-icon" href="([^"]+)"/)[1]), 180);
  for (const i of JSON.parse(read(html.match(/rel="manifest" href="([^"]+)"/)[1])).icons) assert.equal(`${side(i.src)}x${side(i.src)}`, i.sizes, i.src);
});
