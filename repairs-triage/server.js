// Local server for Smart Triage: serves this folder and, only when ANTHROPIC_API_KEY is set, sends typed reports to a live model.
//   node repairs-triage/server.js                          -> the demo with the rule-based matcher (no paid API calls)
//   ANTHROPIC_API_KEY=... node repairs-triage/server.js    -> typed reports go to the live model (npm install first, for the SDK)
// Sample scenarios always replay their known steps, whichever engine is running.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = __dirname, PORT = Number(process.env.PORT) || 8080;
const LIVE = !!process.env.ANTHROPIC_API_KEY;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.md': 'text/markdown' };

let client = null;
function anthropic() {
  if (!client) {
    const sdk = require('@anthropic-ai/sdk'); // loaded only with a key, so the demo runs without installing anything
    const Anthropic = sdk.default || sdk;
    client = new Anthropic();
  }
  return client;
}

// One model call per turn. The browser sends the filled prompt; the reply is the JSON the prompt asks for.
async function triage(body) {
  const model = /^claude-[a-z0-9-]+$/.test(body.model || '') ? body.model : 'claude-opus-5-5';
  const res = await anthropic().beta.messages.create({
    model, max_tokens: 4000,
    output_config: { effort: 'low' },                    // a short classification: keep it quick
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', // if the model declines, the API retries on a fallback model
    messages: [{ role: 'user', content: String(body.prompt || '') }]
  });
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('The model declined this report'), { status: 422 });
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  return JSON.parse(json); // the page checks the reading against the client's setup and falls back to the matcher on any error
}

function send(res, code, data, type) {
  res.writeHead(code, { 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' });
  res.end(type ? data : JSON.stringify(data));
}

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/api/status') return send(res, 200, { live: LIVE });
  if (url === '/api/triage' && req.method === 'POST') {
    if (!LIVE) return send(res, 503, { error: 'No ANTHROPIC_API_KEY on the server' });
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on('end', () => {
      let body; try { body = JSON.parse(raw); } catch (e) { return send(res, 400, { error: 'Bad JSON' }); }
      triage(body).then(r => send(res, 200, r), e => { console.error('triage:', e.message); send(res, e.status && e.status < 500 ? e.status : 502, { error: e.message }); });
    });
    return;
  }
  const file = path.join(ROOT, path.normalize(url === '/' ? '/index.html' : url));
  if (!file.startsWith(ROOT)) return send(res, 403, { error: 'Forbidden' });
  fs.readFile(file, (err, data) => err ? send(res, 404, 'Not found', 'text/plain') : send(res, 200, data, TYPES[path.extname(file)] || 'application/octet-stream'));
}).listen(PORT, () => console.log(`Smart Triage on http://localhost:${PORT}  (${LIVE ? 'live model for typed reports' : 'rule-based matcher, no paid API calls'})`));
