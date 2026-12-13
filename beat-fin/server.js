// Local server for Benchmark your AI agent: serves this folder and runs the LLM judge.
//   node beat-fin/server.js   -> open http://localhost:8080
// The judge uses the Claude API when ANTHROPIC_API_KEY is set, in beat-fin/.env or the environment
// (the SDK comes from `npm install` at the repo root). With no key, or on any error, /api/judge
// answers 503 and the page uses the pre-written verdicts, so the demo always works.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = __dirname, PORT = Number(process.env.PORT) || 8080;
const MODEL = 'claude-opus-5-5';

// Read KEY=value lines from .env without overriding what the environment already sets.
try {
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (e) { /* no .env file: fine */ }
const LIVE = !!process.env.ANTHROPIC_API_KEY;

let client = null;
function anthropic() {
  if (!client) {
    const sdk = require('@anthropic-ai/sdk'); // loaded only with a key, so the demo runs without installing anything
    client = new (sdk.default || sdk)();
  }
  return client;
}

const SYSTEM = `You are a strict judge of customer support answers.
You get the company's expected policy and one conversation between a customer and a support agent: the customer's first message, the agent's replies and the customer's follow-ups.
The conversation passes only if every agent reply is correct under the policy AND the customer's question and follow-ups are fully resolved, so they need nothing more.
A conversation fails if any reply contradicts the policy, leaves out something the customer needs to act, or hands the question off without answering it (unless the customer asked for a person).
Reply with the verdict and one plain sentence, under 30 words, giving the reason. In the reason, call the expected policy "the help desk article", never "the policy".`;

const FORMAT = {
  type: 'json_schema',
  schema: {
    type: 'object',
    properties: { verdict: { type: 'string', enum: ['Pass', 'Fail'] }, reason: { type: 'string' } },
    required: ['verdict', 'reason'], additionalProperties: false
  }
};

async function judge({ policy, transcript }) {
  const res = await anthropic().beta.messages.create({
    model: MODEL, max_tokens: 4000,
    system: SYSTEM,
    output_config: { effort: 'low', format: FORMAT },            // short, structured verdicts: keep it quick
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', // if the model declines, the API retries on a fallback model
    messages: [{ role: 'user', content: `<expected_policy>\n${policy}\n</expected_policy>\n<conversation>\n${transcript.map((t) => `${t.role === 'agent' ? 'Agent' : 'Customer'}: ${t.text}`).join('\n')}\n</conversation>` }]
  });
  if (res.stop_reason === 'refusal') throw new Error('The judge declined');
  const out = JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
  if (!['Pass', 'Fail'].includes(out.verdict) || typeof out.reason !== 'string') throw new Error('Unexpected judge output');
  return { verdict: out.verdict, reason: out.reason.trim() };
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
function send(res, code, data, type) {
  res.writeHead(code, { 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' });
  res.end(type ? data : JSON.stringify(data));
}

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/api/status') return send(res, 200, { live: LIVE, model: LIVE ? MODEL : null });
  if (url === '/api/judge' && req.method === 'POST') {
    if (!LIVE) return send(res, 503, { error: 'No ANTHROPIC_API_KEY set' });
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e5) req.destroy(); });
    req.on('end', () => {
      let b; try { b = JSON.parse(raw); } catch (e) { return send(res, 400, { error: 'Bad JSON' }); }
      const tr = Array.isArray(b.transcript) ? b.transcript.filter((t) => t && ['customer', 'agent'].includes(t.role) && typeof t.text === 'string' && t.text.trim()).slice(0, 12) : [];
      if (typeof b.policy !== 'string' || !b.policy.trim() || !tr.some((t) => t.role === 'agent')) return send(res, 400, { error: 'A policy and a conversation are required' });
      judge({ policy: b.policy, transcript: tr })
        .then((r) => send(res, 200, r), (e) => { console.error('judge:', e.message); send(res, 502, { error: e.message }); });
    });
    return;
  }
  const file = path.join(ROOT, path.normalize(url === '/' ? '/index.html' : url));
  if (!file.startsWith(ROOT + path.sep) || path.basename(file).startsWith('.')) return send(res, 403, { error: 'Forbidden' });
  fs.readFile(file, (err, data) => err ? send(res, 404, 'Not found', 'text/plain') : send(res, 200, data, TYPES[path.extname(file)] || 'application/octet-stream'));
}).listen(PORT, () => console.log(`Benchmark your AI agent on http://localhost:${PORT}  (judge: ${LIVE ? 'Claude API, ' + MODEL : 'pre-written scores, no API key set'})`));
