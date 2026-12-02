// Anonymous visit counters for the owner's panel. No cookies, no IP kept, nothing about the person — only «+1» on today's totals.
import { reply, preflight } from '../lib/shop.mjs';
import { bump } from '../lib/extra.mjs';
export default async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  if (/bot|crawl|spider|headless|preview|lighthouse/i.test(req.headers.get('user-agent') || '')) return reply(200, { ok: true });
  try { const b = JSON.parse((await req.text()).slice(0, 400) || '{}'); await bump(b.e || {}); } catch {}
  return reply(200, { ok: true });
};
