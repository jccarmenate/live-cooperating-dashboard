import { routePartykitRequest } from 'partyserver';
import { deriveKey, newRoomId, ROLE_HEADER, roleForKey } from './auth';
import { demoPeriod, demoRoomId, isDemoRoom } from './demo';
import type { Env } from './env';
import { LIMITS } from './limits';

export { Room } from './room';

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin');
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

async function createRoom(env: Env) {
  const roomId = newRoomId();
  const [editKey, viewKey] = await Promise.all([
    deriveKey(env.ROOM_SECRET, roomId, 'edit'),
    deriveKey(env.ROOM_SECRET, roomId, 'view'),
  ]);
  return { roomId, editKey, viewKey };
}

/**
 * Refuses a socket before it wakes the room. The Worker accepts it and closes it with `code`:
 * workerd logs "Uncaught Error: Network connection lost." for a socket the Worker holds like
 * this (reproduced with a standalone Worker). It is harmless. The alternatives lose the code (an
 * HTTP 401 reaches the client as a failed handshake) or wake the room.
 */
function refuse(code: number, reason: string): Response {
  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();
  server.close(code, reason);
  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/health') return new Response('ok');

    if (url.pathname === '/api/rooms') {
      const cors = corsHeaders(req, env);
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (req.method !== 'POST')
        return new Response('Method not allowed', { status: 405, headers: cors });
      if (env.ROOM_CREATE_LIMIT !== 'off') {
        // Rooms are anonymous: without a limit one address could fill the account's storage.
        const address = req.headers.get('CF-Connecting-IP') ?? 'unknown';
        const { success } = await env.ROOM_CREATE_LIMITER.limit({ key: address });
        if (!success) {
          return new Response('Too many rooms', {
            status: 429,
            headers: { ...cors, 'Retry-After': '60' },
          });
        }
      }
      return Response.json(await createRoom(env), { headers: cors });
    }

    if (url.pathname === '/api/demo' && req.method === 'GET') {
      return Response.json(
        { roomId: demoRoomId(Date.now(), demoPeriod(env)) },
        { headers: { ...corsHeaders(req, env), 'Cache-Control': 'no-store' } },
      );
    }

    const routed = await routePartykitRequest(req, env as unknown as Record<string, unknown>, {
      onBeforeConnect: async (request, lobby) => {
        // The room keeps the request URL in the connection's attachment, which has a size limit.
        if (request.url.length > LIMITS.maxUrlChars) {
          return new Response('URI too long', { status: 414 });
        }
        const key = new URL(request.url).searchParams.get('key');
        const role = await roleForKey(env.ROOM_SECRET, lobby.name, key);
        if (!role) return refuse(4401, 'unauthorized');
        // Only today's demo room exists: an older one was wiped, a later one is not open yet.
        if (isDemoRoom(lobby.name) && lobby.name !== demoRoomId(Date.now(), demoPeriod(env))) {
          return refuse(4410, 'demo ended');
        }
        const forwarded = new Request(request);
        // Never trust client-supplied routing/props headers.
        forwarded.headers.delete('x-partykit-room');
        forwarded.headers.delete('x-partykit-props');
        forwarded.headers.set(ROLE_HEADER, role);
        return forwarded;
      },
      // Rooms are only reachable over WebSocket.
      onBeforeRequest: () => new Response('Not found', { status: 404 }),
    });
    return routed ?? new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
