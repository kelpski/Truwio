# Truwio - legal compliance record

Internal working document. It is **not** part of the published website (`docs/` is what gets deployed). The repository is public on GitHub, so this file holds no confidential information. Draft agreements are kept outside the repository (see section 12).

- **Research and audit date:** 3 December 2026
- **Prepared by:** Claude (AI assistant), for review by the owner and a qualified Latvian lawyer
- **Status:** **Not legally launch-ready.** See section 10 for the blockers.

This document is not legal advice. Where it says "verified", it means checked against the source or tested in a browser. It does not mean confirmed by a lawyer.

---

## 1. Business classification (as understood)

- **Operator:** Kristofers Ķelpis, a natural person in Latvia, trading as "Truwio". The owner says he is self-employed. His registration with the State Revenue Service (VID) is **not yet confirmed**. He is not VAT-registered and is over 18.
- **Activity:** B2B business development, introductions and sales intermediation, paid by commission or success fee, sometimes with a retainer. Truwio holds no stock, does not sell in its own name, is not a marketplace and is not a party to supplier-buyer contracts.
- **Commercial agency:** not applicable yet, but a lawyer needs to check.
  - Under the Latvian **Commercial Law**, a *commercial agent* is "a merchant who has been authorised to permanently conclude transactions with third parties in the name and to the benefit of another person (principal) or also to prepare transactions for conclusion". A *merchant* is a natural person (sole proprietorship) or a company **registered in the Commercial Register**.
  - A self-employed person who is not in the Commercial Register is therefore **not a commercial agent under the Commercial Law today**. The supplier relationship is a Civil Law service or mandate contract.
  - **If Truwio registers as a sole proprietor (IK) or a company (SIA)**, the commercial agent rules may apply. Those include commission on transactions concluded after the contract ends, and indemnity, which the law says **cannot be waived before the contract expires**.
  - Directive 86/653/EEC defines a commercial agent as a "self-employed intermediary" and covers goods. A lawyer should confirm whether a Directive-conform reading reaches Truwio today.
  - The draft agreements therefore do not try to waive agent protections. Those protections benefit Truwio in any case.
- **Consumers:** Truwio offers its services only to businesses, so consumer-contract rules do not apply to its services. The Terms of Use still keep mandatory consumer protections intact, in case a consumer visits the site.

## 2. Applicable legislation and official sources

| Area | Instrument | Applies? | Notes |
|---|---|---|---|
| Data protection | GDPR (EU) 2016/679, [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2016/679/oj) | **Yes** | Arts 5, 6, 12-14, 21, 28, 30, 32-34 and 44-49 are relevant |
| Data protection (national) | Personal Data Processing Law (Fizisko personu datu apstrādes likums), [likumi.lv](https://likumi.lv/ta/id/300099) | **Yes** | Supervisory authority is the Data State Inspectorate, [dvi.gov.lv](https://www.dvi.gov.lv) |
| E-commerce disclosures | Law on Information Society Services, Section 4, [likumi.lv](https://likumi.lv/ta/en/en/id/96619-law-on-information-society-services) | **Yes** | **Verified wording:** the operator must publish their name, legal address or declared place of residence, registration number (if any), email, licence (if needed) and VAT number (if VAT-taxable) |
| Cookies (ePrivacy) | Same law, Section 7.1 | **Conditional, not triggered** | **Verified wording:** consent is needed only for storing or reading information on the device, with exemptions for transmission or a service the user requested. The site stores and reads nothing (tested), so no banner is needed |
| Commercial email | Same law, Section 9 | **Yes, for outreach** | **Verified wording:** emails to natural persons need prior free and explicit consent (9(1)); there is an existing-customer exception (9(2)); 9(6) applies these limits to natural persons. Emails to companies are allowed with a valid opt-out (9(4)). Named employee addresses need a lawyer's view |
| Commercial agency | Commercial Law (Komerclikums), chapter on commercial agents, [likumi.lv](https://likumi.lv/ta/en/en/id/5490-the-commercial-law); Directive 86/653/EEC | **Conditional** | See section 1 |
| Contracts | Civil Law (Civillikums) | **Yes** | Service, mandate and commission contracts; limitation periods |
| Advertising | Advertising Law (Reklāmas likums); Directive 2006/114/EC | **Yes** | No misleading claims. The website copy was reviewed (section 7) |
| Official language | State Language Law (Valsts valodas likums) | **Probably not for this B2B site** | Since 20 Dec 2026 the site is published in English and Latvian again. The duty to inform the public in Latvian applies mainly where legitimate public interests are involved (e.g. consumer protection, safety); a lawyer should confirm before targeting Latvian consumers or public bodies |
| Consumer protection | Consumer Rights Protection Law; Unfair Commercial Practices Prohibition Law | **Largely no** | B2B only; the Terms do not exclude mandatory rights |
| Accessibility | European Accessibility Act (Directive 2019/882), as transposed in Latvia (in force 28 June 2025) | **Probably no** | Microenterprises providing services are exempt at EU level. The Latvian transposition wording is not verified. The accessibility statement is voluntary |
| Intellectual property | Copyright Law (Autortiesību likums); trademark law (EUIPO / LRPV) | **Yes** | Licences are documented; "Truwio" is unregistered, so do a clearance search |
| Tax / VAT | VAT Law; VID guidance | **Yes** | Registration duty for cross-border B2B services is **unconfirmed**; sources conflict. Ask VID or an accountant |
| International transfers | GDPR Chapter V; EU-US Data Privacy Framework (adequacy decision 2023) | **Yes** | Checked 15 Dec 2026 on the DPF list: Google LLC and Cloudflare, Inc. are **active** participants; both data processing terms also include the SCCs. Formspree (withdrawn from the DPF) is no longer used |

The likumi.lv pages were read on 3 December 2026. The English versions on likumi.lv are unofficial translations, so check the Latvian originals for exact wording.

## 3. Audit results: what was found and done

| # | Issue found | Status |
|---|---|---|
| 1 | Contact form required "consent" for a business enquiry. Consent is the wrong legal basis (Art. 6(1)(b)/(f) applies) and asking for it is misleading | **Fixed.** The checkbox was replaced by a privacy notice at the point of collection |
| 2 | Privacy Policy was incomplete: no Art. 14 information for outreach, no Art. 21 highlight, no statements on automated decisions or whether data is required, missing data sources and outreach rules | **Fixed.** The policy was rewritten. Its owner-confirmation items are flagged |
| 3 | No Terms of Use | **Created** (EN/LV) |
| 4 | No dedicated legal notice (Law on Information Society Services, Section 4) | **Created** (EN/LV). The VAT status is stated; the registration status is flagged for confirmation |
| 5 | No licence attribution page | **Created.** Licence texts are shipped with the site |
| 6 | No accessibility statement | **Created** (voluntary, honest about its limits) |
| 7 | No security policy; spam trap checked only by the page itself | **Fixed:** a Content-Security-Policy with script hashes, a referrer policy, a `_headers` file for future hosts, `security.txt`, the `_gotcha` spam trap that Formspree also enforces, and input length limits |
| 8 | Claims: "Works with: suppliers from Europe and Asia" implied existing clients; "the cost stays small" was vague; nothing said results are not guaranteed | **Fixed:** "Who it's for", a precise retainer wording, and a new FAQ "Do you guarantee results?" |
| 9 | Self-employed status was stated as "registered with VID" without confirmation | **Flagged** as a placeholder until confirmed |
| 10 | Phones zoomed the page out; small tap targets; low-contrast dimmed list items | **Fixed** (accessibility and mobile) |
| 11 | Form errors disappearing on blur shifted the layout mid-click, so the next click was lost | **Fixed:** errors clear while the field is being corrected |
| 12 | Placeholders could be published by accident | **Fixed:** `node build.mjs --release` refuses to build while any `[[placeholder]]` remains |

## 4. Personal data processing inventory (record of processing, Art. 30)

The Art. 30(5) exemption for organisations with fewer than 250 employees does **not** cover processing that is not occasional. Outreach is regular, so keep this record up to date.

| Activity | Data subjects | Data | Source | Purpose | Legal basis | Recipients | Retention |
|---|---|---|---|---|---|---|---|
| Enquiries | People who write in | Name, company, email, role, message, timestamp | The data subject | Reply; discuss an engagement | 6(1)(b) / 6(1)(f) | Cloudflare (delivery), Google | 24 months after last contact |
| Outreach research | Business contacts at target companies | Name, title, company, work email and phone, source | Public sources, referrals | Find buyers/suppliers | 6(1)(f), with LIA (section 9) | Google (email) | 24 months after last contact; suppression list kept indefinitely (email only) |
| Introductions | Contacts of both sides | Contact details, context | Both parties | Make introductions | 6(1)(f), after interest is shown | The introduced party (independent controller) | As for clients |
| Clients | Client contact persons | Contact, correspondence, introduction log, commission data | The client | Perform agreement; commission | 6(1)(b), 6(1)(f) | Accountant (if any) | Agreement period plus limitation periods |
| Accounting | Client signatories | Invoice data | The client | Legal obligation | 6(1)(c) | Accountant, VID | As accounting and tax law requires |
| Website | Visitors | IP, user agent, time (host logs) | Automatic | Delivery, security | 6(1)(f) | Cloudflare (host) | Set by Cloudflare |
| Visitor statistics | Visitors | Page, referrer, country, browser, device type, load times (aggregated; no cookies) | Cloudflare Web Analytics beacon | Understand use of the site | 6(1)(f) | Cloudflare (processor) | Aggregates visible for 6 months |
| Form spam check | People using the contact form | IP, User-Agent, TLS and browser signals | Cloudflare Turnstile | Block bot submissions | 6(1)(f) | Cloudflare (processor; independent controller for improving bot detection) | Set by Cloudflare |

## 5. Third-party service inventory

| Provider | Role | What it receives | Transfer outside the EEA | Agreement needed | Evidence on file |
|---|---|---|---|---|---|
| Google (Workspace) | Processor | All email | Yes (DPF certified, SCCs in the Cloud Data Processing Addendum) | Cloud Data Processing Addendum | **Owner to accept** the addendum in the Workspace Admin console |
| Cloudflare, Inc. (USA) | Processor: hosting (Workers static assets), contact form delivery (Email Sending), Web Analytics, Turnstile (Cloudflare is also an independent controller for improving Turnstile, per its Turnstile Privacy Addendum) | Visitor IP and request data; contact form fields; analytics beacon data; Turnstile signals | Yes (DPF certified, SCCs in the DPA as fallback) | Cloudflare Data Processing Addendum (part of the self-serve terms) | Checked 15 Dec 2026. Turn off **Email preview** so message contents are not stored |
| GitHub, Inc. (USA) | Source code storage only (no visitor data) | - | - | - | Not a recipient of personal data |
| Google Fonts / CDNs / other analytics | None used | - | - | - | **Verified:** the only third-party requests are Cloudflare's analytics beacon and, after the visitor starts the form, Turnstile (tested 20 Dec 2026) |

## 6. Cookie and storage inventory

**Verified in Chromium on 3 December 2026** (all 12 pages, navigating, switching language and submitting the form):
- no cookies, localStorage, sessionStorage, IndexedDB or Cache Storage entries
- no third-party requests while browsing
- form data leaves the browser only when the form is submitted (to the site's own `/api/contact`)

**Update 20 Dec 2026:** Cloudflare Web Analytics (beacon script, no cookies or storage) and Cloudflare Turnstile (loaded only once the visitor starts the form) were added at the owner's request. Neither stores anything in the site's origin storage. Truwio's position is that no consent is needed under ISPL Section 7.1: Web Analytics stores and reads nothing on the device, and Turnstile is strictly necessary for the message the visitor asks to send. **Risk to review with a lawyer:** the EDPB Guidelines 2/2023 on the technical scope of Art. 5(3) ePrivacy read "access" broadly (including scripts that collect information from the device). A strict reading could require consent for the analytics beacon. If the lawyer takes that view, switch Web Analytics off (`cloudflareWebAnalytics: false` and disable it in the dashboard) or add consent.

Re-test after any change that adds a script, embed, font or analytics.

## 7. Website claims review

| Claim | Assessment |
|---|---|
| "Trusted introductions to new markets" | A slogan, not a measurable claim. OK |
| "Find real buyers"; "you pay mainly on results" | Describes the method and the fee model. OK |
| "Free for buyers... dedicated search on commission" | Matches what the owner said. OK |
| "Works with: suppliers from Europe and Asia" | **Changed** to "Who it's for" (it implied existing clients) |
| "Cost stays small" | **Changed** to a precise statement about commission and retainer |
| Globe, routes and galaxy connections | Illustrative, with on-page disclaimers; the Terms section 5 says so too |
| Bio motivation sentence | **Drafted by the assistant.** The owner must confirm it is true |
| "One-person service" | The owner said a partner holds the domain. **Confirm** that the partner has no role in the business |
| "Reply within 2 working days" | A service promise. Keep it only if it is realistic |
| No statistics, testimonials, logos or partnerships | Verified: there are none |

## 8. Licence inventory

| Asset | Licence | Commercial use | Obligation | Met? |
|---|---|---|---|---|
| Inter font | SIL OFL 1.1 | Yes | Keep the licence and copyright notice; don't sell the font alone | Yes: `assets/fonts/OFL-Inter.txt` |
| Space Grotesk font | SIL OFL 1.1 | Yes | Same | Yes |
| three.js 0.187.0 | MIT | Yes | Include the copyright notice | Yes: at the end of `galaxy.js` and in `assets/licences/` |
| world-atlas 2.0.2 | ISC | Yes | Include the notice | Yes: `assets/licences/` |
| Natural Earth data | Public domain | Yes | None | Credited |
| esbuild (build only) | MIT | Yes | Not distributed | n/a |
| Logo, icons, 3D scenes, shaders, copy | Created for this project, with AI assistance | Yes | Note: AI-generated material may have limited copyright protection; the owner's selection and arrangement still counts | Documented |
| Third-party design libraries, stock images, premium components | None used | - | - | Verified (code review) |

**Trademark:** "Truwio" is not registered. Before investing substantially in the brand, run a clearance search (EUIPO eSearch, TMview, the Latvian Patent Office (LRPV)) and consider an EU or LV filing in classes 35 and possibly 36. Do not use ® until the mark is registered.

## 9. Outreach compliance checklist (before every campaign)

1. **Legitimate interest assessment** written once, and reviewed if the method changes. It covers: purpose (B2B introductions); necessity (business contacts only); balancing (B2B context, reasonable expectations, opt-out offered, short retention).
2. **Target companies, not private individuals.** Prefer generic company addresses (info@, sales@) for the first contact. Treat named addresses (name.surname@company) as natural persons unless a lawyer advises otherwise. Section 9(1) of the Law on Information Society Services then requires prior consent for commercial email, so use other channels (a phone call to the company, a LinkedIn message as a personal and relevant note, or a referral) to get permission first.
3. **Art. 14 notice in the first message:** who you are, why you are contacting them, the data source, a link to the Privacy Policy, and how to object. Template:
   > I found your contact details on [source] and am writing because [supplier type] may be relevant to [company]. Truwio is a one-person business development service based in Latvia. If you'd rather not hear from me, just reply "stop" and I won't contact you again. How I handle data: https://truwio.com/privacy/
4. **An opt-out in every message**, honoured at once, and the address added to the suppression list (email only).
5. **Check the suppression list** before every send.
6. **Recipient's country:** other EU countries have their own rules on email to legal persons. Check before contacting companies there (for example Germany is strict).
7. **LinkedIn:** view profiles manually and copy only business information. No scraping, automation tools or bulk exports, which also breach LinkedIn's User Agreement.
8. **Sharing between supplier and buyer:** pass on contact details only after the other side has shown interest. Record the date, who was introduced to whom, and the context; this also supports your commission claims.
9. **Data minimisation:** keep contacts in one controlled place (for example a spreadsheet in your Google account). No personal phone numbers or private addresses.
10. **Retention:** every quarter, delete contacts with no activity for 24 months.
11. **Volume:** send manually or at low volume, from your own domain, with SPF, DKIM and DMARC configured.

## 10. Launch blockers (CRITICAL)

1. **VID registration** as a performer of economic activity. **Still required before trading or invoicing.** The status line was removed from the website on 11 Dec 2026 at the owner's request; once registered, add it back (footer and Legal notice) if wanted.
2. ~~Formspree~~: replaced on 15 Dec 2026 by the site's own endpoint (`worker/index.js`, Cloudflare Email Sending to kristofers@truwio.com). Still to do: onboard truwio.com to Email Sending, verify the destination address, and send a real test message.
3. **Email:** confirm whether you use Google Workspace or consumer Gmail; set up the truwio.com mailbox; add SPF, DKIM and DMARC records.
4. ~~Transfer safeguards~~: checked 15 Dec 2026 (Google and Cloudflare DPF certified); Privacy Policy placeholders removed.
5. ~~Two-factor authentication~~: confirmed on 5 Dec 2026.
6. **Lawyer review:** Privacy Policy, Terms of Use (including the liability and language clauses), the outreach approach under Section 9, commercial agent status, and the agreement templates.
7. **VAT position** confirmed with VID or an accountant before the first cross-border invoice.
8. **Effective date:** set to 3 December 2026. `node build.mjs --release` must pass once the remaining `[[CONFIRM]]` items are resolved.
9. ~~Photo~~ added 15 Dec 2026. Latvian published again on 20 Dec 2026 (synced with English v1.6); a native-speaker proofread of the Latvian legal text is still recommended.

## 11. Owner confirmations needed

**Answers received on 5 Dec 2026:**
- **VID:** not registered yet. This remains a **blocker**; do not trade or launch commercially before registering.
- **truwio.com mailbox:** not working yet. This remains a **blocker**, and Formspree must deliver to a working inbox in the meantime.
- **Formspree:** the form is created (endpoint `xbgonwvk`, already in `site.config.json`). DPA acceptance and spam settings are not yet confirmed.
- **Partner:** has no role in the business, so "one-person service" is accurate. They still hold the domain.
- **Accountant:** none yet. Add one to the Privacy Policy before engaging one.
- **Two-factor authentication:** on for all accounts.
- **Bio:** rewritten on 13 Dec 2026 at the owner's request: the school is no longer mentioned. The new text states only what the owner confirmed (based in Riga, one-person service, languages English and Latvian).
- **Reply within 2 working days:** confirmed realistic.
- **Photo:** later.

**Still open:**

See the questionnaire in the hand-over message. It is repeated here in short:
- VID registration date
- the email product (Workspace or Gmail)
- who will be your accountant
- ~~Formspree plan and DPA~~ (Formspree replaced on 15 Dec 2026)
- the hosting decision
- the partner's role
- whether 2FA is on
- the bio motivation
- the response-time promise
- the launch date
- whether there are any licences or other activities

## 12. Draft agreements (not in this repository)

Prepared for lawyer review and kept in `private-drafts/`, which is excluded by `.gitignore`. They were sent to the owner directly:
- Supplier Business Development & Commission Agreement (with non-circumvention, confidentiality, introduction records, existing customer exclusions, tail period, reporting, termination and governing law)
- Buyer Supplier-Search Agreement
- Mutual Non-Disclosure Agreement
- Data Processing Addendum (for clients that hand over customer or contact lists)

## 13. Version history

| Version | Date | Change |
|---|---|---|
| 0.x | Before 3 Dec 2026 | A basic Privacy Policy only |
| 1.0 | 3 Dec 2026 | Full Privacy Policy, Terms of Use, Legal notice, Accessibility statement and Third-party licences in EN/LV; form notice; security policy. Effective and last-updated date: 3 December 2026 (set at the owner's request). Items marked `[[CONFIRM]]` are still open |
| 1.1 | 5 Dec 2026 | Owner answers applied: no accountant (recipient removed from Privacy Policy), two-factor authentication confirmed (placeholder removed). Effective and last-updated date: 5 December 2026 |
| 1.2 | 11 Dec 2026 | At the owner's request, the VID / self-employed status was removed from the website (footer status line and Legal notice "Legal form"). The Legal notice now says only: private individual, not in the Commercial Register. Effective and last-updated date: 11 December 2026 |
| 1.3 | 11 Dec 2026 | Website made English-only at the owner's request (Latvian pages unpublished; Latvian sources kept in `src/` and switchable with `languages` in `site.config.json`). Terms: language clause now "published in English". Privacy: the page-language form field was removed. Effective and last-updated date: 11 December 2026 |
| 1.4 | 15 Dec 2026 | Owner answers applied. Hosting moved to Cloudflare Pages (Privacy: website-visits paragraph, recipients and transfers updated; GitHub no longer listed). Email confirmed as Google Workspace (processor under Google's Cloud Data Processing Addendum). Transfers checked against the DPF list on 15 Dec 2026: Google LLC and Cloudflare, Inc. active; Formspree, Inc. withdrawn and no public data processing terms - left as `[[CONFIRM]]` until Formspree's terms are obtained or it is replaced. Accessibility: microenterprise note removed at the owner's request (wording kept). Founder's photo added the same day (cropped, alt text set), so the "photo not yet available" limitation was removed. Latvian sources (unpublished) not updated. Still open: outreach review (Privacy section 6). Effective and last-updated date: 15 December 2026 |
| 1.5 | 15 Dec 2026 | Owner answers applied: outreach wording kept (option A, the strict reading of Section 9 - no cold email to named personal addresses without consent) and its review note removed; lawyer review still recommended. Formspree replaced by the site's own contact endpoint on Cloudflare (Workers + Email Sending): Privacy summary, recipients, transfers, retention, security, cookies and Terms links sections updated; Formspree removed everywhere. Release build passes with no placeholders. Effective and last-updated date: 15 December 2026 |
| 1.6 | 20 Dec 2026 | Owner requests: Cloudflare Web Analytics and Cloudflare Turnstile added. Privacy: summary, 3(d) website visits (analytics), new 3(e) spam check, purposes (statistics; spam check under website security), recipients, retention, security and cookies (section 13) updated; Terms third-party links section and Licences note updated; footer and form notice no longer say "no tracking". Latvian version published again and synced with English (Formspree, GitHub and old hosting text removed). Contact email `kristofers@truwio.com` and LinkedIn `linkedin.com/in/kristoferskelpis` updated. Effective and last-updated date: 20 December 2026 |
| 1.6 (wording) | 20 Dec 2026 | Same day, no change in substance: Accessibility statement known limitations now say the fading text applies on computers only (phones and tablets scroll normally); Privacy cookie section cites Section 7.¹ (was "7.1"); Latvian Terms wording fix ("Datu valsts inspekcijas vietni"). Last-updated date: 20 December 2026 |

## 14. Maintenance schedule

- **Dates rule (owner's instruction, 3 Dec 2026):** every time legal information is updated, set `legalUpdatedDate` in `site.config.json` to the date of the change, without asking. For a new version, also set `legalEffectiveDate` and bump `legalVersion`, and add a row to section 13.

- **Every change that adds a script, font, embed or analytics:** re-run the storage and request tests; update the Privacy Policy section 13 and this file; introduce consent management **before** any non-essential technology goes live.
- **Every quarter:** apply outreach retention; check the suppression list; check the Cloudflare and email account security, and the contact form's delivery (send a test).
- **Every 6 months:** check provider terms and DPF status; check likumi.lv for amendments to the laws in section 2; renew `security.txt` before it expires (it is regenerated by the build with a one-year expiry).
- **Every year:** a full review of the legal pages, with the effective date and version updated, and an accessibility re-test.
- **On a status change** (IK or SIA registration, VAT registration, an employee, a new host): update the legal notice, the Privacy Policy, the agreements and this file at once.
