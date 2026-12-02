// Orders live in Netlify Blobs (private to this Netlify project — never in the public GitHub repo).
// o/000001 = full order · meta/index = list for the panel · claim/<stripe session> = "already recorded" marker.
import { getStore } from '@netlify/blobs';
import C from '../config.mjs';
import { sleep } from './shop.mjs';

let _s = null;
export const store = () => (_s ||= getStore({ name: 'orders', consistency: 'strong' }));
export const _setStore = (s) => { _s = s; }; // tests only

export const fmtNo = (n) => '#' + String(n).padStart(4, '0');
const key = (n) => 'o/' + String(n).padStart(6, '0');

export function summarize(o) {
  return { n: o.n, number: o.number, at: o.at, name: o.customer.name, city: o.customer.city, total: o.total,
    method: o.pay.method, payStatus: o.pay.status, status: o.status, qty: o.lines.reduce((a, l) => a + l.q, 0),
    thumb: (o.lines[0] && o.lines[0].img) || '', ship: o.ship.name };
}

async function indexUpsert(o) {
  const s = store();
  for (let i = 0; i < 12; i++) {
    const r = await s.getWithMetadata('meta/index', { type: 'json' });
    const list = (r && Array.isArray(r.data)) ? r.data : [];
    const row = summarize(o), k = list.findIndex((x) => x.n === o.n);
    if (k >= 0) list[k] = row; else list.push(row);
    const w = r && r.etag ? await s.setJSON('meta/index', list, { onlyIfMatch: r.etag }) : await s.setJSON('meta/index', list, { onlyIfNew: true });
    if (w.modified) return true;
    await sleep(80 + Math.random() * 250);
  }
  return false;
}

export async function getOrder(n) { return store().get(key(n), { type: 'json' }); }
export async function saveOrder(o) { await store().setJSON(key(o.n), o); await indexUpsert(o); return o; }

/* Gives the order the next free number (#0001, #0002 …). Two orders at the same second can never get the same number:
   each number is claimed with an "only if new" write. With `claim` (a Stripe session id) the same payment is recorded once. */
export async function createOrder(o, claim) {
  const s = store();
  if (claim) {
    const ck = 'claim/' + claim;
    const c = await s.setJSON(ck, { at: Date.now() }, { onlyIfNew: true });
    if (!c.modified) {
      for (let i = 0; i < 25; i++) {
        const v = await s.get(ck, { type: 'json' });
        if (v && v.n) return { order: await getOrder(v.n), existed: true };
        if (v && Date.now() - v.at > 45000) break;          // a crashed attempt: take over
        await sleep(400);
      }
      const v = await s.get(ck, { type: 'json' });
      if (v && v.n) return { order: await getOrder(v.n), existed: true };
      await s.setJSON(ck, { at: Date.now() });
    }
  }
  const last = (await s.get('meta/last', { type: 'json' })) || (C.firstNumber - 1);
  let n = Math.max(last + 1, C.firstNumber);
  for (let i = 0; ; i++, n++) {
    o.n = n; o.number = fmtNo(n);
    const w = await s.setJSON(key(n), o, { onlyIfNew: true });
    if (w.modified) break;
    if (i > 500) throw new Error('numbering');
  }
  const cur = (await s.get('meta/last', { type: 'json' })) || 0;
  if (n > cur) await s.setJSON('meta/last', n);
  if (claim) await s.setJSON('claim/' + claim, { n, at: Date.now() });
  await indexUpsert(o);
  return { order: o, existed: false };
}

export async function listOrders() {
  const s = store();
  let list = await s.get('meta/index', { type: 'json' });
  if (!Array.isArray(list)) list = [];
  return list.sort((a, b) => b.n - a.n);
}
/* Removes a CANCELLED order for good (a test order, a mistake). If it was the newest one, its number becomes free again,
   so a shop that only had test orders starts from #0001. Stock is not touched here — cancelling already gave the pieces back. */
export async function removeOrder(n) {
  const s = store(); const o = await s.get(key(n), { type: 'json' });
  if (!o) return { error: 'Δεν βρέθηκε', status: 404 };
  if (o.status !== 'cancelled') return { error: 'Ακυρώστε πρώτα την παραγγελία.', status: 400 };
  await s.delete(key(n));
  const list = await rebuildIndex();
  const last = (await s.get('meta/last', { type: 'json' })) || 0;
  if (n >= last) await s.setJSON('meta/last', list.reduce((m, x) => Math.max(m, x.n), C.firstNumber - 1));
  return { list };
}
export async function rebuildIndex() {
  const s = store(); const { blobs } = await s.list({ prefix: 'o/' });
  const list = [];
  for (const b of blobs) { const o = await s.get(b.key, { type: 'json' }); if (o) list.push(summarize(o)); }
  await s.setJSON('meta/index', list);
  return list.sort((a, b) => b.n - a.n);
}

/* Sales today / this month (Athens time), for the owner's e-mail and the panel. Cancelled orders don't count. */
const athensDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' });
export function stats(list, now = Date.now()) {
  const today = athensDay(now), month = today.slice(0, 7);
  const ok = list.filter((o) => o.status !== 'cancelled');
  const sum = (a) => Math.round(a.reduce((x, o) => x + (+o.total || 0), 0) * 100) / 100;
  const t = ok.filter((o) => athensDay(o.at) === today), m = ok.filter((o) => athensDay(o.at).slice(0, 7) === month);
  return { todayCount: t.length, todaySum: sum(t), monthCount: m.length, monthSum: sum(m), allCount: ok.length, allSum: sum(ok),
    toShip: ok.filter((o) => o.status === 'open' && o.payStatus !== 'pending').length, awaiting: ok.filter((o) => o.status === 'open' && o.payStatus === 'pending').length };
}

/* Simple abuse guard: at most `max` actions per IP per hour. */
export async function limited(kind, ipAddr, max) {
  const s = store(); const k = `rl/${kind}/${new Date().toISOString().slice(0, 13)}/${ipAddr}`;
  const v = ((await s.get(k, { type: 'json' })) || 0) + 1;
  await s.setJSON(k, v);
  return v > max;
}
