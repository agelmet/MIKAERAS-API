// Visits: anonymous daily counters for the owner's panel — no cookies, no IP, nothing that identifies a visitor.
import { store } from './orders.mjs';
import { sleep } from './shop.mjs';

const athensDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' });
export const EVENTS = ['pv', 'pd', 'atc', 'co'];   // visit · product opened · added to cart · checkout started

export async function bump(ev) {
  const add = {};
  for (const k of EVENTS) { const v = Math.min(Math.max(parseInt(ev && ev[k], 10) || 0, 0), k === 'pv' ? 1 : 20); if (v) add[k] = v; }
  if (!Object.keys(add).length) return false;
  const s = store(), key = 'stats/' + athensDay();
  for (let i = 0; i < 8; i++) {
    const r = await s.getWithMetadata(key, { type: 'json' });
    const cur = (r && r.data && typeof r.data === 'object') ? r.data : {};
    for (const k in add) cur[k] = (cur[k] || 0) + add[k];
    const w = r && r.etag ? await s.setJSON(key, cur, { onlyIfMatch: r.etag }) : await s.setJSON(key, cur, { onlyIfNew: true });
    if (w.modified) return true;
    await sleep(30 + Math.random() * 150);
  }
  return false;
}
export async function statDays(orders, n = 30) {
  const s = store(), days = [];
  for (let i = n - 1; i >= 0; i--) days.push(athensDay(Date.now() - i * 86400000));
  const got = await Promise.all(days.map((d) => s.get('stats/' + d, { type: 'json' }).catch(() => null)));
  return days.map((d, i) => {
    const o = (orders || []).filter((x) => x.status !== 'cancelled' && athensDay(new Date(x.at).getTime()) === d);
    return { d, pv: 0, pd: 0, atc: 0, co: 0, ...(got[i] || {}), orders: o.length, sum: Math.round(o.reduce((a, x) => a + (+x.total || 0), 0) * 100) / 100 };
  });
}
