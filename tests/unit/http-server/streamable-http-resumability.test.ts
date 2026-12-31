import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import http from 'http';

vi.mock('../../../src/utils/logger', () => ({
  Logger: vi.fn().mockImplementation(function () {
    return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  }),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// Stub N8NDocumentationMCPServer with a minimal real MCP Server so tests do not require SQLite nodes.db
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const sessionMcpServers: Server[] = [];

vi.mock('../../../src/mcp/server', () => ({
  N8NDocumentationMCPServer: vi.fn().mockImplementation(function () {
    const mcp = new Server(
      { name: 'n8n-mcp-test', version: '1.0.0' },
      { capabilities: { tools: {}, logging: {} } }
    );
    mcp.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
    sessionMcpServers.push(mcp);
    return {
      connect: (transport: Parameters<Server['connect']>[0]) => mcp.connect(transport),
      close: () => mcp.close(),
    };
  }),
}));

import { SingleSessionHTTPServer } from '../../../src/http-server-single-session';

const TOKEN = 'streamable-http-resumability-test-token-0123456789';

interface SseFrame {
  id?: string;
  data: string;
}

function parseSseFrames(raw: string): SseFrame[] {
  const frames: SseFrame[] = [];
  for (const block of raw.split(/\r?\n\r?\n/)) {
    if (!block.trim()) continue;
    let id: string | undefined;
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('id:')) {
        id = line.slice(3).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (id !== undefined || dataLines.length > 0) {
      frames.push({ id, data: dataLines.join('\n') });
    }
  }
  return frames;
}

function postMcp(
  port: number,
  payload: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: '/mcp',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'Content-Length': String(rawBody.length),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        );
      }
    );
    req.on('error', reject);
    req.end(rawBody);
  });
}

function openGetSseUntilFrames(
  port: number,
  sessionId: string,
  expectedCount: number,
  extraHeaders: Record<string, string> = {}
): Promise<{ status: number; frames: SseFrame[]; close: () => void }> {
  return new Promise((resolve, reject) => {
    let buffer = '';
    let settled = false;
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: '/mcp',
        method: 'GET',
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: 'text/event-stream',
          'Mcp-Session-Id': sessionId,
          'Mcp-Protocol-Version': '2025-11-25',
          ...extraHeaders,
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const close = () => {
          res.destroy();
          req.destroy();
        };
        if (status !== 200) {
          settled = true;
          res.resume();
          resolve({ status, frames: [], close });
          return;
        }
        res.on('data', (chunk: Buffer) => {
          buffer += chunk.toString('utf8');
          const frames = parseSseFrames(buffer);
          if (!settled && frames.length >= expectedCount) {
            settled = true;
            resolve({ status, frames, close });
          }
        });
        res.on('end', () => {
          if (!settled) {
            settled = true;
            resolve({ status, frames: parseSseFrames(buffer), close });
          }
        });
      }
    );
    req.on('error', (err) => {
      if (!settled) reject(err);
    });
    req.end();
  });
}

describe('Streamable HTTP SSE Last-Event-ID resumability', () => {
  let server: SingleSessionHTTPServer;
  let port: number;
  const saved = { token: process.env.AUTH_TOKEN, port: process.env.PORT, host: process.env.HOST };

  beforeAll(async () => {
    process.env.AUTH_TOKEN = TOKEN;
    process.env.PORT = '0';
    process.env.HOST = '127.0.0.1';
    vi.spyOn(console, 'log').mockImplementation(() => {});
    server = new SingleSessionHTTPServer();
    await server.start();
    const listening = (server as unknown as { expressServer: http.Server }).expressServer;
    if (!listening.listening) {
      await new Promise((resolve) => listening.once('listening', resolve));
    }
    port = (listening.address() as { port: number }).port;
  });

  afterAll(async () => {
    await server.shutdown();
    vi.restoreAllMocks();
    for (const [key, value] of [
      ['AUTH_TOKEN', saved.token],
      ['PORT', saved.port],
      ['HOST', saved.host],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('assigns SSE event IDs and replays missed stream events via Last-Event-ID without cross-session leakage', async () => {
    sessionMcpServers.length = 0;

    const initA = await postMcp(port, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'resumable-client-a', version: '1.0.0' },
      },
    });
    expect(initA.status).toBe(200);
    const sessionA = String(initA.headers['mcp-session-id'] ?? '');
    expect(sessionA).toBeTruthy();

    const initFramesA = parseSseFrames(initA.body);
    expect(initFramesA.some((f) => Boolean(f.id))).toBe(true);

    const mcpA = sessionMcpServers[0]!;

    // Open standalone GET /mcp stream and wait for the first notification frame
    const firstStreamPromise = openGetSseUntilFrames(port, sessionA, 1);
    // Give GET stream a tick to register before sending notification #1
    await new Promise((r) => setTimeout(r, 40));
    await mcpA.sendLoggingMessage({ level: 'info', data: 'event-before-disconnect' });

    const firstStream = await firstStreamPromise;
    expect(firstStream.status).toBe(200);
    const firstNotifFrame = firstStream.frames.find((f) => f.data.includes('event-before-disconnect'));
    expect(firstNotifFrame?.id).toBeTruthy();
    const cursorId = firstNotifFrame!.id!;

    // Simulate proxy/network drop and emit notification #2 while client is disconnected
    firstStream.close();
    await new Promise((r) => setTimeout(r, 40));
    await mcpA.sendLoggingMessage({ level: 'info', data: 'event-while-disconnected' });

    // Reconnect GET /mcp with Last-Event-ID and verify missed notification is replayed
    const resumedStream = await openGetSseUntilFrames(port, sessionA, 1, {
      'Last-Event-ID': cursorId,
    });
    expect(resumedStream.status).toBe(200);
    expect(resumedStream.frames.some((f) => f.data.includes('event-while-disconnected'))).toBe(true);
    resumedStream.close();

    // Initialize a second independent session B and ensure session A's Last-Event-ID never leaks
    const initB = await postMcp(port, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'resumable-client-b', version: '1.0.0' },
      },
    });
    const sessionB = String(initB.headers['mcp-session-id'] ?? '');
    expect(sessionB).toBeTruthy();
    expect(sessionB).not.toBe(sessionA);

    const crossSession = await Promise.race([
      openGetSseUntilFrames(port, sessionB, 1, { 'Last-Event-ID': cursorId }),
      new Promise<{ status: number; frames: SseFrame[]; close: () => void }>((r) =>
        setTimeout(() => r({ status: 200, frames: [], close: () => {} }), 120)
      ),
    ]);
    expect(crossSession.frames.some((f) => f.data.includes('event-while-disconnected'))).toBe(false);
    crossSession.close();
  });
});
