'use strict';

const $ = (id) => document.getElementById(id);
const botUrl = 'https://t.me/ClaudeNFications_bot';
const local = location.origin === 'http://127.0.0.1:8765';
const endpoint = local ? location.origin : window.OFFICE_CONFIG?.tunnel;
const launchData = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');
let initData = window.Telegram?.WebApp?.initData || launchData || '';
let selected = 0;
let latest;
let busy = false;
let lastAgents = '';
let accessState = '';
let forceNext;
let drag;
let publicCards;
let publicCheckedAt = 0;
const names = ['Радар', 'Почта', 'MOEX'];
const defaultCards = names.map((title, i) => ({id: ['radar','mail','moex'][i], title, items: []}));
let cards = defaultCards;
const pinKey = 'ai-hub.pinned-sources.v1';
let pins;
try { pins = new Set(JSON.parse(localStorage.getItem(pinKey) || '[]')); } catch { pins = new Set(); }
const dateFmt = new Intl.DateTimeFormat('ru-RU', {day:'numeric',month:'long',weekday:'long'});
const timeFmt = new Intl.DateTimeFormat('ru-RU', {hour:'2-digit',minute:'2-digit',second:'2-digit'});
const stampFmt = new Intl.DateTimeFormat('ru-RU', {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const dayStampFmt = new Intl.DateTimeFormat('ru-RU', {day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const grantPages = {
  'Бакалавриат и специалитет': 'https://xn--80aahfebmi6bfqjd0ai9k.xn--p1ai/reg/',
  'Магистратура': 'https://xn--80aahfebmi6bfqjd0ai9k.xn--p1ai/reg/magistracy',
};
const formatTime = (value, fmt) => value && Number.isFinite(new Date(value).getTime()) ? fmt.format(new Date(value)) : '';
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const icons = {
  star:'<path d="M10 3c1 6 2 7 8 8-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-8ZM19 2v5m-2.5-2.5h5M19 16v5m-2.5-2.5h5"/>',
  right:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  home:'<path d="m3 10 9-7 9 7v9q0 2-2 2h-4v-7H9v7H5q-2 0-2-2Z"/>',
  tasks:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 9h8m-8 5 2 2 5-5"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/>',
  radar:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1"/><path d="m12 12 7-7m-2 7a5 5 0 1 1-5-5"/>',
  left:'<path d="m14 5-7 7 7 7"/>', pin:'<path d="m15 3 6 6-4 1-4 5-1 4-7-7 4-1 5-4zM9 15l-6 6"/>',
  sync:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 4M4 14l2 4a7 7 0 0 0 12-1"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>', send:'<path d="m3 10 18-7-6 18-4-7-8-4zm8 4L21 3"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  team:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 5 5v1"/>',
  screen:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  chart:'<path d="M4 20V4m0 16h16M8 15l4-5 4 2 4-6"/>',
  folder:'<path d="M3 19V5h6l2 3h10v11z"/>',
  spark:'<path d="M9 18h6m-5 3h4M8 14a6 6 0 1 1 8 0l-1 2H9z"/>',
  pulse:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
};
function graphic(shape, box, cls) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox',box); svg.setAttribute('fill','none');
  svg.setAttribute('stroke','currentColor'); svg.setAttribute('stroke-width','1.7');
  svg.setAttribute('stroke-linejoin','round'); svg.setAttribute('stroke-linecap','round');
  svg.setAttribute('aria-hidden','true');
  if (cls) svg.setAttribute('class', cls);
  svg.innerHTML = shape; // All artwork is static. Server data is written through textContent.
  return svg;
}
function icon(id) { return graphic(icons[id], '0 0 24 24'); }
const arts = [
  '<g opacity=".7"><circle cx="105" cy="100" r="75"/><circle cx="105" cy="100" r="53"/><circle cx="105" cy="100" r="28"/><path d="M105 12v176M17 100h176M43 38l124 124m0-124L43 162" stroke-dasharray="2 5"/></g><path d="M105 100V25a75 75 0 0 1 61 31z" fill="currentColor" opacity=".16"/><path d="m105 100 61-44"/><circle cx="128" cy="76" r="4" fill="currentColor"/><circle cx="67" cy="111" r="3" fill="currentColor"/>',
  '<g transform="translate(25 62) rotate(-11 80 45)"><rect x="17" y="-14" width="137" height="84" rx="6" opacity=".35"/><rect x="8" y="-7" width="137" height="84" rx="6" opacity=".65"/><rect x="0" y="0" width="137" height="84" rx="6" fill="#2c354a"/><path d="m2 5 65 49 68-49M3 79l43-39m88 39L91 39"/></g>',
  '<g opacity=".35"><path d="M12 54h167M12 79h167M12 104h167M12 129h167M12 154h167" stroke-dasharray="2 4"/></g><path d="M37 64v70m24-34v45m24-77v66m24-88v60m24-71v60m23-66v62"/><g fill="currentColor" stroke="none"><rect x="32" y="78" width="10" height="36"/><rect x="56" y="108" width="10" height="22"/><rect x="80" y="88" width="10" height="33"/><rect x="104" y="57" width="10" height="29"/><rect x="128" y="46" width="10" height="30"/><rect x="151" y="45" width="10" height="19"/></g>'
];
document.querySelectorAll('[data-icon]').forEach(node => node.append(icon(node.dataset.icon)));
$('sync').append(icon('sync'));
$('today').textContent = dateFmt.format(new Date());
$('hub-date').textContent = new Intl.DateTimeFormat('ru-RU',{weekday:'short',day:'numeric',month:'long'}).format(new Date());
// A static vector ribbon. No animation loop, filters or network assets.
for (let i=0;i<54;i++) {
  const t=i/53;
  const line=document.createElementNS('http://www.w3.org/2000/svg','path');
  line.setAttribute('d',`M60 ${312-64*t} C ${250-90*t} ${300-40*t} ${188+124*t} ${-104+408*t} 322 ${67+171*t} S 385 ${274-263*t} 466 ${70-104*t}`);
  $('flow').querySelector('g').append(line);
}
const statuses = new Set(['IDLE','WORKING','DONE','ERROR']);
const sourceStatuses = {partial:'Частичная сводка',loading:'Загрузка',cached:'Архивная сводка',ok:'Обновлено',ready:'Готово',live:'В эфире',active:'Активен',idle:'Ожидание',error:'Ошибка источника',stale:'Последняя сводка',offline:'Недоступен',unavailable:'Недоступен',empty:'Нет записей',not_configured:'Источник не подключён',unconfigured:'Источник не подключён',disconnected:'Источник не подключён'};
function statusChip(value) {
  const raw = String(value || '').toUpperCase();
  const chip = el('span','status',statuses.has(raw) ? ({IDLE:'Свободен',WORKING:'В работе',ERROR:'Ошибка',DONE:'Готово'})[raw] : 'Нет статуса');
  chip.dataset.status = raw;
  return chip;
}
function renderCard() {
  const data = cards[selected], type = defaultCards.findIndex(c => c.id === data.id);
  const style = type < 0 ? selected : type;
  const box = $('card');
  const hero = el('div','hero ' + ['radar','mail','moex'][style]);
  hero.append(graphic(arts[style], '0 0 200 200', 'hero-art'));
  const top = el('div','hero-top');
  top.append(el('span','hero-source',['Почта и президентские гранты','Входящие','Рынок'][style]),el('span','position',String(selected+1).padStart(2,'0')+' / '+String(cards.length).padStart(2,'0')));
  hero.append(top,el('h2','',data.title || names[style]));
  const body = el('div','sheet-body'), meta = el('div','source-line');
  const sourceState = sourceStatuses[String(data.status || '').toLowerCase()] || data.status || 'Сводка источника';
  meta.append(el('strong','',sourceState));
  const updated = formatTime(data.updatedAt,/^\d{4}-\d{2}-\d{2}$/.test(data.updatedAt) ? dayStampFmt : stampFmt);
  if (updated) meta.append(el('span','age',updated));
  const rows = el('div','rows');
  for (const item of Array.isArray(data.items) ? data.items : []) {
    const row = el('div','row');
    const url = data.id === 'radar' && Object.hasOwn(grantPages,item.label) ? grantPages[item.label] : null;
    const label = el(url ? 'a' : 'span','',item.label ?? '');
    if (url) { label.href=url; label.target='_blank'; label.rel='noopener noreferrer'; }
    row.append(label,el('b','',item.value ?? ''));
    if (item.detail) row.append(el('small','',item.detail));
    rows.append(row);
  }
  if (!rows.childElementCount) {
    const message = data.message || (latest ? data.detail || data.source || 'У источника пока нет записей.' :
      accessState === 'loading' ? 'Загружаем сводку…' : accessState === 'private' ? 'Личная сводка доступна в Telegram.' : 'Сводка пока недоступна.');
    rows.append(el('p','empty',message));
  } else if (data.source) {
    rows.append(el('p','detail',[data.source,data.message].filter(Boolean).join(' · ')));
  }
  body.append(meta, rows); box.replaceChildren(hero,body);
  box.setAttribute('aria-label',(data.title || names[style])+', карточка '+(selected+1)+' из '+cards.length);
  $('pin-text').textContent = pins.has(data.id) ? 'Обновить' : 'Закрепить';
  const nav = cards.map((c,i) => {
    const b = el('button'); b.type = 'button'; b.setAttribute('aria-label',c.title || names[i]); b.setAttribute('aria-current',String(i===selected)); b.append(document.createTextNode(c.title || names[i]));
    b.addEventListener('click',() => select(i)); return b;
  });
  $('deck-nav').replaceChildren(...nav); renderPins();
}
function select(index) { selected = (index + cards.length) % cards.length; renderCard(); }
function savePins() { try { localStorage.setItem(pinKey,JSON.stringify([...pins])); } catch { /* restricted WebViews still support in-memory pins */ } }
function renderPins() {
  const rows = cards.filter(c => pins.has(c.id)).map(c => {
    const wrap = el('div','pin-item'), show = el('button','',c.title), drop = el('button');
    show.type = drop.type = 'button';
    show.prepend(icon('pin')); drop.append(icon('close'));
    drop.setAttribute('aria-label','Открепить '+c.title);
    show.onclick = () => { select(cards.indexOf(c)); $('card').scrollIntoView({block:'nearest'}); };
    drop.onclick = () => { pins.delete(c.id); savePins(); renderCard(); };
    wrap.append(show,drop); return wrap;
  });
  $('pins').replaceChildren(...rows); $('saved').hidden = !rows.length;
}
function pin() {
  const c = cards[selected]; pins.add(c.id); savePins();
  $('feedback').textContent = c.title+' в закреплённых';
  select(selected+1); refresh(c.id);
}
function displayResource(value) {
  if (value == null) return '';
  if (typeof value !== 'object') return String(value);
  return Object.entries(value).map(([key,v]) => key+' '+displayResource(v)).join(' · ');
}
function facts(entry, parent) {
  const list = el('div','facts');
  for (const [label,value] of [['Файл',entry.file],['API',entry.api],['Токены',entry.tokens == null ? 'нет замера' : new Intl.NumberFormat('ru-RU').format(entry.tokens)],['Ресурсы',displayResource(entry.resources)]]) {
    if (!value) continue;
    const fact = el('span');fact.append(document.createTextNode(label+' '),el('strong','',value)); list.append(fact);
  }
  parent.append(list);
}
function journalView(agent, open) {
  const events = Array.isArray(agent.events) ? agent.events : [];
  const journal = el('details'), summary = el('summary','','Журнал'+(events.length ? ' · '+events.length : ''));
  journal.dataset.id = agent.id || 'lead';
  journal.open = open;
  journal.append(summary);
  const list = el('ol','events');
  for (const ev of events) {
    const row = el('li');
    row.append(el('span','time',formatTime(ev.at,timeFmt) || '—'),el('span','',ev.text));
    list.append(row);
  }
  journal.append(events.length ? list : el('p','detail','Событий пока нет.'));
  return journal;
}
function renderTeam() {
  const lead = latest?.lead, agents = Array.isArray(latest?.agents) ? latest.agents : [];
  const viewKey = JSON.stringify([lead,agents,accessState]);
  if (lastAgents === viewKey) return;
  lastAgents = viewKey;
  const heading = el('div','agent-top');
  heading.append(el('h2','',lead?.name || 'ChatGPT Lead'),statusChip(lead?.status));
  const parts = [el('p','lead-kicker','Главный оркестратор'),heading];
  if (lead?.task) parts.push(el('p','task',lead.task));
  if (lead?.detail && lead.detail !== lead.task) parts.push(el('p','detail',lead.detail));
  const leadOpen = $('lead').querySelector('details')?.open ?? false;
  const leadFocused = document.activeElement?.closest('#lead details');
  $('lead').replaceChildren(...parts);
  if (lead) {
    facts(lead,$('lead'));
    $('lead').append(journalView(lead,leadOpen));
    if (leadFocused) $('lead').querySelector('summary')?.focus({preventScroll:true});
  }
  const expanded = new Set([...$('agents').querySelectorAll('details[open]')].map(node => node.dataset.id));
  const oldIds = new Set([...$('agents').querySelectorAll('details')].map(node => node.dataset.id));
  const focusId = document.activeElement?.closest('#agents details')?.dataset.id;
  const rows = agents.map(agent => {
    const card = el('article','agent'), head = el('div','agent-top');
    head.append(el('h3','',agent.name || agent.id),statusChip(agent.status)); card.append(head);
    if (agent.task) card.append(el('p','task',agent.task));
    facts(agent,card);
    const open = expanded.has(agent.id) || (!oldIds.has(agent.id) && ['WORKING','ERROR'].includes(agent.status));
    card.append(journalView(agent,open)); return card;
  });
  if (!rows.length) rows.push(el('p','empty',latest ? 'Агенты ещё не зарегистрировали события.' : 'Журнал появится при подключении к серверу.'));
  $('agents').replaceChildren(...rows);
  if (focusId) [...$('agents').querySelectorAll('details')].find(node => node.dataset.id === focusId)?.querySelector('summary')?.focus({preventScroll:true});
  $('count').textContent = agents.length ? agents.filter(a => a.status==='WORKING').length+' в работе' : '';
}
function connection(state) {
  accessState = state;
  const labels = {loading:'Подключение',online:'На связи',offline:'Нет связи',private:'Личный доступ',public:'Публичные данные'};
  const badge = $('connection'); badge.dataset.state = state; badge.lastElementChild.textContent = labels[state];
  const notice = $('access');
  notice.hidden = !['offline','private','public'].includes(state);
  if (state==='private') {
    const a=el('a','','Открыть Telegram');a.href=botUrl;
    notice.replaceChildren(document.createTextNode('Откройте Mini App через кнопку меню бота. '),a);
  } else if (state==='offline') {
    notice.textContent = latest ? 'Связь прервалась. Показана последняя полученная сводка.' : 'Сервер недоступен. Подключение повторится автоматически.';
  } else if (state==='public') {
    const a=el('a','','Открыть Telegram');a.href=botUrl;
    notice.replaceChildren(document.createTextNode('Гранты и котировки доступны публично. Для почты и агентов требуется подключение к личному серверу. '),a);
  }
}
async function showPublic(force) {
  if (!window.OFFICE_CONFIG?.publicData) return false;
  if (force || Date.now() - publicCheckedAt > 60000) {
    publicCheckedAt = Date.now();
    try {
      const response = await fetch(window.OFFICE_CONFIG.publicData, {
        credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(6000),
      });
      if (!response.ok) throw Error('Public snapshot unavailable');
      const data = await response.json();
      if (Array.isArray(data.cards)) publicCards = data.cards.filter(card => ['radar','moex'].includes(card?.id));
    } catch { /* Reuse the last public snapshot during a transient outage. */ }
  }
  if (!publicCards?.length) return false;
  latest = undefined;
  cards = defaultCards.map(card => publicCards.find(entry => entry.id === card.id) ||
    (card.id === 'mail' ? {...card, status:'Личный доступ', message:'Почта доступна через личный сервер.'} : card));
  connection('public');
  return true;
}
let cloudState, submission, commandBusy=false, modeEdited=false;
$('owner-mode').onchange=()=>{modeEdited=true;};
const ownerApi = window.OFFICE_CONFIG?.ownerApi;
async function ownerRequest(path,body) {
  const r=await fetch(new URL(path,ownerApi),{method:body?'POST':'GET',headers:{authorization:'tma '+initData,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!r.ok)throw Error(String(r.status));
  return r.json();
}
const commandLabels={queued:'В очереди',claimed:'Передаётся',delivered:'Доставлено',review:'Требует проверки',cancelled:'Отменено'};
const serviceLabels={start_worker:'Запуск Worker',pause_worker:'Пауза очереди',resume_worker:'Возобновление очереди',refresh_moex:'Обновление MOEX',refresh_radar:'Запуск Радара'};
const modeNames={auto:'Автопилот',solo:'Соло',confirm:'С подтверждением'};
function resetOwner(){
  cloudState=null;
  $('owner-controls').hidden=true;
  $('owner-queue').replaceChildren();
  $('owner-report-text').textContent='';
  $('owner-result').textContent='';
  $('owner-stamp').textContent='';
}
function forgetHub(){
  hubSnapshot=cloudHubAt=undefined;
  pcSummary();
  renderHistory();
  renderHub();
  $('training-state').hidden=false;
  $('training-menu').hidden=true;
  for(const a of $('training-menu').querySelectorAll('[data-training]')){
    a.removeAttribute('href');
    a.onclick=null;
  }
  trainingLinks(window.OFFICE_CONFIG?.trainingBot);
}
async function readOwner() {
  const state=await ownerRequest('/owner').catch(error=>{
    if(['401','403'].includes(error.message)){resetOwner();forgetHub();}
    throw error;
  });
  cloudState=state;window.dispatchEvent(new Event('hub-private-refresh'));
  $('owner-controls').hidden=false;
  const snapshot=state.snapshot;
  if (snapshot?.hub) acceptHub(snapshot.hub, snapshot.syncedAt);
  const online=Boolean(snapshot?.syncedAt && Math.abs(Date.now()-Date.parse(snapshot.syncedAt))<=300000);
  const currentMode=state.mode || snapshot?.mode;
  if (!modeEdited && document.activeElement!==$('owner-mode') && Object.hasOwn(modeNames,currentMode)) $('owner-mode').value=currentMode;
  $('owner-stamp').textContent='Режим команды — '+(modeNames[state.mode || snapshot?.mode]||'неизвестен')+'. '+
    (online?'Синхронизация с ПК · '+formatTime(snapshot.syncedAt,stampFmt):'Пока ПК не отвечает, задания остаются в очереди.');
  $('owner-stop').hidden=!snapshot?.activeId || !online;
  const nodes=(state.items || []).slice().reverse().map(item=>{
    const row=el('div','row');
    row.append(el('span','',item.kind==='mode'?modeNames[item.text]:item.kind==='stop'?'Остановка задачи':item.kind==='service'?serviceLabels[item.text]:item.text),el('b','',commandLabels[item.state]));
    if(item.state==='queued'){const b=el('button','secondary','Отменить');b.onclick=()=>sendOwner('/owner/cancel',{id:item.id});row.append(b);}
    return row;
  });
  $('owner-history').querySelector('summary').textContent='История команд · '+nodes.length;
  $('owner-queue').replaceChildren(...nodes);
  return snapshot;
}
async function sendOwner(path,body) {
  if(commandBusy)return;
  commandBusy=true;
  const buttons=[...$('owner-controls').querySelectorAll('button:not(:disabled)')];
  for(const button of buttons)button.disabled=true;
  $('owner-result').textContent='Отправляю…';
  try {
    await ownerRequest(path,body);
    $('owner-result').textContent=path.endsWith('cancel')?'Отменено.':path.endsWith('mode')?'Режим сохранён в облаке.':'Команда сохранена.';
    if(body.kind==='task'){
      submission=null;
      if($('owner-task').value.trim()===body.text) $('owner-task').value='';
    }
    if(path.endsWith('mode'))modeEdited=false;
    await readOwner().catch(()=>{$('owner-result').textContent+=' Список обновится позже.';});
  } catch {$('owner-result').textContent='Проверь очередь и повтори при необходимости.';}
  finally {commandBusy=false;for(const button of buttons)button.disabled=false;}
}
$('owner-add').onclick=()=>{
  const text=$('owner-task').value.trim();if(!text){$('owner-task').focus();return;}
  if(submission?.text!==text)submission={id:crypto.randomUUID(),kind:'task',text};
  void sendOwner('/owner/add',submission);
};
$('owner-set').onclick=()=>sendOwner('/owner/mode',{id:crypto.randomUUID(),text:$('owner-mode').value});
$('owner-report').onclick=async()=>{
  const button=$('owner-report'),output=$('owner-report-text');
  button.disabled=true;output.textContent='Получаем сводку…';
  try {
    const {cards}=await ownerRequest('/owner/report');
    output.textContent=cards.map(card=>[card.title+' · '+(card.updatedAt||'дата неизвестна'),card.message,...(card.items||[]).map(row=>row.label+' — '+row.value)].filter(Boolean).join('\n')).join('\n\n');
  } catch {output.textContent='Облачный источник временно недоступен.';}
  finally {button.disabled=false;}
};
$('owner-stop').onclick=()=>sendOwner('/owner/add',{id:crypto.randomUUID(),kind:'stop',text:cloudState?.snapshot?.activeId});
async function refresh(source) {
  if (busy) { if (source) forceNext = source; return; }
  busy = true; $('sync').disabled = true;
  const ctl = new AbortController(), timeout = setTimeout(() => ctl.abort(),11000);
  try {
    if (!local && initData && ownerApi) {
      try {
        const snapshot=await readOwner();
        if(snapshot){
          latest=snapshot;
          cards=defaultCards.map(c=>snapshot.cards?.find(item=>item.id===c.id)||c);
          connection('online');
          const fresh=Boolean(snapshot.syncedAt && Math.abs(Date.now()-Date.parse(snapshot.syncedAt))<=300000);
          $('connection').lastElementChild.textContent=fresh?'На связи':'Облако';
          if(!fresh)$('connection').dataset.state='cloud';
          $('access').hidden=false;
          $('access').textContent=snapshot.syncedAt?'Синхронизация с ПК · '+formatTime(snapshot.syncedAt,stampFmt):'Ожидаем первую синхронизацию с ПК.';
          return;
        }
      } catch {resetOwner();latest=undefined;cards=defaultCards;}
    }
    if (!endpoint || (!local && !initData)) {
      if (!await showPublic(Boolean(source))) connection('private');
      return;
    }
    const url = new URL('/api/dashboard',endpoint);
    if (source) url.searchParams.set('refresh',source);
    const response = await fetch(url,{headers:initData ? {authorization:'tma '+initData} : {},signal:ctl.signal,cache:'no-store',credentials:'omit'});
    if ([401,403].includes(response.status)) {
      latest = undefined;cards=defaultCards;
      if(!cloudState)forgetHub();
      if (!await showPublic(Boolean(source))) connection('private');
    }
    else {
      if (!response.ok) throw Error('HTTP '+response.status);
      const next = await response.json();
      if (!Array.isArray(next.cards) || !Array.isArray(next.agents)) throw Error('Invalid dashboard');
      latest = next;
      cards = defaultCards.map((card,i) => next.cards.find(entry => entry.id===card.id) || next.cards[i] || card);
      connection('online');
    }
  } catch {
    if (local || !await showPublic(Boolean(source))) connection('offline');
  }
  finally {
    clearTimeout(timeout);busy=false; $('sync').disabled=false;
    if (!drag) renderCard();renderTeam();
    if (forceNext) {const next=forceNext;forceNext=undefined;void refresh(next);}
  }
}
$('pin').onclick = pin; $('skip').onclick = () => select(selected+1); $('sync').onclick = () => refresh(cards[selected].id);
const box = $('card');
box.addEventListener('pointerdown',e => {
  if (!e.isPrimary || e.button!==0 || e.target.closest('a')) return;
  drag = {id:e.pointerId,x:e.clientX,y:e.clientY}; box.setPointerCapture(e.pointerId);
});
box.addEventListener('pointermove',e => {
  if (!drag || drag.id!==e.pointerId) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if (Math.abs(dx)<8 || Math.abs(dx)<Math.abs(dy)) return;
  box.classList.add('dragging'); box.style.transform='translateX('+Math.max(-70,Math.min(70,dx*.32))+'px) rotate('+Math.max(-4,Math.min(4,dx*.016))+'deg)';
});
function endDrag(e) {
  if (!drag || drag.id!==e.pointerId) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  drag=null;box.classList.remove('dragging');box.style.transform='';
  if (e.type==='pointerup' && Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.3) {
    if (dx>0) pin(); else select(selected+1);
  } else renderCard();
}
for (const action of ['pointerup','pointercancel','lostpointercapture']) box.addEventListener(action,endDrag);
box.addEventListener('keydown',e => {
  if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
  e.preventDefault();if(e.key==='ArrowRight') pin();else select(selected+1);
});
const tabs = [$('home-tab'),$('data-tab'),$('team-tab'),$('tasks-tab'),$('pc-tab')];
const details = ['projects','ideas','system'];
let currentDetail, hubSnapshot, hubPending, activeService, cloudHubAt;
function showTab(active, detail) {
  currentDetail = detail;
  tabs.forEach((tab,i) => {
    tab.setAttribute('aria-selected',String(i===active));
    tab.tabIndex=i===active?0:-1;
    for (const id of tab.getAttribute('aria-controls').split(' ')) $(id).hidden=i!==active || id!==(detail ? detail+'-view' : tab.getAttribute('aria-controls').split(' ')[0]);
  });
  scrollTo(0,0);
  if (tabs[active].id==='tasks-tab') {
    renderHistory();
    void readHub();
  }
  if (detail) {
    $(detail+'-view').querySelector('h1').focus({preventScroll:true});
    renderHub();
    void readHub();
  }
}
tabs.forEach((tab,i) => {
  tab.onclick = () => showTab(i);
  tab.addEventListener('keydown',e => {if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+tabs.length+(e.key==='ArrowRight'?1:-1))%tabs.length;showTab(next);tabs[next].focus();}});
});
function trainingLinks(trainingBot) {
  if (!/^[a-zA-Z][a-zA-Z0-9_]{3,30}bot$/i.test(trainingBot ?? '') || trainingBot.toLowerCase() === 'claudenfications_bot') return;
  for (const link of $('training-menu').querySelectorAll('[data-training]')) {
    link.href = 'https://t.me/' + trainingBot + '?start=' + link.dataset.training;
    link.onclick = event => {
      const webApp = window.Telegram?.WebApp;
      if (!webApp?.openTelegramLink) return;
      event.preventDefault();
      webApp.openTelegramLink(link.href);
    };
  }
  $('training-state').hidden = true;
  $('training-menu').hidden = false;
}
trainingLinks(window.OFFICE_CONFIG?.trainingBot);

function openSection(name) {
  if (details.includes(name)) return showTab(0,name);
  if (name==='computer') name='pc';
  if (['moex','mail','radar'].includes(name)) {
    const index = cards.findIndex(card=>card.id===name);
    if(index>=0) select(index);
    name='data';
  }
  const index = tabs.indexOf($(name+'-tab'));
  if (index >= 0) showTab(index);
}
document.querySelectorAll('[data-go]').forEach(button => button.onclick = () => openSection(button.dataset.go));
const projectStates = {active:'Активный',ready:'Готов',unfinished:'Незавершён',abandoned:'Отложен',duplicate:'Дублируется'};
const fields = [['goal','Задумка'],['built','Реализовано'],['verified','Проверено'],['remaining','Осталось'],['path','Файлы'],['launch','Запуск'],['resources','Ресурсы'],['decision','Решение']];
function renderProjects() {
  const list = $('project-list');
  if (!hubSnapshot) return;
  const query=$('project-search').value.trim().toLocaleLowerCase('ru');
  const projects = hubSnapshot.projects.filter(project =>
    (!$('project-filter').value || project.status === $('project-filter').value) &&
    (!query || [project.name,project.goal,project.id].join(' ').toLocaleLowerCase('ru').includes(query)));
  list.replaceChildren(...projects.map(project => {
    const row = el('details','sheet hub-project');
    const summary=el('summary','');
    summary.append(el('span','',project.name),el('small','',projectStates[project.status] || ''));
    row.append(summary);
    const priority = project.priority?.toUpperCase();
    const values = el('dl');
    for (const [key,label] of fields) if (project[key]) values.append(el('dt','',label),el('dd','',project[key]));
    if(priority) row.append(el('p','hub-meta','Приоритет · '+priority));
    row.append(values);
    try {
      const url = new URL(project.url);
      if (url.protocol==='https:' && ['github.com','t.me','alex212311231.github.io'].includes(url.hostname)) {
        const link = el('a','secondary','Открыть');
        link.href=url.href;
        link.target='_blank';
        link.rel='noopener noreferrer';
        row.append(link);
      }
    } catch { /* Projects may only have a local path. */ }
    const button = el('button','secondary','Продолжить в ИИ-агенте');
    button.type='button';
    button.onclick=()=>{
      openSection('tasks');
      if ($('owner-controls').hidden) return;
      const draft = $('owner-task');
      if (!draft.value.trim()) draft.value='Продолжи проект «'+project.name+'». Следующий шаг: '+(project.remaining || project.decision || project.goal);
      draft.focus();
    };
    row.append(button);
    return row;
  }));
  if (!projects.length) list.append(el('p','hub-empty','В этой категории пока пусто.'));
}
$('project-filter').onchange=renderProjects;
$('project-search').oninput=renderProjects;
const projectTitles={
  'release-intake-bot':'Приём заявок','release-tabular-import':'Таблицы Excel и CSV',
  'release-template-document':'Документы по шаблону','release-uptime-monitor':'Мониторинг сайта',
  'release-web-notes':'Веб-заметки',
};
const taskStates={
  running:'В работе', queued:'В очереди', blocked:'Приостановлено', approval:'Ждёт решения',
  limit:'Лимит', done:'Готово', dead:'Ошибка', cancelled:'Отменено',
};
const taskStages={
  claimed:'Получено',route:'Выбор исполнителя',generate:'Генерация',verify:'Проверка',repair:'Исправление',
  package:'Упаковка',ready:'ZIP проверен',blocked:'Этап приостановлен',error:'Ошибка',
};
function callLabel(calls) {
  if(!Number.isInteger(calls?.used)) return 'Нет замера';
  if(calls.day && calls.day!==new Date().toISOString().slice(0,10)) return 'Ожидаем свежий замер';
  return Number.isInteger(calls.limit)
    ? 'Осталось '+Math.max(0,calls.limit-calls.used)+' из '+calls.limit
    : 'Вызовов за сутки · '+calls.used;
}
function renderHistory() {
  const root=$('worker-history');
  if(!root) return;
  const panels=[];
  for(const [key,title] of [['worker','Очередь Worker'],['validation','Пробные запуски на ПК']]) {
    const data=hubSnapshot?.[key];
    if(!Array.isArray(data?.recent)) continue;
    const panel=el('article','sheet hub-project');
    const at=cloudHubAt || hubSnapshot.resources?.at;
    panel.append(el('h2','',title));
    if(at) panel.append(el('p','hub-meta','Снимок · '+formatTime(at,stampFmt)));
    if(!data.recent.length) panel.append(el('p','hub-empty','Задач пока нет.'));
    for (const task of data.recent) {
      const row=el('div','row');
      const label=projectTitles[task.project] || (task.id?'Задача № '+task.id:'Учебный проект');
      row.append(el('span','',label),el('b','',taskStates[task.status]||'Нет данных'));
      const hint=task.status==='approval' ? (key==='worker'?'Проверь ZIP в разделе «Готовые проекты»':'Проверь ZIP на ПК в окне «Продолжить»')
        : task.status==='limit' ? 'Проверь лимиты в разделе «Система»' : taskStages[task.stage];
      row.append(el('small','',[hint,task.at && formatTime(task.at*1000,stampFmt)].filter(Boolean).join(' · ')));
      panel.append(row);
    }
    panels.push(panel);
  }
  root.replaceChildren(...panels);
  root.hidden=!panels.length;
}
function renderHub(message) {
  if (!hubSnapshot) {
    $('nav-projects').textContent='Все разработки';
    $('nav-ideas').textContent='Планы и заметки';
    const text=message || (initData && endpoint ? 'Загрузка…' : 'Открой AI Hub из личного чата с ботом.');
    for(const id of ['project-list','idea-list','system-info']) $(id).replaceChildren(el('p','hub-empty',text));
    $('hub-actions').hidden=true;
    return;
  }
  if (currentDetail==='projects') renderProjects();
  if (currentDetail==='ideas') {
    const scope = el('details','sheet hub-project');
    scope.append(el('summary','','Источники истории'),el('p','',hubSnapshot.sources?.read || ''));
    if (hubSnapshot.sources?.missing) scope.append(el('p','', 'Недоступно · '+hubSnapshot.sources.missing));
    $('idea-list').replaceChildren(...hubSnapshot.ideas.map(idea=>{
      const row = el('article','sheet hub-project');
      const button = el('button','hub-idea','Открыть проект');
      button.type='button';
      button.onclick=()=>{
        $('project-filter').value='';
        $('project-search').value='';
        openSection('projects');
        const index = hubSnapshot.projects.findIndex(project=>project.id===idea.project);
        const target = $('project-list').children[index];
        if (target) { target.open=true;target.querySelector('summary').focus(); }
      };
      row.append(el('h2','',idea.title),el('p','',idea.detail));
      if (hubSnapshot.projects.some(project=>project.id===idea.project)) row.append(button);
      return row;
    }),scope);
  }
  if (currentDetail==='system') {
    const { resources:r, worker:w, services:s }=hubSnapshot;
    const meters=el('dl','hub-meters');
    const values=[
      ['CPU', r?.cpu==null?'—':r.cpu+'%'],
      ['Оперативная память',r?`${r.ramUsedMiB} / ${r.ramTotalMiB} МиБ`:'—'],
      ['GPU',r?.graphics?`${r.graphics.load}% · ${r.graphics.usedMiB} / ${r.graphics.totalMiB} МиБ`:'—'],
      ['Свободно на диске',r?.diskFreeGiB==null?'—':r.diskFreeGiB+' ГиБ'],
      ['Worker',w?`${w.running?'На связи':'Нет сигнала'} · ${w.paused?'пауза':'очередь открыта'} · задач — ${w.active}`:'Нет данных'],
      ['Вызовы Worker',callLabel(w?.calls)],
      ...(hubSnapshot.validation ? [['Пробные вызовы',callLabel(hubSnapshot.validation.calls)]] : []),
      ['Обновление MOEX',formatTime(s?.moex,stampFmt) || '—'],
      ['Обновление Радара',formatTime(s?.radar,stampFmt) || '—'],
    ];
    let n=0;
    for(const [label,value] of values) {
      const meter=el('div','sheet hub-meter');
      meter.append(el('dt','',label),el('dd','',value));
      const load=[r?.cpu,r?.ramTotalMiB ? r.ramUsedMiB/r.ramTotalMiB*100 : null,r?.graphics?.load][n++];
      if(Number.isFinite(load)){
        const line=el('progress');line.max=100;line.value=load;line.setAttribute('aria-label',label);
        meter.lastElementChild.append(line);
      }
      if(label==='Свободно на диске' && r?.diskFreeGiB!=null && r.diskFreeGiB<5) meter.classList.add('low-space');
      meters.append(meter);
    }
    const snapshotLabel = formatTime(r?.at,stampFmt);
    const stale = cloudHubAt && !(Math.abs(Date.now()-Date.parse(cloudHubAt))<=300000);
    $('system-info').replaceChildren(meters,el('p','hub-meta','Локальные счётчики за сутки. Обновление в 05:00 ЕКБ. Остаток подписки ChatGPT здесь недоступен.'),
      el('p','hub-meta',stale?'ПК давно не синхронизировался · '+snapshotLabel:snapshotLabel));
    $('hub-actions').hidden=Boolean(stale);
  }
}
async function hubRequest(action) {
  const response=await fetch(new URL('/api/hub',endpoint),{
    method:action?'POST':'GET',headers:{authorization:'tma '+initData,...(action?{'content-type':'application/json'}:{})},
    body:action?JSON.stringify({action}):undefined,credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000),
  });
  if (!response.ok) throw Error(String(response.status));
  return response.json();
}
function acceptHub(snapshot, syncedAt) {
  if(!Array.isArray(snapshot.projects) || !Array.isArray(snapshot.ideas)) return false;
  const first = !hubSnapshot;
  hubSnapshot=snapshot;
  $('nav-projects').textContent='Всего · '+snapshot.projects.length;
  $('nav-ideas').textContent='В планах · '+snapshot.ideas.length;
  cloudHubAt=syncedAt;
  pcSummary();
  trainingLinks(snapshot.trainingBot);
  if (!$('tasks-view').hidden) renderHistory();
  if (first || currentDetail==='system') renderHub();
  return true;
}
function readHub() {
  if (!initData || !endpoint || hubPending) return hubPending;
  hubPending=(async()=>{
    if (!local && ownerApi) {
      try { if ((await readOwner())?.hub && hubSnapshot) return; } catch { /* Try the home server. */ }
    }
    if (!acceptHub(await hubRequest())) throw Error('catalog');
  })().catch(error=>{
    if(['401','403'].includes(error.message)) {
      forgetHub();
    }
    if (!hubSnapshot) renderHub(error.message==='401'?'Открой AI Hub заново из личного чата с ботом.':'Личный сервер не ответил. Нажми «Главная» и попробуй снова.');
  }).finally(()=>{ hubPending=undefined; });
  return hubPending;
}
$('hub-sync').onclick=()=>void readHub();
document.querySelectorAll('[data-service]').forEach(button=>button.onclick=async()=>{
  if (activeService || !hubSnapshot) return;
  const action=button.dataset.service;
  if(action==='pause_worker' && !confirm('Приостановить запуск новых учебных задач?')) return;
  activeService=action;
  const result=$('hub-action-result');
  button.disabled=true;
  result.textContent='Отправляю…';
  try {
    if (cloudHubAt) {
      await ownerRequest('/owner/add',{id:crypto.randomUUID(),kind:'service',text:action});
      result.textContent='Команда в очереди ПК. Статус можно посмотреть в «Задачах».';
    } else {
      await hubRequest(action);
      result.textContent='Команда принята.';
    }
    await readHub();
  } catch(error) {
    result.textContent=error.message==='429'?'Подожди несколько секунд перед повтором.':['401','403'].includes(error.message)?'Открой AI Hub заново из Telegram.':'Сервис не принял команду.';
  } finally { activeService=undefined;button.disabled=false; }
});
function pcSummary(){
  const m=$('pc-meters'), w=hubSnapshot?.worker, r=hubSnapshot?.resources;
  $('pc-actions').hidden=!w;
  $('pc-queue').textContent=w?.paused?'Продолжить очередь':'Пауза очереди';
  if(!r){m.textContent=initData?'Жду данные ПК…':'Открой пульт из личного чата с ботом.';return;}
  const at=cloudHubAt?'Снимок · '+new Date(cloudHubAt).toLocaleTimeString('ru-RU'):'Прямой ответ ПК';
  m.textContent=at+' · CPU '+(r.cpu??'—')+'% · ОЗУ '+(r.ramUsedMiB/1024).toFixed(1)+' ГБ'+
    (w?' · '+(w.paused?'Очередь на паузе':w.running?'Worker работает':'Worker не отвечает'):'');
}
$('pc-check').onclick=async()=>{
  if(!initData)return pcSummary();
  $('pc-check').disabled=true;
  try { acceptHub(await hubRequest()); }
  catch { await readHub(); }
  finally { $('pc-check').disabled=false;pcSummary(); }
};
$('pc-queue').onclick=async()=>{
  if(activeService || !initData || !hubSnapshot?.worker)return;
  const paused=hubSnapshot.worker.paused;
  if(!confirm(paused?'Продолжить запуск учебных задач?':'Приостановить запуск новых учебных задач?'))return;
  activeService=paused?'resume_worker':'pause_worker';
  const notice=$('pc-feedback');
  $('pc-queue').disabled=true;
  try{
    notice.textContent='Связываюсь с ПК…';
    // Probe with a read before deciding on transport. Never resend a timed-out write.
    let live;
    try{live=await hubRequest()}catch(e){if(!cloudHubAt||['401','403'].includes(e.message))throw e}
    if(live){
      acceptHub(live);
      if(!live.worker || live.worker.paused!==paused){notice.textContent='Состояние уже изменилось.';return;}
      await hubRequest(activeService);
      acceptHub(await hubRequest());
      notice.textContent=hubSnapshot?.worker?.paused===!paused?'ПК подтвердил изменение.':'Проверь состояние очереди.';
    }else{
      await ownerRequest('/owner/add',{id:crypto.randomUUID(),kind:'service',text:activeService});
      notice.textContent='Через облако · доставка обычно до двух минут. Не повторяй команду.';
    }
  }catch{notice.textContent='Нет подтверждения. Обнови состояние перед повтором.';}
  finally{activeService=undefined;$('pc-queue').disabled=false;}
};
const requestedView = new URLSearchParams(location.search).get('view') || (/^#computer(?:&|$)/.test(location.hash) ? 'computer' : '');
if (requestedView) openSection(requestedView);
function enableTelegram() {
  const tg = window.Telegram?.WebApp;
  if (!tg) return;
  tg.ready();tg.expand();
  if (tg.isVersionAtLeast?.('6.9')) {
    tg.setHeaderColor?.('#090b10');
    tg.setBackgroundColor?.('#090b10');
  }
  if (tg.isVersionAtLeast?.('7.7')) tg.disableVerticalSwipes?.();
  if (tg.initData && !initData) { initData=tg.initData;void refresh();void readHub(); }
}
if (window.Telegram?.WebApp) enableTelegram();
else if (launchData || /tgWebApp(?:Platform|Version)=/.test(location.hash)) {
  const sdk = document.createElement('script');sdk.src='https://telegram.org/js/telegram-web-app.js';sdk.onload=enableTelegram;document.head.append(sdk);
}
connection('loading');renderCard();renderTeam();void refresh();
if (!ownerApi || local) void readHub();
setInterval(() => {if(!document.hidden && (initData || local)) void refresh();},ownerApi && !local ? 30000 : 4000);
setInterval(() => {
  if (!document.hidden && (currentDetail==='system' || !$('tasks-view').hidden) &&
      (local || !ownerApi || !cloudState?.snapshot?.hub)) void readHub();
},15000);
document.addEventListener('visibilitychange',() => {if(!document.hidden) void refresh();});

'use strict';
(() => {
  const get = id => document.getElementById('pc-'+id);
  const controls = ['connect','retry','stop','full','browser'];
  let grant, timer, busy = false, tried = false, checking = false;
  const render = (state, note) => {
    get('state').textContent = state;
    if (note) get('note').textContent = note;
    get('connect').hidden=Boolean(grant)||tried;
    get('retry').hidden=!tried;
    get('stop').hidden=!grant;
    get('full').hidden=get('screen').hidden;
    for (const id of controls) get(id).disabled = busy ||
      (id === 'connect' && Boolean(grant)) || (id === 'retry' && !tried) ||
      (id === 'stop' && !grant) || (id === 'full' && get('screen').hidden);
  };
  const request = async (path, method, auth) => {
    const url = new URL(path,window.OFFICE_CONFIG.desktop);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.ts.net') || url.port !== '8443') {
      throw Error('private');
    }
    const r = await fetch(url,{method,headers:{authorization:auth},redirect:'error',
      credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(6000)});
    if (!r.ok) throw Error(String(r.status));
    return r.json();
  };
  const release = async () => {
    clearInterval(timer);
    get('screen').replaceChildren();
    get('screen').hidden = true;
    if (!grant) return;
    const active = grant;
    grant = undefined;
    await request('/session','POST','Bearer '+active.control);
  };
  async function poll() {
    const active = grant;
    if (!active || busy || checking || document.hidden) return;
    if (Date.now() >= active.expires) {
      await release().catch(() => {});
      return render('Сессия истекла','Подключись снова из Mini App.');
    }
    const began = performance.now();
    checking = true;
    try {
      const state = await request('/session','GET','Bearer '+active.control);
      if (grant !== active) return;
      get('latency').textContent = Math.round(performance.now()-began)+' мс до шлюза';
      render(state.state === 'streaming' ? 'Поток активен' : 'Допуск выдан',
        state.state === 'streaming' ? (state.transport==='websocket'?'WebSocket · ':'HTTP · ')+'Приватная сеть Tailscale.' : get('note').querySelector('a') ? null :
          'Войди в Guacamole в окне ниже. Если оно не работает, открой сессию в браузере.');
    } catch (error) {
      if (grant !== active) return;
      get('latency').textContent = '';
      if (error.message === '401') {
        await release().catch(() => {});
        render('Сессия закрыта','Выполни подключение заново.');
      } else render('Шлюз не отвечает','Проверь Tailscale. Для завершения используй «Отключить».');
    } finally {checking = false;}
  }
  async function connect(browser) {
    if (busy) return;
    busy = true;
    tried = true;
    render('Проверяем доступ');
    get('latency').textContent = '';
    try {
      if (grant) await release();
      const init = window.Telegram?.WebApp?.initData ||
        new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');
      if (!init) throw Error('telegram');
      const began = performance.now();
      const result = await request('/authorize','POST','tma '+init);
      const launch = new URL(result.launch);
      if (launch.origin !== new URL(window.OFFICE_CONFIG.desktop).origin ||
          launch.pathname !== '/launch' || launch.search || !/^#[a-f0-9]{64}$/.test(launch.hash) ||
          !/^[a-f0-9]{64}$/.test(result.control) || !Number.isFinite(result.expires)) throw Error('gateway');
      grant = result;
      get('latency').textContent = Math.round(performance.now()-began)+' мс до шлюза';
      get('state').textContent = 'Допуск выдан';
      if (browser) {
        const link = document.createElement('a');
        link.textContent = 'Перейти к удалённому рабочему столу';
        link.href = launch.href;link.target = '_blank';link.rel = 'noopener noreferrer';
        link.onclick = event => {
          if (!window.Telegram?.WebApp?.openLink) return;
          event.preventDefault();
          window.Telegram.WebApp.openLink(launch.href);
        };
        get('note').replaceChildren(link);
      } else {
        const frame = document.createElement('iframe');
        frame.title = 'Удалённый рабочий стол Guacamole';
        frame.src = launch.href;
        frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms');
        frame.allowFullscreen = true;
        frame.referrerPolicy = 'no-referrer';
        get('screen').replaceChildren(frame);
        get('screen').hidden = false;
        get('note').textContent = 'Войди в Guacamole. При проблемах со встроенным окном открой сессию в браузере.';
      }
      timer = setInterval(poll, browser ? 8000 : 5000);
    } catch (error) {
      render('Подключение недоступно', ['telegram','401'].includes(error.message) ?
        'Открой Mini App заново из личного чата с ботом и повтори вход.' :
        'Проверь подключение телефона к Tailscale. Приватный шлюз может быть выключен.');
    } finally {busy = false;render(get('state').textContent);}
  }
  window.addEventListener('pagehide',()=>{
    const active=grant;
    if(!active)return;
    clearInterval(timer);grant=undefined;get('screen').replaceChildren();get('screen').hidden=true;
    const url=new URL('/session',window.OFFICE_CONFIG.desktop);
    if(url.protocol==='https:' && url.hostname.endsWith('.ts.net') && url.port==='8443')
      fetch(url,{method:'POST',headers:{authorization:'Bearer '+active.control},credentials:'omit',keepalive:true,redirect:'error'}).catch(()=>{});
    render('Отключено','При возврате подключись заново.');
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll();});
  get('google')?.addEventListener('click', event => {
    const app = window.Telegram?.WebApp;
    if (!app?.openLink || !app.initData) return;
    try {
      app.openLink('https://remotedesktop.google.com/access');
      event.preventDefault();
    } catch { /* Older clients use the ordinary external link. */ }
  });
  get('connect').onclick = () => connect(false);
  get('retry').onclick = () => connect(false);
  get('browser').onclick = () => connect(true);
  get('stop').onclick = async () => {
    if (busy) return;
    busy = true;
    render('Завершаем сессию');
    get('latency').textContent = '';
    try {await release();render('Отключено','Доступ отозван на шлюзе.');}
    catch {render('Окно закрыто','Шлюз не подтвердил отключение. Сессия закроется по серверному таймеру.');}
    finally {busy = false;render(get('state').textContent);}
  };
  get('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (get('screen').requestFullscreen) await get('screen').requestFullscreen();
      else window.Telegram?.WebApp?.requestFullscreen?.();
    } catch {
      get('note').textContent = 'Полноэкранный режим недоступен. Открой сессию в браузере или поверни телефон.';
    }
  };
})();
