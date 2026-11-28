import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { preetiToUnicode, unicodeToPreeti } from './nepali';

type Env = { Bindings: { APP_NAME?: string; APP_VERSION?: string; PUBLIC_BASE_URL?: string } };
const app = new Hono<Env>();
const startedAt = Date.now();

// Best-effort per-isolate limiter. It is intentionally not presented as a global quota system.
const buckets = new Map<string, { count: number; resetAt: number }>();
app.use('*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'OPTIONS'], allowHeaders: ['Content-Type', 'Authorization', 'X-API-Key'] }));
app.use('/api/*', async (c, next) => {
  const ip = c.req.header('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  const current = buckets.get(ip);
  if (!current || current.resetAt <= now) buckets.set(ip, { count: 1, resetAt: now + 60_000 });
  else if (current.count >= 60) return c.json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again in one minute.' } }, 429, { 'Retry-After': String(Math.ceil((current.resetAt - now) / 1000)) });
  else current.count++;
  if (buckets.size > 5000) for (const [key, value] of buckets) if (value.resetAt <= now) buckets.delete(key);
  await next();
});

const jsonError = (c: any, message: string, status = 400, code = 'BAD_REQUEST') =>
  c.json({ success: false, error: { code, message } }, status);
const readJson = async (c: any) => {
  try { return await c.req.json(); } catch { return null; }
};
const asString = (v: unknown) => typeof v === 'string' ? v : '';

app.get('/', (c) => c.html(homePage(c.env.APP_VERSION || '1.0.0')));
app.get('/docs', (c) => c.html(swaggerPage()));
app.get('/openapi.json', (c) => c.json(openApi));
app.get('/api/v1/health', (c) => c.json({ success: true, service: 'Anil Lama API Hub', version: c.env?.APP_VERSION || '1.0.0', status: 'operational', timestamp: new Date().toISOString(), uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000) }));
app.get('/api/v1', (c) => c.json({ success: true, message: 'Welcome to Anil Lama API Hub', docs: '/docs', openapi: '/openapi.json', endpoints: Object.keys(openApi.paths) }));

// Nepali legacy font conversion (starter mapping; see warning in response).
app.post('/api/v1/nepali/convert', async (c) => {
  const body = await readJson(c);
  if (!body || typeof body.text !== 'string') return jsonError(c, 'Provide JSON body with a string field named text.');
  if (body.text.length > 20_000) return jsonError(c, 'text must be 20,000 characters or fewer.', 413, 'PAYLOAD_TOO_LARGE');
  const from = body.from || 'preeti'; const to = body.to || 'unicode';
  if (from === to) return c.json({ success: true, data: { text: body.text, from, to, complete: true } });
  if (from === 'preeti' && to === 'unicode') return c.json({ success: true, data: { ...preetiToUnicode(body.text), from, to } });
  if (from === 'unicode' && to === 'preeti') return c.json({ success: true, data: { ...unicodeToPreeti(body.text), from, to } });
  return jsonError(c, 'Supported directions: preeti → unicode, unicode → preeti.');
});

app.post('/api/v1/text', async (c) => {
  const body = await readJson(c);
  if (!body || typeof body.text !== 'string') return jsonError(c, 'Provide JSON body with a string field named text.');
  if (body.text.length > 100_000) return jsonError(c, 'text must be 100,000 characters or fewer.', 413, 'PAYLOAD_TOO_LARGE');
  const text = body.text; const action = body.action || 'analyze';
  const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
  const data: Record<string, unknown> = { action, characters: [...text].length, charactersNoSpaces: [...text.replace(/\s/g, '')].length, words, lines: text.length ? text.split(/\r\n|\r|\n/).length : 0 };
  if (action === 'uppercase') data.result = text.toUpperCase();
  else if (action === 'lowercase') data.result = text.toLowerCase();
  else if (action === 'titlecase') {
  data.result = text.toLowerCase().replace(
    /(^|\s)\p{L}/gu,
    (m: string) => m.toUpperCase()
  );
}
  else if (action === 'reverse') data.result = [...text].reverse().join('');
  else if (action !== 'analyze') return jsonError(c, 'Supported actions: analyze, uppercase, lowercase, titlecase, reverse.');
  return c.json({ success: true, data });
});

app.get('/api/v1/random', (c) => {
  const min = Number(c.req.query('min') ?? 0); const max = Number(c.req.query('max') ?? 100);
  const count = Number(c.req.query('count') ?? 1); const type = c.req.query('type') ?? 'number';
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max || max - min > 1_000_000_000) return jsonError(c, 'min/max must be safe integers, min <= max, and range <= 1 billion.');
  if (!Number.isInteger(count) || count < 1 || count > 100) return jsonError(c, 'count must be an integer from 1 to 100.');
  if (type === 'string') {
    const length = Number(c.req.query('length') ?? 16);
    if (!Number.isInteger(length) || length < 1 || length > 256) return jsonError(c, 'length must be from 1 to 256.');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const values = Array.from({ length: count }, () => Array.from({ length }, () => alphabet[crypto.getRandomValues(new Uint8Array(1))[0] % alphabet.length]).join(''));
    return c.json({ success: true, data: { values } });
  }
  if (type !== 'number') return jsonError(c, 'type must be number or string.');
  const span = max - min + 1;
  const values = Array.from({ length: count }, () => min + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * span));
  return c.json({ success: true, data: { values } });
});

app.get('/api/v1/time', (c) => {
  const timezone = c.req.query('timezone') || 'Asia/Kathmandu';
  try {
    const now = new Date();
    const formatted = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'full', timeStyle: 'long' }).format(now);
    return c.json({ success: true, data: { iso: now.toISOString(), unix: Math.floor(now.getTime() / 1000), timezone, formatted } });
  } catch { return jsonError(c, 'Invalid timezone. Use an IANA timezone such as Asia/Kathmandu.'); }
});

app.post('/api/v1/calculate', async (c) => {
  const body = await readJson(c); const expression = asString(body?.expression).trim();
  if (!expression || expression.length > 200) return jsonError(c, 'Provide an expression up to 200 characters.');
  // Safe arithmetic parser: no eval, identifiers, property access, or function calls.
  if (!/^[0-9+\-*/().%\s]+$/.test(expression)) return jsonError(c, 'Only numbers and + - * / % parentheses and decimal points are allowed.');
  try {
    const tokens = expression.match(/\d+(?:\.\d+)?|[()+\-*/%]/g) || [];
    if (tokens.join('').replace(/\s/g, '') !== expression.replace(/\s/g, '')) return jsonError(c, 'Invalid expression.');
    let i = 0;
    function primary(): number {
      const t = tokens[i++];
      if (t === '+' || t === '-') { const n = primary(); return t === '-' ? -n : n; }
      if (t === '(') { const n = sum(); if (tokens[i++] !== ')') throw Error('Missing closing parenthesis'); return n; }
      if (!t || !/^\d/.test(t)) throw Error('Expected number'); return Number(t);
    }
    function product(): number { let n = primary(); while (['*','/','%'].includes(tokens[i])) { const op = tokens[i++]; const r = primary(); if ((op === '/' || op === '%') && r === 0) throw Error('Division by zero'); n = op === '*' ? n*r : op === '/' ? n/r : n%r; } return n; }
    function sum(): number { let n = product(); while (tokens[i] === '+' || tokens[i] === '-') { const op = tokens[i++]; const r = product(); n = op === '+' ? n+r : n-r; } return n; }
    const result = sum(); if (i !== tokens.length || !Number.isFinite(result)) throw Error('Invalid or non-finite result');
    return c.json({ success: true, data: { expression, result } });
  } catch (e) { return jsonError(c, e instanceof Error ? e.message : 'Invalid expression.'); }
});

app.get('/api/v1/qr', async (c) => {
  const data = c.req.query('data'); const size = Number(c.req.query('size') || 300);
  if (!data) return jsonError(c, 'Provide a data query parameter.');
  if (data.length > 2000) return jsonError(c, 'data must be 2,000 characters or fewer.', 413, 'PAYLOAD_TOO_LARGE');
  if (!Number.isInteger(size) || size < 64 || size > 1000) return jsonError(c, 'size must be an integer from 64 to 1000.');
  // QR rendering is delegated to QRServer; the API transparently returns its PNG response.
  const upstream = new URL('https://api.qrserver.com/v1/create-qr-code/');
  upstream.searchParams.set('size', `${size}x${size}`); upstream.searchParams.set('data', data); upstream.searchParams.set('format', 'png');
  try {
    const response = await fetch(upstream.toString(), { headers: { 'User-Agent': 'AnilLamaAPIHub/1.0' } });
    if (!response.ok) return jsonError(c, 'QR provider is temporarily unavailable.', 502, 'UPSTREAM_ERROR');
    return new Response(response.body, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' } });
  } catch { return jsonError(c, 'Unable to reach QR provider.', 502, 'UPSTREAM_ERROR'); }
});

app.post('/api/v1/json', async (c) => {
  const body = await readJson(c);
  if (!body || typeof body.json !== 'string') return jsonError(c, 'Provide JSON body with a string field named json.');
  if (body.json.length > 100_000) return jsonError(c, 'json must be 100,000 characters or fewer.', 413, 'PAYLOAD_TOO_LARGE');
  try {
    const parsed = JSON.parse(body.json);
    return c.json({ success: true, data: { valid: true, formatted: JSON.stringify(parsed, null, Number.isInteger(body.indent) && body.indent >= 0 && body.indent <= 8 ? body.indent : 2), minified: JSON.stringify(parsed) } });
  } catch (e) { return c.json({ success: true, data: { valid: false, error: e instanceof Error ? e.message : 'Invalid JSON' } }); }
});

app.notFound((c) => c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Endpoint not found. See /docs.' } }, 404));
app.onError((err, c) => { console.error(err); return c.json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' } }, 500); });

const openApi = {
  openapi: '3.0.3', info: { title: 'Anil Lama API Hub', version: '1.0.0', description: 'Free public utility APIs. Preeti conversion is a starter mapping and not yet complete.' },
  servers: [{ url: 'https://api.anillama.com.np' }, { url: 'http://localhost:8787', description: 'Local development' }],
  paths: {
    '/api/v1/health': { get: { summary: 'Health check', responses: { '200': { description: 'Service status' } } } },
    '/api/v1/nepali/convert': { post: { summary: 'Preeti/Unicode starter conversion', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['text'], properties: { text: { type: 'string' }, from: { type: 'string', enum: ['preeti','unicode'] }, to: { type: 'string', enum: ['preeti','unicode'] } } } } } }, responses: { '200': { description: 'Conversion result; includes coverage warning' } } } },
    '/api/v1/text': { post: { summary: 'Text utilities', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['text'], properties: { text: { type: 'string' }, action: { type: 'string', enum: ['analyze','uppercase','lowercase','titlecase','reverse'] } } } } } }, responses: { '200': { description: 'Text result' } } } },
    '/api/v1/random': { get: { summary: 'Random number or string', parameters: [{ in: 'query', name: 'min', schema: { type: 'integer' } }, { in: 'query', name: 'max', schema: { type: 'integer' } }, { in: 'query', name: 'count', schema: { type: 'integer' } }, { in: 'query', name: 'type', schema: { type: 'string', enum: ['number','string'] } }, { in: 'query', name: 'length', schema: { type: 'integer' } }], responses: { '200': { description: 'Random values' } } } },
    '/api/v1/time': { get: { summary: 'Current time in an IANA timezone', parameters: [{ in: 'query', name: 'timezone', schema: { type: 'string', example: 'Asia/Kathmandu' } }], responses: { '200': { description: 'Time details' } } } },
    '/api/v1/calculate': { post: { summary: 'Safe arithmetic calculator', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['expression'], properties: { expression: { type: 'string', example: '(12 + 8) * 3' } } } } } }, responses: { '200': { description: 'Calculation result' } } } },
    '/api/v1/qr': { get: { summary: 'Generate a QR code PNG', parameters: [{ in: 'query', name: 'data', required: true, schema: { type: 'string' } }, { in: 'query', name: 'size', schema: { type: 'integer', default: 300 } }], responses: { '200': { description: 'PNG image', content: { 'image/png': { schema: { type: 'string', format: 'binary' } } } } } } },
    '/api/v1/json': { post: { summary: 'Validate and format JSON', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['json'], properties: { json: { type: 'string' }, indent: { type: 'integer', minimum: 0, maximum: 8 } } } } } }, responses: { '200': { description: 'Validation result' } } } }
  }
};

function swaggerPage() { return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>API Docs · Anil Lama API Hub</title><link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script><script>window.onload=()=>SwaggerUIBundle({url:'/openapi.json',dom_id:'#swagger-ui',deepLinking:true});</script></body></html>`; }
function homePage(version: string) { return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Free public developer APIs by Anil Lama"><title>Anil Lama API Hub</title><style>*{box-sizing:border-box}body{margin:0;background:#0b1020;color:#e8ecf7;font:16px/1.6 Inter,system-ui,sans-serif}a{color:#9daeff;text-decoration:none}.wrap{max-width:1100px;margin:auto;padding:32px 22px}.nav{display:flex;justify-content:space-between;align-items:center}.logo{font-weight:800;font-size:20px}.pill{border:1px solid #29406a;border-radius:99px;padding:5px 12px;color:#a9f0c4;font-size:12px}.hero{padding:85px 0 55px}.eyebrow{color:#9daeff;text-transform:uppercase;letter-spacing:2px;font-size:12px;font-weight:700}h1{font-size:clamp(38px,7vw,66px);line-height:1.05;margin:15px 0}.sub{color:#aab4cc;max-width:650px;font-size:18px}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:28px}.btn{background:#6d75f5;color:white;padding:12px 18px;border-radius:10px;font-weight:700}.btn.alt{background:#151e35;border:1px solid #2a3857}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin:28px 0}.card{background:#111a30;border:1px solid #243251;border-radius:15px;padding:20px}.card h3{margin:0 0 7px}.card p{margin:0;color:#aab4cc;font-size:14px}.path{display:inline-block;color:#a9f0c4;background:#0b1326;border-radius:6px;padding:4px 7px;font:12px ui-monospace,monospace;margin-top:12px}.foot{border-top:1px solid #26324c;margin-top:60px;padding-top:22px;color:#8793ae;font-size:13px}.notice{border-left:3px solid #e6b75b;padding:12px 16px;background:#1d1a18;color:#d8c8a7;border-radius:7px;font-size:13px}</style></head><body><main class="wrap"><nav class="nav"><div class="logo">✦ Anil Lama <span style="color:#8c9aff">API Hub</span></div><span class="pill">● API v${version}</span></nav><section class="hero"><div class="eyebrow">Developer tools · Public REST APIs</div><h1>Useful APIs.<br><span style="color:#9daeff">Built for developers.</span></h1><p class="sub">A growing collection of simple, accessible utility APIs for Nepali developers and builders. Explore endpoints, test requests and integrate them into your projects.</p><div class="actions"><a class="btn" href="/docs">Explore API Docs →</a><a class="btn alt" href="/openapi.json">OpenAPI Specification</a></div></section><h2>Available APIs</h2><section class="grid"><article class="card"><h3>🇳🇵 Nepali Converter</h3><p>Starter Preeti ↔ Unicode character mapping.</p><span class="path">POST /api/v1/nepali/convert</span></article><article class="card"><h3>✍️ Text Tools</h3><p>Text analysis, case conversion and reverse.</p><span class="path">POST /api/v1/text</span></article><article class="card"><h3>🎲 Random Generator</h3><p>Random integers and alphanumeric strings.</p><span class="path">GET /api/v1/random</span></article><article class="card"><h3>🕒 Date & Time</h3><p>Current time for IANA time zones.</p><span class="path">GET /api/v1/time</span></article><article class="card"><h3>🧮 Calculator</h3><p>Safe arithmetic expression evaluation.</p><span class="path">POST /api/v1/calculate</span></article><article class="card"><h3>▦ QR Generator</h3><p>Generate a PNG QR code from text or URL.</p><span class="path">GET /api/v1/qr</span></article><article class="card"><h3>{ } JSON Tools</h3><p>Validate, pretty-print and minify JSON.</p><span class="path">POST /api/v1/json</span></article><article class="card"><h3>♥ Health Check</h3><p>Check service status and uptime.</p><span class="path">GET /api/v1/health</span></article></section><div class="notice"><b>Preeti converter note:</b> The first release contains a limited starter mapping, not a complete Preeti font conversion engine. Please verify converted text before relying on it.</div><footer class="foot">© ${new Date().getFullYear()} Anil Lama · API Hub · <a href="/docs">Documentation</a> · <a href="/api/v1/health">System status</a></footer></main></body></html>`; }

export default app;
