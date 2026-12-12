import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createHub } from '../service/hub.mjs';

test('Owner gets separated UTC usage and decisions without task prompts, personal labels or logs',async()=>{
  const root=await mkdtemp(join(tmpdir(),'ai-hub-history-'));
  try {
    const trainingDatabase=join(root,'main.sqlite');
    const trainingValidationDatabase=join(root,'batch.sqlite');
    for(const file of [trainingDatabase,trainingValidationDatabase]) {
      const db=new DatabaseSync(file);
      try {
        db.exec(`
          CREATE TABLE controls (key TEXT PRIMARY KEY, value TEXT);
          INSERT INTO controls VALUES ('paused','0');
          CREATE TABLE tasks (task_id TEXT,order_id TEXT,status TEXT,updated_at INTEGER,task_type TEXT,last_error TEXT,payload TEXT);
          CREATE TABLE orders (id TEXT,state TEXT);
          CREATE TABLE engine_events (task_id TEXT,stage TEXT,sequence INTEGER);
          CREATE TABLE api_costs (provider TEXT,day TEXT);
          INSERT INTO tasks VALUES ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','private-name','running',1,'engine:project',null,'private-description');
          INSERT INTO engine_events VALUES ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','private-log',1),('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','verify',2);
          INSERT INTO api_costs VALUES ('other',date('now')),('codex_cli',date('now','-1 day'));`);
        if(file===trainingValidationDatabase) db.exec(`
          INSERT INTO api_costs VALUES ('codex_cli',date('now'));
          INSERT INTO tasks VALUES ('b','release-web-notes','blocked',2,'engine:project','budget_exhausted','private-description');
          INSERT INTO tasks VALUES ('c','release-template-document','done',3,'engine:project',null,'private-description');
          INSERT INTO orders VALUES ('release-template-document','WAITING_APPROVAL');`);
      } finally {db.close();}
    }
    await writeFile(join(root,'hub-projects.json'),JSON.stringify({
      projects:[],ideas:[],trainingDailyCalls:4,trainingDatabase,trainingValidationDatabase,
    }));
    const data=await createHub(root).snapshot({});
    assert.equal(data.worker.paused,false);
    assert.equal(data.worker.calls.used,0);
    assert.equal(data.validation.calls.used,1);
    assert.equal(data.validation.calls.limit,4);
    assert.equal(data.worker.recent[0].stage,'verify');
    assert.equal(data.worker.recent[0].id,'aaaaaaaa');
    assert.deepEqual(data.validation.recent.map(item=>item.status),['running','approval','limit']);
    assert.doesNotMatch(JSON.stringify(data),/private-|sqlite|trainingDatabase/);
  } finally {await rm(root,{force:true,recursive:true});}
});

test('Owner workspace reports the queue and accepts only fixed controls', async () => {
  const root = await mkdtemp(join(tmpdir(),'ai-hub-test-'));
  try {
    const trainingDatabase = join(root,'training.sqlite');
    const db = new DatabaseSync(trainingDatabase);
    try {
      db.exec("CREATE TABLE controls (key TEXT PRIMARY KEY, value INTEGER); CREATE TABLE tasks (status TEXT); INSERT INTO tasks VALUES ('queued'), ('running'), ('done');");
      db.prepare("INSERT INTO controls VALUES ('worker_heartbeat',?)").run(Math.floor(Date.now()/1000));
    } finally { db.close(); }
    await writeFile(join(root,'hub-projects.json'),JSON.stringify({
      projects:[{id:'hub'}], ideas:[], trainingDatabase, trainingBot:'FixtureWorkerBot',
    }));
    const hub = createHub(root);
    const state = {jobs:{moex:{updatedAt:'2026-01-01'},grants:{updatedAt:null}}};
    const snapshot = await hub.snapshot(state);
    assert.deepEqual(snapshot.worker,{running:true,paused:false,active:2});
    assert.equal(snapshot.services.moex,'2026-01-01');
    assert.equal(snapshot.trainingDatabase,undefined);
    assert.equal(await hub.act('constructor'),400);
    assert.equal(await hub.act('shutdown'),400);
    assert.equal(await hub.act('pause_worker'),200);
    assert.equal((await hub.snapshot(state)).worker.paused,true);
    assert.equal(await hub.act('pause_worker'),429);
    assert.equal(await hub.act('resume_worker'),200);
    assert.equal((await hub.snapshot(state)).worker.paused,false);
  } finally { await rm(root,{force:true,recursive:true}); }
});
