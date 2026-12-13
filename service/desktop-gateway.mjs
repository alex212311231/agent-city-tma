import { createServer, request } from 'node:http';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ticketLifetime = 30_000;
const sessionLifetime = 15 * 60_000;
const random = () => randomBytes(32).toString('hex');
const validId = value => /^[a-f0-9]{64}$/.test(value ?? '');
const write = (res, status, value) => {
  res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'});
  res.end(JSON.stringify(value));
};

export function telegramOwner(raw, token, owner, now = Date.now()) {
  if (typeof raw !== 'string' || raw.length > 7500) return false;
  const fields = new URLSearchParams(raw);
  if (new Set(fields.keys()).size !== [...fields].length) return false;
  const hash = fields.get('hash'), date = fields.get('auth_date');
  if (!validId(hash) || !/^\d{10}$/.test(date ?? '')) return false;
  const age = Math.floor(now / 1000) - Number(date);
  if (age < -15 || age > 300) return false;
  fields.delete('hash');
  fields.sort();
  const secret = createHmac('sha256','WebAppData').update(token).digest();
  const expected = createHmac('sha256', secret).update([...fields].map(([k,v]) => k+'='+v).join('\n')).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash,'hex'))) return false;
  try { return String(JSON.parse(fields.get('user')).id) === owner; }
  catch { return false; }
}

const entryPage = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>AI Hub · Мой компьютер</title><p role="status">Открываем защищённую сессию…</p><script src="/entry.js"></script>`;
const entryScript = `
const ticket = location.hash.slice(1);
history.replaceState(null, '', '/launch');
if (/^[a-f0-9]{64}$/.test(ticket)) {
  fetch('/redeem', {method:'POST', headers:{authorization:'Bearer '+ticket}, redirect:'error'})
    .then(r => { if (!r.ok) throw Error(); location.replace('/guacamole/'); })
    .catch(() => { document.querySelector('p').textContent = 'Допуск истёк. Подключись снова из Mini App.'; });
} else document.querySelector('p').textContent = 'Открой эту страницу из Mini App.';
`;

export function createDesktopGateway({appOrigin, privateOrigin, upstream, telegramToken, owner, tailnetLogin, now = Date.now}) {
  if (!/^https:\/\/[a-z\d.-]+$/.test(appOrigin) || !/^https:\/\/[a-z\d.-]+\.ts\.net:8443$/.test(privateOrigin) ||
      upstream.hostname !== '127.0.0.1' || upstream.protocol !== 'http:' || !upstream.port ||
      upstream.username || upstream.password || upstream.pathname !== '/' || upstream.search || upstream.hash ||
      !telegramToken || !/^\d+$/.test(owner) || !tailnetLogin) {
    throw new Error('Invalid private desktop configuration');
  }
  let session;
  const privateRequest = req => req.socket.remoteAddress === '127.0.0.1' &&
    req.headers.host === new URL(privateOrigin).host &&
    req.headers['tailscale-user-login'] === tailnetLogin && req.headers['x-forwarded-proto'] === 'https';
  const cookieId = req => /(?:^|;\s*)__Host-hubdesktop=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
  const close = item => {
    if (!item) return;
    clearTimeout(item.timer);
    for (const transport of item.transports) transport.destroy();
    if (session === item) session = undefined;
  };
  const server = createServer((req,res) => {
    res.setHeader('referrer-policy','no-referrer');
    res.setHeader('x-content-type-options','nosniff');
    if (!privateRequest(req)) return write(res,403,{error:'private_tailnet_required'});
    const origin = req.headers.origin;
    if (origin && origin !== appOrigin && origin !== privateOrigin) return write(res,403,{error:'origin'});
    let url;
    try { url = new URL(req.url,privateOrigin); }
    catch { return write(res,400,{error:'url'}); }
    if (url.origin !== privateOrigin) return write(res,400,{error:'url'});
    const path = url.pathname;
    if (session && session.expires <= now()) close(session);
    if (['/authorize','/session'].includes(path) && origin === appOrigin) {
      res.setHeader('access-control-allow-origin',appOrigin);
      res.setHeader('vary','Origin');
      if (req.method === 'OPTIONS') {
        res.writeHead(204,{'access-control-allow-methods':'GET, POST','access-control-allow-headers':'authorization'});
        return res.end();
      }
      if (path === '/authorize' && req.method === 'POST') {
        const auth = req.headers.authorization ?? '';
        if (!auth.startsWith('tma ') || !telegramOwner(auth.slice(4),telegramToken,owner,now())) {
          return write(res,401,{error:'telegram_owner_required'});
        }
        close(session);
        const item = {id:random(),ticket:random(),control:random(),issued:now(),expires:now()+sessionLifetime,
                      active:false,transports:new Set()};
        item.timer = setTimeout(() => close(item),sessionLifetime).unref();
        session = item;
        return write(res,200,{launch:privateOrigin+'/launch#'+item.ticket,control:item.control,expires:item.expires});
      }
      if (path === '/session') {
        if (!session || req.headers.authorization !== 'Bearer '+session.control) return write(res,401,{error:'expired'});
        if (req.method === 'POST') { close(session); return write(res,200,{state:'disconnected'}); }
        if (req.method === 'GET') {
          const http = session.lastRead && now()-session.lastRead < 30000;
          return write(res,200,{state:session.ws || http?'streaming':'authorized',
            transport:session.ws?'websocket':http?'http':null,expires:session.expires});
        }
      }
    }
    if (path === '/launch' && req.method === 'GET') {
      res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
        'content-security-policy':`default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors ${appOrigin}`});
      return res.end(entryPage);
    }
    if (path === '/entry.js' && req.method === 'GET') {
      res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'});
      return res.end(entryScript);
    }
    if (path === '/redeem' && req.method === 'POST' && origin === privateOrigin) {
      if (!session?.ticket || now()-session.issued > ticketLifetime ||
          req.headers.authorization !== 'Bearer '+session.ticket) return write(res,401,{error:'expired'});
      session.ticket = undefined;
      res.setHeader('set-cookie',`__Host-hubdesktop=${session.id}; Path=/; Secure; HttpOnly; SameSite=None; Partitioned; Max-Age=900`);
      return write(res,200,{ok:true});
    }
    if (!path.startsWith('/guacamole/') || /%|\\|;/.test(path) || !['GET','POST','DELETE','PUT'].includes(req.method)) {
      return write(res,404,{error:'not_found'});
    }
    const id = cookieId(req);
    if (!session || id !== session.id || origin === appOrigin || session.transports.size >= 24 ||
        req.headers['sec-fetch-site'] === 'cross-site') {
      return write(res,401,{error:'desktop_session_required'});
    }
    const item = session;
    const gatewayHeaders = {'host':upstream.host,'x-forwarded-proto':'https','x-forwarded-host':new URL(privateOrigin).host};
    for (const header of ['content-type','content-length','accept','guacamole-tunnel-token','guacamole-token']) {
      if (req.headers[header]) gatewayHeaders[header] = req.headers[header];
    }
    // Keep Guacamole's HTTP fallback for WebViews without WebSocket support.
    const proxy = request({hostname:upstream.hostname,port:upstream.port,path:path+url.search,
      method:req.method,headers:gatewayHeaders}, incoming => {
      const headers = {...incoming.headers,'cache-control':'no-store','referrer-policy':'no-referrer'};
      delete headers['set-cookie'];
      delete headers['x-frame-options'];
      delete headers['location'];
      headers['content-security-policy'] = [
        incoming.headers['content-security-policy'],
        `frame-ancestors ${appOrigin}`
      ].filter(Boolean).join(', ');
      if (incoming.headers.location || (incoming.statusCode >= 300 && incoming.statusCode < 400)) {
        incoming.destroy();
        return write(res,502,{error:'unexpected_upstream_redirect'});
      }
      if (path === '/guacamole/tunnel' && url.search.startsWith('?read:') && incoming.statusCode === 200) {
        item.lastRead = now();
      }
      res.writeHead(incoming.statusCode,headers);
      incoming.pipe(res);
    });
    item.transports.add(proxy);
    item.transports.add(res);
    proxy.on('error', () => {if (!res.headersSent && !res.destroyed) write(res,502,{error:'desktop_unavailable'}); else res.destroy();});
    res.on('close', () => {item.transports.delete(proxy); item.transports.delete(res); proxy.destroy();});
    const length = req.headers['content-length'];
    if (length && Number(length)>65536) { proxy.destroy(); return res.destroy(); }
    let received = 0;
    req.on('data', chunk => { received += chunk.length; if (received>65536) { proxy.destroy(); res.destroy(); } });
    req.pipe(proxy);
  });
  // Only proxy the standard Guacamole WebSocket. The browser never supplies a target.
  server.on('upgrade', (req,socket,head) => {
    if (session && session.expires <= now()) close(session);
    const item = session;
    const key = req.headers['sec-websocket-key'];
    if (!item || !privateRequest(req) || req.method !== 'GET' || item.ticket ||
        item.ws || item.opening || item.transports.size >= 24 || cookieId(req)!==item.id ||
        req.headers.origin!==privateOrigin || req.headers['sec-fetch-site']==='cross-site' ||
        req.headers.upgrade?.toLowerCase()!=='websocket' || req.headers['sec-websocket-version']!=='13' ||
        req.headers['sec-websocket-protocol']!=='guacamole' || !/^[A-Za-z0-9+/]{22}==$/.test(key ?? '') ||
        !/^\/guacamole\/websocket-tunnel(?:\?[^#\s]*)?$/.test(req.url) || req.url.length>8192) {
      return socket.destroy();
    }
    socket.setNoDelay(true);
    socket.pause();
    const attempt = request({hostname:upstream.hostname,port:upstream.port,path:req.url,agent:false,
      headers:{host:upstream.host,origin:upstream.origin,connection:'Upgrade',upgrade:'websocket',
        'sec-websocket-version':'13','sec-websocket-key':key,'sec-websocket-protocol':'guacamole'}});
    let peer, closed=false;
    const stop=()=>{
      if(closed)return;
      closed=true;
      clearTimeout(deadline);
      item.opening=false;
      if(item.ws===peer)item.ws=null;
      item.transports.delete(socket);
      peer?.destroy();attempt.destroy();socket.destroy();
    };
    const deadline=setTimeout(stop,6000).unref();
    item.opening=true;
    item.transports.add(socket);
    socket.on('error',stop).once('close',stop).once('end',stop);
    attempt.once('error',stop).once('response',response=>{response.destroy();stop();});
    attempt.once('upgrade',(response,remote,first)=>{
      if(closed){remote.destroy();return;}
      peer=remote;
      const expected=createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
      if(session!==item || now()>=item.expires || response.statusCode!==101 ||
          response.headers['sec-websocket-accept']!==expected ||
          response.headers['sec-websocket-protocol']!=='guacamole' ||
          response.headers.upgrade?.toLowerCase()!=='websocket' || response.headers['sec-websocket-extensions']) return stop();
      clearTimeout(deadline);
      item.opening=false;item.ws=peer;item.lastRead=0;
      peer.setNoDelay(true);
      peer.on('error',stop).once('close',stop).once('end',stop);
      socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Protocol: guacamole\r\nSec-WebSocket-Accept: '+expected+'\r\n\r\n');
      if(first.length)socket.write(first);
      if(head.length)peer.write(head);
      socket.pipe(peer).pipe(socket);
    });
    attempt.end();
  });
  server.revokeDesktop = () => close(session);
  server.on('close', () => close(session));
  return server;
}
