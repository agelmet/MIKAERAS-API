// Card payment: a secure Stripe page for the whole cart. Prices, discounts and shipping are recalculated here.
import C from '../config.mjs';
import { reply, preflight, loadShop, price, stripe, returnBase, absUrl, cleanCustomer, ip } from '../lib/shop.mjs';
import { limited } from '../lib/orders.mjs';
import { secret } from '../lib/secrets.mjs';

export default async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  if (!(await secret('STRIPE_SECRET_KEY'))) return reply(503, { error: 'Η πληρωμή με κάρτα δεν είναι διαθέσιμη αυτή τη στιγμή. Διαλέξτε IRIS ή αντικαταβολή.' });
  try {
    if (await limited('checkout', ip(req), 40)) return reply(429, { error: 'Πολλές προσπάθειες. Δοκιμάστε ξανά σε λίγο.' });
    const order = await req.json(); order.pay = 'card';
    const data = await loadShop();
    if (data.settings && data.settings.payments && data.settings.payments.card === false) throw new Error('Η πληρωμή με κάρτα δεν είναι διαθέσιμη.');
    const t = price(data, order);
    const c = cleanCustomer(order.customer);
    if (!c.name || !c.phone || !c.addr || !c.city || !c.zip || !c.email) throw new Error('Λείπουν στοιχεία αποστολής.');
    const back = returnBase(data, order.returnUrl);
    const items = JSON.stringify(t.lines.map((l) => ({ id: l.p.id, s: l.s, q: l.q, u: l.unit })));
    const meta = { shop: C.id, name: c.name, phone: c.phone, email: c.email, addr: c.addr, city: c.city, zip: c.zip, locker: c.locker, note: c.note.slice(0, 480),
      ship: t.shipName, shipId: t.shipId, disc: t.labels.join(' + ').slice(0, 200), code: String(order.code || '').toUpperCase().slice(0, 40) };
    (items.match(/.{1,490}/g) || []).slice(0, 9).forEach((ch, i) => { meta['items' + i] = ch; });
    const params = {
      mode: 'payment', locale: 'el', customer_email: c.email,
      success_url: `${back}/?order=success&sid={CHECKOUT_SESSION_ID}`, cancel_url: `${back}/?order=cancel`,
      client_reference_id: C.id, metadata: meta,
      payment_intent_data: { description: `${C.name} · ${c.name}`, metadata: { shop: C.id, name: c.name, phone: c.phone },
        shipping: { name: c.name, phone: c.phone, address: { line1: c.addr, city: c.city, postal_code: c.zip, country: 'GR' } } },
      line_items: t.lines.map((l) => ({ quantity: l.q, price_data: { currency: 'eur', unit_amount: Math.round(l.unit * 100),
        product_data: { name: `${l.p.name} — ${l.s}`, images: l.p.images && l.p.images[0] ? [absUrl(data, l.p.images[0])] : undefined } } })),
      shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', display_name: (t.ship ? '' : 'Δωρεάν · ') + t.shipName,
        fixed_amount: { amount: Math.round(t.ship * 100), currency: 'eur' } } }],
    };
    if (t.discount > 0) {
      const cp = await stripe('coupons', { amount_off: Math.round(t.discount * 100), currency: 'eur', duration: 'once', name: (t.labels.join(' + ') || 'Έκπτωση').slice(0, 40), max_redemptions: 1 });
      params.discounts = [{ coupon: cp.id }];
    }
    const s = await stripe('checkout/sessions', params);
    return reply(200, { url: s.url });
  } catch (e) {
    return reply(400, { error: e.message });
  }
};
