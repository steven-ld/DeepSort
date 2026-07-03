import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { test } from "node:test";
import WebSocket from "ws";
import { createBridgeServer } from "../src/server.js";

function runCli(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["src/cli.js", ...args], {
      cwd: new URL("..", import.meta.url),
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    if (input) child.stdin.end(input);
    else child.stdin.end();
  });
}

test("cli health prints bridge status as json", async () => {
  const server = createBridgeServer({ portRange: [0] });
  await server.start();
  try {
    const result = await runCli(["health", "--port", String(server.port)]);
    assert.equal(result.code, 0);
    const body = JSON.parse(result.stdout);
    assert.equal(body.ok, true);
    assert.equal(body.data.port, server.port);
  } finally {
    await server.stop();
  }
});

test("cli send posts stdin code and prints execution result", async () => {
  const server = createBridgeServer({ portRange: [0] });
  await server.start();
  const extension = new WebSocket(`ws://127.0.0.1:${server.port}`);
  try {
    await once(extension, "open");
    extension.send(JSON.stringify({ type: "hello", role: "extension", identity: "easyeda-bridge" }));
    await once(extension, "message");
    extension.on("message", (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type !== "execute") return;
      extension.send(JSON.stringify({ type: "execute_result", id: message.id, ok: true, result: { version: "test" } }));
    });

    const result = await runCli(["send", "--port", String(server.port)], "return eda.sys_Environment;\n");
    assert.equal(result.code, 0);
    assert.deepEqual(JSON.parse(result.stdout), { ok: true, data: { version: "test" } });
  } finally {
    extension.close();
    await server.stop();
  }
});
