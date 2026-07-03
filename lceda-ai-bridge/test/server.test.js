import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import WebSocket from "ws";
import { createBridgeServer } from "../src/server.js";

async function withServer(fn) {
  const server = createBridgeServer({ portRange: [0] });
  await server.start();
  try {
    await fn(server);
  } finally {
    await server.stop();
  }
}

function wsUrl(server) {
  return `ws://127.0.0.1:${server.port}`;
}

test("health reports bridge identity and extension connection status", async () => {
  await withServer(async (server) => {
    const response = await fetch(`http://127.0.0.1:${server.port}/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.identity, "easyeda-bridge");
    assert.equal(body.data.extensionConnected, false);
  });
});

test("extension can handshake and receive code execution requests", async () => {
  await withServer(async (server) => {
    const extension = new WebSocket(wsUrl(server));
    await once(extension, "open");
    extension.send(JSON.stringify({ type: "hello", role: "extension", identity: "easyeda-bridge" }));

    const firstMessage = await once(extension, "message");
    assert.equal(JSON.parse(firstMessage[0].toString()).type, "hello_ack");

    extension.on("message", (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type !== "execute") return;
      extension.send(
        JSON.stringify({
          type: "execute_result",
          id: message.id,
          ok: true,
          result: { echoedCode: message.code, scope: "eda" }
        })
      );
    });

    const result = await server.execute("return eda.sys_Environment.getAppVersion();", { timeoutMs: 1000 });
    assert.deepEqual(result, {
      ok: true,
      result: {
        echoedCode: "return eda.sys_Environment.getAppVersion();",
        scope: "eda"
      }
    });
  });
});

test("execute fails clearly when no EDA extension is connected", async () => {
  await withServer(async (server) => {
    await assert.rejects(
      () => server.execute("return 1;", { timeoutMs: 100 }),
      /No EDA extension is connected/
    );
  });
});

test("http execute forwards code to the connected extension", async () => {
  await withServer(async (server) => {
    const extension = new WebSocket(wsUrl(server));
    await once(extension, "open");
    extension.send(JSON.stringify({ type: "hello", role: "extension", identity: "easyeda-bridge" }));
    await once(extension, "message");

    extension.on("message", (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type !== "execute") return;
      extension.send(JSON.stringify({ type: "execute_result", id: message.id, ok: true, result: 42 }));
    });

    const response = await fetch(`http://127.0.0.1:${server.port}/execute`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "return 42;", timeoutMs: 1000 })
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body, { ok: true, data: 42 });
  });
});

test("invalid websocket handshakes are rejected", async () => {
  await withServer(async (server) => {
    const client = new WebSocket(wsUrl(server));
    await once(client, "open");
    client.send(JSON.stringify({ type: "hello", role: "extension", identity: "wrong" }));

    const raw = await once(client, "message");
    const message = JSON.parse(raw[0].toString());
    assert.equal(message.type, "error");
    assert.match(message.error, /Invalid handshake/);
  });
});
