// AI Hub and the PC share this renderer. All user data is memory-only.
(() => {
 'use strict'
 const el=document.getElementById('reels')
 if(!el)return
 const desktop=document.body.dataset.studio==='local'&&location.hostname==='127.0.0.1'
 const endpoint=desktop?location.origin:window.OFFICE_CONFIG?.tunnel
 let localRoute=false,relay=null
 const token=()=>!desktop&&(window.Telegram?.WebApp?.initData||new URLSearchParams(location.hash.slice(1)).get('tgWebAppData'))
 const safe=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]))
 const cap=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
 const pad=n=>String(n).padStart(2,'0')
 const msTime=n=>new Date(Number(n)+10800000).toISOString()
 const watch=n=>msTime(n).slice(11,19)
 const dateStr=t=>{const s=msTime(t);return s.slice(8,10)+'.'+s.slice(5,7)+' · '+s.slice(11,16)}
 const tickTime=id=>id.slice(11).replace('-',':')
 const when=id=>id.slice(8,10)+'.'+id.slice(5,7)+' · '+tickTime(id)
 const length=n=>n?Math.floor(n/60)+':'+pad(Math.round(n%60)):'MP4'
 const format=n=>Number.isFinite(n)?n.toLocaleString('ru-RU'):'—'
 const icons={
 star:'<path fill="currentColor" stroke="none" d="M10 3Q10 13 0 14Q10 14 10 24Q11 14 21 14Q11 13 10 3M19 0Q19 5 14 5Q19 5 19 10Q19 5 24 5Q19 5 19 0"/>',
 arrow:'<path d="M4 12h16M14 5l7 7-7 7"/>',up:'<path d="M6 18 18 6M6 6h12v12"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 screen:'<path d="M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5"/>',
 mini:'<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>',
 play:'<path d="M7 5L19 12 7 19Z" fill="currentColor" stroke-linejoin="round"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
 refresh:'<path d="M21 5v6h-6m5.9 0A9 9 0 1 0 19 18"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 write:'<path d="m13 7 4 4M4 20l5-1L21 7l-4-4L5 15z"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V3H4l-1 1v11h2"/>',
 wave:'<path d="M2 12h4l3-9 5 18 3-9h5"/>',
 time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'
 }
 const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>'
 const names={plan:'Сегодня',shelf:'Ролики',stats:'Метрики',guide:'Разбор'}
 const iconBtn=(cmd,label,key)=>`<button type="button" class="rs-icon" data-r="${cmd}" title="${label}" aria-label="${label}">${icon(key)}</button>`
 const $r=s=>el.querySelector(s)
 const dlg=document.createElement('dialog')
 dlg.className='rs-movie';dlg.setAttribute('aria-label','Просмотр ролика')
 el.classList.add('rs');
el.innerHTML=`
  <header class="rs-top">
    <div class="rs-brand">${icon('star')}<strong>Астра</strong><span>Студия</span></div>
    <div class="rs-tabs" role="group" aria-label="Разделы студии">${Object.entries(names).map(([id,name])=>'<button data-tab="'+id+'" aria-pressed="'+(id==='plan')+'">'+name+'</button>').join('')}</div>
    <div class="rs-tools"><span id="rs-feed"></span>${iconBtn('refresh','Обновить студию','refresh')}${iconBtn('screen','На весь экран','screen')}</div>
  </header>
  <div class="rs-alert" hidden role="status"></div>
  <div id="rs-plan">
    <div class="rs-feature">
      <section class="rs-signal">
        <div class="rs-orbit"><canvas aria-hidden="true" id="rs-silk"></canvas></div>
        <div class="rs-label" id="rs-flag">Студия</div>
        <div class="rs-title"><h2 id="rs-state">Подключаюсь</h2><p id="rs-detail">Проверяю связь с ПК</p></div>
        <div id="rs-track"></div>
      </section>
      <div id="rs-last"></div>
    </div>
    <div id="rs-line"></div>
  </div>
  <div id="rs-content" hidden></div>
  <footer class="rs-base"><span id="rs-age">${icon('lock')} Доступ владельца</span><span class="rs-now"></span></footer>
 `
 el.append(dlg)
 const canvas=$r('#rs-silk')
 window.hubLight?.(canvas)
 let view='plan',expanded=desktop,model=null,stamp=0,mode='loading',key='',pending=false,hTimer=0,priority=0
 let selected=null,shot=null,chosen='script',job=null,editDirty=false,fetching=0,posterUrls=new Map()
 const tNow=()=>model&&!model.summary?model.ts+Date.now()-stamp:Date.now()
 const clipKey=clip=>clip.id+'?v='+encodeURIComponent(clip.version)
 const pathOf=(type,clip)=>'/api/reels/'+type+'/'+clipKey(clip)
 const splitClock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(pad).join(':')}
 function next(){
  const ts=tNow(),d=msTime(ts).slice(0,10)
  const cycles=[['07:00','08:50'],['13:00','14:50'],['17:00','18:50']]
  for(let offset=0;offset<2;offset++)for(const [start,end] of cycles){
    const today=msTime(ts+86400000*offset).slice(0,10),begin=Date.parse(today+'T'+start+':00+03:00'),by=Date.parse(today+'T'+end+':00+03:00')
    if(model?.clips.some(c=>c.id===today+'_'+end.replace(':','-')))continue
    if(ts<by)return {start,end,tomorrow:d!==today,begin,by,started:ts>=begin}
  }
 }
 async function request(path,options={}){
   const auth=token()
   if(!desktop&&(!auth||!endpoint))throw Error('owner')
   const u=new URL(path,localRoute?'http://127.0.0.1:8765':endpoint)
   if(!desktop&&!localRoute&&u.protocol!=='https:')throw Error('endpoint')
   const res=await fetch(u,{redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',...options,headers:{...(desktop?{'x-studio':'pc'}:{authorization:'tma '+auth}),...options.headers}})
   if(!res.ok)throw Error(String(res.status))
   return res
 }
 const art=c=>`<span class="rs-art">${icon('star')}${c.poster?'<img alt="" data-cover="'+safe(c.id)+'">':''}<span class="rs-play">${icon('play')}</span></span>`
 const card=(c,latest=false)=>`<button class="rs-clip${latest?' rs-latest':''}" data-clip="${safe(c.id)}" aria-label="Открыть ролик ${safe(c.title)}">
  ${art(c)}<span class="rs-caption"><span class="rs-faint">${latest?'Последний ролик':when(c.id)}${c.note?' · Есть правка':''}</span>
  <strong>${safe(c.title)}</strong><span class="rs-small">${latest?tickTime(c.id)+' мск · ':''}${length(c.duration)}${latest?'':' · '+(c.archived?'В архиве':c.private?'Личный':'В очереди')}</span>
  ${model?.summary?'':latest?'<span class="rs-watch">Смотреть '+icon('arrow')+'</span>':''}</span></button>`
 function cleanPosters(){
  for(const [k,v] of posterUrls)if(!model?.clips.some(c=>clipKey(c)===k)){if(v)URL.revokeObjectURL(v);posterUrls.delete(k)}
 }
 async function getArt(){
   if(!model||mode!=='ok')return
   const els=Array.from(el.querySelectorAll('img[data-cover]'))
   for(const img of els){
    const c=model?.clips.find(c=>c.id===img.dataset.cover)
    if(!c||!img.isConnected||img.hasAttribute('src')||img.closest('[hidden]'))continue
    const k=clipKey(c)
    if(posterUrls.has(k)){
      const u=posterUrls.get(k);if(u)img.src=u;continue
    }
    posterUrls.set(k,null)
    try{
     const r=await request(pathOf('poster',c),{signal:AbortSignal.timeout(11000)})
     if(!r.headers.get('content-type')?.includes('image/jpeg'))throw Error()
     const b=await r.blob();if(!posterUrls.has(k))continue
     const u=URL.createObjectURL(b);posterUrls.set(k,u)
     el.querySelectorAll('img[data-cover]').forEach(n=>{if(n.dataset.cover===c.id)n.src=u})
    }catch{posterUrls.delete(k)}
   }
 }
 const set=(sel,s)=>{let item=$r(sel);if(item&&item.textContent!==s)item.textContent=s}
 const replace=(sel,html)=>{let item=$r(sel);if(item&&item.innerHTML!==html)item.innerHTML=html}
 function timeline(){
  const m=model,n=next()
  const dates=new Map(m.slots.map(({id,at})=>[id,at]))
  for(const c of m.clips)if(c.id.startsWith(m.today)&&!dates.has(c.id))dates.set(c.id,'')
  const rows=Array.from(dates).sort(([a],[b])=>a.localeCompare(b))
  const ready=rows.filter(([id])=>m.clips.some(c=>c.id===id)).length
  const cards=rows.map(([id,at])=>{
    const clip=m.clips.find(c=>c.id===id),f=m.focus?.id===id?m.focus:null
    const late=!clip&&tickTime(id)<watch(tNow()).slice(0,5)
    const active=!clip&&!late&&n&&!n.tomorrow&&n.end===tickTime(id)
    const label=clip?clip.title:f?(f.title||f.stage):late?'Нет файла':active&&n.started?'Ждём статус':'Разбор в '+at
    const kind=clip?'done':f?.stale||late?'late':active?'next':'plan'
    const btn=clip?'button':'div'
    return `<${btn} class="rs-slot ${kind}" ${clip?'data-clip="'+clip.id+'"':''}><span class="rs-hour"><i>${clip?icon('check'):''}</i>${tickTime(id)}${clip&&!m.summary?icon('play'):''}</span><span class="rs-slot-title">${safe(label)}</span></${btn}>`
  }).join('')
  return `<div class="rs-split"><h3>План на день <span>МСК</span></h3><span class="rs-number">${ready} из ${rows.length} готово</span></div><div class="rs-slots" style="--slots:${rows.length}">${cards}</div>`
 }
 function showClock(){
  const t=tNow()
  set('.rs-now',watch(t)+' МСК')
  if(!model||!model.available||mode!=='ok'||view!=='plan')return
  if(model.summary&&t-model.ts>300000){set('#rs-flag','Сводка с ПК');set('#rs-state','Данные устарели');$r('#rs-state').classList.remove('is-count');set('#rs-detail',dateStr(model.ts)+' МСК');set('#rs-track','');return}
  const focus=model.focus
  if(focus){
   const f=focus,total=f.total
   const age=t-f.at
   const stale=f.stale||age>(f.frame!=null?180000:1200000)
   const pct=total?Math.floor(f.frame*100/total):0
   canvas.dataset.part=total?f.frame/total:0;canvas.dataset.active=stale?'no':'yes'
   set('#rs-flag',(stale?'Последний этап':f.stage)+' · '+tickTime(f.id)+' МСК')
   set('#rs-state',stale?'Пауза в данных':total?pct+'%':f.stage==='Сбой'?'Нужна проверка':f.title||f.stage)
   set('#rs-detail',stale?'Последнее событие в '+watch(f.at):total?format(f.frame)+' из '+format(total)+' кадров':f.text||'Готовлю черновик')
   $r('#rs-state').classList.toggle('is-count',!!total&&!stale)
   replace('#rs-track',total?`<div class="rs-bar"><i style="width:${pct}%"></i></div>`:'<span>'+safe((f.steps||[]).map(x=>x.stage).slice(-3).join(' → '))+'</span>')
  }else{
   canvas.dataset.active='no';canvas.dataset.part=0
   const n=next()
   if(!n)return
   $r('#rs-state').classList.add('is-count')
    set('#rs-flag',n.started?'До срока сдачи':'До разбора трендов')
   set('#rs-state',splitClock((n.started?n.by:n.begin)-t))
   set('#rs-detail',n.started?'Срок '+n.end+' · Нет активного этапа':(n.tomorrow?'Завтра':'Сегодня')+' в '+n.start+' · Ролик до '+n.end)
   replace('#rs-track',`<span class="rs-idle">${icon('time')} В ожидании</span>`)
  }
  const clockKey=msTime(t).slice(0,16)
  if($r('#rs-line').dataset.min!==clockKey){$r('#rs-line').dataset.min=clockKey;replace('#rs-line',timeline())}
 }
 function stats(m){
  const count=m.analytics.length
  if(!count)return '<p class="rs-empty">В отчёте ещё нет данных по роликам.</p>'
  const fill=(n,i)=>n==null?'':`<i style="--w:${cap(n,0,100)}%;--shade:var(--bar${i})"></i>`
  return `<div class="rs-split"><h3>Удержание</h3><span class="rs-number">${m.reportAt?dateStr(m.reportAt)+' МСК':'Нет отчёта'}</span></div>
  <div class="rs-rows">${m.analytics.map(({title,label,stats:a})=>`
    <article class="rs-metric"><div><strong>${title?safe(title):'Ролик из отчёта'}</strong><p>${safe(label.replace(/^\d+\s*·\s*/,''))}</p><p>${format(a[0])} просм. · ${format(a[1])} лайков · ${format(a[2])} комм.</p></div>
    <div class="rs-stacks">${[3,4,6].map((k,i)=>`<div><span>${['2 сек','5 сек','Досмотр'][i]}</span><div>${fill(a[k],i)}</div><b>${a[k]!=null?format(a[k])+'%':'—'}</b></div>`).join('')}</div>
    </article>`).join('')}</div>
  <p class="rs-explain">Из отчёта на ПК. Время в строках — как в источнике. Прочерк означает, что измерения нет. На малой выборке разница может быть случайной.</p>`
 }
 function guide(m){
  return `<div class="rs-split"><h3>Что пробуем в монтаже</h3><span class="rs-number">${m.feedAt?dateStr(m.feedAt)+' МСК':''}</span></div>
   <div class="rs-study"><div><b>${format(m.frameCount)}</b><span>кадров в подборке</span></div><p>${safe(m.feed||'Жду свежую подборку с ПК.')}</p></div>
   <ol class="rs-guide">${m.learnings.map(x=>'<li>'+safe(x)+'</li>').join('')}</ol>
   ${!m.learnings.length?'<p class="rs-empty">Выводы появятся после разбора.</p>':''}`
 }
 function showContent(){
  const area=$r('#rs-content')
  if(!model)return
  const m=model, newest=m.clips[0]
  if(view==='plan'){
   replace('#rs-last',newest?card(newest,true):'<div class="rs-empty">Здесь появится первый готовый ролик.</div>')
   replace('#rs-line',timeline())
   showClock()
  }
  if(view==='shelf'){
   area.innerHTML=`<div class="rs-split"><h3>Все ролики <span>${m.clips.length}</span></h3><span class="rs-number">Время по Москве</span></div>
    <div class="rs-shelf">${m.clips.map(c=>card(c)).join('')}</div>${m.clips.length?'':'<p class="rs-empty">Пока пусто.</p>'}`
  }else if(view==='stats')area.innerHTML=stats(m)
  else if(view==='guide')area.innerHTML=guide(m)
  getArt()
 }
 function update(){
  const locked=!model||!model.available
  const seen=mode==='ok'&&!locked
  el.dataset.state=seen?'ok':mode==='owner'?'locked':'offline'
  const alert=$r('.rs-alert')
  alert.hidden=!model||seen;alert.textContent=locked?'Не вижу папку с видео на ПК.':mode==='offline'?'Связь прервалась. Показываю сохранённый снимок.':'Открой пульт заново в Telegram.'
  if(seen&&model.summary)alert.hidden=true
  set('#rs-feed',seen?(model.summary?'Сводка':'На связи'):mode==='owner'?'Личное':'Нет связи')
  set('#rs-age',seen?(model.summary?'Сводка с ПК в ':'Сверено с ПК в ')+watch(model.ts):stamp?'Последняя связь в '+watch(model.ts):'Личный доступ')
  $r('.rs-tabs').querySelectorAll('button').forEach(b=>{b.disabled=locked})
  if(locked){
    $r('#rs-plan').hidden=false;$r('#rs-content').hidden=true
    $r('#rs-state').classList.remove('is-count')
    set('#rs-flag',mode==='owner'?'Личный доступ':'Нет данных')
    set('#rs-state',mode==='owner'?'Студия закрыта':'Нет связи с ПК')
    set('#rs-detail',mode==='owner'?'Открой AI Hub из меню личного чата с ботом.':mode==='auth'?'Сессия истекла. Переоткрой AI Hub в Telegram.':'Проверю снова автоматически.')
    set('#rs-track','');set('#rs-line','');set('#rs-content','')
    replace('#rs-last',`<div class="rs-unlock">${icon('lock')}<strong>${mode==='owner'?'Ролики и отчёты':'Студия недоступна'}</strong><button data-r="refresh">Проверить связь</button></div>`)
    return
  }
  if(!seen){
    set('#rs-flag','Данные устарели');$r('#rs-state').classList.remove('is-count')
    set('#rs-state','Нет связи');set('#rs-detail','Жду обновления с ПК');set('#rs-track','');return
  }
  $r('#rs-plan').hidden=view!=='plan'
  $r('#rs-content').hidden=view==='plan'
  const signature=JSON.stringify({...model,ts:0,focus:model.focus&&{...model.focus,at:0,frame:0}})
  if(key!==signature){key=signature;cleanPosters();showContent()}else {showClock();getArt()}
 }
 function schedule(){
  clearTimeout(hTimer)
  if(document.hidden||!el.getClientRects().length)return
  let ms=mode==='owner'?60000:mode==='ok'?model?.focus?.total?2800:model?.focus?4900:desktop?7500:15500:24000
  hTimer=setTimeout(refresh,ms)
 }
 async function refresh(){
  if(!el.getClientRects().length||document.hidden||pending)return
  pending=true;el.classList.add('rs-loading')
  try{
   const r=await request('/api/reels',{signal:AbortSignal.timeout(10500)})
   const m=await r.json()
   if(!Number.isFinite(m.ts)||!Array.isArray(m.clips)||!Array.isArray(m.slots))throw Error('offline')
   if(mode!=='ok'||model?.summary)key=''
   stamp=Date.now();model=m;mode='ok'
  }catch(e){
   const tg=window.Telegram?.WebApp, win=/^(tdesktop|weba|webk|unigram)$/.test(tg?.platform||'')&&/Windows/i.test(navigator.userAgent)
   if(e.name==='TypeError'||e.name==='TimeoutError'){
    if(win&&!localRoute&&!desktop&&token()){
     try{
      const pc=await fetch('http://127.0.0.1:8765/api/reels',{method:'OPTIONS',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(2000)})
      if(pc.status===204){localRoute=true;setTimeout(refresh,0);return}
     }catch{}
    }else if(localRoute)localRoute=false
   }
   if(e.message!=='owner'&&e.message!=='401'&&e.message!=='403'&&relay?.summary){
    model=relay;stamp=relay.ts;mode='ok';return
   }
   key='';mode=e.message==='owner'?'owner':['401','403'].includes(e.message)?'auth':'offline'
   if(mode!=='offline'){model=null;stamp=0;cleanPosters();if(dlg.open)dlg.close()}
  }finally{pending=false;el.classList.remove('rs-loading');update();schedule()}
 }
 const d=s=>dlg.querySelector(s)
 function showText(tab){
   chosen=tab
   d('.rs-words').hidden=tab==='note'
   d('.rs-editor').hidden=tab!=='note'
   d('.rs-about').hidden=tab!=='script'||!selected.angle
   d('.rs-words').textContent=tab==='caption'?selected.caption:selected.script||'Текст озвучки пока не сохранён. Описание уже можно открыть.'
   d('[data-r="copy"]').hidden=tab==='note'||!(tab==='caption'?selected.caption:selected.script)
   dlg.querySelectorAll('[data-text]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.text===tab)))
 }
 function videoReset(){
   fetching++
   job?.abort();job=null
   const player=d('video')
   if(player){player.pause();player.removeAttribute('src');player.load()}
   if(shot){URL.revokeObjectURL(shot);shot=null}
 }
 async function play(max=false){
   const player=d('video'),msg=d('.rs-wait'),pos=player.currentTime||0
   videoReset()
   const rId=fetching
   const clip=selected
   const original=max||!clip.preview
   const kind=original?'clip':'preview'
   job=new AbortController()
   msg.hidden=false;msg.textContent='Готовлю видео…'
   d('[data-r="hq"]').setAttribute('aria-pressed',String(original))
   d('[data-r="hq"]').textContent=original?'Оригинал':'Быстрый просмотр'
   player.onloadedmetadata=()=>{if(rId===fetching&&pos>0&&pos<player.duration-.1)player.currentTime=pos}
   player.oncanplay=()=>{if(rId===fetching){msg.hidden=true;player.oncanplay=null;player.play().catch(()=>{})}}
   player.onerror=()=>{if(rId===fetching&&player.hasAttribute('src')){msg.hidden=false;msg.textContent='Ошибка воспроизведения. Нажми, чтобы повторить.'}}
   if(desktop){player.src=pathOf('clip',clip);player.play().catch(()=>{});return}
   const pendingJob=job,timeout=setTimeout(()=>pendingJob.abort(),95000)
   try{
    const res=await request(pathOf(kind,clip),{signal:job.signal})
    if(!res.headers.get('content-type')?.includes('video/mp4'))throw Error()
    const size=Number(res.headers.get('content-length'))||Number(original?clip.bytes:clip.preview)
    let obj
    if(res.body?.getReader){
      const reader=res.body.getReader(),pieces=[]
      let bytes=0
      for(;;){
        const {done,value}=await reader.read()
        if(done)break
        if(rId!==fetching){reader.cancel();return}
        bytes+=value.byteLength;pieces.push(value)
        msg.textContent='Загрузка · '+Math.min(100,Math.round(bytes*100/size))+'%'
      }
      obj=new Blob(pieces,{type:'video/mp4'})
    }else obj=await res.blob()
    if(rId!==fetching)return
    if(obj.size!==size)throw Error('short')
    shot=URL.createObjectURL(obj);player.src=shot
   }catch(e){
    if(rId!==fetching)return
    msg.hidden=false;msg.textContent=e.message==='409'?'Файл обновился. Закрой и открой ролик заново.':e.message==='401'?'Требуется заново открыть AI Hub.':'Не удалось загрузить. Нажми для повтора.'
    if(e.message==='409'||e.message==='401')refresh()
   }finally{clearTimeout(timeout)}
 }
 function openClip(id){
  const c=model?.clips.find(c=>c.id===id)
  if(!c||dlg.open)return
  if(model?.summary){
   dlg.innerHTML='<div class="rs-topline"><span>'+when(c.id)+' МСК</span>'+iconBtn('close','Закрыть','close')+'</div><div class="rs-story"><h2>'+safe(c.title)+'</h2><p class="rs-about">Длительность '+length(c.duration)+'. Прямой канал к ПК недоступен. Полный ролик и сценарий есть на компьютере в «Астра — Студия».</p><button class="rs-save" data-r="recheck">Повторить подключение</button></div>'
   dlg.showModal();return
  }
  selected=c;editDirty=false
  const p=posterUrls.get(clipKey(c))
  dlg.innerHTML=`<div class="rs-mount">
    <div class="rs-topline"><span>${when(c.id)} МСК　·　${length(c.duration)}</span>${iconBtn('close','Закрыть видео','close')}</div>
    <div class="rs-body">
     <div class="rs-media"><video controls playsinline preload="auto" aria-label="${safe(c.title)}"></video>
      <button class="rs-wait" data-r="again">Загрузка…</button>
     </div>
     <section class="rs-story">
      <div class="rs-info"><span>${({public:'По отчёту · Публично',private:'По отчёту · Приватно',under_review:'По отчёту · Проверка'})[c.report]||(c.archived?'В архиве':c.private?'Личный черновик':'В очереди')}</span><button data-r="hq" ${desktop||!c.preview?'disabled':''} title="Переключить качество">Оригинал</button></div>
      <h2>${safe(c.title)}</h2>
      <div class="rs-tabs" role="group" aria-label="Материалы">
       <button data-text="script">Сценарий</button><button data-text="caption">Описание</button><button data-text="note">Правка</button>
      </div>
      <p class="rs-about">${safe(c.angle)}</p><p class="rs-words"></p>
      <button class="rs-copy" data-r="copy">${icon('copy')} Копировать</button>
      <div class="rs-editor" hidden>
       <label for="rs-note">Что поменять в следующем ролике?</label>
       <textarea maxlength="600" id="rs-note" rows="5" placeholder="Например, показать результат в первую секунду"></textarea>
       <p>Замечание сохранится на ПК к этому ролику. Монтаж не изменится автоматически.</p>
       <button class="rs-save" data-r="save">${icon('check')} Сохранить правку</button>
      </div>
      <div class="rs-reply" role="status"></div>
     </section>
    </div>
   </div>`
  if(p)d('video').poster=p
  d('textarea').value=c.note||''
  d('textarea').oninput=()=>{editDirty=true;d('.rs-reply').textContent='Правка не сохранена'}
  showText('script')
  dlg.showModal();document.body.classList.add('rs-locked')
  play(desktop)
 }
 dlg.addEventListener('close',()=>{
  videoReset();dlg.replaceChildren();selected=null;editDirty=false
  document.body.classList.remove('rs-locked')
 })
 function closeMovie(){
  if(!editDirty||confirm('Закрыть видео и потерять несохранённую правку?'))dlg.close()
 }
 dlg.addEventListener('cancel',e=>{e.preventDefault();closeMovie()})
 dlg.addEventListener('click',e=>{if(e.target===dlg)closeMovie()})
 async function save(){
  const c=selected,note=d('textarea').value.trim(),out=d('.rs-reply'),btn=d('[data-r="save"]')
  if(!note){out.textContent='Напиши, что изменить.';return}
  btn.disabled=true;out.textContent='Сохраняю…'
  try{
   const r=await request(pathOf('note',c),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({note}),signal:AbortSignal.timeout(12000)})
   if(!(await r.json()).ok)throw Error()
   c.note=note
   if(selected===c)editDirty=d('textarea').value.trim()!==note
   out.textContent=editDirty?'Есть новые правки. Сохрани их снова.':'Правка сохранена на ПК.'
   key='';refresh()
  }catch(e){
   out.textContent=e.message==='403'||e.message==='401'?'Скопируй правку и открой AI Hub из меню бота заново. Время на запись истекло.':'Не сохранилось. Текст остался в поле.'
  }finally{btn.disabled=false}
 }
 function paintMode(on){
  expanded=on
  document.body.classList.toggle('rs-theater',on&&!desktop)
  const b=$r('[data-r=screen]')
  const full=document.fullscreenElement||window.Telegram?.WebApp?.isFullscreen
  const exit=desktop?!!full:on
  b.title=exit?'Выйти из полноэкранного режима':'На весь экран'
  b.setAttribute('aria-label',b.title);b.innerHTML=icon(exit?'mini':'screen')
 }
 async function screen(){
  const tg=window.Telegram?.WebApp
  const fullscreen=!!document.fullscreenElement||tg?.isFullscreen
  const turnOff=desktop?fullscreen:expanded
  if(!desktop)paintMode(!turnOff)
  try{
   if(turnOff){
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(tg?.isFullscreen)tg.exitFullscreen?.()
   }else if(!desktop&&tg?.isVersionAtLeast?.('8.0')&&tg.requestFullscreen)tg.requestFullscreen()
   else await (desktop?document.documentElement:el).requestFullscreen?.()
  }catch{}
  paintMode(desktop||!turnOff)
 }
 document.addEventListener('fullscreenchange',()=>paintMode(desktop||!!document.fullscreenElement))
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&expanded&&!desktop&&!dlg.open&&!document.fullscreenElement)paintMode(false)})
 el.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled)return
  if(b.dataset.clip)return openClip(b.dataset.clip)
  if(b.dataset.tab){
    view=b.dataset.tab
    el.querySelectorAll('[data-tab]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.tab===view)))
    $r('#rs-plan').hidden=view!=='plan';$r('#rs-content').hidden=view==='plan'
    return showContent()
  }
  if(b.dataset.text){d('.rs-reply').textContent=editDirty?'Правка не сохранена':'';return showText(b.dataset.text)}
  switch(b.dataset.r){
   case 'recheck':dlg.close();return refresh()
   case 'close':return closeMovie()
   case 'refresh':return refresh()
   case 'save':return save()
   case 'screen':return screen()
   case 'again':return play(d('[data-r="hq"]').getAttribute('aria-pressed')==='true')
   case 'hq':return play(b.getAttribute('aria-pressed')!=='true')
   case 'copy':{const txt=d('.rs-words'),out=d('.rs-reply')
    try{await navigator.clipboard.writeText(txt.textContent);out.textContent='Скопировано.'}catch{getSelection()?.selectAllChildren(txt);out.textContent='Скопируй выделенный текст.'}
   }
  }
 })
 document.addEventListener('visibilitychange',()=>{clearTimeout(hTimer);if(!document.hidden)refresh()})
 const acceptSummary=()=>{
   if(desktop||!token()||typeof cloudState==='undefined')return
   const x=cloudState?.snapshot?.hub?.reelStatus
   if(!x?.summary||!Array.isArray(x.clips)||!Array.isArray(x.analytics)||!Number.isFinite(x.ts))return
   relay=x
   if((mode==='offline'||model?.summary)&&(!model||model.ts!==x.ts)){model=x;stamp=x.ts;mode='ok';key='';update()}
  }
  window.addEventListener('hub-private-refresh',acceptSummary);acceptSummary()
  window.addEventListener('online',refresh)
 window.addEventListener('pagehide',()=>{if(dlg.open)dlg.close();clearTimeout(hTimer)})
 if(!desktop&&el.closest('#home-view'))new MutationObserver(()=>{clearTimeout(hTimer);if(!document.hidden)refresh()}).observe(el.closest('#home-view'),{attributes:true,attributeFilter:['hidden']})
 window.addEventListener('pageshow',()=>{if(!pending)refresh()})
 setInterval(()=>{if(!document.hidden&&el.getClientRects().length)showClock()},1000)
 paintMode(desktop);showClock();refresh()
})()
