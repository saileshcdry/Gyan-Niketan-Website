# Gyan Niketan English Secondary School — Website

Official website for **Gyan Niketan English Secondary School**, Badan Nagar, Parsa-32, Madhesh Province, Nepal.

🌐 **Live site:** [saileshcdry.github.io/Gyan-Niketan-Website](https://saileshcdry.github.io/Gyan-Niketan-Website/)

A fast, dependency-free static site — plain HTML, CSS, and vanilla JavaScript. No framework, no build step, no npm, no `node_modules`. Hosted free on GitHub Pages. Notices and gallery photos are managed through a built-in GitHub-backed admin panel.

---

## Features

- **Bilingual** — English and Nepali, toggled with one click. The preference persists per browser and `<html lang>` switches to `ne` for Nepali.
- **Self-contained layout** — header and footer are injected from `js/layout.js` on every page, so they are identical everywhere and the phone number/email live in one `CONTACT` object.
- **English text in the HTML** — every `data-i18n` element also carries its English text, so pages are readable without JavaScript and stay indexable.
- **Dynamic notices** — loaded from `data/notices.json`, searchable and filterable (Exam / Holiday / Event / General).
- **Printable notice letterhead** — clicking a notice opens a formal letterhead with a Print button and automatic paper size (A5 for short notices, A4 for longer ones).
- **Exam routines from a spreadsheet** — the admin panel parses an uploaded **CSV** into a class-by-date matrix and stores it on the notice; the letterhead renders it as a table, split into chunks of seven class columns so it stays legible on a phone and fits A4. Legacy row-based schedules (`[{date, time, subject, grade}]`) are still supported.
- **Motion with a brake** — a hand-written CSS/JS motion layer: hero entrance cascade, slow ken-burns on the hero photo, scroll-reveal with stagger, a gold scroll-progress hairline, and hover states that lift and glide. Everything is switched off under `prefers-reduced-motion: reduce`.
- **Mobile action bar** — on phones, a sticky *Apply for admission* / *Call the office* bar appears once the visitor scrolls past the hero.
- **Privacy-first map** — Google Maps is loaded only when a visitor presses *Load interactive map*; no third-party iframe or script runs before that.
- **No broken images** — a missing photo degrades into a designed monogram plate with the subject's initials, never a browser error icon.
- **Photo gallery** — filterable by category with a full-screen lightbox (keyboard-navigable, focus-trapped).
- **Enquiry forms that actually deliver** — both forms compose a real message to the school mailbox by default, or POST to your own form endpoint if you set one.
- **Admin panel** — `admin.html` signs in with a GitHub fine-grained token and writes notices/photos straight to the repository via the Contents API. No backend, no database.
- **Accessible** — skip link, ARIA labels, focus trapping and focus restoration on every dialog, `inert` background, keyboard navigation, and `prefers-reduced-motion` support.
- **Checked in CI** — a dependency-free script validates the data files, i18n coverage, local links and page metadata on every push.

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Markup | HTML5 |
| Styling | CSS3 (custom properties, grid, flexbox) |
| Logic | Vanilla JavaScript (ES5-style syntax, no transpiler) |
| Hosting | GitHub Pages |
| Content | JSON files in `/data` |
| Admin | GitHub REST API (Contents endpoint) |
| CI | GitHub Actions running `scripts/check.js` (no dependencies) |

**No build step. No `package.json`. No `node_modules`.** Clone the repo, serve the folder over HTTP, and it runs.

---

## Project structure

```
.
├── index.html              Homepage
├── about.html              About Us
├── team.html               Our Team
├── academics.html          Academics
├── admissions.html         Admissions (enquiry form)
├── gallery.html            Photo Gallery
├── notices.html            Notice Board
├── contact.html            Contact (enquiry form)
├── admin.html              Admin panel (GitHub-token auth, noindex)
├── 404.html                Not-found page (GitHub Pages uses this automatically)
├── README.md
├── robots.txt, sitemap.xml
├── Homepage.jpg            Hero photo (fallback)
├── Homepage-1280.webp      Hero photo, 1280px
├── Homepage-800.webp       Hero photo, 800px
├── GNlogo.jpg              School logo — letterhead (print quality)
├── GNlogo.webp             School logo — header/footer
│
├── assets/
│   ├── favicon.svg         Scalable icon
│   ├── favicon-16.png / favicon-32.png / favicon-192.png / favicon-512.png
│   ├── apple-touch-icon.png
│   ├── gallery/            Gallery photos
│   ├── notice/             Downloadable attachments (e.g. exam routine CSV)
│   └── team/               Faculty photos
│
├── css/
│   ├── style.css           Global styles, tokens, header, footer, letterhead, print
│   └── admin.css           Admin dashboard styles
│
├── js/
│   ├── layout.js           Injects SVG sprite + header + footer; CONTACT details
│   ├── data.js             Loads and normalises /data/*.json
│   ├── i18n.js             EN/NP dictionaries + language runtime (window.GN_I18N)
│   ├── main.js             Page logic, letterhead modal, lightbox, forms
│   └── admin.js            Admin panel — GitHub Contents API
│
├── data/
│   ├── notices.json        Notice board content
│   └── gallery.json        Gallery content
│
├── scripts/
│   └── check.js            Dependency-free data/i18n/link/metadata checks
│
└── .github/workflows/
    └── checks.yml          Runs the checks on every push and pull request
```

---

## Admin panel — setup

The admin panel at `/admin.html` lets you add, edit and delete notices and gallery photos without touching the repo. It talks directly to GitHub's Contents API using a Personal Access Token.

### 1. Create a fine-grained token

1. Go to **[github.com/settings/tokens?type=beta](https://github.com/settings/tokens?type=beta)**
2. Click **Generate new token**
3. Name it `gyan-niketan-admin`, set an expiry (e.g. 90 days)
4. **Repository access** → *Only select repositories* → pick this repo
5. **Permissions** → *Contents: Read and write*
6. Generate and copy the token

### 2. Sign in

1. Open `/admin.html`
2. Repository: `saileshcdry/Gyan-Niketan-Website`
3. Branch: `main` (change this only if the site is served from another branch)
4. Paste the token, click **Sign in**

The token is verified against the GitHub API before the dashboard opens, so an expired token fails loudly instead of looking like an empty repository.

> **Where the token lives:** in **`sessionStorage` for that tab only** — it is forgotten when the tab closes and is never written to `localStorage`. Any token left in `localStorage` by an older version of this page is migrated once and then deleted. Click **Sign out** on a shared computer.

### 3. Manage content

**Notices tab** — add/edit/delete notices with English and Nepali titles, an optional **"Hide from the website after"** date, and an optional exam routine. Category is one of: General, Exam, Holiday, Event.

**Exam routines** — export your spreadsheet as **CSV** (Excel: *File → Save As → CSV*) with dates in the first column and one column per class (`Class PG`, `Class Nursery`, … `Class 10`), then upload it. The routine is stored as a matrix and printed as a table. Excel files are deliberately **not** parsed in the browser: doing so would mean loading a third-party script into the page that holds your token.

**Gallery tab** — upload/edit/delete photos (JPG/PNG/WebP, max 2 MB). Category is one of: School, Classroom, Lab, Sports, Event. Deleting a photo also deletes the image file from the repository, and replacing a photo removes the old file, so the repo does not grow forever.

Every save is a real commit to the selected branch. Changes go live in about a minute.

### Safety behaviour

- If the content files cannot be loaded (expired token, rate limit, network), the dashboard says so and **disables editing** — it will never save an empty list over your real data.
- Editing a notice preserves fields the form doesn't show (such as `attachment` or legacy `message_*` keys).
- A conflicting edit made in another tab produces a clear "reload and try again" message rather than a silent overwrite.

---

## Enquiry forms

`admissions.html` and `contact.html` both submit through `js/main.js`.

- **Default (no configuration):** the form validates the fields, then opens the visitor's email app with a pre-filled message to the school address from `CONTACT`. The visitor is told to press *Send*, with the phone number and email shown as a fallback. Nothing is silently swallowed.
- **To POST to a form service instead** (Formspree, a Cloudflare Worker, etc.), set `FORM_ENDPOINT` near the top of `js/main.js`:

  ```js
  var FORM_ENDPOINT = 'https://formspree.io/f/xxxxxxxx';
  ```

  Failed submissions then show an error and keep the typed values; successful ones show the confirmation message and reset the form.

Fields are validated before submission, the browser's native validation is left enabled, and the status message is announced through `role="status"`.

---

## Local development

No build step is needed, but **serve over HTTP** — browsers block `fetch()` on `file://`, so the notice board and gallery will not load if you open the HTML directly.

```bash
# Python 3
python3 -m http.server 8000

# or Node
npx serve .
```

Then open <http://localhost:8000>.

### Running the checks

```bash
node scripts/check.js        # data, i18n, links, metadata
for f in js/*.js; do node --check "$f"; done
```

`scripts/check.js` fails the build if, for example:

- a gallery entry points at an image that isn't in the repo,
- a notice uses a `schedule` shape the renderer can't handle,
- an i18n key used in markup is missing from the dictionaries, or EN and NP drift apart,
- a local `href`/`src` 404s,
- a page loses its CSP, canonical or Open Graph tags.

The same script runs in GitHub Actions on every push and pull request (`.github/workflows/checks.yml`).

---

## Deployment

Hosted on **GitHub Pages**, serving from the `main` branch root.

To deploy your own copy:

1. Fork or clone this repo
2. Push to `main`
3. Repo **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save
4. Wait about a minute; the site appears at `https://<user>.github.io/<repo>/`

If you use a different repository name, update:

- the repository placeholder in `admin.html`'s login field,
- the `canonical`, `og:url`, `og:image` and `twitter:image` tags in every page's `<head>`,
- the `url`/`logo`/`image` values in the `School` JSON-LD block in `index.html`,
- `sitemap.xml` and `robots.txt`.

---

## Editing content manually

Both JSON files live in `/data/` and are safe to edit by hand — the admin panel is just a convenience. Run `node scripts/check.js` afterwards to catch typos.

### `data/notices.json`

An array of notice objects:

```json
{
  "id": "n-2026-04-02-1",
  "date": "2026-04-02",
  "cat": "holiday",
  "title_en": "Dashain & Tihar Holiday Notice",
  "title_np": "दशैं र तिहार बिदा सूचना",
  "excerpt_en": "The school will remain closed for the festive season.",
  "excerpt_np": "चाडपर्वको अवसरमा विद्यालय बन्द रहनेछ।"
}
```

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | Unique and stable. Never reuse an id. |
| `date` | string | ISO `YYYY-MM-DD`. Notices sort newest first. |
| `cat` | string | One of `general`, `exam`, `holiday`, `event`. |
| `title_en` / `title_np` | string | At least one is required. Shown on the card and in the letterhead heading. |
| `excerpt_en` / `excerpt_np` | string | Body text (plain text; line breaks are preserved in the letterhead). `message_en` / `message_np` are accepted as legacy aliases. |
| `expires` | string *(optional)* | `YYYY-MM-DD`. After this date the notice disappears from the public site but stays in the admin panel. |
| `attachment` | string *(optional)* | Repo-relative path (e.g. `assets/notice/exam-routine-2083.csv`). Rendered as a download link inside the letterhead. |
| `schedule` | array or object *(optional)* | Exam routine — see below. |

**Schedule shape 1 — matrix** (what the admin panel writes; one column per class):

```json
{
  "type": "matrix",
  "dateLabel": "Date (2083)",
  "classes": ["P.G.", "Nursery", "LKG"],
  "rows": [
    { "date": "06/22", "subjects": ["English", "English", "English"] }
  ]
}
```

`rows[].subjects` must have the same length as `classes` — the checker enforces this.

**Schedule shape 2 — rows** (legacy, still rendered):

```json
[{ "date": "2026-06-22", "time": "10:00 AM", "subject": "English", "grade": "Class 5" }]
```

### `data/gallery.json`

An array of gallery items:

```json
{
  "id": "g-1",
  "cat": "school",
  "title_en": "Main School Building",
  "title_np": "मुख्य विद्यालय भवन",
  "src": "assets/gallery/campus-1.jpg"
}
```

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | Unique. |
| `cat` | string | One of `school`, `classroom`, `lab`, `sports`, `event`. |
| `title_en` / `title_np` | string | Caption in the grid and lightbox. |
| `src` | string | Path to a file that **must exist** — the checker fails otherwise. Keep photos around 1400px wide. |

> The gallery currently holds only the two photos that exist in `assets/gallery/`. Add the image file first, then the JSON entry (or upload through the admin panel, which does both).

---

## Design system & motion

No framework, so the design lives in one place: `css/style.css`. The palette is taken from the school crest itself — the royal-blue star, the red lotus with its flame, the green laurel and the gold ribbon.

- **Four colours, one job each.** Crest **blue** (`--navy`, `--navy-600`) for structure and dark bands, lotus **red** (`--crimson`) for links and emphasis, laurel **green** (`--green`) for accents, ribbon **gold** (`--gold`) for primary actions and brand marks — all over an **ink** text colour on warm **cream** paper (`--cream`, `--paper-2`) with warm hairlines (`--line`) instead of grey.
- **Type.** `Manrope` (500–800) for headings with tight tracking, `Inter` for body, `Noto Sans Devanagari` (`--font-np`) applied automatically in Nepali. Fluid `clamp()` scale, so there is no separate mobile ramp.
- **Nepal layer** (section `30d`). The Devanagari lockup *ज्ञान निकेतन माध्यमिक विद्यालय* above the homepage headline, a lotus watermark drawn from the crest, a three-range **Himalaya ridge** above every footer that drifts on scroll, a four-colour crest strip opening the footer, and the Bikram Sambat founding year.
- **Nepali numerals.** In Nepali the counters render in Devanagari digits and re-render when the language is switched.
- **Motion.** One titled block (`30c. MOTION SYSTEM`) holds every keyframe; one `prefers-reduced-motion` block switches all of it off, including the ridge drift and parallax.
- **Contrast is enforced.** `scripts/check.js` asserts WCAG AA for sixteen real pairings across the new palette — crimson links on both surfaces, ink on gold, copy on the crest-blue band, eyebrow gold, muted captions.

## Accessibility

What is actually implemented (rather than merely intended):

- Skip-to-content link on every page.
- The notice letterhead, gallery lightbox and admin dialogs are `role="dialog"` + `aria-modal`, trap <kbd>Tab</kbd>, close on <kbd>Esc</kbd> and on backdrop click, and restore focus to whatever opened them.
- The page behind an open dialog is marked `inert`, so screen readers and Tab cannot reach it.
- Notices and gallery tiles are keyboard-activatable (`Enter`/`Space`).
- Lightbox is navigable with <kbd>←</kbd> / <kbd>→</kbd> / <kbd>Esc</kbd>.
- Form errors are announced via `role="status"`, invalid fields get `aria-invalid`.
- Animations respect `prefers-reduced-motion: reduce`.
- Colour contrast meets WCAG AA — and `scripts/check.js` fails the build if a colour token drops one of ten real foreground/background pairings below 4.5:1. Focus rings are visible on all interactive elements.
- Labels never shrink below `.75rem`; the smallest informational type on screen is readable on a phone.
- Enquiry forms carry a visually hidden honeypot (`name="website"`) that automated submissions fill in and humans cannot reach.

Known gap: the header's language toggle label is written in the *target* language ("नेपाली" / "English"), which is conventional for bilingual sites but is not announced as a language change — `<html lang>` does update correctly.

---

## Credits

Built and maintained for Gyan Niketan English Secondary School.

Fonts: [Inter](https://fonts.google.com/specimen/Inter) and [Poppins](https://fonts.google.com/specimen/Poppins) via Google Fonts.
