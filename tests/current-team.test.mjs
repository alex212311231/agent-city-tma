import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {currentTeam} from '../service/current-team.mjs';

for (const [phase,expected] of Object.entries({empty:'IDLE',working:'WORKING',approval:'WORKING',done:'DONE',blocked:'ERROR',invalid:'UNKNOWN',stale:'UNKNOWN',dead:'UNKNOWN',missing:'UNKNOWN'})) {
  test(phase,async t=>{
    const dir=await mkdtemp(join(tmpdir(),'team-test-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const id=randomUUID();
    const active=phase==='empty'?null:{pid:phase==='dead'?2147483647:process.pid,id:phase==='invalid'?'../state':id};
    if(phase!=='missing') await writeFile(join(dir,'build-dispatch.json'),JSON.stringify({active,recent:[{id}]}));
    await writeFile(join(dir,'team-state-'+id+'.json'),JSON.stringify({
      phase:['stale','dead','invalid'].includes(phase)?'working':phase,
      active:['coder','tester'],task:'PRIVATE',detail:'PRIVATE',updatedAt:new Date(Date.now()-(phase==='stale'?360000:0))
    }));
    const result=await currentTeam(dir,{id:'radar'});
    assert.equal(result.lead.status,expected);
    assert.equal(result.activeId,expected==='WORKING'?id:null);
    assert.deepEqual(result.agents.filter(a=>a.status==='WORKING').map(a=>a.id),phase==='working'?['coder','tester']:[]);
    assert.equal(result.agents.at(-1).id,'radar');
    assert.ok(!JSON.stringify(result).includes('PRIVATE'));
  });
}