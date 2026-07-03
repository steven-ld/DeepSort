type ExecuteMessage = {
	type: 'execute';
	id: string;
	code: string;
};

const BRIDGE_IDENTITY = 'easyeda-bridge';
const HOST = '127.0.0.1';
const PORTS = Array.from({ length: 10 }, (_, index) => 49620 + index);
const SOCKET_ID = 'lceda-ai-gateway';

let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let portIndex = 0;
let connected = false;

export function activate(): void {
	startBridge();
}

export function startBridge(): void {
	clearReconnectTimer();
	portIndex = 0;
	showInfo('LCEDA AI Gateway connecting...');
	connectSoon(0);
}

export function stopBridge(): void {
	clearReconnectTimer();
	try {
		eda.sys_WebSocket.close(SOCKET_ID);
	} catch {
		// Ignore close failures when no socket has been registered.
	}
	connected = false;
	showInfo('LCEDA AI Gateway stopped.');
}

function connectSoon(delayMs: number): void {
	clearReconnectTimer();
	reconnectTimer = setTimeout(() => {
		connect();
	}, delayMs);
}

function connect(): void {
	if (connected) {
		return;
	}

	const port = PORTS[portIndex % PORTS.length];
	portIndex += 1;

	const openTimeout = setTimeout(() => {
		if (!connected) {
			try {
				eda.sys_WebSocket.close(SOCKET_ID);
			} catch {
				// Ignore close failures while scanning.
			}
			connectSoon(portIndex % PORTS.length === 0 ? 2000 : 100);
		}
	}, 1000);

	try {
		eda.sys_WebSocket.register(
			SOCKET_ID,
			`ws://${HOST}:${port}`,
			(event: MessageEvent<string>) => {
				void handleMessage(event.data);
			},
			() => {
				clearTimeout(openTimeout);
				connected = true;
				eda.sys_WebSocket.send(
					SOCKET_ID,
					JSON.stringify({ type: 'hello', role: 'extension', identity: BRIDGE_IDENTITY }),
				);
				showInfo(`LCEDA AI Gateway connected on port ${port}.`);
			},
		);
	} catch (error) {
		clearTimeout(openTimeout);
		connected = false;
		showInfo(`LCEDA AI Gateway failed: ${normalizeError(error)}`);
		connectSoon(3000);
	}
}

async function handleMessage(raw: string): Promise<void> {
	let message: ExecuteMessage;
	try {
		message = JSON.parse(raw) as ExecuteMessage;
	} catch (error) {
		sendError('', error);
		return;
	}

	if (message.type !== 'execute') return;

	try {
		const run = new Function('eda', 'code', `return (async () => { ${message.code} })();`);
		const result = await run(eda, message.code);
		sendResult(message.id, result);
	} catch (error) {
		sendError(message.id, error);
	}
}

function sendResult(id: string, result: unknown): void {
	sendJson({
		type: 'execute_result',
		id,
		ok: true,
		result: normalizeResult(result),
	});
}

function sendError(id: string, error: unknown): void {
	sendJson({
		type: 'execute_result',
		id,
		ok: false,
		error: normalizeError(error),
	});
}

function sendJson(value: unknown): void {
	if (!connected) return;
	eda.sys_WebSocket.send(SOCKET_ID, JSON.stringify(value));
}

function normalizeResult(value: unknown): unknown {
	try {
		JSON.stringify(value);
		return value;
	} catch {
		return String(value);
	}
}

function normalizeError(error: unknown): string {
	if (error instanceof Error) return error.message;
	return String(error);
}

function clearReconnectTimer(): void {
	if (reconnectTimer) {
		clearTimeout(reconnectTimer);
		reconnectTimer = null;
	}
}

function showInfo(message: string): void {
	try {
		eda.sys_Dialog.showInformationMessage(message, 'AI Gateway');
	} catch {
		console.log(message);
	}
}
