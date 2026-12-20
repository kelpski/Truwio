# Good morning - what happened overnight (20 Dec 2026)

## In one line
Phones and tablets now scroll like a normal website. The 3D stays in the background as a calm, dimmed layer. Every page was tested on phones, tablets and computers, and the bugs found were fixed. Everything is merged into `main`, so truwio.com updates on its own.

## What changed on phones and tablets
- **Normal scrolling.** The "scroll the side bar down, then the page switches" behaviour is gone. You swipe and the page moves under your finger like any other website.
- **Everything is visible right away.** All sections, steps, pricing cards and buyer/supplier points are laid out one after another. Nothing fades in or waits for scrolling.
- **3D is background only.** It is dimmer, runs at half the frame rate and lower resolution, and glides slowly to the section you're reading. This saves battery and stops stutter.
- **Stutter causes removed:**
  - **Background blur steps.** The background got blurrier in steps during the first 15 seconds, which caused visible "twitches". Fixed.
  - **Endless animations.** The glowing button ring and the "explore" line were animated all the time, which forced the phone to redraw every frame. They are now still on phones; computers keep them.
  - **Scroll measuring.** The scroll code no longer measures the page on every scroll.
  - **Blur effects.** The header and buttons no longer use the expensive blur effect on phones.
- **Header.** It is solid on phones, and text fades out under it instead of showing through.
- **Menu links.** Menu and "Jump to" links land with the section heading just below the header.
- **Landscape phones.**
  - The menu no longer runs off the bottom of the screen.
  - There is less empty space between sections.
- **Tablets.**
  - The "Explore the journey" hint no longer covers the Contact link.
  - The menu button sits on the right.
  - The dark box behind text now fades out at its sides.
- **Hero links.** "Skip the journey:" is renamed to "Jump to:" (LV: "Pāriet uz:"), since phones have no journey any more.
- **Contact in the menu.** "Get in touch" is now marked as the current menu item while you're on the contact section.

Computers (mouse) keep the full 3D journey exactly as before, with two small fixes:
- On screens narrower than 1500px, the chapter label next to the dots on the right no longer covers text. It appears when you hover over the dots.
- On tablet-sized desktop windows, the menu button is right-aligned.

## Text fixes
- **Latvian grammar:**
  - "atkārtotas saziņas posmā" (was "atkārtotu sazināšanos posmā").
  - "atkārtotā sazināšanā" (was "atkārtotā sazināšanās").
- **Accessibility statement (EN + LV).** It now says the fading text happens on computers only.
- **Legal wording:**
  - Privacy now cites "Section 7.¹" (was "7.1").
  - Latvian Terms say "Datu valsts inspekcijas vietni".
  - These are logged in `LEGAL-COMPLIANCE.md` section 13, dated 20 Dec 2026. Nothing changed in substance.
- **Licences page.** The table can now be scrolled with the keyboard.

## How it was tested
- **Four automated audits ran in parallel:**
  - Phones: iPhone SE, 13 and 14 Pro Max, Pixel 7, Galaxy S9+, in portrait and landscape.
  - Tablets: iPad Mini, iPad Pro 11 and Galaxy Tab S4, both orientations.
  - Desktops: from 1024px to 1920px wide, plus a touchscreen laptop.
  - Accessibility, SEO and Latvian text.
  - Phone scrolling performance.
- **Results:**
  - **Accessibility checker (axe):** 0 problems on all 13 pages, phone and desktop.
  - **HTML validator:** 0 errors.
  - **Links:** 0 broken.
  - **SEO tags:** all correct.
  - **Contact form:** tested end to end with the local Worker, including the Turnstile check.
  - **All my regression test suites:** all passing (launch 27/27, legal 25/25, navigation 18/18 + 13/13, Latvian 24/24, contact form 12/12 + 4/4, Turnstile 6/6 + unit tests).

## Status: the site is live and launch-ready
Still on your list (none of these block the site):
1. **Turnstile secret.** Confirm you added `TURNSTILE_SECRET` in Cloudflare (Worker → Settings → Variables and Secrets), then send one test message from your phone. Until it's added, the form still works, just without the spam check.
2. **Decide which language version of the Terms prevails.** Terms section 14 still says "These terms are published in English", but a Latvian version now exists too. Tell me "English prevails" or "Latvian prevails" and I'll update both.
3. **Riga or Ikšķile?** About says "Based in: Riga, Latvia", but your legal address is Ikšķile. Tell me which to show (for example "Riga area, Latvia").
4. **Google Search Console.** Check back in a few days that both home pages are indexed.
5. **Google Workspace.** Turn on DKIM and accept the Data Processing Addendum.
6. **Tax.** VID registration and VAT when needed. Have a lawyer read the legal pages when convenient.
7. **On your phone.** Open truwio.com and scroll top to bottom. It should feel like any normal website now.
