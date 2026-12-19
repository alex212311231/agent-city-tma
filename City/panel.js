'use strict';
const $=id=>document.getElementById(id);
const names={lead:'Координатор',coder:'Разработчик',tester:'Инженер QA',scout:'Исследователь',reporter:'Редактор'};
const states={idle:'Отдых',planning:'Планирование',coding:'Разработка',testing:'Тестирование',reviewing:'Проверка',reporting:'Отчёт',blocked:'Заблокировано',error:'Ошибка',stale:'Данные устарели',offline:'Нет связи',working:'В работе',completed:'Готово',claimed:'Получено',route:'Назначение',generate:'Сборка',verify:'Проверка',repair:'Исправление',package:'Упаковка',ready:'Готово',approval:'Ожидает решения'};
const buildRoles={city:'Архитектура',status:'Интеграция',people:'Персонажи'};
const entities=profiles.filter(x=>!x.job);
const fmt=t=>t?new Date(t).toLocaleString('ru-RU',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
let hub=null,viewId='',lastFrame=0,lastPaint='',feed;
function el(tag,text,c=''){const e=document.createElement(tag);e.className=c;e.textContent=text;return e}
function add(...nodes){$('content').append(...nodes)}
function line(k,v){const n=el('div','','stat');n.append(el('span',k),el('b',v??'—'));add(n)}
function section(k){add(el('h3',k))}
function btn(title,action,c='choice'){const e=el('button',title,c);e.onclick=action;return e}
function portrait(id){const i=document.createElement('img');i.src='./public/portraits/'+id+'.png';i.alt='';return i}
function closeDrawer(){$('drawer').hidden=true;viewId=''}
function clearModes(){city?.mode('orbit');city?.walk(false);selectDistrict(null);setFolded(true);closeDrawer()}
function goto(id,agent){clearModes();selectDistrict(id,agent)}
function mode(m){clearModes();city?.mode(m)}
const parts=[
 ['lead','Архитектор','Продумывает устройство сайта','Разделяю 3D-сцену, панель ролей и поток данных AI Hub.','read_files','folders','hq','Схема приложения'],
 ['coder','Разработчик','Пишет код','Связываю выбор персонажа с камерой и рабочим местом.','write_code','coding','dev','panel.js'],
 ['scout','Дизайнер','Оформляет интерфейс','Подбираю цвета, размеры портретов и отступы для мобильного экрана.','write_code','coding','dev','show.css'],
 ['tester','Тестировщик','Проверяет сайт в браузере','Открываю все пять ролей в Chrome на компьютере и в мобильной вёрстке.','run_tests','testing','dev','Chrome · 390 × 844'],
 ['reporter','Ревьюер','Проверяет общий результат','Сверяю результат с задачей и проверяю возврат к данным AI Hub.','deploy_report','reporting','hq','Итоговая проверка']
];
let step=-1,playing=false,roleTimer;
const bar=el('section','','glass');bar.id='roleBar';bar.hidden=true;$('hud').append(bar);
const face=portrait('lead'),info=el('div'),heading=el('strong'),caption=el('p'),controls=el('div','','roleControls');
const pauseRole=btn('Пауза',()=>{if(!playing&&step===4)playRole(0,true);else{playing=!playing;scheduleRole()}}),exitRole=btn('Выйти',()=>{stopRoles();clearModes()});
pauseRole.id='rolePause';exitRole.id='roleExit';
const jumps=parts.map((part,i)=>{
 const jump=btn(String(i+1),()=>playRole(i,false),'jumpRole');jump.setAttribute('aria-label',part[1]);return jump
});
info.append(heading,caption);controls.append(...jumps,pauseRole,exitRole);bar.append(face,info,controls);
function roleList(){
 $('head').textContent='Codex · пять ролей';
 add(el('p','Один Codex показывает, как создавал эту панель. Выбери персонажа или посмотри весь путь.','sub'));
 const start=btn('▶   Показать пять этапов  ·  35 с',()=>playRole(0,true),'accent');start.id='startRoles';add(start);
 parts.forEach(([id,title,action],i)=>{
  const row=btn('',()=>playRole(i,false),'person roleItem'),copy=el('div');
  copy.append(el('strong',title),el('small',action));row.append(portrait(id),copy,el('i','›'));add(row)
 });
 add(btn('AI Hub  ·  Статусы и очередь   →',()=>showPanel('crew')))
}
function scheduleRole(){
 clearTimeout(roleTimer);pauseRole.textContent=playing?'Пауза':step===4?'Сначала':'Дальше';
 if(playing)roleTimer=setTimeout(()=>{if(step===4){playing=false;scheduleRole()}else playRole(step+1,true)},7000)
}
function playRole(i,auto){

 clearModes();
 if(!forcedDemo){forcedDemo=true;elements.demo.setAttribute('aria-pressed','true')}
 clearTimeout(demoInterval);
 step=i;playing=auto;
 const [id,title,,text,activity,action,project,subject]=parts[i];
 const scene={title,subject,detail:text,action,activity,project};
 apply({demoScene:scene,demoActivity:activity,agents:{[id]:scene}},true);
 updateConnectionLabel();document.body.classList.add('roles','demo');
 selectDistrict(project,id);
 elements.panelMode.textContent='Codex · '+title;
 face.src='./public/portraits/'+id+'.png';heading.textContent='Демо  ·  '+(i+1)+'/5   '+title;caption.textContent=text;
 jumps.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
 bar.hidden=false;bar.dataset.step=i;scheduleRole()
}
function stopRoles(){
 if(step<0)return;
 clearTimeout(roleTimer);step=-1;playing=false;bar.hidden=true;document.body.classList.remove('roles','demo');
 if(forcedDemo)toggleDemo()
}
document.addEventListener('click',e=>{
 if(step>=0 && e.target.closest('#tools,.camera-switch,#connection,#overview,#city,.district-controls')){stopRoles();clearModes()}
},true);
document.addEventListener('keydown',e=>{if(step>=0&&e.key==='Escape')stopRoles()},true);
if(new URLSearchParams(location.search).get('codex')==='1'){
 window.addEventListener('scene-ready',()=>playRole(0,true),{once:true})
}

function listAgents(){
 $('head').textContent='Команда AI Hub';
 const fresh=hub?.agents?.filter(a=>a.fresh).length||0;
 add(el('p',hub?.online?'Свежих статусов '+fresh+' из 5. Данные AI Hub.':previewOnly()?'Для живых статусов открой AI Hub через меню бота в Telegram.':'Источник статусов недоступен.','sub'));
 for(const p of entities){
  const a=hub?.agents?.find(a=>a.role===p.id);
  const b=btn('',()=>showPanel(p.id),'person');const text=el('div','');
  text.append(el('strong',p.title+' · '+names[p.id]),el('small',states[a?.phase]||'Нет данных'));
  b.append(portrait(p.id),text,el('i','›'));add(b)
 }
 const q=hub?.queue;section('Рабочая очередь');
 if(q){line('Обработчик',q.workerOnline==null?'Неизвестно':q.workerOnline?'На связи':'Недоступен');if(q.paused!=null)line('Запуск задач',q.paused?'На паузе':'Разрешён');
 for(const [k,v] of Object.entries({active:'В работе и очереди',queued:'В очереди',running:'Выполняются',done:'Завершены',blocked:'Блокировки',approval:'Ждут решения'}))if(q[k]!=null)line(v,q[k]);
 add(btn('История очереди  →',()=>showPanel('queue')))}else add(el('p','Нет сведений об очереди.','sub'));
 add(btn('Открыть задачи AI Hub  ↗',()=>{
   if(parent!==window && location.origin==='https://alex212311231.github.io')parent.postMessage('city-tasks',location.origin);
   else window.open('https://t.me/ClaudeNFications_bot','_blank','noopener,noreferrer')
 }));
 if(hub?.build?.length){section('Codex · журнал сборки города');for(const item of hub.build.slice(-6).reverse())line(buildRoles[item.role],states[item.phase]+' · '+fmt(item.at))}
 add(btn(forcedDemo?'Выйти из демо':'Открыть демо работы агента',()=>{toggleDemo();if(forcedDemo){demoControl.value='write_code';showDemo();city?.update(rows,relayStatus,true,displaySnapshot);goto('dev','coder')}else closeDrawer()},'accent'))
}
function agentDetails(id){
 const p=entities.find(x=>x.id===id),a=hub?.agents?.find(x=>x.role===id);
 $('head').textContent=p.title;
 const profile=el('div','','profile');profile.append(portrait(id),el('strong',names[id]));add(profile);
 line('Статус',states[a?.phase]||'Нет данных');line('Обновлено',fmt(a?.updatedAt));
 const task=a?.task;
 line('Задача',task?(districts[task.project]?.name||'AI Hub')+' · '+states[a.phase]:a?.fresh?'Нет активной задачи':'Неизвестна');
 if(task?.files!=null)line('Изменённых файлов',task.files);
 if(task?.tests!=null)line('Тестов',task.tests);
 if(task?.testResult)line('Проверка',{running:'Идёт',success:'Успех',failure:'Ошибка'}[task.testResult]);
 if(a?.fresh){add(btn('Следовать за агентом',()=>goto(rows.get(id).district,id),'accent'))}
 else add(el('p','Нет свежего сигнала. Рабочее место остаётся пустым.','sub'))
 add(btn('Дом агента',()=>goto('home-'+id)),btn('Рабочее место',()=>goto(id==='lead'?'hq':'dev')));
 section('Последние события');if(!a?.history?.length)add(el('p','Событий пока нет.','sub'));
 for(const h of a?.history||[])line(states[h.phase]||h.phase,fmt(h.at));
 add(el('p','Сервис не передаёт длительность, стоимость, токены и пути файлов.','sub'),btn('← Все агенты',()=>showPanel('crew')))
}
function paint(){
 const scroll=$('content').scrollTop;$('content').replaceChildren();
 if(viewId==='roles')roleList();else if(viewId==='crew')listAgents();else if(viewId==='queue'){
 $('head').textContent='События очереди';for(const q of [hub?.queue,hub?.queue?.validation])if(q){section(q===hub.queue?'Основная':'Проверочная');for(const h of q.history||[])line(states[h.phase]||h.phase,fmt(h.at))}
 add(btn('← Команда',()=>showPanel('crew')))
 }else if(viewId==='sites'){
 $('head').textContent='Районы';
 for(const [id,title] of Object.entries({hq:'01   Штаб · Эмпайр-стейт',dev:'02   Dev Lab · Разработка и QA',moex:'03   MOEX · Терминал',grants:'04   Радар · Аналитика',lounge:'05   Дома агентов'}))add(btn(title,()=>goto(id)));
 for(const [id,title] of Object.entries({roof:'Крыши',river:'Набережная',rail:'Городской экспресс',cafe:'Кофейня',square:'Площадь'}))add(btn(title,()=>mode(id)));
 }else if(names[viewId])agentDetails(viewId);
 $('content').scrollTop=scroll
}
function showPanel(id){viewId=id;$('drawer').hidden=false;$('content').scrollTop=0;paint()}
$('close').onclick=closeDrawer;
for(const id of ['sites'])$(id).onclick=()=>viewId===id?closeDrawer():showPanel(id);
$('crew').onclick=()=>viewId==='roles'?closeDrawer():showPanel('roles');
$('cinema').onclick=()=>mode('film');$('fly').onclick=()=>mode('free');
$('orbit-mode').onclick=clearModes;
$('walk-mode').onclick=()=>{clearModes();city?.walk(true)};
$('overview').onclick=clearModes;
$('hide').onclick=()=>document.body.classList.toggle('clean');
document.addEventListener('keydown',e=>{if(settings.open||e.repeat)return;
 if(e.code==='KeyH')$('hide').click();
 if(e.key==='Escape'){document.body.classList.remove('clean');if(viewId)closeDrawer();else clearModes()}});
$('city').addEventListener('dblclick',()=>document.body.classList.remove('clean'));
$('city').addEventListener('pointerdown',()=>{if(document.body.classList.contains('clean'))document.body.classList.remove('clean')});
window.addEventListener('city-person',e=>showPanel(e.detail));
window.addEventListener('district-change',()=>{if(!selected||!districts[selected])return; if(step>=0){elements.panelText.textContent=parts[step][1];return}
 const here=entities.filter(x=>city?.here(x.id)===selected).map(x=>x.title);
 elements.panelText.textContent=districts[selected].description+(here.length?' · Внутри: '+here.join(', '):'');
});
function unpack(a){
 const activity={planning:'read_files',coding:'write_code',testing:'run_tests',reviewing:'read_files',reporting:'deploy_report',blocked:'error',error:'error'}[a.phase]||'idle';
 return {...a,activity,action:legacyActions[a.phase]||(activity==='error'?'folders':'idle'),project:a.task?.project||a.project,detail:states[a.phase],test_count:a.task?.tests,test_result:a.task?.testResult};
}
const pending=[];let scheduled=false;
function receive(data){
 pending.push(data);if(pending.length>12)pending.shift();if(scheduled)return;scheduled=true;
 queueMicrotask(()=>{scheduled=false;const latest=pending.pop();pending.length=0;hub=latest;lastFrame=Date.now();
 const agents=Object.fromEntries(hub.agents.map(a=>[a.role,unpack(a)])),jobs=Object.fromEntries((hub.jobs||[]).map(a=>[a.project,unpack(a)]));
 const stamp=JSON.stringify([hub.online,agents,jobs,hub.queue,hub.build]);
 if(stamp!==lastPaint){lastPaint=stamp;acceptLive({agents,jobs,online:hub.online});if(viewId&&viewId!=='roles')paint()}
 elements.status.textContent=forcedDemo?'ДЕМО':hub.online?'AI Hub':previewOnly()?'Просмотр':'Нет связи';
 elements.status.title=previewOnly()?'Вход через Telegram для живых статусов':'Связь с сервером · '+fmt(hub.observedAt);
 })
}
function lost(){receive({online:false,agents:entities.map(p=>({role:p.id,phase:'offline',fresh:false,history:hub?.agents?.find(a=>a.role===p.id)?.history||[]}))})}
if(['127.0.0.1','localhost'].includes(location.hostname)&&location.port==='8792'){
 feed=new EventSource('/events');feed.onmessage=e=>receive(JSON.parse(e.data));feed.onerror=lost;
 setInterval(()=>{if(lastFrame&&Date.now()-lastFrame>14000)lost()},5000)
}else if(location.hostname==='alex212311231.github.io'){
 import('./tma.mjs').then(({subscribeTMA})=>subscribeTMA(receive)).catch(lost)
}else lost();
setFolded(true);
$('connection').onclick=()=>showPanel('crew');
$('weather').onchange=()=>{townOptions.snow=$('weather').value==='snow';city?.setOptions(townOptions)};
for(const id of ['shadows','effects','perf'])$(id).onchange=()=>city?.setOptions(townOptions);
$('reset-settings').addEventListener('click',()=>{$('weather').value='clear';$('effects').checked=true;$('shadows').value='1024';$('perf').checked=false;city?.setOptions(townOptions)});
$('demoExit')?.remove();
const leave=btn('Выйти из демо',()=>{if(forcedDemo)toggleDemo();clearModes()},'leave');$('hud').append(leave);
new MutationObserver(()=>document.body.classList.toggle('demo',forcedDemo)).observe(elements.status,{attributes:true});


window.addEventListener('restart-orbit',clearModes);
