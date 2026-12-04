import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOptions } from '../options.mjs';

const required = ['--agent', 'agent-a', '--campaign', 'test-campaign', '--key-file', '/tmp/test-key'];
test('parses isolated test agent options', () => {
  const o = parseOptions([...required, '--console', '--auto-answer', '--audio-file', './sample.wav', '--target', 'sip:agent-b@example.test']);
  assert.equal(o.agent, 'agent-a'); assert.equal(o.console, true); assert.equal(o.autoAnswer, true); assert.match(o.audioFile, /sample\.wav$/); assert.match(o.target, /^sip:/);
});
test('requires explicit identity and credential file', () => {
  assert.throws(() => parseOptions([]), /Missing --agent/);
  assert.throws(() => parseOptions(['--agent', 'a', '--campaign', 'c']), /Missing --key-file/);
});
test('rejects invalid and insecure options', () => {
  assert.throws(() => parseOptions([...required, '--agent', 'b']), /Duplicate/);
  assert.throws(() => parseOptions([...required, '--other']), /Unknown/);
  assert.throws(() => parseOptions([...required, '--api-url', 'http://example.test']), /HTTPS/);
  assert.throws(() => parseOptions([...required, '--router-url', 'https://user:pass@example.test']), /credentials/);
});
test('allows loopback service fixtures and help', () => {
  assert.equal(parseOptions([...required, '--router-url', 'http://127.0.0.1:1234']).routerUrl, 'http://127.0.0.1:1234');
  assert.equal(parseOptions(['--help']).help, true);
});
