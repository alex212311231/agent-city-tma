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

// Read only the counters and stages needed for the private owner view.
// Never serialize descriptions, file paths, prompts, error text or raw events.
function activity(db, dailyCalls) {
  const result = {};
  const now = new Date();
  const day = now.toISOString().slice(0,10);
  try {
    const {used} = db.prepare("SELECT COUNT(*) AS used FROM api_costs WHERE day=? AND provider='codex_cli'").get(day);
    result.calls = {used, day};
    if (Number.isInteger(dailyCalls) && dailyCalls >= 0 && dailyCalls <= 50) result.calls.limit = dailyCalls;
  } catch { /* Older databases create the ledger only on first use. */ }
  try {
    const recent = db.prepare(`
      SELECT t.task_id, t.order_id, t.status, t.updated_at,
             t.last_error='budget_exhausted' AS limited, o.state,
             (SELECT stage FROM engine_events WHERE task_id=t.task_id ORDER BY sequence DESC LIMIT 1) AS stage
        FROM tasks t LEFT JOIN orders o ON o.id=t.order_id
       WHERE t.task_type LIKE 'engine:%'
       ORDER BY CASE WHEN t.status='running' THEN 0
                     WHEN t.status='blocked' OR o.state='WAITING_APPROVAL' THEN 1
                     WHEN t.status='queued' THEN 2 ELSE 3 END, t.updated_at DESC, t.task_id
       LIMIT 12`).all();
    result.recent = recent.map(row => ({
      id: /^[a-f0-9]{32}$/i.test(row.task_id) ? row.task_id.slice(0,8) : null,
      project: ['release-intake-bot','release-tabular-import','release-template-document','release-uptime-monitor','release-web-notes'].includes(row.order_id) ? row.order_id : null,
      status: row.state==='WAITING_APPROVAL' ? 'approval' : row.status==='blocked' && row.limited ? 'limit' :
        ['running','queued','blocked','done','dead','cancelled'].includes(row.status) ? row.status : 'unknown',
      stage: ['claimed','route','generate','verify','repair','package','ready','blocked','error'].includes(row.stage) ? row.stage : null,
      at: Number.isSafeInteger(row.updated_at) ? row.updated_at : null,
    }));
  } catch { /* Partial schemas may expose only aggregate counts. */ }
  return result;
}

function readDatabase(path, dailyCalls, validation=false) {
  if (!path || !isAbsolute(path)) return null;
  let db;
  try {
    db = new DatabaseSync(path, { readOnly: true });
    if (validation) return activity(db, dailyCalls);
    const controls = db.prepare("SELECT key,value FROM controls WHERE key IN ('paused','worker_heartbeat')").all();
    const stats = Object.fromEntries(controls.map(row => [row.key,row.value]));
    return {
      running: Date.now() / 1000 - Number(stats.worker_heartbeat ?? 0) < 60,
      paused: Number(stats.paused)===1,
      active: db.prepare("SELECT COUNT(*) AS count FROM tasks WHERE status IN ('queued','running')").get().count,
      ...activity(db, dailyCalls),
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
      const {projects,ideas,sources,trainingDatabase,trainingBot,trainingDailyCalls,trainingValidationDatabase} = await catalog();
      return {
        projects, ideas, sources, trainingBot,
        resources: await meters(),
        worker: readDatabase(trainingDatabase,trainingDailyCalls),
        validation: trainingValidationDatabase && trainingValidationDatabase!==trainingDatabase
          ? readDatabase(trainingValidationDatabase,trainingDailyCalls,true) : null,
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
