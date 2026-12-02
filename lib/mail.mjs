// Branded e-mails (Resend, Advon CLIENTS account, domain mail.advonmedia.com). Replies go to the shop's own e-mail.
import C from '../config.mjs';
import { eur, siteUrl, absUrl } from './shop.mjs';
import { secret } from './secrets.mjs';

const K = { cream: '#f4efe8', paper: '#fffdfa', sand: '#e9e0d4', taupe: '#a28f7a', mocha: '#6b5b4c', cocoa: '#3a3029', ink: '#171310', ok: '#3f7a55', warn: '#9b4a32' };
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Greek capitals never carry a tonos (ΠΑΡΑΓΓΕΛΙΑ, not ΠΑΡΑΓΓΕΛΊΑ). Mail apps drop lang="el", so CSS text-transform keeps it — we capitalise here instead.
const up = (t) => String(t ?? '').replace(/(<[^>]*>|&[#\w]+;)|([^<&]+)/g, (m, tag, txt) => tag || txt.toUpperCase().normalize('NFD').replace(/\u0301/g, '').normalize('NFC'));
const first = (name) => String(name || '').trim().split(/\s+/)[0] || '';
const when = (iso) => new Date(iso).toLocaleString('el-GR', { timeZone: 'Europe/Athens', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function payLabel(o) {
  const m = o.pay.method, s = o.pay.status;
  if (s === 'refunded') return 'Επιστράφηκαν τα χρήματα';
  if (m === 'card') return 'Πληρώθηκε με κάρτα';
  if (m === 'iris') return s === 'paid' ? 'Πληρώθηκε με IRIS' : 'IRIS · αναμένεται η πληρωμή';
  return s === 'paid' ? 'Αντικαταβολή · εισπράχθηκε' : 'Αντικαταβολή · πληρωμή στον courier';
}

/* ---------- building blocks ---------- */
function shell(data, pre, inner) {
  const s = data.settings || {}, site = siteUrl(data), host = site.replace(/^https?:\/\//, '');
  const logo = absUrl(data, 'img/email-logo.png');
  return `<!doctype html><html lang="el"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(C.name)}</title></head>
<body style="margin:0;padding:0;background:${K.cream};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${K.cream}">${esc(pre)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${K.cream}"><tr><td align="center" style="padding:28px 12px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td align="center" style="padding:6px 0 22px"><a href="${esc(site)}" style="text-decoration:none"><img src="${esc(logo)}" width="190" alt="${esc(C.name)}" style="display:block;width:190px;height:auto;border:0;color:${K.cocoa};font:600 22px ${SERIF};letter-spacing:.2em"></a></td></tr>
${inner}
<tr><td align="center" style="padding:28px 20px 0;font:400 12px/1.7 ${SANS};color:${K.mocha}">
${s.instagram ? `<a href="${esc(s.instagram)}" style="color:${K.cocoa};text-decoration:none;font-weight:600">Instagram</a>&nbsp;&nbsp;·&nbsp;&nbsp;` : ''}${s.tiktok ? `<a href="${esc(s.tiktok)}" style="color:${K.cocoa};text-decoration:none;font-weight:600">TikTok</a>&nbsp;&nbsp;·&nbsp;&nbsp;` : ''}<a href="${esc(site)}" style="color:${K.cocoa};text-decoration:none;font-weight:600">${esc(host)}</a>
<div style="margin-top:8px;color:${K.taupe}">${esc(C.name)}${s.email ? ` · <a href="mailto:${esc(s.email)}" style="color:${K.taupe}">${esc(s.email)}</a>` : ''}</div></td></tr>
</table></td></tr></table></body></html>`;
}
const card = (html, pad = '28px 26px') => `<tr><td style="background:${K.paper};border-radius:22px;padding:${pad};box-shadow:0 1px 0 rgba(58,48,41,.06)">${html}</td></tr><tr><td style="height:12px;line-height:12px;font-size:0">&nbsp;</td></tr>`;
const h3 = (t) => `<div style="font:600 11px/1 ${SANS};letter-spacing:.16em;color:${K.mocha};margin:0 0 14px">${up(t)}</div>`;
const btn = (href, label, bg = K.ink, fg = K.cream) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td style="border-radius:999px;background:${bg}"><a href="${esc(href)}" style="display:inline-block;padding:16px 34px;font:600 14px/1 ${SANS};letter-spacing:.06em;color:${fg};text-decoration:none;border-radius:999px">${label}</a></td></tr></table>`;

function itemsTable(o) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${o.lines.map((l) => `<tr>
<td width="76" valign="top" style="padding:0 14px 16px 0">${l.img ? `<img src="${esc(l.img)}" width="76" alt="" style="display:block;width:76px;height:auto;border-radius:12px;border:0;background:${K.sand}">` : ''}</td>
<td valign="top" style="padding:2px 0 16px;font:400 14px/1.45 ${SANS};color:${K.ink}"><div style="font:400 17px/1.3 ${SERIF};color:${K.ink}">${esc(l.name)}</div><div style="color:${K.mocha};font-size:13px;margin-top:4px">Μέγεθος ${esc(l.size)} · Τεμάχια ${l.q}</div></td>
<td valign="top" align="right" style="padding:2px 0 16px 10px;font:600 14px/1.45 ${SANS};color:${K.ink};white-space:nowrap">${eur(l.unit * l.q)}</td></tr>`).join('')}</table>`;
}
function totals(o) {
  const row = (a, b, st = '') => `<tr><td style="padding:5px 0;font:400 14px ${SANS};color:${K.mocha};${st}">${a}</td><td align="right" style="padding:5px 0;font:400 14px ${SANS};color:${K.ink};white-space:nowrap;${st}">${b}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${K.sand};margin-top:2px;padding-top:8px">
${row('Υποσύνολο', eur(o.sub))}${o.discount ? row(`Έκπτωση${o.discountLabel ? ` · ${esc(o.discountLabel)}` : ''}`, `−${eur(o.discount)}`, `color:${K.ok}`) : ''}
${row(`Αποστολή · ${esc(o.ship.name)}`, o.ship.price ? eur(o.ship.price) : 'Δωρεάν')}${o.codFee ? row('Αντικαταβολή', eur(o.codFee)) : ''}
<tr><td style="padding:14px 0 0;font:400 20px ${SERIF};color:${K.ink};border-top:1px solid ${K.sand}">Σύνολο</td><td align="right" style="padding:14px 0 0;font:600 20px ${SANS};color:${K.ink};border-top:1px solid ${K.sand};white-space:nowrap">${eur(o.total)}</td></tr></table>`;
}
function addressBlock(o, owner) {
  const c = o.customer;
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.addr, c.city, c.zip].filter(Boolean).join(', '))}`;
  const line = (label, v) => v ? `<div style="margin-bottom:10px"><div style="font:600 11px ${SANS};letter-spacing:.12em;color:${K.taupe};margin-bottom:3px">${up(label)}</div><div style="font:400 14px/1.5 ${SANS};color:${K.ink}">${v}</div></div>` : '';
  return line('Παραλήπτρια / Παραλήπτης', esc(c.name))
    + line('Διεύθυνση', owner ? `<a href="${esc(maps)}" style="color:${K.ink}">${esc(c.addr)}, ${esc(c.city)} ${esc(c.zip)}</a>` : `${esc(c.addr)}<br>${esc(c.city)} ${esc(c.zip)}`)
    + line('Τρόπος αποστολής', `${esc(o.ship.name)}${c.locker ? `<br><span style="color:${K.mocha}">Θυρίδα: ${esc(c.locker)}</span>` : ''}`)
    + line('Τηλέφωνο', owner ? `<a href="tel:${esc(c.phone.replace(/\s/g, ''))}" style="color:${K.ink};font-weight:600">${esc(c.phone)}</a>` : esc(c.phone))
    + line('Email', c.email ? (owner ? `<a href="mailto:${esc(c.email)}" style="color:${K.ink}">${esc(c.email)}</a>` : esc(c.email)) : '')
    + line('Σημείωση', c.note ? `<i>«${esc(c.note)}»</i>` : '')
    + line('Πληρωμή', esc(payLabel(o)));
}
function irisBox(o, data) {
  const p = (data.settings && data.settings.payments) || {};
  const id = String(p.irisId || '').replace(/\s/g, ''), afm = /^\d{9}$/.test(id), mob = /^(\+?30)?69\d{8}$/.test(id);
  const r = (a, b) => `<tr><td style="padding:6px 0;font:400 13px ${SANS};color:${K.mocha}">${a}</td><td align="right" style="padding:6px 0;font:600 14px ${SANS};color:${K.ink}">${b}</td></tr>`;
  return card(`${h3('Πληρωμή με IRIS')}<div style="font:400 14px/1.6 ${SANS};color:${K.ink};margin-bottom:12px">Ανοίξτε την εφαρμογή της τράπεζάς σας → <b>IRIS</b> → <b>${mob ? 'πληρωμή σε κινητό' : 'πληρωμή σε επιχείρηση'}</b>, με τα παρακάτω στοιχεία:</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${K.cream};border-radius:14px;padding:8px 16px">${r(afm ? 'ΑΦΜ' : mob ? 'Κινητό (IRIS)' : 'Στοιχεία IRIS', esc(p.irisId || '—'))}${p.irisName ? r('Δικαιούχος', esc(p.irisName)) : ''}${r('Ποσό', eur(o.total))}${r('Αιτιολογία', esc(o.number.replace('#', 'MIKAERAS ')))}</table>
<div style="font:400 12.5px/1.6 ${SANS};color:${K.mocha};margin-top:12px">Κρατάμε τα κομμάτια σας για 24 ώρες. Μόλις λάβουμε την πληρωμή, σας ενημερώνουμε και ετοιμάζουμε το δέμα.</div>`);
}
function steps(active) {
  const L = ['Επιβεβαίωση', 'Ετοιμασία', 'Αποστολή', 'Παράδοση'];
  const bar = (on, show) => `<td style="font-size:0;line-height:0;padding:0"><div style="height:2px;line-height:2px;font-size:0;background:${show ? (on ? K.ink : K.sand) : 'transparent'}">&nbsp;</div></td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 6px;table-layout:fixed"><tr>${L.map((t, i) => `<td align="center" valign="top" width="25%" style="padding:0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${bar(i <= active, i > 0)}<td width="14" style="padding:0;font-size:0;line-height:0"><div style="width:14px;height:14px;border-radius:50%;background:${i <= active ? K.ink : K.sand}">&nbsp;</div></td>${bar(i < active, i < L.length - 1)}</tr></table>
<div style="font:${i <= active ? 600 : 500} 10.5px/1.35 ${SANS};letter-spacing:0;color:${i <= active ? K.ink : K.taupe};padding:10px 2px 0">${t}</div></td>`).join('')}</tr></table>`;
}

/* ---------- customer: order received ---------- */
export function customerConfirm(o, data) {
  const iris = o.pay.method === 'iris' && o.pay.status !== 'paid';
  const subject = iris ? `Η παραγγελία σας ${o.number} — ολοκληρώστε την πληρωμή IRIS` : `Η παραγγελία σας ${o.number} επιβεβαιώθηκε`;
  const hello = `<div style="text-align:center"><div style="font:600 11px ${SANS};letter-spacing:.18em;color:${K.taupe}">ΠΑΡΑΓΓΕΛΙΑ ${esc(o.number)}</div>
<div style="font:400 34px/1.15 ${SERIF};color:${K.ink};margin:12px 0 10px;padding:0 10px">Ευχαριστούμε${first(o.customer.name) ? `, ${esc(first(o.customer.name))}` : ''}.</div>
<div style="font:400 15px/1.6 ${SANS};color:${K.mocha};max-width:420px;margin:0 auto;padding:0 10px">${iris ? 'Η παραγγελία σας καταχωρήθηκε. Ολοκληρώστε την πληρωμή με IRIS και ετοιμάζουμε αμέσως το δέμα σας.' : 'Η παραγγελία σας είναι επιβεβαιωμένη. Τη διαλέγουμε, την τυλίγουμε με φροντίδα και σας στέλνουμε email μόλις φύγει.'}</div>
${steps(iris ? -1 : 0)}<div style="font:400 12px ${SANS};color:${K.taupe};margin-top:10px">${esc(when(o.at))}</div></div>`;
  const html = shell(data, iris ? `Πληρώστε ${eur(o.total)} με IRIS — αιτιολογία ${o.number}` : `${o.number} · ${eur(o.total)} · θα σας ειδοποιήσουμε μόλις φύγει το δέμα`,
    card(hello, '34px 12px 26px') + (iris ? irisBox(o, data) : '') + card(h3('Τα κομμάτια σας') + itemsTable(o) + totals(o)) + card(h3('Αποστολή') + addressBlock(o, false))
    + card(`<div style="text-align:center;font:400 14px/1.6 ${SANS};color:${K.mocha}">Απορία ή αλλαγή; Απαντήστε απλώς σε αυτό το email — θα σας απαντήσουμε εμείς.</div>`, '20px 26px'));
  return { subject, html, text: plain(o, data, iris ? 'Ολοκληρώστε την πληρωμή με IRIS (αιτιολογία ' + o.number + ').' : 'Η παραγγελία σας επιβεβαιώθηκε.') };
}

/* ---------- customer: status changes ---------- */
export function customerUpdate(kind, o, data) {
  const t = o.tracking || {};
  const fedex = /fedex/i.test(t.courier || o.ship.name) && t.code ? `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(t.code)}` : '';
  const link = t.url || fedex;
  const M = {
    shipped: { subject: `Η παραγγελία σας ${o.number} είναι καθ' οδόν`, title: 'Το δέμα σας ξεκίνησε', step: 2,
      body: `Η παραγγελία σας έφυγε με <b>${esc(t.courier || o.ship.name)}</b>${o.customer.locker ? ' για τη θυρίδα που διαλέξατε' : ''}. ${o.customer.locker ? 'Θα λάβετε μήνυμα με τον κωδικό παραλαβής μόλις φτάσει.' : 'Ο courier θα σας ειδοποιήσει πριν την παράδοση.'}`,
      extra: t.code ? `<div style="margin:20px 14px 0;background:${K.cream};border-radius:14px;padding:14px 18px"><div style="font:600 11px ${SANS};letter-spacing:.12em;color:${K.taupe}">ΑΡΙΘΜΟΣ ΑΠΟΣΤΟΛΗΣ</div><div style="font:600 18px ${SANS};letter-spacing:.06em;color:${K.ink};margin-top:6px">${esc(t.code)}</div></div>${link ? `<div style="margin-top:18px">${btn(link, 'Παρακολούθηση δέματος')}</div>` : ''}` : '' },
    delivered: { subject: `Η παραγγελία σας ${o.number} παραδόθηκε`, title: 'Καλή απόλαυση', step: 3,
      body: 'Η παραγγελία σας παραδόθηκε. Ελπίζουμε να την αγαπήσετε όσο εμείς — θα χαρούμε πολύ να σας δούμε να τη φοράτε· κάντε μας tag στο Instagram!', extra: '' },
    paid: { subject: `Λάβαμε την πληρωμή σας για την ${o.number}`, title: 'Η πληρωμή σας ελήφθη', step: 1,
      body: 'Ευχαριστούμε! Η πληρωμή σας ολοκληρώθηκε και ετοιμάζουμε ήδη το δέμα σας. Θα σας στείλουμε email μόλις φύγει.', extra: '' },
    cancelled: { subject: `Η παραγγελία σας ${o.number} ακυρώθηκε`, title: 'Η παραγγελία ακυρώθηκε', step: -1,
      body: `Η παραγγελία σας ακυρώθηκε.${o.pay.method === 'card' && o.pay.status === 'refunded' ? ' Τα χρήματα επιστρέφονται στην κάρτα σας μέσα σε 5–10 εργάσιμες.' : ''} Αν έγινε κατά λάθος ή θέλετε κάτι άλλο, απαντήστε σε αυτό το email.`, extra: '' },
  }[kind];
  if (!M) return null;
  const inner = card(`<div style="text-align:center"><div style="font:600 11px ${SANS};letter-spacing:.18em;color:${K.taupe}">ΠΑΡΑΓΓΕΛΙΑ ${esc(o.number)}</div>
<div style="font:400 32px/1.15 ${SERIF};color:${K.ink};margin:12px 0 10px;padding:0 10px">${M.title}${kind === 'delivered' || kind === 'paid' ? (first(o.customer.name) ? `, ${esc(first(o.customer.name))}` : '') : ''}.</div>
<div style="font:400 15px/1.6 ${SANS};color:${K.mocha};max-width:430px;margin:0 auto;padding:0 10px">${M.body}</div>${M.extra}${M.step >= 0 ? steps(M.step) : ''}</div>`, '34px 12px 26px')
    + card(h3('Η παραγγελία σας') + itemsTable(o) + totals(o));
  return { subject: M.subject, html: shell(data, M.subject, inner), text: `${M.subject}\n\n${M.body.replace(/<[^>]+>/g, '')}${t.code ? `\nΑριθμός αποστολής: ${t.code}${link ? ' — ' + link : ''}` : ''}\n\n${plain(o, data, '')}` };
}

/* ---------- owner: new order (the fun one) ---------- */
export function ownerNew(o, data, st, low = []) {
  const s = data.settings || {}, site = siteUrl(data);
  const admin = `${site}/admin.html#o=${o.n}`;
  const milestone = o.n === C.firstNumber ? 'Η ΠΡΩΤΗ ΣΑΣ ΠΑΡΑΓΓΕΛΙΑ!' : [10, 25, 50, 100, 250, 500, 1000].includes(o.n) ? `ΠΑΡΑΓΓΕΛΙΑ Νο ${o.n}!` : 'ΝΕΑ ΠΑΡΑΓΓΕΛΙΑ';
  const pending = o.pay.method === 'iris' && o.pay.status !== 'paid';
  const badgeBg = pending ? '#f3e3c8' : o.pay.method === 'cod' ? K.sand : '#dcebdf';
  const badgeFg = pending ? '#7a5214' : o.pay.method === 'cod' ? K.cocoa : K.ok;
  const qty = o.lines.reduce((a, l) => a + l.q, 0);
  const hero = `<tr><td style="background:${K.ink};border-radius:22px;padding:34px 26px 30px;text-align:center">
<div style="font:600 11px ${SANS};letter-spacing:.22em;color:${K.taupe}">${milestone} · ${esc(o.number)}</div>
<div style="font:400 56px/1 ${SERIF};color:${K.cream};margin:16px 0 12px">+${eur(o.total)}</div>
<div style="font:400 15px/1.5 ${SANS};color:#d8cfc4">${esc(o.customer.name)}${o.customer.city ? ` · ${esc(o.customer.city)}` : ''} · ${qty} ${qty === 1 ? 'κομμάτι' : 'κομμάτια'}</div>
${o.n === C.firstNumber ? `<div style="font:400 15px/1.6 ${SANS};color:${K.cream};margin-top:14px">Συγχαρητήρια! Το κατάστημά σας μόλις έκανε την πρώτη του πώληση.</div>` : ''}<div style="margin-top:18px"><span style="display:inline-block;background:${badgeBg};color:${badgeFg};font:600 12px ${SANS};letter-spacing:.04em;padding:8px 14px;border-radius:999px">${esc(payLabel(o))}</span></div></td></tr><tr><td style="height:12px;line-height:12px;font-size:0">&nbsp;</td></tr>`;
  const stat = (big, small) => `<td width="50%" style="padding:16px 14px;background:${K.paper};border-radius:18px;text-align:center"><div style="font:400 26px/1.1 ${SERIF};color:${K.ink}">${big}</div><div style="font:600 11px/1.4 ${SANS};letter-spacing:.08em;color:${K.mocha};margin-top:6px">${up(small)}</div></td>`;
  const stats = st ? `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${stat(eur(st.todaySum), `Σήμερα · ${st.todayCount} ${st.todayCount === 1 ? 'παραγγελία' : 'παραγγελίες'}`)}<td width="10">&nbsp;</td>${stat(eur(st.monthSum), `Αυτόν τον μήνα · ${st.monthCount}`)}</tr></table></td></tr><tr><td style="height:12px;line-height:12px;font-size:0">&nbsp;</td></tr>` : '';
  const todo = card(`<div style="font:400 22px/1.3 ${SERIF};color:${K.ink};margin-bottom:8px">${pending ? 'Περιμένετε την πληρωμή IRIS' : 'Ώρα να ετοιμάσετε το δέμα'}</div>
<div style="font:400 14px/1.6 ${SANS};color:${K.mocha};margin-bottom:20px">${pending ? `Στείλτε το δέμα μόλις δείτε <b>${eur(o.total)}</b> στον λογαριασμό σας με αιτιολογία <b>${esc(o.number.replace('#', 'MIKAERAS '))}</b>. Μετά πατήστε «Πληρώθηκε» στην παραγγελία.` : `Τυλίξτε, στείλτε με <b>${esc(o.ship.name)}</b> και πατήστε «Απεστάλη» — η πελάτισσα παίρνει αμέσως email.${o.pay.method === 'cod' ? ` Ο courier εισπράττει <b>${eur(o.total)}</b>.` : ''}`}</div>${btn(admin, 'Άνοιγμα παραγγελίας')}`);
  const lowCard = low.length ? card(`${h3('Λίγα τεμάχια έμειναν')}${low.map((x) => `<div style="font:400 14px/1.7 ${SANS};color:${K.ink}">${esc(x.name)} · ${esc(x.s)} — <b style="color:${x.q ? K.ink : K.warn}">${x.q ? `${x.q} ${x.q === 1 ? 'τεμάχιο' : 'τεμάχια'}` : 'εξαντλήθηκε'}</b></div>`).join('')}`) : '';
  const inner = hero + stats + todo + card(h3(`Τι αγόρασε · ${esc(o.number)}`) + itemsTable(o) + totals(o)) + card(h3('Πελάτισσα & αποστολή') + addressBlock(o, true)) + lowCard;
  const subject = `${o.n === C.firstNumber ? '🥂 Η πρώτη σας παραγγελία' : '🎉 Νέα παραγγελία'} ${o.number} · ${eur(o.total)}${pending ? ' (IRIS)' : o.pay.method === 'cod' ? ' (αντικαταβολή)' : ''}`;
  return { subject, html: shell(data, `${o.customer.name} · ${eur(o.total)} · ${payLabel(o)}`, inner), text: `${subject}\n\n${plain(o, data, payLabel(o))}\n\nΆνοιγμα: ${admin}` };
}

function plain(o, data, lead) {
  const c = o.customer;
  return `${lead}\nΠαραγγελία ${o.number} · ${when(o.at)}\n\n${o.lines.map((l) => `${l.q} × ${l.name} (${l.size}) — ${eur(l.unit * l.q)}`).join('\n')}\n${o.discount ? `Έκπτωση: −${eur(o.discount)}\n` : ''}Αποστολή (${o.ship.name}): ${o.ship.price ? eur(o.ship.price) : 'Δωρεάν'}\n${o.codFee ? `Αντικαταβολή: ${eur(o.codFee)}\n` : ''}ΣΥΝΟΛΟ: ${eur(o.total)}\n\n${c.name}\n${c.addr}, ${c.city} ${c.zip}${c.locker ? `\nΘυρίδα: ${c.locker}` : ''}\n${c.phone}${c.email ? ' · ' + c.email : ''}${c.note ? `\nΣημείωση: ${c.note}` : ''}\nΠληρωμή: ${payLabel(o)}`;
}

export async function send(to, msg, replyTo) {
  const key = await secret('RESEND_API_KEY');
  if (!key || !to || !msg) return { skipped: true };
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: C.from, to: [to], reply_to: replyTo || undefined, subject: msg.subject, html: msg.html, text: msg.text }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) console.error('resend', r.status, JSON.stringify(j));
    return { ok: r.ok, id: j.id };
  } catch (e) { console.error('resend', e.message); return { ok: false }; }
}
