// What happens when an order is placed: number → stock → e-mails. Used by every payment method.
import C from '../config.mjs';
import { createOrder, listOrders, stats } from './orders.mjs';
import { changeStock, absUrl, r2, stripe, loadShop, cleanCustomer } from './shop.mjs';
import { customerConfirm, ownerNew, send } from './mail.mjs';

export function orderFromPrice(t, data, { customer, method, payStatus, code, stripeIds }) {
  return {
    at: new Date().toISOString(),
    status: 'open',
    pay: { method, status: payStatus, ...(stripeIds || {}) },
    customer,
    ship: { id: t.shipId, name: t.shipName, price: t.ship },
    lines: t.lines.map((l) => ({ id: l.p.id, name: l.p.name, size: l.s, q: l.q, unit: l.unit, img: absUrl(data, (l.p.images || [])[0] || '') })),
    sub: t.sub, discount: t.discount, discountLabel: t.labels.join(' + '), code: code || '', codFee: t.cod, total: t.total,
    history: [{ at: new Date().toISOString(), what: 'Νέα παραγγελία' }],
  };
}

/* stock first (so the shop never oversells), then the e-mails. Never throws: the order is already saved. */
export async function afterCreate(o, data) {
  let low = [];
  try {
    const after = await changeStock(o.lines.map((l) => ({ id: l.id, s: l.size, q: l.q })));
    if (after) {
      for (const l of o.lines) {
        const p = after.products.find((x) => x.id === l.id), z = p && p.sizes.find((x) => x.s === l.size);
        if (z && +z.q <= 1) low.push({ name: p.name, s: z.s, q: +z.q });
      }
      o.stockDone = true;
    }
  } catch (e) { console.error('stock', e.message); }
  let st = null; try { st = stats(await listOrders()); } catch {}
  const s = data.settings || {};
  const owner = process.env.ORDER_EMAIL || s.email;
  await Promise.all([
    send(owner, ownerNew(o, data, st, low), o.customer.email || undefined),
    o.customer.email ? send(o.customer.email, customerConfirm(o, data), s.email) : null,
  ]);
}

/* Card payments: recorded only after Stripe says "paid". Called by the webhook AND by the thank-you page — whichever comes first. */
export async function finalizeCard(sessionId) {
  if (!/^cs_(live|test)_[A-Za-z0-9]+$/.test(String(sessionId || ''))) throw new Error('bad session');
  const s = await stripe(`checkout/sessions/${sessionId}`, null, 'GET');
  const m = s.metadata || {};
  if (m.shop !== C.id) throw new Error('not this shop');
  if (s.payment_status !== 'paid') return { pending: true };
  const items = JSON.parse(Object.keys(m).filter((k) => /^items\d$/.test(k)).sort().map((k) => m[k]).join('') || '[]');
  let data; try { data = await loadShop(); } catch { data = { settings: {}, products: [] }; }
  const P = data.products || [];
  const customer = cleanCustomer({ name: m.name, phone: m.phone, email: (s.customer_details && s.customer_details.email) || m.email, addr: m.addr, city: m.city, zip: m.zip, locker: m.locker, note: m.note });
  const lines = items.map((i) => { const p = P.find((x) => x.id === i.id) || {}; return { id: i.id, name: p.name || i.id, size: i.s, q: +i.q, unit: +i.u, img: absUrl(data, (p.images || [])[0] || '') }; });
  const td = s.total_details || {};
  const o = {
    at: new Date((s.created || Date.now() / 1000) * 1000).toISOString(), status: 'open',
    pay: { method: 'card', status: 'paid', session: s.id, pi: s.payment_intent || '' },
    customer, ship: { id: m.shipId || '', name: m.ship || 'Αποστολή', price: r2((td.amount_shipping || 0) / 100) },
    lines, sub: r2((s.amount_subtotal || 0) / 100), discount: r2((td.amount_discount || 0) / 100), discountLabel: m.disc || '', code: m.code || '',
    codFee: 0, total: r2((s.amount_total || 0) / 100), history: [{ at: new Date().toISOString(), what: 'Πληρώθηκε με κάρτα (Stripe)' }],
  };
  const { order, existed } = await createOrder(o, s.id);
  if (!existed) await afterCreate(order, data);
  return { order };
}
