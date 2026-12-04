import { registerDevice, completeDeviceRegistration, BoundBrowserDevice, BrowserSipClient } from '@taarai/webrtc-client';

const config = JSON.parse(document.getElementById('agent-config').textContent);
const status = document.getElementById('status');
const detail = document.getElementById('detail');
const destination = document.getElementById('destination');
const callButton = document.getElementById('call');
const answerButton = document.getElementById('answer');
const hangupButton = document.getElementById('hangup');
let client;

function report(event, detail = {}) { window.taarAgentReport?.({ event, ...detail }); }
function fail(error) { detail.textContent = error?.message || String(error); report('error', { message: detail.textContent }); }
async function initialize() {
  try {
    const options = { apiBaseUrl: config.routerUrl, accountScope: `taar-cli-test:${config.agent}` };
    const result = await registerDevice(options);
    let device = result instanceof BoundBrowserDevice ? result : null;
    if (!device) {
      const response = await fetch('authorize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceBindingId: result.deviceBindingId }) });
      const authorization = await response.json();
      if (!response.ok) throw new Error(authorization.message || `Authorization failed (${response.status})`);
      device = await completeDeviceRegistration(options, result, authorization);
    }
    client = new BrowserSipClient({ ...device.binding, signer: device }, document.getElementById('remote-audio'), {
      onPhaseChange: phase => {
        status.textContent = phase; callButton.disabled = phase !== 'registered';
        answerButton.disabled = phase !== 'incoming'; hangupButton.disabled = !['dialing', 'ringing', 'incoming', 'connecting-media', 'active'].includes(phase);
        report('phase', { phase });
      },
      onIncomingCall: call => { detail.textContent = `Incoming call from ${call.fromDisplayName || call.fromUri}`; report('incoming', { callId: call.callId }); if (config.autoAnswer) void client.answer().catch(fail); },
      onCallEnded: reason => report('call-ended', { reason }),
      onError: fail,
      onSignalingIssue: issue => report('signaling-issue', { code: issue.code }),
    });
    await client.register();
    report('registered', { campaign: client.getCampaignId() });
    if (config.target) { destination.value = config.target; await client.dial(config.target); }
  } catch (error) { fail(error); report('registration-failed'); }
}
document.getElementById('call-form').addEventListener('submit', event => { event.preventDefault(); void client?.dial(destination.value).catch(fail); });
answerButton.addEventListener('click', () => { void client?.answer().catch(fail); });
hangupButton.addEventListener('click', () => { void client?.hangup().catch(fail); });
window.addEventListener('pagehide', () => client?.close());
void initialize();
