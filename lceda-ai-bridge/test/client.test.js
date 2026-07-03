import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import WebSocket from "ws";
import { findBridge, sendCode } from "../src/client.js";
import { createBridgeServer } from "../src/server.js";

async function startServer() {
  const server = createBridgeServer({ portRange: [0] });
  await server.start();
  return server;
}

test("findBridge returns a running bridge from a port list", async () => {
  const server = await startServer();
  try {
    const bridge = await findBridge({ ports: [server.port] });
    assert.equal(bridge.port, server.port);
    assert.equal(bridge.identity, "easyeda-bridge");
  } finally {
    await server.stop();
  }
});

test("sendCode posts code to the bridge execute endpoint", async () => {
  const server = await startServer();
  const extension = new WebSocket(`ws://127.0.0.1:${server.port}`);
  try {
    await once(extension, "open");
    extension.send(JSON.stringify({ type: "hello", role: "extension", identity: "easyeda-bridge" }));
    await once(extension, "message");

    extension.on("message", (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type !== "execute") return;
      extension.send(JSON.stringify({ type: "execute_result", id: message.id, ok: true, result: "ok" }));
    });

    const result = await sendCode("return 'ok';", { port: server.port, timeoutMs: 1000 });
    assert.deepEqual(result, { ok: true, data: "ok" });
  } finally {
    extension.close();
    await server.stop();
  }
});
