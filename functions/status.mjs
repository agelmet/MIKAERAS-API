// Which payment methods can run right now. Card shows only when Stripe is connected AND the Stripe account can take payments
// (a new account cannot until the owner finishes Stripe's verification — re-checked at most every 10 minutes).
import { reply, preflight } from '../lib/shop.mjs';
import { secret } from '../lib/secrets.mjs';
import { store } from '../lib/orders.mjs';

async function cardReady() {
  const k = await secret('STRIPE_SECRET_KEY'); if (!k) return false;
  if (process.env.STRIPE_SECRET_KEY) return true;
  const s = store(); const v = (await s.get('cfg/STRIPE_SECRET_KEY', { type: 'json' })) || {};
  if (v.charges) return true;
  if (v.checked && Date.now() - v.checked < 600000) return false;
  try {
    const r = await fetch('https://api.stripe.com/v1/account', { headers: { Authorization: `Bearer ${k}` } }); const j = await r.json();
    v.charges = !!(r.ok && j.charges_enabled); v.checked = Date.now(); await s.setJSON('cfg/STRIPE_SECRET_KEY', v); return v.charges;
  } catch { return false; }
}
export default async (req) => preflight(req) || reply(200, { card: await cardReady(), mail: !!(await secret('RESEND_API_KEY')), stock: !!(await secret('GITHUB_TOKEN')), track: true });
