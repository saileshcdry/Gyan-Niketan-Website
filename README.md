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
- **Classrooms described as they are** — whiteboards in every room, interactive smart boards in the senior classes, a ceiling fan in every classroom. The claims live in one spec list on the homepage and in the facilities list on *Academics*, and `scripts/check.js` fails the build if they disappear.
- **Printable notice letterhead** — clicking a notice opens a formal letterhead with a Print button and automatic paper size (A5 for short notices, A4 for longer ones).
- **Exam routines from a spreadsheet** — the admin panel parses an uploaded **CSV** into a class-by-date matrix and stores it on the notice; the letterhead renders it as a table, split into chunks of seven class columns so it stays legible on a phone and fits A4. Legacy row-based schedules (`[{date, time, subject, grade}]`) are still supported.
- **Motion with a brake** — a hand-written CSS/JS motion layer: a staggered hero entrance, a slow push-in on the hero photograph, scroll-reveal with stagger, a coral scroll-progress hairline, and hover states that lift and glide. Everything is switched off under `prefers-reduced-motion: reduce`.
- **Mobile action bar** — on phones, a sticky *Apply for admission* / *Call the office* bar appears once the visitor scrolls past the hero.
- **Privacy-first map** — Google Maps is loaded only when a visitor presses *Load interactive map*; no third-party iframe or script runs before that.
- **No broken images** — a missing photo degrades into a designed monogram plate with the subject's initials, never a browser error icon.
- **Photo gallery** — filterable by category with a full-screen lightbox (keyboard-navigable, focus-trapped).
- **Enquiry forms that actually deliver** — both forms compose a real message to the school mailbox by default, or POST to your own form endpoint if you set one.
- **Admin panel** — `admin.html` signs in with a GitHub fine-grained token and writes notices/photos straight to the repository via the Contents API. No backend, no database.
- **Accessible** — skip link, ARIA labels, focus trapping and focus restoration on every dialog, `inert` background, keyboard navigation, and `prefers-reduced-motion` support.
- **Checked in CI** — a dependency-free script validates the data files, i18n coverage, local links and page metadata on every push.

---

## Design

The site is built to look like a place, not a template — and the place has weather.

![The palette: Midnight Navy, Ice Blue and Hot Coral](docs/palette-midnight-ice-coral.webp)

- **Gradient fields, not flat bands.** Every large surface is a gradient built from four contrast-checked stops: the homepage opens on midnight navy running to slate blue, with an ice-blue glow in one corner and a coral one in the other; the call to action moves navy → violet-navy → deep blue; the footer sinks to near-black. Nothing is a single flat fill.
- **An ice-to-coral ribbon.** The facts ticker — whiteboards, smart boards, fans, labs — runs across the one bright gradient on the page, in midnight on ice blue running to hot coral. The primary button wears the same ribbon.
- **Photographs are printed in two colours.** Each plate is a duotone (midnight navy → slate blue → ice blue) and comes back to full colour on hover. It is a blend layer over the image inside the same box, so captions are never tinted.
- **Three colours, three jobs.** Midnight Navy `#0C1E3D` is the ground — every dark field, every piece of type, every shadow. Ice Blue `#A9D8F5` is the cold light — links and accents on the navy, soft tinted chips on paper. Hot Coral `#FF6B5B` is the heat — the primary action, the warm corner of each field, and nothing else. The paper is a cold, faintly blue `#F4F8FD`; the type on dark fields is frost `#F2F8FF`.
- **Coral never carries black type.** It carries Midnight Navy (`#0C1E3D`, 4.4–5.9:1) or frost (4.5:1+). Where coral has to be *read* on paper — an eyebrow, an accent, a chip label — the token drops to `--coral-700` `#B3341F`, which clears AA on white, on the paper and on its own pale wash.
- **Nepal, on the record.** The Devanagari lockup sits above the homepage headline in hot coral, the footer carries the school's Nepali name and the Bikram Sambat founding year (2055), counters render in Devanagari digits in Nepali mode, and the photographs are of this village, this building and these students.
- **Motion with restraint.** The ticker scrolls, the hero cascades in, the photograph pushes in slowly, cards lift two pixels and the duotone lifts on hover. All of it stops under `prefers-reduced-motion: reduce`.

### Photographs

`assets/photos/` holds five crops of three source photographs. Each is pre-rendered at two or three widths in **AVIF, WebP and JPEG**, and served through `<picture>` with `srcset`/`sizes`, so a phone downloads roughly 30–50 KB instead of a megabyte. The hero image carries `fetchpriority="high"`; everything else is `loading="lazy"`. Every image has real `alt` text and explicit `width`/`height` — the identity check in CI fails the build if either goes missing.

| File | Subject | Source |
|------|---------|--------|
| `school.jpg` | The main building, morning | Photograph by Prakash Kushwaha (2025), watermark cropped out |
| `school-detail.jpg` | Assembly on the balconies | Crop of the same frame |
| `school-portrait.jpg` | Building, portrait crop | Crop of the same frame |
| `batch.jpg` | SEE Batch 2082 | School album |
| `dance.jpg` | Inter-school dance champions, 2082 | School album |

To swap in new photographs, crop them to the same subjects and re-run the three-width conversion (AVIF/WebP/JPEG); no build step is involved and no other file needs to change.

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
├── Homepage.jpg            Original campus photograph (source for the crops)
├── GNlogo.jpg              School logo — letterhead (print quality)
├── GNlogo.webp             School logo — header/footer
│
├── assets/
│   ├── favicon.svg         Scalable icon
│   ├── favicon-16.png / favicon-32.png / favicon-192.png / favicon-512.png
│   ├── apple-touch-icon.png
│   ├── gallery/            Gallery photos
│   ├── notice/             Downloadable attachments (e.g. exam routine CSV)
│   ├── photos/             Hero and school-life photographs (AVIF/WebP/JPEG)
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

No framework, so the design lives in one place: `css/style.css`. Every colour, gradient, typeface, radius and duration is a custom property at the top of the file.

- **Gradients are tokens, and their stops are tested.** `--grad-hero`, `--grad-band`, `--grad-cta`, `--grad-footer`, `--grad-accent`, `--grad-line`, `--grad-card` and `--grad-chip` are declared once. The four stops that can sit behind text (`--stop-night`, `--stop-indigo`, `--stop-teal`, `--stop-violet`) are separate tokens precisely so `scripts/check.js` can prove every one of them clears 4.5:1 with frost — a gradient is only safe if *every* stop under the type is safe, and that is now an assertion rather than a guess.
- **Sentence case, tight tracking.** Bricolage Grotesque at 600 sets headings with `-0.04em` tracking and a line-height just under 1; Instrument Sans reads body copy; Space Mono carries metadata at 0.62–0.7 rem. Nepali is set in Noto Sans Devanagari in *both* languages. Fluid `clamp()` scale throughout.
- **Gradient hairlines.** The header's bottom edge, the eyebrow rules, section dividers and the border that appears on a card on hover are all a 1 px `--grad-line` wash — a mask-composited border, so it follows the radius.
- **The duotone plate** (in section `30g`). `.campus-item picture`, `.gallery-thumb`, `.photo-frame` and the hero photograph each carry a `mix-blend-mode: color` layer over a desaturated image; hovering lifts it to `.1` opacity and the photograph returns to its real colours.
- **Surfaces.** Cards are white with a cool shadow and a gradient border on hover; forms, tables, chips, filters and the admin panel are all re-cut to the same vocabulary in section `30g`, so the older components cannot drift.
- **The ticker** is a double-length strip of real, translated claims (reusing existing i18n keys, so it is bilingual for free) on a 46-second loop. It is `aria-hidden`, because the same information is stated properly further down the page, and it stops under reduced motion.
- **Nepal layer** (section `30d`). The Devanagari lockup *ज्ञान निकेतन माध्यमिक विद्यालय* in hot coral with the lotus mark above the homepage headline; the school's Nepali name and Bikram Sambat founding year in the footer; Devanagari digits in the counters whenever Nepali is selected.
- **Motion.** One titled block (`30c. MOTION SYSTEM`) holds every keyframe: the staggered hero cascade, the slow push-in on the hero photograph, scroll reveals, the pulse on the admissions badge, and the ticker. One `prefers-reduced-motion` block switches all of it off.
- **Contrast is enforced.** `scripts/check.js` asserts WCAG AA for **twenty-six** real pairings — including the four gradient stops, both ends of the primary button's ice→coral gradient, the coral display tone over the navy stops, and `--coral-700` on the paper and on its own wash. Change a token and CI tells you which pair you broke.
- **Identity is guarded.** A second CI check fails if the Devanagari lockup, the lotus mark, the footer's Nepali name, the classroom spec list, or any of the five photographs (and their responsive variants) disappear — or if a photograph is ever given empty `alt` text or no `width`/`height`.

## Accessibility

What is actually implemented (rather than merely intended):

- Skip-to-content link on every page.
- The notice letterhead, gallery lightbox and admin dialogs are `role="dialog"` + `aria-modal`, trap <kbd>Tab</kbd>, close on <kbd>Esc</kbd> and on backdrop click, and restore focus to whatever opened them.
- The page behind an open dialog is marked `inert`, so screen readers and Tab cannot reach it.
- Notices and gallery tiles are keyboard-activatable (`Enter`/`Space`).
- Lightbox is navigable with <kbd>←</kbd> / <kbd>→</kbd> / <kbd>Esc</kbd>.
- Form errors are announced via `role="status"`, invalid fields get `aria-invalid`.
- Animations respect `prefers-reduced-motion: reduce`.
- Colour contrast meets WCAG AA — and `scripts/check.js` fails the build if a colour token drops one of twenty-six real foreground/background pairings below 4.5:1. Focus rings are coral-600, which clears the 3:1 non-text floor on white, on the paper and on the alternating surface.
- Labels never shrink below `.75rem`; the smallest informational type on screen is readable on a phone.
- Enquiry forms carry a visually hidden honeypot (`name="website"`) that automated submissions fill in and humans cannot reach.

Known gap: the header's language toggle label is written in the *target* language ("नेपाली" / "English"), which is conventional for bilingual sites but is not announced as a language change — `<html lang>` does update correctly.

---

## Credits

Built and maintained for Gyan Niketan English Secondary School.

Fonts: [Inter](https://fonts.google.com/specimen/Inter) and [Poppins](https://fonts.google.com/specimen/Poppins) via Google Fonts.
