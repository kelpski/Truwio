# Truwio launch checklist

Last updated: 20 December 2026. Steps marked ✅ are done; everything else is for Kristofers, in this order.

## ✅ Done on the website

- ✅ (15 Dec) Own contact form: messages go straight to kristofers@truwio.com through Cloudflare (no Formspree). Founder's photo, supplier PDF, skip links, phone fixes.
- ✅ (20 Dec) LinkedIn link `linkedin.com/in/kristoferskelpis`, email `kristofers@truwio.com` everywhere (site and PDF).
- ✅ (20 Dec) "I'm a buyer" button on the first screen, next to "I'm a supplier".
- ✅ (20 Dec) Latvian version back at `/lv/`, with an EN/LV switch in the header (keeps your place on the page and preloads the other language).
- ✅ (20 Dec) Ready for Cloudflare Web Analytics and Turnstile: the security policy allows them, the Privacy Policy (version 1.6) and the footer describe them.
- ✅ (20 Dec) Smaller files: the site's own script and styles are now minified (about 30% smaller).
- ✅ (20 Dec) Full test pass in English and Latvian: navigation, phones (iPhone SE to desktop), forms, Turnstile, legal pages, 118 links (0 broken), accessibility (all 13 pages), HTML validation.

## 1. Domain on Cloudflare

- [ ] On the "confirm scanned records" screen: keep the Google records (MX `smtp.google.com`, `google._domainkey`, SPF, `google-site-verification`) and set them to **DNS only** (grey cloud).
- [ ] Add a DMARC record: Type **TXT**, Name `_dmarc`, Content `v=DMARC1; p=none; rua=mailto:kristofers@truwio.com`. Then click **Continue**.
- [ ] Cloudflare shows two nameservers (like `xxx.ns.cloudflare.com`). Your partner changes the nameservers for truwio.com to these two, at the company where the domain is registered.
- [ ] Wait until Cloudflare shows truwio.com as **Active** (minutes to a few hours). Nothing on the site works on truwio.com before this.

## 2. Email security (in Google)

- [ ] admin.google.com → **Apps → Google Workspace → Gmail → Authenticate email**. If DKIM is not running yet, generate the key, add it as TXT `google._domainkey` in Cloudflare DNS, then click **Start authentication**.
- [ ] Check there is exactly one SPF record at `truwio.com`: `v=spf1 include:_spf.google.com ~all`
- [ ] admin.google.com → **Account → Account settings → Legal and compliance** → accept the **Cloud Data Processing Addendum**.

## 3. Put the website on Cloudflare

- [ ] **Workers & Pages → Create → Import a repository** → connect GitHub → `kelpski/Truwio`.
  - Project name: `truwio` (must match `wrangler.jsonc`)
  - Production branch: `main`
  - Build command: `npm ci && node build.mjs --release`
  - Deploy command: `npx wrangler deploy`
- [ ] Wait for the first build to show **Success**. If it fails, open the build log and send me the red lines.
- [ ] **Email Service → Email Sending → Onboard Domain → truwio.com.** It only adds records on `cf-bounce.truwio.com`, so Google mail is not affected. If it offers to add a DMARC `p=reject` record, skip it (you already have one).
- [ ] **Email Sending → Settings:** turn **Email preview** off.
- [ ] **Email Service → Destination addresses:** add `kristofers@truwio.com`, then click the link in the verification email.
- [ ] **Worker `truwio` → Settings → Domains & Routes → Add → Custom domain:** add `truwio.com`, then `www.truwio.com`.

## 4. Analytics and spam check

- [ ] **Web Analytics:** Analytics & Logs → Web Analytics → **Add a site** → `truwio.com` → choose the **automatic setup**. Nothing to paste into the site.
- [x] **Turnstile:** Turnstile → **Add widget** → name `Truwio contact form`, hostnames `truwio.com` and `www.truwio.com`, widget mode **Invisible** → Create.
- [x] Site key `0x4AAAAAAG5eoCLcSw-pTgxu` is in `site.config.json` and live. The Worker only accepts tokens made for the contact form (action `contact`) on `truwio.com` / `www.truwio.com` (`TURNSTILE_HOSTNAMES` in `wrangler.jsonc`).
- [ ] The **secret key** is private, so don't send it to me or anyone else. Add it yourself: Worker `truwio` → **Settings → Variables and Secrets → Add** → Type **Secret**, Name `TURNSTILE_SECRET`, Value = the secret key → Deploy. Add it only **after** the site key is live, otherwise the form rejects every message.

## 5. Test the live site

- [ ] `https://truwio.com` and `https://www.truwio.com` load with the padlock.
- [ ] On your phone: scroll through every chapter. Try the menu, "I want to buy", the "Jump to" links and the EN/LV switch.
- [ ] Contact form, in English and in Latvian: send a real message.
  - It arrives at kristofers@truwio.com, and not in spam.
  - **Reply** answers the person who wrote, not the website address.
- [ ] After a day, check that Web Analytics shows your own visits.
- [ ] Open the supplier PDF and every footer link. Do a quick run in Safari if you have it.

## 6. Google Search Console (after the site is live)

- [ ] search.google.com/search-console → **Add property → Domain** → `truwio.com`.
- [ ] Google shows a TXT record. Cloudflare can add it automatically ("Verify with Cloudflare"); otherwise add it in Cloudflare DNS as TXT on `truwio.com`. Click **Verify**.
- [ ] **Sitemaps** → enter `https://truwio.com/sitemap.xml` → Submit. It lists all 12 pages in both languages.
- [ ] **URL inspection** → `https://truwio.com/` → **Request indexing**. Do the same for `https://truwio.com/lv/`.
- [ ] Check back after a few days under **Pages** and fix anything marked as an error.

## 7. Before the first deal or invoice

- [ ] **VID registration** as a performer of economic activity, before the first invoice. Then add the status to the footer and Legal notice.
- [ ] **VAT:** confirm with VID or an accountant whether you must register, before the first cross-border invoice.
- [ ] **Lawyer review:** Privacy Policy and Terms (including whether the analytics beacon needs consent, see LEGAL-COMPLIANCE.md section 6), the outreach method, commercial agent status, the agreement templates (in `private-drafts/`, never committed).
- [ ] Ask a native speaker to proofread the Latvian pages, especially the legal ones.

## While working with clients

- Email only company addresses (info@, sales@) without consent. Reach named people by phone or LinkedIn first, and ask before emailing them.
- Every first message: say who you are, where you found their details, and how to opt out. Keep a do-not-contact list.
- Every quarter: delete contacts with no activity for 24 months, and send a test message through the website form.
