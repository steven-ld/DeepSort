#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { createBridgeServer } from "./server.js";
import { findBridge, sendCode } from "./client.js";

function parseArgs(argv) {
  const command = argv[2] ?? "help";
  const flags = {};
  const positional = [];

  for (let index = 3; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }

    const key = arg.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      flags[key] = true;
    } else {
      flags[key] = next;
      index += 1;
    }
  }

  return { command, flags, positional };
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("error", reject);
    process.stdin.on("end", () => resolve(data));
  });
}

function asPort(value) {
  if (!value) return undefined;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return port;
}

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv);
  const port = asPort(flags.port);

  if (command === "start") {
    const server = createBridgeServer(port ? { portRange: [port] } : undefined);
    await server.start();
    printJson({ ok: true, data: { port: server.port, url: `http://127.0.0.1:${server.port}` } });
    process.on("SIGINT", async () => {
      await server.stop();
      process.exit(0);
    });
    setInterval(() => {}, 2 ** 31 - 1);
    return;
  }

  if (command === "health") {
    const bridge = await findBridge(port ? { ports: [port] } : undefined);
    printJson({ ok: true, data: bridge });
    return;
  }

  if (command === "send") {
    let code = flags.code;
    if (flags.file) {
      code = await readFile(flags.file, "utf8");
    }
    if (!code) {
      code = await readStdin();
    }
    if (!code.trim()) {
      throw new Error("No code provided. Use --code, --file, or stdin.");
    }

    const result = await sendCode(code, { port, timeoutMs: flags.timeout ? Number(flags.timeout) : undefined });
    printJson(result);
    return;
  }

  printJson({
    ok: true,
    data: {
      usage: [
        "lceda-bridge start [--port 49620]",
        "lceda-bridge health [--port 49620]",
        "lceda-bridge send [--port 49620] [--code \"return eda;\"] [--file script.js]"
      ]
    }
  });
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
