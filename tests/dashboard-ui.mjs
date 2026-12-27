import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CITY_PLAYWRIGHT || 'playwright');
const root = new URL('../',import.meta.url);
const base = 'https://example.test/office/';
const api = 'https://status.example.test';
const privatePc = 'https://desktop.example.ts.net:8443';
const browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN || undefined});
const errors = [];
async function studioFixture(page){
  await page.route(api+'/api/reels**', async route=>{
    const headers={'access-control-allow-origin':new URL(base).origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'}
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
    assert.match(route.request().headers().authorization,/^tma /)
    await route.fulfill({status:200,headers,json:{available:true,ts:Date.now(),today:'2000-01-01',clips:[],slots:[],analytics:[],learnings:[]}})
  })
}

const cards = [
  {id:'radar',title:'Радар',status:'ready',items:[{label:'События',value:'3'}]},
  {id:'mail',title:'Почта',status:'unconfigured',items:[]},
  {id:'moex',title:'MOEX',status:'ready',items:[{label:'SBER',value:'295,74',detail:'+0,3%'}]},
];
const fixture = {cards,lead:{name:'ChatGPT Lead',status:'WORKING',task:'Проверяет ролик'},agents:[
  {id:'media',name:'Продакшн',status:'WORKING',task:'Собирает титры',file:'output.mp4',api:'FFmpeg',tokens:0,resources:{seconds:42},events:[{at:'2026-01-01T09:00:00Z',text:'Сборка началась'}]},
]};
try {
  for (const mobile of [false,true]) {
    const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},hasTouch:mobile,isMobile:mobile});
    const page=await ctx.newPage();
    const loaded=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text());});
    await page.addInitScript(()=>{window.Telegram={WebApp:{initData:'test-signature',ready(){},expand(){}}};});
    await page.route(base+'**',async route=>{
      const name=new URL(route.request().url()).pathname.split('/').pop() || 'index.html';
      loaded.push(name);
      const body=name==='config.js'?'window.OFFICE_CONFIG='+JSON.stringify({tunnel:api,desktop:privatePc,trainingBot:'FixtureWorkerBot'}):await readFile(fileURLToPath(new URL(name,root)));
      await route.fulfill({contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript',body});
    });
    let hits=0;const refreshes=[];
    await page.route(api+'/api/dashboard**',async route=>{
      assert.equal(route.request().headers().authorization,'tma test-signature');
      hits++;refreshes.push(new URL(route.request().url()).searchParams.get('refresh'));
      await route.fulfill({headers:{'access-control-allow-origin':new URL(base).origin},json:fixture});
    });
    const commands=[];
    let expired=false;
    await page.route(api+'/api/hub',async route=>{
      const request=route.request();
      const headers={'access-control-allow-origin':new URL(base).origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
      if(request.method()==='OPTIONS') return route.fulfill({status:204,headers});
      assert.equal(request.headers().authorization,'tma test-signature');
      if(expired) return route.fulfill({headers,status:401,json:{}});
      if(request.method()==='POST') {
        commands.push(request.postDataJSON().action);
        return route.fulfill({headers,json:{ok:true}});
      }
      await route.fulfill({headers,json:{
        projects:[{id:'one',name:'Проект проверки',status:'active',remaining:'Запустить тесты'}],
        ideas:[{title:'Проверяемая идея',project:'one'}],
        resources:{cpu:12,ramUsedMiB:4096,ramTotalMiB:8192},
        worker:{running:true,paused:false,active:1,calls:{used:1,limit:4},recent:[{id:'98ab0123',status:'running',stage:'verify',at:1780000000}]},
        validation:{calls:{used:5,limit:4},recent:[{project:'release-template-document',status:'approval',stage:'ready'},{project:'release-web-notes',status:'limit'}]},
      }});
    });
    await studioFixture(page);
    await page.goto(base);
    await page.waitForSelector('#connection[data-state=online]',{timeout:10000}).catch(error=>{
      throw new Error(errors.join('\n') || error.message);
    });
    assert.ok(await page.locator('#home-view').isVisible());
    const device = mobile?'phone':'wide';
    const shot = async name => {
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(process.env.DASHBOARD_SHOTS) await page.screenshot({path:process.env.DASHBOARD_SHOTS+'/'+device+'-'+name+'.png'});
    };
    await shot('home');
    await page.locator('[data-go="mail"]').click();
    assert.equal(await page.locator('#card h2').innerText(),'Почта');
    await page.locator('#deck-nav').getByRole('button',{name:'Радар'}).click();
    assert.equal(await page.locator('#card h2').innerText(),'Радар');
    await page.locator('#home-tab').click();
    await page.getByRole('button',{name:/Мои проекты/}).click();
    await page.locator('#project-search').fill('нет совпадений');
    assert.match(await page.locator('#project-list').innerText(),/пусто/);
    await page.locator('#project-search').fill('ПРОВЕРКИ');
    await page.getByText('Проект проверки',{exact:true}).click();
    assert.match(await page.locator('#project-list').innerText(),/Запустить тесты/);
    await shot('projects');
    await page.locator('#project-filter').selectOption('duplicate');
    assert.match(await page.locator('#project-list').innerText(),/пусто/);
    await page.getByRole('button',{name:/Главная/}).first().click();
    await page.getByRole('button',{name:/Мои идеи/}).click();
    await page.getByRole('button',{name:'Открыть проект'}).click();
    assert.match(await page.locator('#project-list').innerText(),/Запустить тесты/);
    await page.locator('#home-tab').click();
    await page.getByRole('button',{name:/Система/}).click();
    assert.match(await page.locator('#system-info').innerText(),/12%/);
    if(mobile && process.env.DASHBOARD_SHOTS) await page.screenshot({path:process.env.DASHBOARD_SHOTS+'/hub-system.png',fullPage:true});
    for (const text of ['Осталось 3 из 4','Осталось 0 из 4','05:00 ЕКБ']) assert.ok((await page.locator('#system-info').innerText()).includes(text));
    await page.getByRole('button',{name:'Запустить Worker'}).click();
    await page.waitForFunction(()=>document.querySelector('#hub-action-result').textContent==='Команда принята.');
    assert.deepEqual(commands,['start_worker']);
    await page.locator('#data-tab').click();
    assert.equal(await page.locator('#card h2').innerText(),'Радар');
    if(mobile){
      const cdp=await ctx.newCDPSession(page);
      const box=await page.locator('#card').boundingBox();
      const x=box.x+box.width*.22,y=box.y+65;
      for(const [type,dx] of [['touchStart',0],['touchMove',45],['touchMove',100],['touchEnd',100]]){
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y}]});
      }
    }else{await page.locator('#pin').click();}
    await page.waitForFunction(()=>document.querySelector('#card h2').textContent==='Почта');
    assert.ok(await page.locator('#saved').isVisible());
    await page.locator('#skip').click();
    assert.match(await page.locator('#card').innerText(),/SBER/);
    await page.getByRole('button',{name:'Открепить Радар'}).click();
    assert.ok(await page.locator('#saved').isHidden());
    await page.locator('#team-tab').click();
    await shot('team');
    assert.match(await page.locator('#lead').innerText(),/Проверяет ролик/);
    for (const text of ['output.mp4','FFmpeg','Сборка началась','Токены 0']) assert.match(await page.locator('#agents').innerText(),new RegExp(text));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#data-tab').click();
    await page.locator('#tasks-tab').click();
    assert.ok(await page.locator('#tasks-view').isVisible());
    if(mobile && process.env.DASHBOARD_SHOTS) await page.screenshot({path:process.env.DASHBOARD_SHOTS+'/hub-history.png',fullPage:true});
    for(const text of ['98ab0123','Проверка','Документы по шаблону','Ждёт решения','Лимит']) assert.ok((await page.locator('#worker-history').innerText()).includes(text));
    assert.ok(await page.locator('#team-view').isHidden());
    assert.equal(await page.locator('[data-training]').count(),6);
    assert.equal(await page.getByRole('link',{name:'Новая задача'}).getAttribute('href'),'https://t.me/FixtureWorkerBot?start=new');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#pc-tab').click();
    assert.ok(await page.locator('#pc-view').isVisible());
    assert.ok(await page.locator('#team-view').isHidden());
    const google = page.locator('#pc-google');
    assert.ok(await google.isVisible());
    assert.equal(await google.getAttribute('href'),'https://remotedesktop.google.com/access');
    await page.evaluate(()=>{window.Telegram.WebApp.openLink = url => {window.openedDesktop = url;};});
    await google.click();
    assert.equal(await page.evaluate(()=>window.openedDesktop),'https://remotedesktop.google.com/access');
    await shot('pc');
    assert.equal(await page.locator('#pc-state').innerText(),'Отключено');
    let revoked = 0;
    await page.route(privatePc+'/**', async route=>{
      const path = new URL(route.request().url()).pathname;
      if (path === '/launch') return route.fulfill({body:'Fixture viewer'});
      const headers = {'access-control-allow-origin':new URL(base).origin};
      if (path === '/authorize') {
        assert.equal(route.request().headers().authorization,'tma test-signature');
        return route.fulfill({headers,json:{launch:privatePc+'/launch#'+'a'.repeat(64),control:'b'.repeat(64),expires:Date.now()+900000}});
      }
      assert.equal(route.request().headers().authorization,'Bearer '+'b'.repeat(64));
      revoked++;
      return route.fulfill({headers,json:{state:'disconnected'}});
    });
    await page.locator('#pc-connect').click();
    await page.locator('#pc-screen iframe').waitFor();
    assert.match(await page.locator('#pc-latency').innerText(),/мс до шлюза/);
    await page.locator('#pc-stop').click();
    await page.waitForFunction(()=>document.querySelector('#pc-state').textContent==='Отключено');
    await page.locator('#pc-panel summary').click();
    await page.locator('#pc-browser').click();
    await page.locator('#pc-note a').waitFor();
    assert.match(await page.locator('#pc-note a').getAttribute('href'),/\/launch#/);
    await page.locator('#pc-stop').click();
    await page.waitForFunction(()=>document.querySelector('#pc-state').textContent==='Отключено');
    assert.equal(revoked,2);
    await page.locator('#pc-check').click();
    await page.locator('#pc-queue').waitFor();
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#pc-queue').click();
    await page.waitForFunction(()=>document.querySelector('#pc-feedback').innerText.includes('состояние очереди'));
    assert.equal(commands.at(-1),'pause_worker');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#pc-tab').press('Home');
    assert.ok(await page.locator('#home-view').isVisible());
    for(const [view,target] of [['computer','pc'],['projects','projects'],['system','system'],['team','team'],['tasks','tasks']]){
      await page.goto(base+'?view='+view);
      await page.locator('#'+target+'-view').waitFor({timeout:3000});
    }
    const expected=['index.html','config.js','office.css','office.js','studio.css','light.js','reels.js'];
    if(await page.locator('#open-city').count()) expected.push('city-entry.js');
    assert.deepEqual(new Set(loaded),new Set(expected));
    assert.ok(hits>=2);assert.ok(refreshes.includes('radar'));
    if(process.env.DASHBOARD_SHOTS) await page.screenshot({path:process.env.DASHBOARD_SHOTS+'/'+(mobile?'mobile':'desktop')+'.png'});
    expired=true;
    const previousErrors=errors.length;
    await page.locator('#tasks-tab').click();
    await page.locator('#worker-history').waitFor({state:'hidden',timeout:3000});
    assert.equal(await page.locator('#worker-history').textContent(),'');
    assert.deepEqual(errors.splice(previousErrors),['Failed to load resource: the server responded with a status of 401 (Unauthorized)']);
    await ctx.close();
    console.log((mobile?'Mobile touch':'Desktop buttons')+' — tabs, pin, refresh, skip, logs, telemetry, width passed');
  }
  // Owner-only actions use a separate cloud route, never the live bot.
  {
    const page=await browser.newPage({viewport:{width:335,height:700},isMobile:true,hasTouch:true});
    const ownerApi='https://owner.example.test';
    const headers={'access-control-allow-origin':new URL(base).origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
    const sent=[];
    await page.addInitScript(()=>{window.Telegram={WebApp:{initData:'test-signature',ready(){},expand(){}}};});
    await page.route(base+'**',async route=>{
      const name=new URL(route.request().url()).pathname.split('/').pop() || 'index.html';
      const body=name==='config.js'?'window.OFFICE_CONFIG='+JSON.stringify({tunnel:api,ownerApi,trainingBot:'FixtureWorkerBot'}):await readFile(new URL(name,root));
      await route.fulfill({contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript',body});
    });
    await page.route(ownerApi+'/**',async route=>{
      const req=route.request();
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      assert.equal(req.headers().authorization,'tma test-signature');
      if(req.method()==='POST')sent.push(req.postDataJSON());
      await route.fulfill({headers,json:{mode:'solo',items:[],snapshot:{...fixture,syncedAt:new Date().toISOString(),hub:{projects:[],ideas:[]}}}});
    });
    await studioFixture(page);
    await page.goto(base);
    await page.locator('[data-go="tasks"]').click();
    await page.locator('#owner-task').waitFor();
    assert.ok(await page.locator('.fallback-task').isHidden());
    assert.equal(await page.locator('#owner-mode').inputValue(),'solo');
    await page.locator('#owner-controls details summary').first().click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.DASHBOARD_SHOTS) await page.screenshot({path:process.env.DASHBOARD_SHOTS+'/owner.png'});
    await page.locator('#owner-task').fill('Сверь отчёт');
    await page.locator('#owner-add').click();
    await page.waitForFunction(()=>document.querySelector('#owner-task').value==='');
    assert.deepEqual(sent.map(x=>[x.kind,x.text]),[['task','Сверь отчёт']]);
    await page.close();
  }
  const publicURL = 'https://data.example.test/public.json';
  const publicData = { cards: [cards[0], cards[2]] };
  for (const signed of [false, true]) {
    const page = await browser.newPage();
    let privateRequests = 0;
    if (signed) await page.addInitScript(() => {
      window.Telegram = {WebApp:{initData:'test-signature',ready(){},expand(){}}};
    });
    await page.route(base+'**',async route=>{
      const name = new URL(route.request().url()).pathname.split('/').pop() || 'index.html';
      const body = name === 'config.js'
        ? 'window.OFFICE_CONFIG='+JSON.stringify({tunnel:api,publicData:publicURL})
        : await readFile(new URL(name,root));
      await route.fulfill({ contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript',body });
    });
    await page.route(api+'/api/dashboard**',async route=>{
      privateRequests++;
      await route.fulfill({status:503, json:{error:'Unavailable'}});
    });
    await page.route(publicURL,async route=>{
      assert.equal(route.request().headers().authorization,undefined);
      await route.fulfill({json:publicData});
    });
    await page.route(api+'/api/hub',async route=>{
      assert.ok(signed);
      await route.fulfill({status:503,json:{error:'Unavailable'}});
    });
    await studioFixture(page);
    await page.goto(base);
    await page.waitForSelector('#connection[data-state=public]');
    assert.equal(privateRequests,signed?1:0);
    await page.locator('#data-tab').click();
    assert.match(await page.locator('#card').innerText(),/События/);
    await page.locator('#skip').click();
    assert.match(await page.locator('#card').innerText(),/Почта доступна через личный сервер/);
    await page.locator('#skip').click();
    assert.match(await page.locator('#card').innerText(),/SBER/);
    await page.locator('#tasks-tab').click();
    assert.ok(await page.locator('#training-state').isVisible());
    assert.ok(await page.locator('#worker-history').isHidden());
    assert.ok(await page.locator('#training-menu').isHidden());
    await page.close();
  }
  console.log('Public data works without a Telegram session and when the private server fails');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
