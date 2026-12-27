import type { IncomingMessage, ServerResponse } from 'node:http';
import { desk, type WorkshopDesk } from './store.ts';
import { handleMcp } from './mcp.ts';

function send(response: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(payload);
}

function sameOrigin(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  const host = request.headers.host;
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    return url.host === host && (url.protocol === 'http:' || url.protocol === 'https:');
  } catch {
    return false;
  }
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 4096) throw new Error('Request body is too large.');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function handleApi(request: IncomingMessage, response: ServerResponse, store: WorkshopDesk = desk): Promise<boolean> {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const path = url.pathname;
  if (!path.startsWith('/api/')) return false;

  if (path === '/api/mcp' || path.startsWith('/api/mcp/')) {
    await handleMcp(request, response, store);
    return true;
  }

  if (path === '/api/state' && request.method === 'GET') {
    send(response, 200, store.snapshot());
    return true;
  }

  const decision = path.match(/^\/api\/pending\/([^/]+)\/(confirm|reject)$/);
  if (decision) {
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' }).end();
      return true;
    }
    if (!sameOrigin(request)) {
      send(response, 403, { error: 'Only this site can confirm or reject a pending request.' });
      return true;
    }
    await readBody(request);
    const id = decodeURIComponent(decision[1]);
    try {
      const pending = decision[2] === 'confirm' ? store.confirm(id) : store.reject(id);
      send(response, 200, { pending, state: store.snapshot() });
    } catch (error) {
      send(response, 409, { error: error instanceof Error ? error.message : 'The request could not be settled.' });
    }
    return true;
  }

  send(response, 404, { error: 'Not found.' });
  return true;
}
