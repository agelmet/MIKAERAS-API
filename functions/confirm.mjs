// Thank-you page after a card payment: returns the order number (and records the order if the webhook hasn't yet).
import { reply, preflight } from '../lib/shop.mjs';
import { finalizeCard } from '../lib/flow.mjs';

export default async (req) => {
  const pf = preflight(req); if (pf) return pf;
  try {
    const sid = new URL(req.url).searchParams.get('sid');
    const r = await finalizeCard(sid);
    if (r.pending) return reply(202, { pending: true });
    return reply(200, { orderId: r.order.number, total: r.order.total, pay: 'card' });
  } catch (e) { return reply(400, { error: 'not found' }); }
};
