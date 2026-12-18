#!/usr/bin/env node
// Velour MCP server, local. Speaks the Model Context Protocol over stdio:
// one JSON-RPC message per line on stdin, replies on stdout, logs on stderr.
import { createInterface } from 'node:readline';
import { handle, rpcError, VERSION } from '../src/core.js';

const arg = process.argv[2];
if (arg === '--version' || arg === '-v') { console.log(VERSION); process.exit(0); }
if (arg === '--help' || arg === '-h') {
  console.log(`velour-mcp ${VERSION}
MCP server for Velour, the marketplace for uncensored AI models.

Run by an MCP client over stdio. Settings come from the environment:
  VELOUR_API_KEY   Access key from https://velour.sh/keys (needed for chat and account)
  VELOUR_API       API address (default https://api.velour.sh)`);
  process.exit(0);
}

// An extension with no key saved can pass its placeholder through as text: treat that as no key.
const raw = (process.env.VELOUR_API_KEY || '').trim();
const key = raw.startsWith('${') ? '' : raw;
const ctx = {
  env: { VELOUR_API: (process.env.VELOUR_API || 'https://api.velour.sh').replace(/\/+$/, '') },
  auth: key ? `Bearer ${key}` : '',
};

const send = msg => process.stdout.write(JSON.stringify(msg) + '\n');
let pending = 0, closed = false;
const done = () => { if (closed && pending === 0) process.exit(0); };

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', async line => {
  line = line.trim();
  if (!line) return;
  let msg;
  try { msg = JSON.parse(line); } catch { send(rpcError(null, -32700, 'Parse error')); return; }
  pending++;
  try {
    const list = Array.isArray(msg) ? msg : [msg];
    const out = (await Promise.all(list.map(m => handle(m, ctx)))).filter(Boolean);
    if (out.length) send(Array.isArray(msg) ? out : out[0]);
  } catch (err) {
    console.error(err);
  } finally {
    pending--;
    done();
  }
});
lines.on('close', () => { closed = true; done(); });
