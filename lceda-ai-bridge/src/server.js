import http from "node:http";
import { randomUUID } from "node:crypto";
import WebSocket, { WebSocketServer } from "ws";

const IDENTITY = "easyeda-bridge";
const DEFAULT_PORT_RANGE = Array.from({ length: 10 }, (_, index) => 49620 + index);

function parseJson(raw) {
  try {
    return JSON.parse(raw.toString());
  } catch {
    return null;
  }
}

function listen(httpServer, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      httpServer.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      httpServer.off("error", onError);
      resolve();
    };
    httpServer.once("error", onError);
    httpServer.once("listening", onListening);
    httpServer.listen(port, host);
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function writeJson(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type"
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  return JSON.parse(raw);
}

export function createBridgeServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const portRange = options.portRange ?? DEFAULT_PORT_RANGE;
  const pending = new Map();
  let extensionSocket = null;
  let startedPort = null;

  const httpServer = http.createServer((request, response) => {
    if (request.method === "OPTIONS") {
      writeJson(response, 204, {});
      return;
    }

    if (request.method === "GET" && request.url === "/health") {
      writeJson(response, 200, {
        ok: true,
        data: {
          identity: IDENTITY,
          port: startedPort,
          extensionConnected: Boolean(extensionSocket)
        }
      });
      return;
    }

    if (request.method === "POST" && request.url === "/execute") {
      readJsonBody(request)
        .then(async (body) => {
          if (!body.code || typeof body.code !== "string") {
            writeJson(response, 400, { ok: false, error: "Request body must include string field: code" });
            return;
          }

          const result = await execute(body.code, { timeoutMs: body.timeoutMs });
          writeJson(response, result.ok ? 200 : 500, result.ok ? { ok: true, data: result.result } : result);
        })
        .catch((error) => {
          const status = /No EDA extension/.test(error.message) ? 503 : 400;
          writeJson(response, status, { ok: false, error: error.message });
        });
      return;
    }

    writeJson(response, 404, { ok: false, error: "Not found" });
  });

  const webSocketServer = new WebSocketServer({ server: httpServer });

  function rejectPendingForSocket(socket, reason) {
    for (const [id, request] of pending) {
      if (request.socket === socket) {
        clearTimeout(request.timeout);
        pending.delete(id);
        request.reject(new Error(reason));
      }
    }
  }

  webSocketServer.on("connection", (socket) => {
    let role = null;
    console.log("WebSocket client connected");

    socket.on("message", (raw) => {
      const message = parseJson(raw);
      if (!message) {
        socket.send(JSON.stringify({ type: "error", error: "Invalid JSON message" }));
        return;
      }

      if (!role) {
        if (message.type !== "hello" || message.role !== "extension" || message.identity !== IDENTITY) {
          socket.send(JSON.stringify({ type: "error", error: "Invalid handshake" }));
          socket.close();
          return;
        }

        if (extensionSocket && extensionSocket.readyState === WebSocket.OPEN) {
          extensionSocket.close();
        }

        role = "extension";
        extensionSocket = socket;
        console.log("EDA extension handshake accepted");
        socket.send(JSON.stringify({ type: "hello_ack", identity: IDENTITY }));
        return;
      }

      if (message.type === "execute_result") {
        const request = pending.get(message.id);
        if (!request) return;
        clearTimeout(request.timeout);
        pending.delete(message.id);
        if (message.ok) {
          request.resolve({ ok: true, result: message.result });
        } else {
          request.resolve({ ok: false, error: message.error ?? "EDA execution failed" });
        }
      }
    });

    socket.on("close", () => {
      if (socket === extensionSocket) {
        extensionSocket = null;
        console.log("EDA extension disconnected");
      }
      rejectPendingForSocket(socket, "EDA extension disconnected");
    });
  });

  async function start() {
    let lastError = null;
    for (const port of portRange) {
      try {
        await listen(httpServer, port, host);
        startedPort = httpServer.address().port;
        return;
      } catch (error) {
        lastError = error;
        if (error.code !== "EADDRINUSE") break;
      }
    }
    throw lastError ?? new Error("No available bridge port");
  }

  async function stop() {
    for (const request of pending.values()) {
      clearTimeout(request.timeout);
      request.reject(new Error("Bridge server stopped"));
    }
    pending.clear();

    for (const client of webSocketServer.clients) {
      client.close();
    }

    await new Promise((resolve) => webSocketServer.close(resolve));
    if (httpServer.listening) {
      await closeServer(httpServer);
    }
  }

  function execute(code, executeOptions = {}) {
    if (!extensionSocket || extensionSocket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("No EDA extension is connected"));
    }

    const id = executeOptions.id ?? randomUUID();
    const timeoutMs = executeOptions.timeoutMs ?? 30_000;
    const payload = { type: "execute", id, code };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`EDA execution timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      pending.set(id, { resolve, reject, timeout, socket: extensionSocket });
      extensionSocket.send(JSON.stringify(payload));
    });
  }

  return {
    get port() {
      return startedPort;
    },
    get extensionConnected() {
      return Boolean(extensionSocket);
    },
    start,
    stop,
    execute
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createBridgeServer();
  await server.start();
  console.log(`LCEDA AI bridge listening on http://127.0.0.1:${server.port}`);
  process.on("SIGINT", async () => {
    await server.stop();
    process.exit(0);
  });
  setInterval(() => {}, 2 ** 31 - 1);
}
