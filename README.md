# Truwio

Website for **Truwio** — *Trusted introductions to new markets*. Built as plain static HTML, CSS and JS. It has no tracking and no third-party requests, and the fonts are hosted on the site itself.

## Structure

```
site.config.json     Contact details, legal details, site URL, form endpoint
src/i18n/en.json     All English text
src/i18n/lv.json     All Latvian text (DRAFT — please check)
src/templates/       Page templates (index.html, privacy.html)
src/assets/          CSS, JS, fonts, images
build.mjs            Builds the site (Node 18+, no dependencies)
docs/                Built site: upload or deploy this folder
```

The English pages are built at `/` and `/privacy.html`. The Latvian pages are built at `/lv/` and `/lv/privacy.html`. Each page links to its other-language version with `hreflang` tags and has its own title, description and Open Graph tags.

## Edit and rebuild

```bash
node build.mjs
```

The build stops with an error if a key exists in `en.json` but not in `lv.json`. To preview the built site locally:

```bash
cd docs && python3 -m http.server 8000
```

## Placeholders to fill in

Anything written as `[[LIKE THIS]]` shows on the site as a highlighted amber marker until you replace it.

**site.config.json**
- `siteUrl`: for example `https://truwio.lv`. Canonical URLs, social share tags and the sitemap need it.
- `email`, `linkedin`
- `legalName`, `regNumber`, `address`
- `formEndpoint`: the URL that receives the contact form (a form service such as Formspree or Basin, or your own endpoint). The form sends a normal POST request with the header `Accept: application/json`. Until you set it, the form opens the visitor's email app addressed to `email`.

**Text (en.json and lv.json)**
- `buyers.p4`, `faq.a1`: confirm that buyers pay nothing, then remove the marker.
- `about.bio`: your bio.
- `contact.lead`: your usual response time.
- `privacy.*`: date, hosting, email and form providers, retention period, and any transfers outside the EEA.

**Photo:** add `src/assets/img/kristofers.jpg`. Then, in `src/templates/index.html`, swap the `.portrait-ph` placeholder block for the commented-out `<img>` tag.

## Notes

- The Privacy Policy is a starting template, not legal advice. Have it checked before launch.
- The site sets no cookies. If you add analytics later, you will need a consent banner, and the Privacy Policy and footer text must be updated.
- All animation respects `prefers-reduced-motion`. The hero animation pauses when it is off-screen or the browser tab is hidden.
- Fonts: Space Grotesk and Inter, under the SIL Open Font License (`src/assets/fonts/OFL-*.txt`).

## Deploy

- **GitHub Pages:** Settings → Pages → Branch `main`, folder `/docs`.
- **Netlify / Cloudflare Pages:** build command `node build.mjs`, output directory `docs`.
