# Taar CLI

The Taar CLI connects a server-side agent to Taar for calling and local PCM
audio handoff. Download the archives from [GitHub Releases](https://github.com/taar-ai/taar-cli/releases).

**Development preview:** this release has been tested against Taar dev.
Production server-device enrollment is not yet deployed or verified. Do not use
this preview for production calls.

## Platforms

- macOS ARM64
- Linux AMD64

## Install

Download the archive for your platform and `SHA256SUMS` from the release.
Verify the checksum, then unpack the archive and run its installer:

```sh
shasum -a 256 -c SHA256SUMS --ignore-missing
tar -xzf taar-dev-preview-<platform>.tar.gz
cd taar-dev-preview
./install.sh
```

The installer requires Node.js 22 or newer. If it is missing, the installer
offers to install a private Node runtime in the Taar installation directory.
It does not change your system Node installation. Run the installed `taar
--help` for commands; its path is printed after installation.

## Development endpoint configuration

The CLI defaults to production endpoint URLs, but production support is not
yet deployed or validated. For dev, explicitly set both dev URLs:

```sh
TAAR_CLI="$HOME/.local/share/taar-dev-preview/taar"
"$TAAR_CLI" agent register \
  --api-url https://api-testing.taarai.io \
  --router-url https://wui-testing.taarai.io \
  --agent <agent-id> --campaign <campaign-id> \
  --key-file /secure/path/dev-api-key
```

The key file must be owned by the current user with mode 0600. Never put an API
key in source control or command arguments. The bundle includes a usage guide
and audio integration examples.

## Known limitations

- Callee hangup can leave the other leg active, and cancellation/late-answer
  cleanup has not passed the complete end-to-end test.
- Active-dialog recovery and ICE restart are not implemented. Signaling loss
  ends the local call.
- One active call per agent daemon. PCM audio handoff is local to the host.
- macOS ARM64 and Linux AMD64 only for this preview.

## Browser test agent

The [v0.1.0-dev.2 preview](https://github.com/taar-ai/taar-cli/releases/tag/v0.1.0-dev.2) includes `taar agent init --override dev`, `taar agent run --runtime` and `taar agent register --agent-config /secure/path/agent.json --browser`. Add `--mic` for the physical microphone, or use `--audio-file` for a WAV fixture. The normal command without `--browser` continues to use the headless CLI agent. The earlier standalone [browser test agent](browser-agent/README.md) remains available in this checkout. The physical-microphone browser flow was not validated in the v0.1.0-dev.2 release test.

## License and notices

The bundle includes the Taar commercial SDK license and third-party notices.
Taar's SDK components are proprietary; third-party components remain subject
to their respective licenses.
