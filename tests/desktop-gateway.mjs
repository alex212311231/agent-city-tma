import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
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
const gateway = createDesktopGateway({appOrigin,privateOrigin,upstream:new URL('http://127.0.0.1:'+upstream.address().port),
  telegramToken:token,owner,tailnetLogin:login,now:()=>now}).listen(0,'127.0.0.1');
await once(gateway,'listening');
const base = 'http://127.0.0.1:'+gateway.address().port;
const headers = {host:new URL(privateOrigin).host,'x-forwarded-proto':'https','tailscale-user-login':login};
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
  assert.equal((await call('/session','POST',control)).status,200);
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
