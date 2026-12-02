// Panel sign-in: a 16-character code (≈80 bits). Only its PBKDF2 hash is public (pass.mjs); a newer one in Blobs overrides it.
// Correct code → signed session token (HMAC, secret created on first use and kept only in Blobs). 10 wrong codes / hour / IP → locked for the hour.
import crypto from 'node:crypto';
import PASS from './pass.mjs';
import C from '../config.mjs';
import { store } from './orders.mjs';
import { sleep } from './shop.mjs';

const ITER = 600000;
const b64u = (b) => Buffer.from(b).toString('base64url');
const derive = (code, salt) => crypto.pbkdf2Sync(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ''), Buffer.from(salt, 'hex'), ITER, 32, 'sha256');

async function current() { return (await store().get('auth/pass', { type: 'json' })) || PASS; }
async function secret() {
  const s = store();
  let v = await s.get('auth/secret', { type: 'json' });
  if (!v) { await s.setJSON('auth/secret', { k: crypto.randomBytes(32).toString('hex') }, { onlyIfNew: true }); v = await s.get('auth/secret', { type: 'json' }); }
  return Buffer.from(v.k, 'hex');
}
const sign = (k, data) => crypto.createHmac('sha256', k).update(data).digest('base64url');

export function newCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L
  let c = ''; const r = crypto.randomBytes(16);
  for (let i = 0; i < 16; i++) c += A[r[i] % A.length];
  return c.match(/.{4}/g).join('-');
}
export function hashCode(code) { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: derive(code, salt).toString('hex') }; }

export async function login(code, ipAddr) {
  const s = store(); const fk = `auth/fails/${new Date().toISOString().slice(0, 13)}/${ipAddr}`;
  const fails = (await s.get(fk, { type: 'json' })) || 0;
  if (fails >= 10) return { error: 'Πολλές λάθος προσπάθειες. Δοκιμάστε ξανά σε μία ώρα.', status: 429 };
  const p = await current();
  const ok = crypto.timingSafeEqual(derive(code || '', p.salt), Buffer.from(p.hash, 'hex'));
  if (!ok) { await s.setJSON(fk, fails + 1); await sleep(700); return { error: 'Λάθος κωδικός. Δοκιμάστε ξανά.', status: 401 }; }
  const payload = b64u(JSON.stringify({ exp: Date.now() + C.sessionDays * 864e5, v: p.hash.slice(0, 12) }));
  return { token: `${payload}.${sign(await secret(), payload)}` };
}

export async function check(req) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const [payload, sig] = t.split('.');
  if (!payload || !sig) return false;
  const good = sign(await secret(), payload);
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return false;
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const p = await current();
    return d.exp > Date.now() && d.v === p.hash.slice(0, 12);   // a new code signs every device out
  } catch { return false; }
}

export async function rotate(oldCode, ipAddr) {
  const r = await login(oldCode, ipAddr);
  if (r.error) return r;
  const code = newCode();
  await store().setJSON('auth/pass', hashCode(code));
  const again = await login(code, ipAddr);
  return { code, token: again.token };
}
