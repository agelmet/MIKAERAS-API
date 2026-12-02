// IRIS and cash on delivery: the order is recorded at once (#0001 …), stock lowers, both e-mails go out.
import { reply, preflight, loadShop, price, cleanCustomer, ip } from '../lib/shop.mjs';
import { createOrder, limited } from '../lib/orders.mjs';
import { orderFromPrice, afterCreate } from '../lib/flow.mjs';

export default async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  try {
    const order = await req.json();
    if (order.website) return reply(200, { ok: true, orderId: '#0000' });             // honeypot: bots fill every field
    if (await limited('order', ip(req), 8)) return reply(429, { error: 'Πολλές παραγγελίες από αυτή τη σύνδεση. Δοκιμάστε ξανά σε λίγο ή στείλτε μας email.' });
    order.pay = order.pay === 'iris' ? 'iris' : 'cod';
    const data = await loadShop();
    const pay = (data.settings && data.settings.payments) || {};
    if (order.pay === 'cod' && !pay.cod) throw new Error('Η αντικαταβολή δεν είναι διαθέσιμη.');
    if (order.pay === 'iris' && (!pay.iris || !String(pay.irisId || '').trim())) throw new Error('Η πληρωμή IRIS δεν είναι διαθέσιμη.');
    const c = cleanCustomer(order.customer);
    if (!c.name || !c.phone || !c.addr || !c.city || !c.zip) throw new Error('Λείπουν στοιχεία αποστολής.');
    if ((c.phone.match(/\d/g) || []).length < 10) throw new Error('Ελέγξτε τον αριθμό τηλεφώνου.');
    if (c.email && !/^\S+@\S+\.\S+$/.test(c.email)) throw new Error('Ελέγξτε το email σας.');
    const t = price(data, order);
    const o = orderFromPrice(t, data, { customer: c, method: order.pay, payStatus: order.pay === 'iris' ? 'pending' : 'on_delivery', code: String(order.code || '').toUpperCase() });
    const { order: saved } = await createOrder(o);
    await afterCreate(saved, data);
    return reply(200, { ok: true, orderId: saved.number, n: saved.n, total: saved.total });
  } catch (e) {
    return reply(400, { error: e.message });
  }
};
