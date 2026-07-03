import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("extension manifest exposes LCEDA AI gateway menus", async () => {
  const manifest = JSON.parse(await readFile("extension/extension.json", "utf8"));

  assert.equal(manifest.name, "lceda-ai-gateway");
  assert.equal(manifest.displayName, "LCEDA AI Gateway");
  assert.equal(manifest.entry, "./dist/index");
  assert.equal(manifest.headerMenus.home[0].title, "AI Gateway");
  assert.equal(manifest.headerMenus.home[0].menuItems[0].registerFn, "startBridge");
});

test("extension entry exports bridge lifecycle functions", async () => {
  const source = await readFile("extension/src/index.ts", "utf8");

  assert.match(source, /export function activate/);
  assert.match(source, /export function startBridge/);
  assert.match(source, /export function stopBridge/);
  assert.match(source, /eda\.sys_WebSocket\.register/);
  assert.match(source, /new Function\('eda'/);
});
