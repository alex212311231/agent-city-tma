'use strict';

const { get } = require('node:https');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const moexCertificate = join(__dirname, '../../runtime/moex-iss-ca.pem');



const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });
const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero',
});
const mailDate = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Yekaterinburg',
});

class SourceError extends Error {}

async function json(url) {
  if (url.origin !== 'https://iss.moex.com') throw new Error('Unexpected ISS origin.');
  let ca;
  try { ca = await readFile(moexCertificate); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const headers = { Accept: 'application/json' };
  const signal = AbortSignal.timeout(11000);
  if (!ca) {
    const response = await fetch(url, { headers, signal, redirect: 'error' });
    if (response.status === 429) throw new SourceError('Источник ограничил частоту запросов.');
    if (!response.ok) throw new Error('Source request failed.');
    return response.json();
  }
  return new Promise((resolve, reject) => {
    const request = get(url, { ca, headers, signal }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        return reject(response.statusCode === 429
          ? new SourceError('Источник ограничил частоту запросов.')
          : new Error('Source request failed.'));
      }
      const chunks = [];
      let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > 1024 * 1024) response.destroy(new Error('ISS response too large.'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch (error) { reject(error); }
      });
    });
    request.on('error', reject);
  });
}

function blockRows(block) {
  if (!Array.isArray(block?.columns) || !Array.isArray(block.data)) throw new Error('Invalid ISS response.');
  return block.data.map((row) => Object.fromEntries(block.columns.map((column, index) => [column, row[index]])));
}

async function moex() {
  const tickers = Array.from(new Set((process.env.AI_HUB_MOEX_TICKERS || 'SBER,GAZP,LKOH,YDEX')
    .toUpperCase().split(',').map((ticker) => ticker.trim()).filter((ticker) => /^[A-Z0-9]{1,12}$/.test(ticker)))).slice(0, 12);
  if (!tickers.length) throw new SourceError('Добавьте тикеры в настройки MOEX.');
  const url = new URL('https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities.json');
  url.search = new URLSearchParams({
    'iss.meta': 'off',
    'iss.only': 'securities,marketdata',
    securities: tickers.join(','),
    'securities.columns': 'SECID,SHORTNAME,PREVPRICE',
    'marketdata.columns': 'SECID,LAST',
  });
  const payload = await json(url);
  const securities = new Map(blockRows(payload.securities).map((row) => [row.SECID, row]));
  const market = new Map(blockRows(payload.marketdata).map((row) => [row.SECID, row]));
  const rows = tickers.map((ticker) => {
    const security = securities.get(ticker);
    const quote = market.get(ticker);
    const latest = quote?.LAST;
    const previous = security?.PREVPRICE;
    const day = Number.isFinite(latest) && Number.isFinite(previous) && previous > 0
      ? (latest - previous) / previous : null;
    const change = Number.isFinite(day) ? ' · ' + percent.format(day) : '';
    const prior = Number.isFinite(previous) ? rubles.format(previous) + ' · пред. сессия' : '—';
    return {
      title: ticker,
      detail: security?.SHORTNAME || '',
      value: Number.isFinite(latest) ? rubles.format(latest) + change : prior,
      tone: day > 0 ? 'up' : day < 0 ? 'down' : undefined,
    };
  });
  return { status: 'ok', message: 'Котировки MOEX ISS поступают с задержкой.', rows };
}

async function withInbox(read) {
  const user = process.env.AI_HUB_IMAP_USER;
  const pass = process.env.AI_HUB_IMAP_PASSWORD;
  if (!user || !pass) return null;

  let ImapFlow;
  try { ({ ImapFlow } = require('imapflow')); }
  catch { throw new SourceError('Установите модуль IMAP командой npm install.'); }
  const client = new ImapFlow({
    host: process.env.AI_HUB_IMAP_HOST || 'imap.mail.ru',
    port: 993,
    secure: true,
    auth: { user, pass },
    logger: false,
    disableAutoIdle: true,
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 9000,
  });
  client.on('error', () => { /* Connection errors are reported through the source status. */ });
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX', { readOnly: true });
    try {
      const terms = [...new Set((process.env.AI_HUB_MAIL_KEYWORDS || '').split(',').map(s => s.trim()).filter(Boolean))];
      const rules = [{ flagged: true }, ...terms.flatMap(term => [{ subject: term }, { from: term }])];
      return await read(client, rules);
    } finally {
      lock.release();
    }
  } finally {
    client.close();
  }
}

async function pollImportantMail(cursor) {
  return withInbox(async (client, rules) => {
    const { uidValidity, uidNext } = client.mailbox;
    if (!uidValidity || !Number.isSafeInteger(uidNext) || uidNext < 1) {
      throw new SourceError('IMAP не вернул позицию входящих.');
    }
    const next = { uidValidity: String(uidValidity), lastUid: uidNext - 1 };
    if (cursor?.uidValidity !== next.uidValidity || !Number.isInteger(cursor.lastUid)) {
      return { cursor: next, count: 0 };
    }
    if (next.lastUid <= cursor.lastUid) return { cursor, count: 0 };
    const found = await client.search({
      uid: (cursor.lastUid + 1) + ':' + next.lastUid,
      seen: false,
      or: rules,
    }, { uid: true });
    if (!Array.isArray(found)) throw new SourceError('Поиск важной почты не завершился.');
    return { cursor: next, count: found.length };
  });
}

async function mail() {
  return await withInbox(async (client, rules) => {
    const important = await client.search({ or: rules }, { uid: true });
    if (!Array.isArray(important)) throw new Error('Mail search failed.');
    const uids = important.sort((a, b) => b - a).slice(0, 6);
    const data = uids.length
      ? await client.fetchAll(uids, { envelope: true, flags: true, internalDate: true }, { uid: true }) : [];
    data.sort((a, b) => b.uid - a.uid);
    const rows = data.map((item) => {
      const envelope = item.envelope || {};
      const sender = envelope.from?.[0]?.name || envelope.from?.[0]?.address || '';
      const date = item.internalDate;
      const detail = [sender, date instanceof Date && Number.isFinite(+date) ? mailDate.format(date) : '']
        .filter(Boolean).join(' · ').slice(0, 150);
      return {
        title: (envelope.subject || 'Без темы').slice(0, 180),
        detail,
        value: [item.flags.has('\\Flagged') ? 'Важное' : 'По правилу Радара', item.flags.has('\\Seen') ? 'Прочитано' : 'Новое']
          .filter(Boolean).join(' · '),
      };
    });
    return {
      status: rows.length ? 'ok' : 'empty',
      message: rows.length ? 'Письма со звёздочкой или совпадением в теме или отправителе.' : 'Писем по правилам важности нет.',
      rows,
    };
  }) ?? { status: 'unconfigured', message: 'Подключите входящую почту по IMAP.', rows: [] };
}

const loaders = {
  mail: { load: mail, ttl: 90000, refreshAfter: 30000, unavailable: 'Не удалось прочитать входящие по IMAP.' },
  moex: { load: moex, ttl: 60000, refreshAfter: 20000, unavailable: 'MOEX ISS временно недоступен.' },
};
const cache = new Map();

function getCard(id, refresh) {
  const { load, ttl, refreshAfter, unavailable } = loaders[id];
  const entry = cache.get(id);
  if (entry?.pending) return entry.pending;
  const maxAge = refresh || entry?.value?.status === 'error' ? refreshAfter : ttl;
  if (entry && Date.now() - entry.checked < maxAge) return entry.value;

  const pending = (async () => {
    let value;
    try {
      value = await load();
      if (!value.updatedAt && value.status !== 'unconfigured') value.updatedAt = new Date().toISOString();
    } catch (error) {
      const message = error instanceof SourceError ? error.message : unavailable;
      value = {
        ...entry?.value,
        rows: entry?.value.rows || [],
        status: 'error',
        message: message + (entry?.value.rows?.length ? ' Показан последний снимок.' : ''),
      };
    }
    cache.set(id, { value, checked: Date.now() });
    return value;
  })();
  cache.set(id, { pending });
  return pending;
}

module.exports = { getCard, loaders, pollImportantMail };
