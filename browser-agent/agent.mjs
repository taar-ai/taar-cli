import { createServer } from 'node:http';
import { readFile, lstat, open } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { parseOptions, usage } from './options.mjs';

let options;
try { options = parseOptions(process.argv.slice(2)); } catch (error) { console.error(error.message); console.error(usage); process.exit(2); }
if (options.help) { console.log(usage); process.exit(0); }

async function readKey(path) {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.isSymbolicLink() || (process.getuid && stat.uid !== process.getuid()) || (stat.mode & 0o077)) throw new Error('Key file must be a regular, owner-only file');
  const file = await open(path, 'r');
  try {
    const actual = await file.stat();
    if (!actual.isFile() || (process.getuid && actual.uid !== process.getuid()) || (actual.mode & 0o077) || actual.ino !== stat.ino || actual.dev !== stat.dev) throw new Error('Key file changed or is not owner-only');
    const key = (await file.readFile('utf8')).trim();
    if (!key || key.length > 8192 || /[\r\n]/.test(key)) throw new Error('Invalid API key file');
    return key;
  } finally { await file.close(); }
}

function html(config) {
  const json = JSON.stringify(config).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Taar Test Agent</title><style>body{font:16px system-ui;max-width:620px;margin:3rem auto;padding:0 1rem;color:#20252a}button,input{font:inherit;padding:.5rem}input{width:65%}button:disabled{opacity:.5}#status{font-weight:bold}#detail{min-height:1.5rem}</style></head><body><h1>Taar Test Agent</h1><p>Agent: <span id="agent"></span></p><p>Status: <span id="status">starting</span></p><p id="detail"></p><form id="call-form"><label>Destination <input id="destination" required></label> <button id="call" disabled>Call</button></form><p><button id="answer" disabled>Answer</button> <button id="hangup" disabled>Hang up</button></p><audio id="remote-audio" autoplay></audio><script id="agent-config" type="application/json">${json}</script><script>document.getElementById('agent').textContent=JSON.parse(document.getElementById('agent-config').textContent).agent</script><script type="module" src="browser.js"></script></body></html>`;
}

async function main() {
  const key = await readKey(options.keyFile);
  if (options.audioFile) {
    const header = await open(options.audioFile, 'r');
    try { const bytes = Buffer.alloc(12); const { bytesRead } = await header.read(bytes, 0, 12, 0); if (bytesRead !== 12 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Audio input must be a WAV file'); } finally { await header.close(); }
  }
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('./browser.js', import.meta.url))], bundle: true, write: false, format: 'esm', platform: 'browser' });
  const prefix = `/${randomBytes(24).toString('hex')}/`;
  let origin;
  const server = createServer(async (req, res) => {
    const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(body); };
    if (req.headers.host !== new URL(origin).host) return send(403, '{}');
    if (req.method === 'GET' && req.url === prefix) return send(200, html({ agent: options.agent, routerUrl: options.routerUrl, target: options.target, autoAnswer: options.autoAnswer }), 'text/html; charset=utf-8');
    if (req.method === 'GET' && req.url === `${prefix}browser.js`) return send(200, bundle.outputFiles[0].text, 'text/javascript; charset=utf-8');
    if (req.method !== 'POST' || req.url !== `${prefix}authorize` || req.headers.origin !== origin || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(404, '{}');
    try {
      let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 1024) throw new Error('Request too large'); }
      const { deviceBindingId } = JSON.parse(raw);
      if (typeof deviceBindingId !== 'string' || !/^[0-9a-f-]{36}$/i.test(deviceBindingId)) return send(400, JSON.stringify({ message: 'Invalid binding' }));
      const upstream = await fetch(`${options.apiUrl}/voice/agent/register`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' }, body: JSON.stringify({ agent_id: options.agent, campaign_id: options.campaign, device_binding_id: deviceBindingId }), signal: AbortSignal.timeout(10000), redirect: 'error' });
      const payload = await upstream.text();
      if (payload.length > 65536) throw new Error('Authorization response too large');
      send(upstream.status, payload);
    } catch { send(502, JSON.stringify({ message: 'Device authorization failed' })); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    const args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
    if (options.audioFile) args.push(`--use-file-for-fake-audio-capture=${options.audioFile}`);
    browser = await chromium.launch({ headless: !options.console, args, ...(options.browserPath ? { executablePath: options.browserPath } : {}) });
    const context = await browser.newContext({ permissions: ['microphone'] });
    const page = await context.newPage();
    let settleRegistration;
    const registration = new Promise(resolve => { settleRegistration = resolve; });
    await page.exposeFunction('taarAgentReport', event => { console.log(JSON.stringify({ at: new Date().toISOString(), ...event })); if (event.event === 'registered') settleRegistration(true); if (event.event === 'registration-failed') settleRegistration(false); });
    await page.goto(`${origin}${prefix}`, { waitUntil: 'domcontentloaded' });
    console.log(JSON.stringify({ event: 'started', agent: options.agent, mode: options.console ? 'console' : 'headless', audio: options.audioFile ? 'wav' : 'chromium-fake-microphone' }));
    let timeout;
    const ready = await Promise.race([registration, new Promise(resolve => { timeout = setTimeout(() => resolve(false), 30000); }), new Promise(resolve => browser.once('disconnected', () => resolve(false)))]);
    clearTimeout(timeout);
    if (!ready) throw new Error('Agent did not register');
    await new Promise(resolve => { browser.once('disconnected', resolve); for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, resolve); });
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
