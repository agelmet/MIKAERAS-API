// Which payment methods can run right now (the shop hides card payment until Stripe is connected).
import { reply, preflight, env } from '../lib/shop.mjs';
export default async (req) => preflight(req) || reply(200, { card: !!env('STRIPE_SECRET_KEY'), mail: !!env('RESEND_API_KEY'), stock: !!env('GITHUB_TOKEN') });
