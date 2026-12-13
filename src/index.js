// Velour MCP server, hosted. Speaks the Model Context Protocol over Streamable HTTP at /mcp
// and forwards each call to the Velour API with the caller's own access key.
import { handle, rpcError, VERSION } from './core.js';

const MAX_BODY = 1_000_000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '');

    if (path === '') {
      return Response.json({ name: 'Velour MCP server', version: VERSION, endpoint: '/mcp', docs: 'https://github.com/velourdev/mcp' });
    }
    if (path !== '/mcp') return new Response('Not found', { status: 404 });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    // No server-initiated stream and no sessions: only POST is used.
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST, OPTIONS', ...CORS } });

    const raw = await request.text();
    if (raw.length > MAX_BODY) return rpcResponse(rpcError(null, -32600, 'Request too large'), 413);
    let body;
    try { body = JSON.parse(raw); } catch { return rpcResponse(rpcError(null, -32700, 'Parse error'), 400); }

    const ctx = { env, auth: request.headers.get('authorization') || '' };
    if (Array.isArray(body)) {
      if (!body.length) return rpcResponse(rpcError(null, -32600, 'Invalid request'), 400);
      const out = (await Promise.all(body.map(m => handle(m, ctx)))).filter(Boolean);
      return out.length ? rpcResponse(out) : new Response(null, { status: 202, headers: CORS });
    }
    const out = await handle(body, ctx);
    return out ? rpcResponse(out) : new Response(null, { status: 202, headers: CORS });
  },
};

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const rpcResponse = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
