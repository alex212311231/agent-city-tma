import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createHub } from '../service/hub.mjs';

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
