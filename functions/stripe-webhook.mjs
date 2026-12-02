// Stripe → "a payment finished". We never trust the message itself: the session is read back from Stripe with the secret key.
import { finalizeCard } from '../lib/flow.mjs';

export default async (req) => {
  let ev; try { ev = JSON.parse(await req.text()); } catch { return new Response('bad json', { status: 400 }); }
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(ev.type)) return new Response('ignored');
  try { const r = await finalizeCard(ev.data && ev.data.object && ev.data.object.id); return new Response(r.order ? 'ok ' + r.order.number : 'pending'); }
  catch (e) { if (/not this shop|bad session/.test(e.message)) return new Response('ignored'); console.error(e); return new Response('retry', { status: 500 }); }
};
