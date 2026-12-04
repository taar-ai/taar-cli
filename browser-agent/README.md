# Browser test agent (development)

This is a CLI-launched test agent using the published Taar browser SDK and a real Chromium instance. It is separate from the headless server agent in the released CLI. It is not yet included in CLI release archives.

Requires Node.js 22 or newer and a dev API key authorized to bind the specified agent and campaign. The key stays in a local, loopback-only broker; it is not sent to browser JavaScript. Store it in an owner-only regular file (`chmod 600`). Use dedicated test identities and campaigns.

```sh
cd browser-agent
npm ci
npx playwright install chromium
npm run agent -- --agent test-agent-a --campaign test-campaign \
  --key-file /secure/path/dev-key --audio-file /path/to/agent-a.wav \
  --auto-answer --console
```

Run a second agent in another terminal, using its own identity and WAV file. Add `--target sip:test-agent-a@taarai.webrtc.taar.ai` to call the first agent once registration succeeds. The target must be a valid, authorized address in your environment. Without `--console`, Chromium runs headlessly. Press Ctrl-C to stop; closing a visible window also stops the agent.

The WAV is supplied to Chromium as a fake microphone and loops. Use a supported WAV encoding, for example `ffmpeg -i input.wav -ac 1 -ar 48000 -c:a pcm_s16le input-pcm.wav`. Without a file, Chromium's default fake microphone is used, not the physical microphone. Each process has an isolated temporary browser context and its own device binding. Do not share the console URL or forward its local port.

`--api-url` and `--router-url` default to dev. HTTP is allowed only on loopback for local testing. `--browser-path` selects an existing compatible Chromium executable instead of Playwright's installed browser. `npm run agent -- --help` lists the options.

The agent emits JSON status events; it does not yet verify received signal content, prove audible sound, revoke device bindings after shutdown, or guarantee remote teardown after a crash. Use short-lived dedicated test identities and clean up their bindings as appropriate. Registration, a call and bidirectional audio need a live environment to validate.
