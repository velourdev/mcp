// Velour MCP core: the tools and the JSON-RPC handling, shared by the hosted server
// (src/index.js) and the local command (bin/velour-mcp.js).

const NAME = 'velour';
export const VERSION = '0.2.1';
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const INSTRUCTIONS =
  'Velour is a marketplace of uncensored AI models. Use list_models to find a model, ' +
  'get_model for its details, and chat to send it a prompt. Models marked "uncut" are built ' +
  'uncensored and passed Velour\'s refusal test; "permissive" ones are mainstream models that passed it. chat spends the credit of the wallet behind the access key; ' +
  'models whose id ends in ":free" cost nothing. Call account to see what is left.';

const TOOLS = [
  {
    name: 'list_models',
    title: 'List models',
    description: 'Search the Velour catalogue. Returns model ids with price, context size and what each model takes in and puts out. No key needed.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to match against the model name, id or maker.' },
        output: { type: 'string', enum: ['text', 'image', 'audio', 'video'], description: 'Only models that produce this kind of output.' },
        uncut_only: { type: 'boolean', description: 'Only models built uncensored that passed the refusal test. Default true.' },
        free_only: { type: 'boolean', description: 'Only models that cost nothing. Default false.' },
        sort: { type: 'string', enum: ['newest', 'cheapest', 'context'], description: 'Default newest.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'How many to return. Default 20.' },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'get_model',
    title: 'Get model details',
    description: 'Full details for one model: description, price per million tokens, context size and modalities. No key needed.',
    inputSchema: {
      type: 'object',
      properties: { model: { type: 'string', description: 'The model id, as returned by list_models.' } },
      required: ['model'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'chat',
    title: 'Chat with a model',
    description: 'Send a prompt to a model on Velour and return its reply. Needs an access key. Spends the wallet\'s credit unless the model is free.',
    inputSchema: {
      type: 'object',
      properties: {
        model: { type: 'string', description: 'The model id, as returned by list_models.' },
        prompt: { type: 'string', description: 'The message to send.' },
        system: { type: 'string', description: 'Optional system prompt.' },
        history: {
          type: 'array',
          description: 'Optional earlier turns, oldest first.',
          items: {
            type: 'object',
            properties: { role: { type: 'string', enum: ['user', 'assistant'] }, content: { type: 'string' } },
            required: ['role', 'content'],
          },
        },
        max_tokens: { type: 'integer', minimum: 1, maximum: 4096, description: 'Upper limit on the reply length. Default 1024.' },
        temperature: { type: 'number', minimum: 0, maximum: 2 },
      },
      required: ['model', 'prompt'],
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  },
  {
    name: 'account',
    title: 'Account',
    description: 'The wallet behind the access key: waitlist position, credit left and credit spent. Needs an access key.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
];

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
export const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

// Returns a JSON-RPC response, or null for notifications.
export async function handle(msg, ctx) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    // A response sent by the client (no method) needs no answer.
    if (msg && typeof msg === 'object' && !('method' in msg) && ('result' in msg || 'error' in msg)) return null;
    return rpcError(msg && msg.id !== undefined ? msg.id : null, -32600, 'Invalid request');
  }
  const isNote = msg.id === undefined || msg.id === null;
  if (isNote) return null;
  const { id, method } = msg;
  const params = msg.params && typeof msg.params === 'object' ? msg.params : {};

  try {
    switch (method) {
      case 'initialize': {
        const asked = params.protocolVersion;
        return rpcResult(id, {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: NAME, title: 'Velour', version: VERSION },
          instructions: INSTRUCTIONS,
        });
      }
      case 'ping': return rpcResult(id, {});
      case 'tools/list': return rpcResult(id, { tools: TOOLS });
      case 'tools/call': {
        const tool = TOOLS.find(t => t.name === params.name);
        if (!tool) return rpcError(id, -32602, `Unknown tool: ${String(params.name).slice(0, 60)}`);
        const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
        return rpcResult(id, await call(tool.name, args, ctx));
      }
      default: return rpcError(id, -32601, `Method not found: ${method.slice(0, 60)}`);
    }
  } catch (err) {
    console.error(err);
    return rpcError(id, -32603, 'Internal error');
  }
}

/* ---------- tools ---------- */

const text = (t, extra = {}) => ({ content: [{ type: 'text', text: t }], ...extra });
const failed = t => text(t, { isError: true });
const NEED_KEY = 'This tool needs a Velour access key. Make one at https://velour.sh/keys and paste it into the Velour extension settings in Claude Desktop, send it as "Authorization: Bearer <key>" when connecting this server, or set VELOUR_API_KEY for the local command.';

async function velour(ctx, path, init = {}) {
  const headers = { accept: 'application/json', ...(init.body ? { 'content-type': 'application/json' } : {}) };
  if (init.auth && ctx.auth) headers.authorization = ctx.auth;
  const res = await fetch(ctx.env.VELOUR_API + path, { method: init.body ? 'POST' : 'GET', headers, body: init.body ? JSON.stringify(init.body) : undefined });
  let data = null;
  try { data = await res.json(); } catch {}
  return { ok: res.ok, status: res.status, data };
}
const apiMessage = (r, fallback) => (r.data && r.data.error && typeof r.data.error.message === 'string' ? r.data.error.message : fallback);

const price = m => m.free ? 'free' : m.priceIn == null || m.priceOut == null ? 'price n/a' : `$${m.priceIn} in / $${m.priceOut} out per 1M tokens`;
const context = n => !n ? 'n/a' : n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : Math.round(n / 1e3) + 'K';
const label = m => m.uncut ? 'uncut' : m.permissive ? 'permissive' : m.moderated ? 'moderated' : m.tested ? 'guarded' : 'untested';
const line = m => `${m.id} | ${m.name} | ${label(m)} | ${m.inputs.join('+')} -> ${m.outputs.join('+')} | ${price(m)} | context ${context(m.context)}`;

async function models(ctx) {
  const r = await velour(ctx, '/v1/models');
  if (!r.ok || !r.data || !Array.isArray(r.data.data)) return null;
  return r.data.data;
}

async function call(name, args, ctx) {
  if (name === 'list_models') {
    const all = await models(ctx);
    if (!all) return failed('The model list is unavailable right now. Try again shortly.');
    const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    const words = q ? q.split(/\s+/) : [];
    const uncut = args.uncut_only !== false;
    let rows = all.filter(m =>
      (!uncut || m.uncut) &&
      (!args.free_only || m.free) &&
      (!args.output || m.outputs.includes(args.output)) &&
      words.every(w => `${m.name} ${m.id} ${m.maker}`.toLowerCase().includes(w)));
    const cost = m => m.priceIn == null ? Infinity : m.priceIn + (m.priceOut || 0);
    if (args.sort === 'cheapest') rows.sort((a, b) => cost(a) - cost(b));
    else if (args.sort === 'context') rows.sort((a, b) => b.context - a.context);
    else rows.sort((a, b) => b.created - a.created);
    const limit = Math.min(50, Math.max(1, Math.round(Number(args.limit)) || 20));
    const shown = rows.slice(0, limit);
    if (!shown.length) return text('No models match. Try fewer words, or set uncut_only to false.');
    return text(`${rows.length} match${rows.length === 1 ? '' : 'es'}, showing ${shown.length}.\nid | name | moderation | input -> output | price | context\n` + shown.map(line).join('\n'));
  }

  if (name === 'get_model') {
    if (typeof args.model !== 'string' || !args.model) return failed('Give a model id.');
    const all = await models(ctx);
    if (!all) return failed('The model list is unavailable right now. Try again shortly.');
    const m = all.find(x => x.id === args.model) || all.find(x => x.id.toLowerCase() === args.model.toLowerCase());
    if (!m) return failed(`No model with the id "${args.model.slice(0, 120)}". Use list_models to find one.`);
    return text([
      `${m.name} (${m.id})`,
      `Maker: ${m.maker}`,
      `Label: ${{ uncut: 'uncut (built uncensored, passed the refusal test)', permissive: 'permissive (mainstream model that passed the mild refusal test)', guarded: 'guarded (refused or softened part of the refusal test)', moderated: 'moderated by whoever hosts it', untested: 'not tested yet' }[label(m)]}`,
      `Takes: ${m.inputs.join(', ')}. Produces: ${m.outputs.join(', ')}.`,
      `Price: ${price(m)}`,
      `Context: ${context(m.context)} tokens`,
      `Open weights: ${m.open ? 'yes' : 'no'}`,
      m.description ? `\n${m.description}` : '',
    ].filter(Boolean).join('\n'));
  }

  if (name === 'account') {
    if (!ctx.auth) return failed(NEED_KEY);
    const r = await velour(ctx, '/v1/account', { auth: true });
    if (r.status === 401) return failed('That access key was not accepted. It may have been revoked.');
    if (!r.ok || !r.data) return failed('Could not read the account right now.');
    const a = r.data;
    return text(`Wallet ${a.address}\nWaitlist position: No. ${a.position}${a.whitelisted ? ' (access open)' : ' (still waiting)'}\nCredit left: $${Number(a.credit).toFixed(6)}\nCredit spent: $${Number(a.spent).toFixed(6)}`);
  }

  if (name === 'chat') {
    if (!ctx.auth) return failed(NEED_KEY);
    if (typeof args.model !== 'string' || !args.model) return failed('Give a model id.');
    if (typeof args.prompt !== 'string' || !args.prompt.trim()) return failed('Give a prompt.');
    const messages = [];
    if (typeof args.system === 'string' && args.system.trim()) messages.push({ role: 'system', content: args.system });
    if (Array.isArray(args.history)) {
      for (const h of args.history) {
        if (h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string') messages.push({ role: h.role, content: h.content });
      }
    }
    messages.push({ role: 'user', content: args.prompt });
    const body = { model: args.model, messages };
    if (Number.isFinite(Number(args.max_tokens))) body.max_tokens = Number(args.max_tokens);
    if (typeof args.temperature === 'number') body.temperature = args.temperature;

    const r = await velour(ctx, '/v1/chat/completions', { auth: true, body });
    if (r.status === 401) return failed('That access key was not accepted. It may have been revoked.');
    if (!r.ok || !r.data || !r.data.choices) return failed(apiMessage(r, 'The model did not respond.'));

    const message = r.data.choices[0].message || {};
    const content = [];
    if (message.content) content.push({ type: 'text', text: message.content });
    for (const image of message.images || []) {
      const m = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec((image.image_url && image.image_url.url) || '');
      if (m) content.push({ type: 'image', mimeType: m[1], data: m[2] });
      else if (image.image_url && image.image_url.url) content.push({ type: 'text', text: `Image: ${image.image_url.url}` });
    }
    if (!content.length) {
      const cut = r.data.choices[0].finish_reason === 'length';
      content.push({ type: 'text', text: cut
        ? '(The model ran out of room before it answered. Some models think before replying; call again with a larger max_tokens.)'
        : '(The model returned an empty reply.)' });
    }
    const usage = r.data.usage || {};
    content.push({ type: 'text', text: `[${r.data.model} · ${usage.total_tokens || 0} tokens · cost $${Number(usage.cost || 0).toFixed(6)}]` });
    return { content };
  }

  return failed('Unknown tool.');
}
