// The shop owner's panel: sign-in, orders, status changes, and publishing products.json / photos (no GitHub key on her phone).
import { reply, preflight, ip, ghGet, ghPut, loadShop, clean, changeStock } from '../lib/shop.mjs';
import { listOrders, getOrder, saveOrder, stats, rebuildIndex, removeOrder } from '../lib/orders.mjs';
import { login, check, rotate } from '../lib/auth.mjs';
import { customerUpdate, send } from '../lib/mail.mjs';
import { NAMES, setSecret, secretInfo } from '../lib/secrets.mjs';
import C from '../config.mjs';
import { statDays } from '../lib/extra.mjs';

/* A pasted key is checked against the real service before it is kept. */
async function verifyKey(name, k) {
  const get = (u, h) => fetch(u, { headers: h }).then(async (r) => ({ ok: r.ok, s: r.status, j: await r.json().catch(() => ({})) }));
  if (name === 'STRIPE_SECRET_KEY') {
    if (!/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(k)) throw new Error('Το κλειδί Stripe ξεκινά με sk_live_ (ή rk_live_).');
    const r = await get('https://api.stripe.com/v1/account', { Authorization: `Bearer ${k}` });
    if (!r.ok) throw new Error('Το Stripe δεν δέχτηκε το κλειδί: ' + ((r.j.error && r.j.error.message) || r.s));
    return { acct: r.j.id, name: (r.j.business_profile && r.j.business_profile.name) || (r.j.settings && r.j.settings.dashboard && r.j.settings.dashboard.display_name) || '', live: k.includes('_live_'), charges: !!r.j.charges_enabled };
  }
  if (name === 'GITHUB_TOKEN') {
    const r = await get(`https://api.github.com/repos/${C.repo}/contents/products.json?ref=${C.branch}`, { Authorization: `Bearer ${k}`, Accept: 'application/vnd.github+json', 'User-Agent': 'advon-shop' });
    if (!r.ok) throw new Error('Το GitHub δεν δέχτηκε το κλειδί (' + r.s + ').');
    return {};
  }
  if (name === 'RESEND_API_KEY') {
    if (!/^re_[A-Za-z0-9_]{10,}$/.test(k)) throw new Error('Το κλειδί Resend ξεκινά με re_.');
    return {};
  }
  throw new Error('unknown');
}

const FILE_OK = /^(products\.json|img\/p\/[a-z0-9][a-z0-9._-]{0,90}\.(webp|jpe?g|png|avif))$/;
const STATUS = ['open', 'shipped', 'delivered', 'cancelled'];
const PAY = ['paid', 'pending', 'on_delivery', 'refunded'];

export default async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  let b; try { b = await req.json(); } catch { return reply(400, { error: 'bad json' }); }
  const a = b.a;

  if (a === 'login') { const r = await login(b.code, ip(req)); return r.error ? reply(r.status, { error: r.error }) : reply(200, { token: r.token }); }
  if (!(await check(req))) return reply(401, { error: 'Η σύνδεση έληξε. Συνδεθείτε ξανά.' });

  try {
    if (a === 'orders') { const list = b.rebuild ? await rebuildIndex() : await listOrders(); return reply(200, { list, stats: stats(list) }); }
    if (a === 'stats') return reply(200, { days: await statDays(await listOrders(), 30) });
    if (a === 'remove') { const r = await removeOrder(+b.n); return r.error ? reply(r.status, { error: r.error }) : reply(200, { list: r.list, stats: stats(r.list) }); }
    if (a === 'order') { const o = await getOrder(+b.n); return o ? reply(200, { order: o }) : reply(404, { error: 'Δεν βρέθηκε' }); }

    if (a === 'update') {
      const o = await getOrder(+b.n); if (!o) return reply(404, { error: 'Δεν βρέθηκε' });
      const set = b.set || {}, notes = [], now = new Date().toISOString();
      let mailKind = null;
      if (set.tracking) o.tracking = { courier: clean(set.tracking.courier, 60), code: clean(set.tracking.code, 80), url: /^https:\/\//.test(set.tracking.url || '') ? clean(set.tracking.url, 400) : '' };
      if (set.payStatus && PAY.includes(set.payStatus) && set.payStatus !== o.pay.status) {
        o.pay.status = set.payStatus;
        notes.push({ paid: 'Σημειώθηκε ως πληρωμένη', pending: 'Σημειώθηκε ως απλήρωτη', on_delivery: 'Πληρωμή με αντικαταβολή', refunded: 'Επιστροφή χρημάτων' }[set.payStatus]);
        if (set.payStatus === 'paid' && o.pay.method !== 'card') mailKind = 'paid';
      }
      if (set.status && STATUS.includes(set.status) && set.status !== o.status) {
        const was = o.status; o.status = set.status;
        notes.push({ open: 'Ξανά προς αποστολή', shipped: 'Απεστάλη', delivered: 'Παραδόθηκε', cancelled: 'Ακυρώθηκε' }[set.status]);
        if (set.status !== 'open') mailKind = set.status;
        if (set.status === 'cancelled' && b.restock && !o.restocked) {
          try { await changeStock(o.lines.map((l) => ({ id: l.id, s: l.size, q: -l.q })), `Ακύρωση ${o.number}: επιστροφή τεμαχίων`); o.restocked = true; notes.push('Τα τεμάχια γύρισαν στο απόθεμα'); }
          catch (e) { notes.push('Τα τεμάχια ΔΕΝ γύρισαν στο απόθεμα — αλλάξτε τα από τα Προϊόντα'); }
        }
        if (was === 'cancelled' && set.status !== 'cancelled' && o.restocked) {
          try { await changeStock(o.lines.map((l) => ({ id: l.id, s: l.size, q: l.q })), `Επαναφορά ${o.number}`); o.restocked = false; } catch {}
        }
      }
      if (typeof set.memo === 'string') o.memo = clean(set.memo, 2000);
      notes.forEach((what) => o.history.push({ at: now, what }));
      let mailed = false;
      if (b.notify && mailKind && o.customer.email) {
        const data = await loadShop().catch(() => ({ settings: {} }));
        const r = await send(o.customer.email, customerUpdate(mailKind, o, data), (data.settings || {}).email);
        if (r.ok) { mailed = true; o.history.push({ at: now, what: `Email στην πελάτισσα: ${{ shipped: 'απεστάλη', delivered: 'παραδόθηκε', paid: 'πληρωμή ελήφθη', cancelled: 'ακύρωση' }[mailKind]}` }); }
      }
      await saveOrder(o);
      return reply(200, { order: o, mailed });
    }

    if (a === 'file-get') {
      if (!FILE_OK.test(b.path || '')) return reply(400, { error: 'path' });
      const f = await ghGet(b.path); return reply(200, f ? { content: f.content, sha: f.sha } : { content: null });
    }
    if (a === 'file-put') {
      if (!FILE_OK.test(b.path || '') || typeof b.content !== 'string') return reply(400, { error: 'path' });
      if (b.content.length > 5_500_000) return reply(413, { error: 'Η φωτογραφία είναι πολύ μεγάλη' });
      if (b.path === 'products.json') { try { const d = JSON.parse(Buffer.from(b.content, 'base64').toString('utf8')); if (!Array.isArray(d.products) || !d.settings) throw 0; } catch { return reply(400, { error: 'Το αρχείο δεν είναι σωστό' }); } }
      for (let i = 0; i < 4; i++) {
        const cur = await ghGet(b.path);
        try { await ghPut(b.path, b.content, clean(b.msg, 100) || 'Ενημέρωση από τον πίνακα', cur ? cur.sha : undefined); return reply(200, { ok: true }); }
        catch (e) { if (e.status !== 409 && e.status !== 422) throw e; }
      }
      return reply(409, { error: 'conflict' });
    }
    if (a === 'keys') return reply(200, { keys: await secretInfo() });
    if (a === 'key') {
      if (!NAMES.includes(b.name)) return reply(400, { error: 'name' });
      const k = String(b.value || '').trim();
      try { const info = await verifyKey(b.name, k); await setSecret(b.name, k, info); return reply(200, { keys: await secretInfo() }); }
      catch (e) { return reply(400, { error: e.message }); }
    }
    if (a === 'newcode') { const r = await rotate(b.code, ip(req)); return r.error ? reply(r.status, { error: r.error }) : reply(200, r); }
    return reply(400, { error: 'unknown action' });
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'Κάτι πήγε στραβά. Δοκιμάστε ξανά.' });
  }
};
