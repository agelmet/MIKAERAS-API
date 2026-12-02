// MIKAERAS shop service — everything here is public, non-secret configuration.
// Secrets live ONLY in Netlify environment variables (pasted by Angelo):
//   STRIPE_SECRET_KEY  sk_live_… from the MIKAERAS Stripe account (card payments; without it only IRIS / cash on delivery)
//   RESEND_API_KEY     from the Advon CLIENTS Resend account (domain mail.advonmedia.com, sending access)
//   GITHUB_TOKEN       fine-grained, only agelmet/MIKAERAS, Contents: read & write (stock after each sale + publishing from the panel)
export default {
  id: 'mikaeras',                       // written on every Stripe payment; payments without it are ignored
  name: 'MIKAERAS',
  repo: 'agelmet/MIKAERAS',
  branch: 'main',
  // Where the shop can be visited. The live domain is added in products.json → settings.siteUrl (no deploy needed).
  shopUrls: ['https://drafts.advonmedia.com/MIKAERAS'],
  from: 'MIKAERAS <orders@mail.advonmedia.com>',
  firstNumber: 1,                       // first order = #0001
  sessionDays: 30,                      // how long the panel stays signed in on her phone
};
