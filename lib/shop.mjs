import crypto from 'node:crypto';
import C from '../config.mjs';
import { secret } from './secrets.mjs';

export const env = (k, d = '') => process.env[k] || d;
export const r2 = (n) => Math.round((+n || 0) * 100) / 100;
export const eur = (n) => r2(n).toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Bearer tokens only (no cookies), so an open CORS policy is safe here. */
export const H = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};
export const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: H });
export const preflight = (req) => (req.method === 'OPTIONS' ? new Response('', { headers: H }) : null);

/* ---------- GitHub (the shop's products.json lives in the repo) ---------- */
const GH = async () => ({ Authorization: `Bearer ${await secret('GITHUB_TOKEN')}`, Accept: 'application/vnd.github+json', 'User-Agent': 'advon-shop' });
const ghUrl = (path) => `https://api.github.com/repos/${C.repo}/contents/${path}`;
export async function ghGet(path) {
  const r = await fetch(`${ghUrl(path)}?ref=${C.branch}&t=${Date.now()}`, { headers: await GH() });
  if (r.status === 404) return null;
  if (!r.ok) { const e = new Error('GitHub read ' + r.status); e.status = r.status; throw e; }
  return r.json();
}
export async function ghPut(path, base64, message, sha) {
  const r = await fetch(ghUrl(path), { method: 'PUT', headers: await GH(), body: JSON.stringify({ message, branch: C.branch, sha, content: base64 }) });
  if (!r.ok) { const e = new Error('GitHub write ' + r.status); e.status = r.status; throw e; }
  return r.json();
}

export async function loadShop() {
  if (await secret('GITHUB_TOKEN')) {
    try { const f = await ghGet('products.json'); if (f) return JSON.parse(Buffer.from(f.content, 'base64').toString('utf8')); } catch {}
  }
  const r = await fetch(`https://raw.githubusercontent.com/${C.repo}/${C.branch}/products.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('Το κατάστημα δεν απαντά. Δοκιμάστε ξανά σε λίγο.');
  return r.json();
}
export const siteUrl = (data) => String((data && data.settings && data.settings.siteUrl) || C.shopUrls[0]).replace(/\/$/, '');
export const absUrl = (data, src) => { try { return new URL(src, siteUrl(data) + '/').href; } catch { return ''; } };
/* Return address after a card payment: only one of the shop's own addresses. */
export function returnBase(data, wanted) {
  const ok = [...C.shopUrls, siteUrl(data)].map((u) => u.replace(/\/$/, ''));
  const w = String(wanted || '').replace(/[?#].*$/, '').replace(/\/(index\.html)?$/, '');
  return ok.find((u) => w === u || w === u.replace('https://www.', 'https://') || w.replace('https://www.', 'https://') === u) || siteUrl(data);
}

/* ---------- prices: same rules as the shop page; always from products.json, never from the browser ---------- */
const live = (dt) => !dt || new Date(dt).getTime() > Date.now();
export function unitPrice(p, s) {
  if (p.sale && p.sale < p.price && live(p.saleEnds)) return p.sale;
  const sw = s.sitewide;
  if (sw && sw.active && live(sw.ends) && sw.percent > 0) return r2(p.price * (100 - sw.percent) / 100);
  return p.price;
}
const codeHash = (t) => crypto.pbkdf2Sync(t, 'mikaeras-codes-v1', 150000, 32, 'sha256').toString('hex');

export function price(data, order) {
  const s = data.settings || {};
  const lines = [];
  for (const it of order.items || []) {
    const p = (data.products || []).find((x) => x.id === it.id && x.active !== false);
    if (!p) throw new Error('Ένα προϊόν δεν είναι πια διαθέσιμο. Ανανεώστε τη σελίδα.');
    const size = (p.sizes || []).find((z) => z.s === it.s);
    const q = Math.max(1, Math.floor(+it.q || 0));
    if (!size || +size.q < q) throw new Error(`Το «${p.name}» (${it.s}) δεν έχει πια αρκετά τεμάχια.`);
    lines.push({ p, s: it.s, q, unit: unitPrice(p, s) });
  }
  if (!lines.length) throw new Error('Το καλάθι είναι άδειο.');
  const items = lines.reduce((a, l) => a + l.q, 0);
  const sub = r2(lines.reduce((a, l) => a + l.unit * l.q, 0));
  let auto = 0; const labels = [];
  const qd = s.qtyDiscount;
  if (qd && qd.active && items >= (qd.min || 2) && qd.percent > 0) { auto = r2(sub * qd.percent / 100); labels.push(`${qd.min}+ κομμάτια −${qd.percent}%`); }
  let codeAmt = 0, freeShip = false;
  if (order.code) {
    const h = codeHash(String(order.code).trim().toUpperCase());
    const c = (s.codes || []).find((x) => x.h === h && x.active !== false && live(x.ends));
    const base = sub - auto;
    if (c && !(c.min && base < c.min)) {
      if (c.type === 'percent') codeAmt = r2(base * c.value / 100);
      else if (c.type === 'amount') codeAmt = Math.min(base, c.value);
      else if (c.type === 'freeship') freeShip = true;
      labels.push(`Κωδικός ${String(order.code).trim().toUpperCase()}`);
    }
  }
  const after = Math.max(0, r2(sub - auto - codeAmt));
  const methods = (s.shippingMethods || []).filter((m) => m.active !== false);
  const sm = methods.find((m) => m.id === order.ship) || methods[0] || { id: 'std', name: 'Αποστολή', price: s.shippingCost ?? 4 };
  const ship = after >= (s.freeShipping ?? 69) || freeShip ? 0 : r2(+sm.price || 0);
  const cod = order.pay === 'cod' ? r2((s.payments && s.payments.codFee) || 0) : 0;
  return { lines, sub, discount: r2(auto + codeAmt), labels, ship, shipName: sm.name, shipId: sm.id, cod, total: r2(after + ship + cod), settings: s };
}

/* ---------- stock: lower (or, with negative q, give back) in products.json on GitHub — the shop updates itself, 0 Netlify credits ---------- */
export async function changeStock(items, message = 'Πώληση: ενημέρωση τεμαχίων') {
  if (!(await secret('GITHUB_TOKEN')) || !items.length) return false;
  for (let attempt = 0; attempt < 5; attempt++) {
    const f = await ghGet('products.json');
    const data = JSON.parse(Buffer.from(f.content, 'base64').toString('utf8'));
    for (const it of items) {
      const p = (data.products || []).find((x) => x.id === it.id);
      const z = p && (p.sizes || []).find((x) => x.s === it.s);
      if (z) z.q = Math.max(0, (+z.q || 0) - (+it.q || 0));
    }
    try { await ghPut('products.json', Buffer.from(JSON.stringify(data, null, 1)).toString('base64'), message, f.sha); return data; }
    catch (e) { if (e.status !== 409 && e.status !== 422) throw e; await sleep(300 + attempt * 300); }
  }
  return false;
}

/* ---------- Stripe (plain HTTPS, no library) ---------- */
function form(params) {
  const body = new URLSearchParams();
  const add = (k, v) => {
    if (v === undefined || v === null || v === '') return;
    if (Array.isArray(v)) v.forEach((vv, i) => add(`${k}[${i}]`, vv));
    else if (typeof v === 'object') Object.entries(v).forEach(([kk, vv]) => add(`${k}[${kk}]`, vv));
    else body.append(k, String(v));
  };
  Object.entries(params).forEach(([k, v]) => add(k, v));
  return body;
}
export async function stripe(path, params, method = 'POST') {
  const url = `https://api.stripe.com/v1/${path}`;
  const r = await fetch(method === 'GET' && params ? `${url}?${form(params)}` : url, {
    method, headers: { Authorization: `Bearer ${await secret('STRIPE_SECRET_KEY')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'POST' ? form(params || {}) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw new Error((j.error && j.error.message) || 'Stripe error');
  return j;
}

/* ---------- small helpers ---------- */
export const clean = (v, n = 200) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
export function cleanCustomer(c = {}) {
  return { name: clean(c.name, 120), phone: clean(c.phone, 40), email: clean(c.email, 160).toLowerCase(), addr: clean(c.addr, 200),
    city: clean(c.city, 80), zip: clean(c.zip, 12), locker: clean(c.locker, 160), note: clean(c.note, 600) };
}
export const ip = (req) => (req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
