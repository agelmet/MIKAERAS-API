// Keys can come from Netlify env vars OR be pasted once in the panel (Ρυθμίσεις → Σύνδεση, for Advon) — stored privately in Blobs,
// never readable back, and no redeploy needed (a Netlify env change needs a new deploy = 15 credits).
import { store } from './orders.mjs';
export const NAMES = ['STRIPE_SECRET_KEY', 'RESEND_API_KEY', 'GITHUB_TOKEN'];
const cache = {};
export async function secret(name) {
  if (process.env[name]) return process.env[name];
  if (name in cache) return cache[name];
  let v = null; try { v = await store().get('cfg/' + name, { type: 'json' }); } catch {}
  return (cache[name] = (v && v.k) || '');
}
export async function setSecret(name, k, info) { await store().setJSON('cfg/' + name, { k, ...info, at: new Date().toISOString() }); cache[name] = k; }
export async function secretInfo() {
  const out = {};
  for (const n of NAMES) {
    if (process.env[n]) { out[n] = { set: true, from: 'netlify' }; continue; }
    let v = null; try { v = await store().get('cfg/' + n, { type: 'json' }); } catch {}
    out[n] = v && v.k ? { set: true, from: 'panel', end: v.k.slice(-4), at: v.at, acct: v.acct, name: v.name, live: v.live, charges: v.charges } : { set: false };
  }
  return out;
}
