import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { access, chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../agent.mjs', import.meta.url));
const edge = '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
const launch = args => spawn(process.execPath, [script, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
function collect(process) { let output = ''; process.stdout.on('data', chunk => { output += chunk; }); process.stderr.on('data', chunk => { output += chunk; }); return () => output; }
function waitFor(predicate, ms) { return new Promise((resolve, reject) => { const end = Date.now() + ms; const timer = setInterval(() => { if (predicate()) { clearInterval(timer); resolve(); } else if (Date.now() > end) { clearInterval(timer); reject(new Error('Timed out waiting for browser agent')); } }, 50); }); }

test('rejects a key file readable by other users', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'taar-agent-test-')); const key = join(dir, 'key');
  try {
    await writeFile(key, 'synthetic-key', { mode: 0o600 }); await chmod(key, 0o644);
    const child = launch(['--agent', 'test-a', '--campaign', 'test', '--key-file', key]); const output = collect(child);
    const code = await new Promise(resolve => child.once('exit', resolve));
    assert.notEqual(code, 0); assert.match(output(), /owner-only/); assert.doesNotMatch(output(), /synthetic-key/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('launches a real browser and fails closed against a local fixture', { timeout: 30000 }, async t => {
  try { await access(edge); } catch { t.skip('Microsoft Edge is not installed'); return; }
  const dir = await mkdtemp(join(tmpdir(), 'taar-agent-test-')); const key = join(dir, 'key');
  await writeFile(key, 'synthetic-key', { mode: 0o600 });
  const fixture = createServer((_req, res) => { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end('{}'); });
  await new Promise(resolve => fixture.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${fixture.address().port}`;
  const child = launch(['--agent', 'test-a', '--campaign', 'test', '--key-file', key, '--api-url', url, '--router-url', url, '--browser-path', edge]);
  const output = collect(child);
  try {
    await waitFor(() => output().includes('"event":"started"') || child.exitCode !== null, 20000);
    await waitFor(() => output().includes('"event":"error"') || child.exitCode !== null, 10000);
    assert.match(output(), /"event":"error"/); assert.doesNotMatch(output(), /synthetic-key/); assert.doesNotMatch(output(), /"event":"registered"/);
    await waitFor(() => child.exitCode !== null, 10000);
    assert.notEqual(child.exitCode, 0);
  } finally {
    if (child.exitCode === null) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill('SIGTERM'); await exited; }
    await new Promise(resolve => fixture.close(resolve)); await rm(dir, { recursive: true, force: true });
  }
});
