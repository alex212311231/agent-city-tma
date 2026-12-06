import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createDesktopGateway } from './desktop-gateway.mjs';

const privateOrigin = process.env.AI_HUB_DESKTOP_ORIGIN;
const upstream = new URL(process.env.AI_HUB_GUACAMOLE ?? 'http://127.0.0.1:8080');
const tailscale = process.env.AI_HUB_TAILSCALE_EXE ?? 'C:\\Program Files\\Tailscale\\tailscale.exe';
const listen = 8876;
const authority = new URL(privateOrigin).host;
const disabled = new URL('../../runtime/desktop.disabled', import.meta.url);

function isPrivate() {
  try {
    if (existsSync(disabled)) return false;
    const state = JSON.parse(execFileSync(tailscale,['serve','status','--json'],{
      windowsHide:true,timeout:2500,maxBuffer:64000,stdio:['ignore','pipe','ignore']
    }));
    return state.TCP?.['8443']?.HTTPS === true &&
      !Object.entries(state.AllowFunnel ?? {}).some(([host,enabled]) => enabled && host.endsWith(':8443')) &&
      state.Web?.[authority]?.Handlers?.['/']?.Proxy === 'http://127.0.0.1:'+listen;
  } catch { return false; }
}
if (!isPrivate()) throw new Error('Private Tailscale Serve route required');
const server = createDesktopGateway({
  appOrigin:'https://alex212311231.github.io',privateOrigin,upstream,
  telegramToken:process.env.TELEGRAM_BOT_TOKEN,owner:process.env.TELEGRAM_CHAT_ID,
  tailnetLogin:process.env.AI_HUB_DESKTOP_TAILNET_LOGIN
});
server.listen(listen,'127.0.0.1');
const guard = setInterval(() => {
  if (!isPrivate()) {
    server.close();
    server.closeAllConnections();
    process.exitCode = 1;
    clearInterval(guard);
  }
}, 3000).unref();
