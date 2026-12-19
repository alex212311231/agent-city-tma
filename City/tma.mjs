// This module is shared by the local adapter and the authenticated Mini App.
const roles = ['lead','coder','tester','scout','reporter'];
const phases = ['idle','planning','coding','testing','reviewing','reporting','blocked'];
const projectNames = ['dev','moex','grants'];
const count = n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000?n:null;
const pick = (list,key)=>list.includes(key)?key:null;
const stamp = (value,now)=>{
  const ms=typeof value==='string'?Date.parse(value):NaN;
  return Number.isFinite(ms)&&ms>0&&ms<=now+30000?new Date(ms).toISOString():null;
};
export const MAX_AGE_MS = 120000;

export function createSnapshot(){
  const observed = new Map();
  return function project(source,queue=null,now=Date.now()){
    const online = !!source?.agents && roles.every(role=>typeof source.agents[role]?.phase==='string');
    function summarize(key,record,isJob=false){
      const entries=observed.get(key)||[];
      const at = stamp(record?.updatedAt,now);
      let raw = pick(phases,record?.phase);
      if(raw && record.activity==='error') raw='error';
      const previous=entries[0];
      if(online&&at&&raw&&(!previous||Date.parse(at)>Date.parse(previous.at)||
          (previous.at===at&&previous.phase!==raw))){
        entries.unshift({phase:raw,at});
        entries.length=Math.min(12,entries.length);
        observed.set(key,entries);
      }
      const latest=entries[0];
      const updatedAt=latest?.at??null;
      const fresh=!!(online&&at&&raw&&at===updatedAt&&now-Date.parse(at)<=MAX_AGE_MS);
      const phase=!online?'offline':!fresh?'stale':raw;
      const task=fresh&&phase!=='idle'?{
        project:pick(projectNames,record.project),
        files:Array.isArray(record.files)?count(record.files.length):null,
        tests:count(record.test_count),
        testResult:pick(['running','success','failure'],record.test_result),
      }:null;
      return {...(isJob?{project:key}:{role:key}),phase,updatedAt,fresh,lastPhase:latest?.phase??null,
        history:entries.slice(),task};
    }
    const agents=roles.map(role=>summarize(role,source?.agents?.[role]));
    const jobs=['moex','grants'].map(k=>summarize(k,source?.jobs?.[k],true));
    const history=agents.flatMap(a=>a.history.map(e=>({role:a.role,...e})))
      .sort((a,b)=>b.at.localeCompare(a.at)).slice(0,40);
    return {online,observedAt:new Date(now).toISOString(),agents,team:[],jobs,queue,history};
  };
}

const allowedStages=['claimed','route','generate','verify','repair','package','ready','blocked','error'];
const bool=v=>typeof v==='boolean'?v:null;
// /api/hub publishes an aggregate and up to 12 selected tasks. This is not a census.
export function projectQueue(hub,syncedAt=null,now=Date.now()){
  const at=syncedAt===null?new Date(now).toISOString():stamp(syncedAt,now);
  if(!at||now-Date.parse(at)>MAX_AGE_MS)return null;
  const worker=hub?.worker;
  if(!worker||count(worker.active)===null)return null;
  function summary(value){
    if(!value||typeof value!=='object')return null;
    const history=(Array.isArray(value.recent)?value.recent:[]).slice(0,12)
      .filter(e=>allowedStages.includes(e?.stage)&&Number.isSafeInteger(e.at)&&e.at>0&&e.at*1000<=now+30000)
      .map(e=>({phase:e.stage,at:new Date(e.at*1000).toISOString()}))
      .sort((a,b)=>b.at.localeCompare(a.at));
    return {active:count(value.active),workerOnline:bool(value.running),paused:bool(value.paused),
      queued:null,running:null,done:null,blocked:null,approval:null,history,
      source:syncedAt===null?'hub':'owner',updatedAt:at};
  }
  return {...summary(worker),validation:summary(hub.validation)};
}
const host='https://xqawy.tailfa91e0.ts.net';
const backup='https://ai-hub-telegram-owner.quirkymarch8.chatgpt.site';
function trusted(value,origin){
  try{
    const u=new URL(value);
    return u.origin===origin&&!u.username&&!u.password;
  }catch{return false}
}
// Only send signed launch data to the existing, explicitly trusted hosts.
// Do not take the destination from a query parameter or redirect.
export function subscribeTMA(onSnapshot){
  const project=createSnapshot();
  const abort=new AbortController();
  let stopped=false,timer,queue=null,nextQueue=0;
  async function poll(){
    if(stopped)return;
    let data=null,directStatus=null;
    try {
      if(location.origin!=='https://alex212311231.github.io') throw Error();
      const source=window.parent && window.parent!==window && window.parent.location.origin===location.origin ? window.parent : window;
      const {tunnel,ownerApi}=source.OFFICE_CONFIG||{};
      if(!trusted(tunnel,host)) throw Error();
      const init=source.Telegram?.WebApp?.initData||new URLSearchParams((source===window?location:source.location).hash.slice(1)).get('tgWebAppData');
      if(!init||init.length>7500) throw Error();
      async function request(url){
        const ctl=new AbortController();
        const cancel=()=>ctl.abort();
        if(stopped)return null;
        abort.signal.addEventListener('abort',cancel,{once:true});
        const timeout=setTimeout(cancel,5000);
        try{
          const res=await fetch(new URL(url),{
            headers:{authorization:'tma '+init},credentials:'omit',cache:'no-store',redirect:'error',
            referrerPolicy:'no-referrer',signal:ctl.signal});
          if([401,403].includes(res.status))return false;
          return res.ok?await res.json():null;
        }catch{return null}
        finally{clearTimeout(timeout);abort.signal.removeEventListener('abort',cancel)}
      }
      const due=Date.now()>=nextQueue;
      const [direct,hub]=await Promise.all([request(host+'/api/status'),due?request(host+'/api/hub'):null]);
      data=directStatus=direct;
      if(due){
        queue=projectQueue(hub);
        nextQueue=hub===false?0:Date.now()+15000;
      }
      const now=Date.now();
      if(data!==false && hub!==false && trusted(ownerApi,backup) &&
          (!freshTeam(data,now) || (due && !queue))){
        const snapshot=(await request(backup+'/owner'))?.snapshot;
        const fallback=cloudTeam(snapshot,Date.now());
        if(fallback && !freshTeam(data,Date.now())){
          for(const role of roles){
            const row=data?.agents?.[role];
            if(stamp(row?.updatedAt,Date.now()) && phases.includes(row.phase) &&
               Date.now()-Date.parse(row.updatedAt)<=MAX_AGE_MS) fallback[role]=row;
          }
          data={...data,agents:fallback};
        }
        if(!queue && snapshot?.syncedAt) queue=projectQueue(snapshot.hub,snapshot.syncedAt);
      }
      if(data===false||Date.now()-Date.parse(queue?.updatedAt)>MAX_AGE_MS)queue=null;
    }catch{queue=null;nextQueue=0}
    if(stopped)return;
    timer=setTimeout(poll,freshTeam(directStatus,Date.now())?4000:15000);
    onSnapshot({...project(data,queue),build:[]});
  }
  void poll();
  return ()=>{stopped=true;clearTimeout(timer);abort.abort()};
}

function freshTeam(data,now){
  return roles.every(role=>{
    const row=data?.agents?.[role];
    const at=stamp(row?.updatedAt,now);
    return at && phases.includes(row.phase) && now-Date.parse(at)<=MAX_AGE_MS;
  });
}
export function cloudTeam(snapshot,now=Date.now()){
  const at=stamp(snapshot?.syncedAt,now);
  if(!at || now-Date.parse(at)>MAX_AGE_MS || !Array.isArray(snapshot.agents))return null;
  const work={lead:'planning',coder:'coding',tester:'testing',scout:'reviewing',reporter:'reporting'};
  const result={};
  for(const role of roles){
    const row=role==='lead'?snapshot.lead:snapshot.agents.find(a=>a?.id===role);
    if(!['IDLE','WORKING','ERROR','DONE'].includes(row?.status))return null;
    result[role]={phase:row.status==='WORKING'?work[role]:row.status==='ERROR'?'blocked':'idle',updatedAt:at};
  }
  return result;
}