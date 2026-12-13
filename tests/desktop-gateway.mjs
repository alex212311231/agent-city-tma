import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { createServer, request } from 'node:http';
import { once } from 'node:events';
import { createDesktopGateway, telegramOwner } from '../service/desktop-gateway.mjs';

const appOrigin = 'https://owner.example';
const privateOrigin = 'https://test.example.ts.net:8443';
const login = 'fixture@example.com';
const token = 'fixture-token';
const owner = '12345';
let now = 1_800_000_000_000;
function sign(user, authenticatedAt = now) {
  const fields = new URLSearchParams({auth_date:String(authenticatedAt/1000),user:JSON.stringify({id:user})});
  const key = createHmac('sha256','WebAppData').update(token).digest();
  fields.set('hash',createHmac('sha256',key).update([...fields].map(row=>row.join('=')).join('\n')).digest('hex'));
  return String(fields);
}
assert.ok(telegramOwner(sign(owner),token,owner,now));
assert.ok(!telegramOwner(sign('777'),token,owner,now));
assert.ok(!telegramOwner(sign(owner,now-301000),token,owner,now));
assert.ok(!telegramOwner(sign(owner)+'&auth_date=1800000000',token,owner,now));
let upstreamCalls = 0;
const upstream = createServer((req,res) => {
  upstreamCalls++;
  assert.equal(req.headers.authorization,undefined);
  assert.equal(req.headers.cookie,undefined);
  res.writeHead(200,{'content-type':'text/plain'});
  res.end('guacamole test transport');
}).listen(0,'127.0.0.1');
await once(upstream,'listening');
let upgrades=0;
upstream.on('upgrade',(req,socket)=>{
  ++upgrades;
  assert.equal(req.url,'/guacamole/websocket-tunnel?token=fixture');
  assert.equal(req.headers.cookie,undefined);
  assert.equal(req.headers['tailscale-user-login'],undefined);
  const digest=createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Protocol: guacamole\r\nSec-WebSocket-Accept: '+digest+'\r\n\r\n');
  socket.on('error',()=>socket.destroy());
  socket.once('data',data=>{
    assert.equal(data[0],0x81);
    socket.write(Buffer.from([0x81,2,79,75]));
  });
});
const gateway = createDesktopGateway({appOrigin,privateOrigin,upstream:new URL('http://127.0.0.1:'+upstream.address().port),
  telegramToken:token,owner,tailnetLogin:login,now:()=>now}).listen(0,'127.0.0.1');
await once(gateway,'listening');
const base = 'http://127.0.0.1:'+gateway.address().port;
const headers = {host:new URL(privateOrigin).host,'x-forwarded-proto':'https','tailscale-user-login':login};
function upgrade(cookie,extra={}){
  return new Promise((resolve,reject)=>{
    const requestWs=request(base+'/guacamole/websocket-tunnel?token=fixture',{headers:{
      ...headers,cookie,origin:privateOrigin,connection:'Upgrade',upgrade:'websocket',
      'sec-websocket-key':'dGhlIHNhbXBsZSBub25jZQ==','sec-websocket-version':'13',
      'sec-websocket-protocol':'guacamole',...extra}});
    requestWs.setTimeout(2000,()=>requestWs.destroy(Error('timeout')));
    requestWs.on('error',reject).on('upgrade',(_,s)=>resolve(s)).end();
  });
}
function call(path, method, extra = {}) {
  return new Promise((resolve,reject) => {
    const req = request(base+path,{method,headers:{...headers,...extra}},res => {
      const parts = [];
      res.on('data', chunk => parts.push(chunk));
      res.on('end', () => resolve({status:res.statusCode,headers:new Headers(res.headers),
        json:()=>JSON.parse(Buffer.concat(parts))}));
      res.on('error',reject);
    });
    req.on('error',reject);req.end();
  });
}
try {
  const authorize = signature => call('/authorize','POST',{origin:appOrigin,authorization:'tma '+signature});
  assert.equal((await call('/launch','GET',{'tailscale-user-login':'other'})).status,403);
  assert.equal((await authorize(sign('777'))).status,401);
  assert.equal((await call('/guacamole/','GET')).status,401);
  assert.equal(upstreamCalls,0);
  const grant = await (await authorize(sign(owner))).json();
  const ticket = new URL(grant.launch).hash.slice(1);
  const redeem = () => call('/redeem','POST',{origin:privateOrigin,authorization:'Bearer '+ticket});
  const redeemed = await redeem();
  const setCookie = redeemed.headers.get('set-cookie');
  assert.match(setCookie,/Secure; HttpOnly; SameSite=None; Partitioned/);
  assert.equal((await redeem()).status,401);
  const cookie = setCookie.split(';')[0];
  assert.equal((await call('/guacamole/tunnel?read:fixture','GET',{cookie})).status,200);
  const control = {origin:appOrigin,authorization:'Bearer '+grant.control};
  assert.equal((await (await call('/session','GET',control)).json()).state,'streaming');
  for(const extra of [{origin:appOrigin},{'tailscale-user-login':'other'},{cookie:'stale'}])
    await assert.rejects(upgrade(cookie,extra),{code:'ECONNRESET'});
  assert.equal(upgrades,0);
  const live=await upgrade(cookie);
  const response=once(live,'data',{signal:AbortSignal.timeout(2000)});
  live.write(Buffer.from([0x81,0x82,1,2,3,4,0x49,0x6b]));
  assert.equal((await response)[0].toString('hex'),'81024f4b');
  assert.equal((await (await call('/session','GET',control)).json()).transport,'websocket');
  const stopped=once(live,'close',{signal:AbortSignal.timeout(2000)});
  assert.equal((await call('/session','POST',control)).status,200);
  await stopped;
  await assert.rejects(upgrade(cookie),{code:'ECONNRESET'});
  assert.equal(upgrades,1);
  assert.equal((await call('/guacamole/','GET',{cookie})).status,401);
  const expiring = await (await authorize(sign(owner))).json();
  now += 31000;
  assert.equal((await call('/redeem','POST',{origin:privateOrigin,
    authorization:'Bearer '+new URL(expiring.launch).hash.slice(1)})).status,401);
  const fresh = await (await authorize(sign(owner))).json();
  now += 901000;
  assert.equal((await call('/session','GET',{origin:appOrigin,authorization:'Bearer '+fresh.control})).status,401);
  console.log('Private identity, Telegram HMAC, expiry, one-time grant, proxy and revocation passed.');
} finally {
  gateway.close();
  upstream.close();
}
