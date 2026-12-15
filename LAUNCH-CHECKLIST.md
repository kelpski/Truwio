# Truwio launch checklist

Last updated: 15 December 2026. Steps marked ✅ are done; everything else is for Kristofers, in this order.

## ✅ Done on the website (15 Dec 2026)

- ✅ Phone smoothness fixes, English-only site, new About text, supplier PDF, skip links (merged into `main`)
- ✅ Founder's photo added (cropped), accessibility statement updated
- ✅ Hosting text in the Privacy Policy switched to Cloudflare; email to Google Workspace
- ✅ Data-transfer safeguards checked on the official Data Privacy Framework list (Google and Cloudflare certified)
- ✅ Outreach wording kept (option A: no cold email to named personal addresses without consent)
- ✅ **Own contact form**: messages go straight to kristofers@truwio.com through Cloudflare (no Formspree). Tested locally: real submit, server error, spam traps, other websites blocked, no-JavaScript fallback
- ✅ Privacy Policy version 1.5, effective 15 December 2026; the launch build passes with **no placeholders left**
- ✅ Full test pass: navigation, phone layout (every chapter fits one screen), forms, legal pages, links (56, 0 broken), accessibility (all pages, phone, tablet and desktop), HTML validation, idle pause, no-JavaScript visitors

## 1. Cloudflare account and domain (about 30 min, plus waiting)

- [ ] Create a free Cloudflare account at dash.cloudflare.com and turn on two-factor authentication.
- [ ] **Add a domain → truwio.com → Free plan.** Cloudflare copies your existing DNS records.
- [ ] Before continuing, check that the copied records include your **Google Workspace MX record(s)** (for example `smtp.google.com`) and any `google-site-verification` TXT record. If any are missing, add them. Otherwise your email stops working.
- [ ] Change the domain's **nameservers** to the two Cloudflare gives you. This is done where truwio.com is registered. Your partner still holds the domain, so ask them to do it, or better, move the domain into your own name.
- [ ] Wait until Cloudflare shows truwio.com as **Active**. This usually takes minutes, sometimes a few hours.

## 2. Email security (15 min). Do this BEFORE step 3

- [ ] In admin.google.com: **Apps → Google Workspace → Gmail → Authenticate email**. Generate a DKIM key, add it as a TXT record in Cloudflare DNS, then click **Start authentication**.
- [ ] In Cloudflare DNS, check that there is exactly one SPF record at `truwio.com`: `v=spf1 include:_spf.google.com ~all`
- [ ] Add a DMARC record (TXT, name `_dmarc`): `v=DMARC1; p=none; rua=mailto:kristofers@truwio.com`
- [ ] In admin.google.com: **Account → Account settings → Legal and compliance**. Accept the **Cloud Data Processing Addendum**. The Privacy Policy says Google acts as your processor, so this must be accepted.

## 3. Put the website on Cloudflare (20 min)

- [ ] **Workers & Pages → Create → Import a repository** → connect GitHub → `kelpski/Truwio`
  - Production branch: `main`
  - Build command: `npm ci && node build.mjs --release`
  - Deploy command: `npx wrangler deploy`
- [ ] **Email Service → Email Sending → Onboard Domain → truwio.com.** This only adds records on `cf-bounce.truwio.com`, so your Google mail is not affected.
- [ ] In **Email Sending → Settings**, turn **Email preview** off.
- [ ] In **Email Service → Destination addresses**, add `kristofers@truwio.com`, then click the link in the verification email.
- [ ] In the `truwio` Worker, go to **Settings → Domains & Routes → Add → Custom domain**, and add `truwio.com` and `www.truwio.com`.
- [ ] Don't turn on any analytics. The Privacy Policy says there are none.
- [ ] If the site was ever switched on in GitHub Pages (GitHub repository → Settings → Pages), switch it off once Cloudflare works.

## 4. Test the live site (30 min)

- [ ] `https://truwio.com` and `https://www.truwio.com` load with the padlock.
- [ ] **On your phone:**
  - Scroll from the home page through every chapter. It should be smooth, and each chapter should fit one screen.
  - Your photo shows in About.
  - The menu, the chapter dots and "Skip the journey" go to the right places.
  - Rotate the phone and back; nothing breaks.
- [ ] **Contact form:** send a real message.
  - It arrives at kristofers@truwio.com, not in spam.
  - Pressing **Reply** answers the person who wrote, not the website address.
- [ ] Reply from kristofers@truwio.com to an outside address, and check it arrives. You can also test at mail-tester.com and aim for 9/10.
- [ ] Open the supplier PDF and every footer link: Privacy, Terms, Legal notice, Accessibility, Licences.
- [ ] Do a quick run on a laptop, and in Safari if you have it.
- [ ] Ask one friend what Truwio does. If they can't say it in one sentence, note what confused them.

## 5. Before the first deal or invoice

- [ ] **VID registration** as a performer of economic activity, before the first invoice. Then add the status back to the footer and Legal notice.
- [ ] **VAT:** confirm with VID or an accountant whether you must register, before the first cross-border invoice.
- [ ] **Lawyer review:**
  - Privacy Policy and Terms
  - the outreach method: named work addresses, LinkedIn messages, cold calls, and how to record consent
  - commercial agent status
  - the agreement templates (in `private-drafts/`, never committed)
- [ ] Decide on an accountant; add them to the Privacy Policy when you engage one.

## While working with clients

- Email only company addresses (info@, sales@) without consent. Reach named people by phone or LinkedIn first, and ask before emailing them.
- Every first message: say who you are, where you found their details, and how to opt out. Keep a do-not-contact list.
- Every quarter: delete contacts with no activity for 24 months, and send a test message through the website form.
