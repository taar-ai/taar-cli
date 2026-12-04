import { resolve } from 'node:path';

export const usage = `Usage: npm run agent -- --agent ID --campaign ID --key-file PATH [options]

  --audio-file PATH   WAV file used as the microphone input (loops)
  --console           Show the browser calling console
  --target SIP_URI    Call an agent after registration
  --auto-answer       Automatically answer incoming calls
  --api-url URL       Backend URL (default: dev)
  --router-url URL    WebRTC router URL (default: dev)
  --browser-path PATH Chromium executable (default: Playwright Chromium)
  --help              Show this help
`;

export function parseOptions(args) {
  const options = { apiUrl: 'https://api-testing.taarai.io', routerUrl: 'https://wui-testing.taarai.io', console: false, autoAnswer: false };
  const fields = { '--agent': 'agent', '--campaign': 'campaign', '--key-file': 'keyFile', '--audio-file': 'audioFile', '--target': 'target', '--api-url': 'apiUrl', '--router-url': 'routerUrl', '--browser-path': 'browserPath' };
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (seen.has(arg)) throw new Error(`Duplicate option: ${arg}`);
    seen.add(arg);
    if (arg === '--help') { options.help = true; continue; }
    if (arg === '--console') { options.console = true; continue; }
    if (arg === '--auto-answer') { options.autoAnswer = true; continue; }
    if (!fields[arg]) throw new Error(`Unknown option: ${arg}`);
    if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`${arg} requires a value`);
    options[fields[arg]] = args[++i];
  }
  if (options.help) return options;
  for (const field of ['agent', 'campaign', 'keyFile']) if (!options[field]) throw new Error(`Missing --${field === 'keyFile' ? 'key-file' : field}`);
  for (const field of ['apiUrl', 'routerUrl']) {
    const url = new URL(options[field]);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) throw new Error(`${field} must use HTTPS or loopback HTTP`);
    if (url.username || url.password || url.search || url.hash) throw new Error(`${field} must not contain credentials, query, or fragment`);
    options[field] = url.href.replace(/\/$/, '');
  }
  if (options.audioFile) options.audioFile = resolve(options.audioFile);
  return options;
}
