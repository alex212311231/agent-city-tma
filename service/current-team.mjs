import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

const roles = [
  ['coder','Coder','Разработка'], ['tester','QA','Проверка результата'],
  ['scout','Scout','Сбор данных'], ['reporter','Reporter','Подготовка отчёта']
];
const read = async path => JSON.parse(await readFile(path,'utf8'));

// Return only fixed labels. Job text, local paths and raw logs stay on the PC.
export async function currentTeam(runtime, radar) {
  let job, state, status='UNKNOWN', task='Нет свежего статуса диспетчера';
  try {
    job=(await read(join(runtime,'build-dispatch.json'))).active;
    if (job===null) {
      status='IDLE'; task='Нет активных заданий диспетчера';
    } else if (typeof job?.id==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(job.id) &&
               Number.isSafeInteger(job.pid) && job.pid>0) {
      process.kill(job.pid,0);
      state=await read(join(runtime,'team-state-'+job.id+'.json'));
      const age=Date.now()-Date.parse(state.updatedAt);
      if (age>=-30000 && age<300000) {
        const labels=new Map([['queued','Постановка задачи'],['approval','Ожидает одобрения'],
          ['working','Работа над задачей'],['done','Задача завершена'],['stopped','Задача остановлена'],
          ['blocked','Задача заблокирована']]);
        if(labels.has(state.phase)) {
          task=labels.get(state.phase);
          status=({done:'DONE',blocked:'ERROR',stopped:'IDLE'})[state.phase]||'WORKING';
        }
      }
    }
  } catch { /* Missing or inconsistent dispatcher state is not proof of inactivity. */ }
  const agents=roles.map(([id,name,label])=>{
    const busy=status==='WORKING' && state.phase==='working' && Array.isArray(state.active) && state.active.includes(id);
    return {id,name,status:status==='UNKNOWN'?'UNKNOWN':busy?'WORKING':'IDLE',
      task:status==='UNKNOWN'?'Нет данных':busy?label:'Свободен',tokens:null,events:[]};
  });
  if(radar) agents.push(radar);
  return {lead:{id:'lead',name:'ChatGPT Lead',status,task,events:[],tokens:null},agents,
    activeId:status==='WORKING'?job.id:null};
}