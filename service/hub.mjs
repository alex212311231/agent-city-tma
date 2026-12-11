import { execFile } from 'node:child_process';
import { readFile, statfs } from 'node:fs/promises';
import { cpus, freemem, totalmem } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';

const run = promisify(execFile);
const taskActions = {
  start_worker: 'Autonomous FP Core Worker',
  refresh_moex: 'AI Hub MOEX Daily',
  refresh_radar: 'AI Hub Grants Radar',
};
const queueActions = { pause_worker: 1, resume_worker: 0 };

function readDatabase(path) {
  if (!path || !isAbsolute(path)) return null;
  let db;
  try {
    db = new DatabaseSync(path, { readOnly: true });
    const controls = db.prepare("SELECT key,value FROM controls WHERE key IN ('paused','worker_heartbeat')").all();
    const stats = Object.fromEntries(controls.map(row => [row.key,row.value]));
    return {
      running: Date.now() / 1000 - Number(stats.worker_heartbeat ?? 0) < 60,
      paused: Boolean(stats.paused),
      active: db.prepare("SELECT COUNT(*) AS count FROM tasks WHERE status IN ('queued','running')").get().count,
    };
  } catch {
    return null;
  } finally { db?.close(); }
}

function cpuTotals() {
  return cpus().reduce(({ idle, total }, { times }) => ({
    idle: idle + times.idle,
    total: total + Object.values(times).reduce((a,b) => a+b,0),
  }), { idle:0,total:0 });
}

export function createHub(runtime) {
  const index = join(runtime,'hub-projects.json');
  let sampled = cpuTotals();
  let sampledAt = Date.now();
  let resources, againAt = 0, pending, busy = false;
  const recent = new Map();
  async function catalog() {
    const text = await readFile(index, 'utf8');
    if (text.length > 200_000) throw Error('hub_index');
    const result = JSON.parse(text);
    if (!Array.isArray(result.projects) || !Array.isArray(result.ideas)) throw Error('hub_index');
    return result;
  }
  async function meters() {
    if (Date.now() < againAt) return resources;
    if (pending) return pending;
    pending = (async () => {
      const disk = await statfs(runtime).catch(() => null);
      if (Date.now()-sampledAt < 175) await delay(175);
      const snapshot = cpuTotals();
      const elapsed = snapshot.total - sampled.total;
      const usage = elapsed > 0 ? Math.round(100 * (1 - (snapshot.idle - sampled.idle) / elapsed)) : null;
      sampled = snapshot;
      sampledAt = Date.now();
      let graphics;
      if (process.platform === 'win32' && process.env.SystemRoot) {
        try {
          const exe = join(process.env.SystemRoot,'System32','nvidia-smi.exe');
          const { stdout } = await run(exe,[
            '--query-gpu=utilization.gpu,memory.used,memory.total','--format=csv,noheader,nounits',
          ],{windowsHide:true,timeout:1400,maxBuffer:2048});
          const values = stdout.trim().split('\n')[0].split(',').map(value => Number(value.trim()));
          if (values.length === 3 && values.every(Number.isFinite)) {
            graphics = { load:values[0], usedMiB:values[1], totalMiB:values[2] };
          }
        } catch { /* Optional display availability. */ }
      }
      resources = {
        cpu: usage === null ? null : Math.max(0, Math.min(usage,100)),
        ramUsedMiB: Math.round((totalmem() - freemem()) / 1048576),
        ramTotalMiB: Math.round(totalmem() / 1048576),
        diskFreeGiB: disk ? Math.round(disk.bavail * disk.bsize / 107374182.4) / 10 : null,
        graphics: graphics ?? null,
        at: new Date().toISOString(),
      };
      againAt = Date.now()+5000;
      return resources;
    })().finally(() => { pending = undefined; });
    return pending;
  }
  return {
    async snapshot(state) {
      const {projects,ideas,sources,trainingDatabase,trainingBot} = await catalog();
      return {
        projects, ideas, sources, trainingBot,
        resources: await meters(),
        worker: readDatabase(trainingDatabase),
        services: {moex:state.jobs?.moex?.updatedAt,radar:state.jobs?.grants?.updatedAt},
      };
    },
    async act(action) {
      if (!Object.hasOwn(taskActions,action) && !Object.hasOwn(queueActions,action)) return 400;
      if (busy || (recent.get(action) ?? 0) > Date.now()) return 429;
      busy = true;
      try {
        if (Object.hasOwn(queueActions,action)) {
          const {trainingDatabase} = await catalog();
          if (!isAbsolute(trainingDatabase) || !readDatabase(trainingDatabase)) return 503;
          const db = new DatabaseSync(trainingDatabase);
          try {
            db.exec('PRAGMA busy_timeout=1000');
            db.prepare("INSERT OR REPLACE INTO controls(key,value) VALUES ('paused',?)").run(queueActions[action]);
          } finally { db.close(); }
        } else {
          if (process.platform !== 'win32' || !process.env.SystemRoot) return 503;
          await run(join(process.env.SystemRoot,'System32','schtasks.exe'),['/Run','/TN',taskActions[action]],
            {windowsHide:true,timeout:3500,maxBuffer:4096});
        }
        recent.set(action,Date.now()+15000);
        return 200;
      } catch {
        return 503;
      } finally { busy = false; }
    },
  };
}
