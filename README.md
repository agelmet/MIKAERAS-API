# MIKAERAS shop service

Small Netlify project behind the MIKAERAS e-shop (the shop itself is static on GitHub Pages, repo `agelmet/MIKAERAS`).

- **Orders** get numbers `#0001, #0002 …` and are stored in Netlify Blobs (private — never in the public repo).
- **Payments:** card (Stripe Checkout, whole cart, prices recalculated here), IRIS, cash on delivery.
- **E-mails** (Advon clients Resend, `orders@mail.advonmedia.com`, replies go to the shop's own e-mail): branded confirmation to the customer, «new order» to the owner, and «shipped / delivered / payment received / cancelled» when she changes the status.
- **Panel API** (`admin.html` in the shop repo): sign-in with the 16-character code (PBKDF2 hash in `lib/pass.mjs`, new code from the panel → stored in Blobs), orders list + detail + status, and publishing `products.json` / photos to the shop repo — so her phone never holds a GitHub key.
- Stock lowers in `products.json` after every sale and comes back on cancel (0 Netlify credits: the shop is on GitHub Pages).

Keys (STRIPE_SECRET_KEY, RESEND_API_KEY, GITHUB_TOKEN) are pasted once in the panel (Ρυθμίσεις → Σύνδεση πληρωμών, for Advon) and kept privately in Blobs — no redeploy. Netlify env vars with the same names still win if set. Old line: Env vars (Angelo pastes them): `STRIPE_SECRET_KEY`, `RESEND_API_KEY`, `GITHUB_TOKEN`. Everything else is in `config.mjs`.
Stripe webhook: `https://<site>/.netlify/functions/stripe-webhook` — `checkout.session.completed`, `checkout.session.async_payment_succeeded`. No signing secret needed: every event is read back from Stripe; the thank-you page records the order too, so nothing is lost if the webhook is late.

Reusable for the next e-shop: copy the repo, change `config.mjs`, generate a new `lib/pass.mjs`.
