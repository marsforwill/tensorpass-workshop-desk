// The workshop desk's MCP server. Read tools return the schedule.
// Tools that would change a reservation only open a pending request.
// The visitor confirms or rejects that request on the page, not through the model.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { desk, type WorkshopDesk } from './store.ts';

function text(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}

function toolError(error: unknown) {
  const message = error instanceof Error ? error.message : 'The request could not be recorded.';
  return { isError: true, content: [{ type: 'text' as const, text: message }] };
}

export function workshopServer(store: WorkshopDesk = desk): McpServer {
  const server = new McpServer({ name: 'workshop-desk', version: '0.1.0' });

  server.registerTool('list_sessions', {
    title: 'List workshops',
    description: 'List workshops, seats left, and who already holds a seat. Optional query matches a title or id.',
    inputSchema: {
      query: z.string().max(80).optional().describe('Words from a workshop title or id. Leave it out to list every workshop.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ query }) => text(store.listSessions(query)));

  server.registerTool('get_session', {
    title: 'Get one workshop',
    description: 'Read one workshop by its id, including seats left and current reservations.',
    inputSchema: {
      sessionId: z.string().min(1).max(40).describe('Workshop id, such as clay-evening.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ sessionId }) => {
    const session = store.getSession(sessionId);
    if (!session) return toolError(new Error(`No workshop has the id ${sessionId}.`));
    return text(session);
  });

  server.registerTool('request_reservation', {
    title: 'Request a reservation',
    description: 'Ask to reserve one seat. This does not reserve the seat. It records a pending request that the visitor must confirm on the page.',
    inputSchema: {
      sessionId: z.string().min(1).max(40).describe('Workshop id, such as clay-evening.'),
      name: z.string().min(1).max(40).describe('The name the seat would be held under.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ sessionId, name }) => {
    try {
      const pending = store.requestReservation(sessionId, name);
      return text({
        pending,
        applied: false,
        message: 'The seat is not reserved yet. The visitor must confirm this request on the page.',
      });
    } catch (error) {
      return toolError(error);
    }
  });

  server.registerTool('request_cancellation', {
    title: 'Request a cancellation',
    description: 'Ask to cancel a seat. This does not cancel it. It records a pending request that the visitor must confirm on the page.',
    inputSchema: {
      sessionId: z.string().min(1).max(40).describe('Workshop id, such as clay-evening.'),
      name: z.string().min(1).max(40).describe('The name the seat is held under.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  }, ({ sessionId, name }) => {
    try {
      const pending = store.requestCancellation(sessionId, name);
      return text({
        pending,
        applied: false,
        message: 'The seat is not cancelled yet. The visitor must confirm this request on the page.',
      });
    } catch (error) {
      return toolError(error);
    }
  });

  return server;
}

export async function handleMcp(request: IncomingMessage, response: ServerResponse, store: WorkshopDesk = desk): Promise<void> {
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST' }).end();
    return;
  }
  const server = workshopServer(store);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  response.on('close', () => void server.close());
  await server.connect(transport);
  await transport.handleRequest(request, response);
}
