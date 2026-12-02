// The service address itself (mikaeras-shop.netlify.app) has nothing to show: anyone who opens it lands on the shop.
// The shop's address comes from products.json → settings.siteUrl, so it follows the live domain with no deploy.
import C from '../config.mjs';
import { loadShop, siteUrl } from '../lib/shop.mjs';
export default async () => {
  let u = C.shopUrls[0];
  try { u = siteUrl(await loadShop()); } catch {}
  return new Response('', { status: 302, headers: { Location: u.replace(/\/$/, '') + '/', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
};
