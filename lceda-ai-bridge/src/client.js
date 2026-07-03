const DEFAULT_PORTS = Array.from({ length: 10 }, (_, index) => 49620 + index);
const DEFAULT_HOST = "127.0.0.1";

export async function findBridge(options = {}) {
  const host = options.host ?? DEFAULT_HOST;
  const ports = options.ports ?? DEFAULT_PORTS;

  for (const port of ports) {
    try {
      const response = await fetch(`http://${host}:${port}/health`, { signal: AbortSignal.timeout(500) });
      if (!response.ok) continue;
      const body = await response.json();
      if (body?.ok && body?.data?.identity === "easyeda-bridge") {
        return {
          host,
          port,
          identity: body.data.identity,
          extensionConnected: Boolean(body.data.extensionConnected)
        };
      }
    } catch {
      // Keep scanning the configured port range.
    }
  }

  throw new Error(`No LCEDA bridge found on ${host}:${ports[0]}-${ports[ports.length - 1]}`);
}

export async function sendCode(code, options = {}) {
  const host = options.host ?? DEFAULT_HOST;
  const bridge = options.port
    ? { host, port: options.port }
    : await findBridge({ host, ports: options.ports });

  const response = await fetch(`http://${bridge.host}:${bridge.port}/execute`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, timeoutMs: options.timeoutMs })
  });
  const body = await response.json();

  if (!response.ok || !body.ok) {
    throw new Error(body.error ?? `Bridge request failed with HTTP ${response.status}`);
  }

  return body;
}
