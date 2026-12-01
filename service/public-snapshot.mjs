import { readFile, writeFile } from 'node:fs/promises';
import { publicGrantStatus } from './host/grants/monitor.mjs';
import sources from './sources.cjs';

const target = process.argv[2];
if (!target) throw new Error('Public snapshot output path is required');
const previous = await readFile(target, 'utf8').then(JSON.parse).catch(() => ({}));
const old = id => previous.cards?.find(card => card.id === id);
const now = new Date().toISOString();
const [grants, quotes] = await Promise.allSettled([publicGrantStatus(), sources.loaders.moex.load()]);
const checks = grants.status === 'fulfilled' ? grants.value : [];
for (const section of checks) {
  if (section.error) console.warn('Grant check:', section.label, String(section.error).replace(/[^a-zA-Z0-9_ :.-]/g, '').slice(0,100));
}
const previousRadar = old('radar');
const hasChecks = checks.some(section => section.available !== null);
const radar = hasChecks ? {
  id: 'radar', title: 'Радар', source: 'Гранты Президента РФ',
  status: checks.some(section => section.available === null) ? 'partial' : 'ok',
  updatedAt: now,
  items: checks.map(({ label, available }) => ({
    label,
    value: available === true ? 'Список опубликован' :
      available === false ? 'Публикации пока нет' : 'Раздел временно недоступен',
    detail: '2026/27 учебный год',
  })),
} : {
  id: 'radar', title: 'Радар', source: 'Гранты Президента РФ',
  ...(previousRadar ?? {}), status: previousRadar?.items?.length ? 'stale' : 'unavailable',
  lastAttemptAt: now,
  message: 'Из облака официальный сайт не ответил. Показан итог последней успешной проверки.',
};
const previousMoex = old('moex');
const market = quotes.status === 'fulfilled' && quotes.value.rows.some(row => row.value !== '—') ? {
  id: 'moex', title: 'MOEX', source: 'MOEX ISS', status: 'ok', updatedAt: now,
  message: 'Снимок котировок с задержкой.',
  items: quotes.value.rows.map(({ title, value, detail }) => ({ label: title, value, detail })),
} : {
  id: 'moex', title: 'MOEX', source: 'MOEX ISS',
  ...(previousMoex ?? {}), status: previousMoex?.items?.length ? 'stale' : 'unavailable',
  message: 'Биржа не ответила на последнюю проверку.',
};
await writeFile(target, JSON.stringify({ cards: [radar, market] }, null, 2) + '\n');
console.log('Public snapshot:', radar.status, market.status);
