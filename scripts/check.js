#!/usr/bin/env node
/**
 * scripts/check.js — dependency-free integrity checks for the static site.
 *
 * Catches the failure modes that have actually happened in this repo:
 *   • a gallery/notice entry pointing at a file that isn't there
 *   • a notice `schedule` the public renderer cannot understand
 *   • an i18n key used in markup that isn't in the dictionaries
 *     (or defined in English but never translated)
 *   • a page that lost its CSP / canonical / OG metadata
 *   • a local href/src that 404s
 *
 * Run with:  node scripts/check.js
 * Exit code 1 on error, 0 otherwise (warnings never fail the build).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const errors = [];
const warnings = [];
const ok = [];

const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);
const pass = (msg) => ok.push(msg);

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const relPath = (p) => path.relative(ROOT, p).split(path.sep).join('/');

const NOTICE_CATS = ['exam', 'holiday', 'event', 'general'];
const GALLERY_CATS = ['school', 'classroom', 'lab', 'sports', 'event'];

/* ------------------------------------------------------------------ */
/* 1 · JSON data files                                                */
/* ------------------------------------------------------------------ */

function loadJSON(rel) {
  if (!exists(rel)) {
    err(`${rel}: file is missing`);
    return null;
  }
  try {
    return JSON.parse(read(rel));
  } catch (e) {
    err(`${rel}: invalid JSON — ${e.message}`);
    return null;
  }
}

function checkNotices() {
  const notices = loadJSON('data/notices.json');
  if (!notices) return;
  if (!Array.isArray(notices)) {
    err('data/notices.json: must be an array');
    return;
  }

  const ids = new Set();
  notices.forEach((n, i) => {
    const where = `data/notices.json[${i}]${n && n.id ? ` (${n.id})` : ''}`;
    if (!n || typeof n !== 'object') { err(`${where}: not an object`); return; }

    if (!n.id) err(`${where}: missing "id"`);
    else if (ids.has(n.id)) err(`${where}: duplicate id "${n.id}"`);
    else ids.add(n.id);

    if (!n.date || !/^\d{4}-\d{2}-\d{2}$/.test(n.date)) {
      err(`${where}: "date" must be YYYY-MM-DD (got ${JSON.stringify(n.date)})`);
    }
    if (NOTICE_CATS.indexOf(n.cat) === -1) {
      err(`${where}: "cat" must be one of ${NOTICE_CATS.join(', ')} (got ${JSON.stringify(n.cat)})`);
    }
    if (!n.title_en && !n.title_np) err(`${where}: needs title_en or title_np`);
    if (n.expires && !/^\d{4}-\d{2}-\d{2}$/.test(n.expires)) {
      err(`${where}: "expires" must be YYYY-MM-DD`);
    }
    if (n.attachment && !exists(n.attachment)) {
      err(`${where}: attachment "${n.attachment}" does not exist`);
    }

    /* schedule: legacy rows array OR the matrix shape produced by the admin panel —
       both must be renderable by js/main.js */
    if (n.schedule !== undefined) {
      const s = n.schedule;
      if (Array.isArray(s)) {
        s.forEach((row, j) => {
          if (!row || typeof row !== 'object') err(`${where}: schedule[${j}] is not an object`);
        });
      } else if (s && s.type === 'matrix') {
        if (!Array.isArray(s.classes) || !s.classes.length) {
          err(`${where}: matrix schedule needs a non-empty "classes" array`);
        }
        if (!Array.isArray(s.rows) || !s.rows.length) {
          err(`${where}: matrix schedule needs a non-empty "rows" array`);
        }
        if (Array.isArray(s.classes) && Array.isArray(s.rows)) {
          s.rows.forEach((row, j) => {
            if (!row || !row.date) err(`${where}: schedule row ${j} has no "date"`);
            const subjects = (row && row.subjects) || [];
            if (subjects.length !== s.classes.length) {
              err(`${where}: schedule row ${j} has ${subjects.length} subjects for ${s.classes.length} classes`);
            }
          });
        }
      } else {
        err(`${where}: "schedule" must be an array of rows or a { type: "matrix" } object`);
      }
    }
  });

  pass(`data/notices.json: ${notices.length} notices validated`);
}

function checkGallery() {
  const gallery = loadJSON('data/gallery.json');
  if (!gallery) return;
  if (!Array.isArray(gallery)) {
    err('data/gallery.json: must be an array');
    return;
  }

  const ids = new Set();
  gallery.forEach((g, i) => {
    const where = `data/gallery.json[${i}]${g && g.id ? ` (${g.id})` : ''}`;
    if (!g || typeof g !== 'object') { err(`${where}: not an object`); return; }

    if (!g.id) err(`${where}: missing "id"`);
    else if (ids.has(g.id)) err(`${where}: duplicate id "${g.id}"`);
    else ids.add(g.id);

    if (GALLERY_CATS.indexOf(g.cat) === -1) {
      err(`${where}: "cat" must be one of ${GALLERY_CATS.join(', ')} (got ${JSON.stringify(g.cat)})`);
    }
    if (!g.src) err(`${where}: missing "src"`);
    else if (!exists(g.src)) {
      err(`${where}: image "${g.src}" does not exist — this renders as a broken photo`);
    }
    if (!g.title_en && !g.title_np) err(`${where}: needs title_en or title_np`);
  });

  pass(`data/gallery.json: ${gallery.length} photos validated`);
}

/* ------------------------------------------------------------------ */
/* 2 · i18n coverage                                                  */
/* ------------------------------------------------------------------ */

function parseDictionary(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = endMarker ? source.indexOf(endMarker) : source.length;
  if (start === -1) return null;
  const block = source.slice(start, end === -1 ? source.length : end);
  const map = new Map();
  const re = /'([A-Za-z0-9_.\-]+)'\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
  let m;
  while ((m = re.exec(block))) {
    map.set(m[1], m[2] !== undefined ? m[2] : m[3]);
  }
  return map;
}

/* Keys built at runtime as 'prefix' + value, or picked from a variable. */
const DYNAMIC_PREFIXES = ['noti.cat.'];
const DYNAMIC_KEYS = ['form.error.required', 'form.error.email'];

function checkI18n() {
  const src = read('js/i18n.js');
  const en = parseDictionary(src, 'en: {', 'np: {');
  /* the np block ends where the runtime code starts, otherwise the
     `lang === 'np' ? 'ne' : 'en'` line is parsed as a dictionary entry */
  const np = parseDictionary(src, 'np: {', 'Language runtime');
  if (!en || !np) {
    err('js/i18n.js: could not locate the en/np dictionaries');
    return;
  }

  for (const key of en.keys()) {
    if (!np.has(key)) err(`js/i18n.js: "${key}" has no Nepali translation`);
  }
  for (const key of np.keys()) {
    if (!en.has(key)) err(`js/i18n.js: "${key}" exists in Nepali but not English`);
  }

  const used = new Set();
  const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
  for (const file of files) {
    const html = read(file);
    for (const m of html.matchAll(/data-i18n="([^"]+)"/g)) {
      /* a key may carry a "|serif" marker: i18n.js sets the value's last
         word in the display serif. Validate the key itself. */
      const key = m[1].replace(/\|serif$/, '');
      used.add(key);
      if (!en.has(key)) err(`${file}: data-i18n="${m[1]}" is not defined in js/i18n.js`);
    }
    for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
      m[1].split(',').forEach((pair) => {
        const key = pair.split(':')[1];
        if (!key) return;
        const k = key.trim();
        used.add(k);
        if (!en.has(k)) err(`${file}: data-i18n-attr key "${k}" is not defined in js/i18n.js`);
      });
    }
  }

  for (const file of fs.readdirSync(path.join(ROOT, 'js'))) {
    if (!file.endsWith('.js')) continue;
    const js = read(`js/${file}`);
    for (const m of js.matchAll(/\bt\('([^']+)'\)/g)) {
      used.add(m[1]);
      if (!en.has(m[1])) err(`js/${file}: t('${m[1]}') is not defined in js/i18n.js`);
    }
  }
  /* layout.js builds nav keys from a data model and emits data-i18n attributes */
  const layout = read('js/layout.js');
  for (const m of layout.matchAll(/key:\s*'([^']+)'/g)) {
    used.add(m[1]);
    if (!en.has(m[1])) err(`js/layout.js: nav key "${m[1]}" is not defined in js/i18n.js`);
  }
  for (const m of layout.matchAll(/data-i18n="([A-Za-z0-9_.]+)"/g)) {
    used.add(m[1]);
    if (!en.has(m[1])) err(`js/layout.js: data-i18n="${m[1]}" is not defined in js/i18n.js`);
  }

  /* Keys chosen at runtime (ternaries, table lookups) count as referenced. */
  for (const file of fs.readdirSync(path.join(ROOT, 'js'))) {
    if (!file.endsWith('.js')) continue;
    for (const m of read(`js/${file}`).matchAll(/'([A-Za-z0-9_.\-]+)'/g)) {
      if (en.has(m[1])) used.add(m[1]);
    }
  }

  const dead = [...en.keys()].filter((k) => {
    if (used.has(k)) return false;
    if (DYNAMIC_KEYS.indexOf(k) !== -1) return false;
    return !DYNAMIC_PREFIXES.some((p) => k.startsWith(p));
  });
  if (dead.length) {
    warn(`js/i18n.js: ${dead.length} key(s) defined but never used — ${dead.join(', ')}`);
  }

  pass(`js/i18n.js: ${en.size} keys, EN/NP parity verified, ${used.size} references resolved`);
}

/* ------------------------------------------------------------------ */
/* 3 · Local asset references resolve                                 */
/* ------------------------------------------------------------------ */

const SKIP = /^(https?:|mailto:|tel:|data:|javascript:|#|\/\/)/;

function checkReferences() {
  const files = [
    ...fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')),
    ...fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
  ];

  let checked = 0;
  for (const file of files) {
    const body = read(file);
    const refs = new Set();
    for (const m of body.matchAll(/(?:href|src)="([^"]+)"/g)) refs.add(m[1]);
    /* references built in JS strings, e.g. src="' + f + '" — skip those with quotes */
    for (const ref of refs) {
      if (!ref || SKIP.test(ref) || /['"+]/.test(ref)) continue;
      const clean = ref.split('?')[0].split('#')[0];
      if (!clean) continue;
      checked++;
      if (!exists(clean)) err(`${file}: references "${clean}" which does not exist`);
    }
  }
  pass(`${checked} local references resolved`);
}


/* ------------------------------------------------------------------ */
/* 4 · Page metadata (CSP, canonical, OG, no dead scripts)            */
/* ------------------------------------------------------------------ */

function checkPages() {
  const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
  for (const page of pages) {
    const html = read(page);
    if (!/http-equiv="Content-Security-Policy"/.test(html)) {
      err(`${page}: missing Content-Security-Policy meta tag`);
    }
    const noindexPage = page === 'admin.html' || page === '404.html';
    if (!noindexPage) {
      if (!/rel="canonical"/.test(html)) err(`${page}: missing canonical link`);
      if (!/property="og:image"/.test(html)) err(`${page}: missing og:image`);
      if (!/property="og:title"/.test(html)) err(`${page}: missing og:title`);
    }
    if (/js\/icons\.js/.test(html)) err(`${page}: references js/icons.js which no longer exists`);
  }
  pass(`${pages.length} pages: CSP + social metadata present`);
}

/* A shared contact block means the number only has to change in one place. */
function checkContactConsistency() {
  const layout = read('js/layout.js');
  const phoneHref = (layout.match(/phoneHref:\s*'([^']+)'/) || [])[1];
  const email = (layout.match(/email:\s*'([^']+)'/) || [])[1];
  if (!phoneHref || !email) {
    err('js/layout.js: CONTACT block is missing phoneHref/email');
    return;
  }
  for (const page of fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'))) {
    const html = read(page);
    for (const m of html.matchAll(/href="tel:([^"]+)"/g)) {
      if (m[1] !== phoneHref) warn(`${page}: tel:${m[1]} does not match CONTACT.phoneHref (${phoneHref})`);
    }
    for (const m of html.matchAll(/href="mailto:([^"]+)"/g)) {
      if (m[1] !== email) warn(`${page}: mailto:${m[1]} does not match CONTACT.email (${email})`);
    }
  }
  pass('contact details consistent with js/layout.js');
}

/* ------------------------------------------------------------------ */
/* 4b · Colour contrast guard                                          */
/*    Every pair below is a real pairing in the stylesheet. Editing a   */
/*    token that drops one of them below AA now fails the build.        */
/* ------------------------------------------------------------------ */

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
}

function relLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a, b) {
  const la = relLuminance(a);
  const lb = relLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/* Eighteen real pairings, including the four gradient stops that sit
   behind text. A gradient is only safe if *every* stop it passes under
   the type clears the floor, so the stops are tokens and are tested. */
const CONTRAST_PAIRS = [
  ['ink', 'paper', 'headings and body copy'],
  ['text', 'paper-2', 'body copy on the alternating surface'],
  ['deep-marine', 'paper', 'links on paper'],
  ['deep-marine', 'paper-2', 'links on the alternating surface'],
  ['cream', 'stop-night', 'frost type over the dark end of a gradient'],
  ['cream', 'stop-indigo', 'frost type over the navy stop'],
  ['cream', 'stop-teal', 'frost type over the blue stop'],
  ['cream', 'stop-violet', 'frost type over the violet-navy stop'],
  ['cream', 'ink', 'frost type on a flat midnight panel'],
  ['ice-300', 'stop-night', 'hero link over the dark end'],
  ['ice-300', 'stop-indigo', 'breadcrumb over the navy stop'],
  ['ice-300', 'stop-teal', 'hero link over the blue stop'],
  ['ice-300', 'navy-900', 'footer headings on the footer gradient'],
  ['label-on-accent', 'ice', 'primary button label over the cool end of the accent gradient'],
  ['label-on-accent', 'coral', 'primary button label over the coral end'],
  ['label-on-accent', 'coral-600', 'label at the far end of the button hover'],
  ['label-on-accent', 'ice-400', 'label on the ice border wash'],
  ['coral-700', 'paper', 'eyebrow on paper'],
  ['coral-700', 'paper-2', 'eyebrow on the alternating surface'],
  ['coral-700', 'coral-100', 'coral pill text on its own wash'],
  ['coral-700', 'coral-50', 'coral form status on its own wash'],
  ['coral', 'stop-night', 'coral accents over the dark end'],
  /* coral cannot clear 4.5:1 on the lighter stops, so coral accents are
     constrained to the field's dark end by css/style.css. Assert the pair
     that actually renders (hero eyebrow over the dark stop) instead. */
  ['coral', 'stop-night', 'coral accent over the dark end of the field'],
  ['gray-500', 'paper', 'muted caption'],
  ['gray-700', 'paper-2', 'secondary copy on the alternating surface'],
  ['white', 'ink', 'pills and table headers'],
];

function checkContrast() {
  const css = read('css/style.css');
  const rootStart = css.indexOf(':root');
  const root = css.slice(rootStart, css.indexOf('}', rootStart));
  const tokens = {};
  for (const m of root.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/g)) {
    tokens[m[1]] = m[2];
  }

  let checked = 0;
  for (const [fgName, bgName, label] of CONTRAST_PAIRS) {
    const fg = tokens[fgName];
    const bg = tokens[bgName];
    if (!fg || !bg) {
      err(`css/style.css: token --${!fg ? fgName : bgName} is missing, so ${label} contrast cannot be verified`);
      continue;
    }
    const ratio = contrastRatio(fg, bg);
    if (ratio < 4.5) {
      err(`css/style.css: ${label} (${fg} on ${bg}) is ${ratio.toFixed(2)}:1, below the 4.5:1 floor`);
    }
    checked += 1;
  }
  pass(`contrast: ${checked} colour pairs clear WCAG AA`);
}

/* ------------------------------------------------------------------ */
/* 4c · Identity layer                                                 */
/*    The Nepali motifs are easy to lose in a refactor and nobody      */
/*    would notice on a page they don't open. Lock the essentials.     */
/* ------------------------------------------------------------------ */

function checkIdentity() {
  const layoutJs = read('js/layout.js');
  const css = read('css/style.css');
  const index = read('index.html');

  for (const symbol of ['i-lotus', 'i-flag-np', 'i-pin']) {
    if (!layoutJs.includes(`id="${symbol}"`)) err(`js/layout.js: icon symbol ${symbol} is missing`);
  }
  /* The identity layer is the Devanagari lockup, the lotus mark, the
     photographs and the classroom facts — not the particular grid they
     used to sit in. The home hero was rebuilt around a type-led hero and
     a pinned reel, so the guard checks for what must survive: the
     lockup, the reel that now carries the photographs, and the
     wordmark. */
  for (const cls of ['.hero-kicker', '.hero-title', '.reel__card', '.wordmark']) {
    if (!css.includes(cls)) err(`css/style.css: ${cls} is missing from the identity layer`);
  }
  if (!/hero-kicker/.test(index) || !/[\u0900-\u097F]/.test(index)) {
    err('index.html: the Devanagari lockup above the headline is gone');
  }
  if (!/footer-np/.test(layoutJs)) {
    err('js/layout.js: the Devanagari school name is no longer in the footer');
  }

  /* the real photographs are the school's record of itself and must stay
     on disk. The ai-* set are illustrative scenes used in the reel; they
     are labelled in the markup and are NOT a substitute for these. */
  for (const photo of ['school', 'school-detail', 'school-portrait', 'dance', 'batch',
                       'ai-classroom', 'ai-science-lab', 'ai-library', 'ai-playground']) {
    if (!exists(`assets/photos/${photo}.jpg`)) err(`assets/photos/${photo}.jpg is missing`);
    for (const width of [640]) {
      for (const ext of ['webp', 'avif']) {
        if (!exists(`assets/photos/${photo}-${width}.${ext}`)) {
          err(`assets/photos/${photo}-${width}.${ext} is missing, so the responsive set is incomplete`);
        }
      }
    }
  }

  /* generated scenes must never be mistaken for the school's own
     photographs: each one carries a visible "Illustrative" marker */
  {
    const html = read('index.html');
    for (const name of ['ai-classroom', 'ai-science-lab', 'ai-library', 'ai-playground']) {
      const at = html.indexOf(`assets/photos/${name}.jpg`);
      if (at < 0) continue;
      /* the caption for a frame comes after the img, so scan forward */
      const fig = html.indexOf('<figcaption>', at);
      const tag = html.slice(fig, html.indexOf('</figcaption>', fig));
      if (!/tag-ai/.test(tag)) {
        err(`index.html: ${name}.jpg is shown without an "Illustrative" label, so a generated scene reads as a real photograph`);
      }
    }
  }

  /* The frame and the photograph must agree. A 640x800 portrait forced
     into a 4/3 landscape box discards 40% of the picture and beheads the
     building; this happened on about.html and read as "the image has been
     cropped". Compare each framed <img>'s declared aspect against its
     source file, and allow at most a 12% deviation — enough for a
     deliberate trim, not enough to hide a portrait in a landscape box. */
  {
    const sizes = {};
    const dim = (file) => {
      if (sizes[file]) return sizes[file];
      const buf = fs.readFileSync(path.join(ROOT, file));
      /* JPEG SOF markers: 0xC0-0xCF, skipping C4/C8/CC */
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const m = buf[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
          sizes[file] = { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
          return sizes[file];
        }
        i += 2 + buf.readUInt16BE(i + 2);
      }
      return (sizes[file] = null);
    };
    for (const page of fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'))) {
      const html = read(page);
      for (const m of html.matchAll(/aspect-ratio:\s*([\d.]+)\s*\/\s*([\d.]+)[^>]*>\s*<picture>[\s\S]*?<img\s+src="(assets\/photos\/[^"]+)"/g)) {
        const box = parseFloat(m[1]) / parseFloat(m[2]);
        const d = dim(m[3]);
        if (!d) continue;
        const photo = d.w / d.h;
        const dev = Math.abs(box - photo) / photo;
        if (dev > 0.12) {
          err(`${page}: ${m[3]} is ${d.w}x${d.h} (ar ${photo.toFixed(2)}) in a ${m[1]}/${m[2]} box (ar ${box.toFixed(2)}) — ${Math.round(dev * 100)}% of the picture is being cropped away`);
        }
      }
    }
  }

  /* In the unpinned reel the strip is far wider than the viewport, so the
     frames past the first two are unreachable without a prompt. The prompt
     must exist, in both languages. */
  {
    const html = read('index.html');
    if (!/reel__swipe/.test(html)) {
      err('index.html: the reel has no swipe affordance, so on a phone or with reduced motion the frames past the first two cannot be found');
    }
    const i18n = read('js/i18n.js');
    if (!/'campus\.swipe'/.test(i18n)) err('js/i18n.js: campus.swipe is missing');
  }

  /* .stage__pin and .reel are the same element. If any `.reel` rule sets
     position or z-index it beats `.stage__pin { position: sticky }` on
     source order (equal specificity, later wins) and the pin silently dies,
     freezing the reel at its first frame. That exact regression shipped
     once; this stops it shipping again. */
  {
    const css = read('css/style.css');
    /* strip comments first: a rule immediately after a comment block slips
       a naive `(^|})` anchor, and that is exactly how the second copy of
       this bug survived the first guard. */
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const offenders = [];
    for (const m of bare.matchAll(/(?:^|[{};])\s*\.reel\s*\{([^}]*)\}/g)) {
      const body = m[1];
      if (/(?:^|;)\s*position\s*:/.test(body)) offenders.push('.reel sets position');
      if (/(?:^|;)\s*z-index\s*:/.test(body)) offenders.push('.reel sets z-index');
    }
    if (offenders.length) {
      err(`css/style.css: ${offenders[0]} on the same element as .stage__pin, which overrides position: sticky and freezes the reel at frame 1`);
    }
    /* and the pin itself must still be sticky somewhere */
    if (!/\.stage__pin\s*\{[^}]*position:\s*sticky/.test(css)) {
      err('css/style.css: .stage__pin is no longer position: sticky, so the reel cannot pin');
    }
  }

  /* Security and structure regressions that are invisible on screen. */
  {
    /* headings must not skip a level: h1 -> h3 leaves a gap in the
       outline that screen readers announce as a missing section. */
    for (const page of fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'))) {
      const levels = [...read(page).matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
      for (let i = 1; i < levels.length; i++) {
        if (levels[i] > levels[i - 1] + 1) {
          err(`${page}: heading jumps from h${levels[i - 1]} to h${levels[i]} — the outline skips a level`);
        }
      }
    }

    /* a new tab must not get a handle on this window */
    for (const page of fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'))) {
      for (const m of read(page).matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) {
        if (!/rel="[^"]*(noopener|noreferrer)/.test(m[0])) {
          err(`${page}: target="_blank" without rel="noopener" — ${m[0].slice(0, 60)}…`);
        }
      }
    }

    /* the CI token should be read-only unless a job needs more */
    const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/checks.yml'), 'utf8');
    if (!/^permissions:/m.test(wf)) {
      err('.github/workflows/checks.yml: no permissions block, so the token keeps repo-default (possibly write) access');
    }

    /* GitHub Pages should serve the tree verbatim */
    if (!exists('.nojekyll')) err('.nojekyll is missing, so GitHub Pages runs Jekyll over a plain static site');

    /* the admin uploader turns a filename into a repo path: the extension
       must be allowlisted and the id must be reduced to safe characters,
       because `accept` on the input is only a hint. */
    const admin = read('js/admin.js');
    if (!/PHOTO_EXT\s*=/.test(admin)) {
      err('js/admin.js: no photo extension allowlist, so a crafted filename decides where the upload is written');
    }
    if (!/replace\(\/\[\^A-Za-z0-9\._-\]/.test(admin)) {
      err('js/admin.js: the gallery id is not sanitised before it becomes a repo path');
    }

    /* the pinned stage's run length needs a plain-vh fallback: a browser
       that does not understand svh would otherwise drop the declaration
       and collapse the stage. */
    const css = read('css/style.css');
    if (!/\.stage\s*\{[^}]*height:\s*\d+vh;/.test(css)) {
      err('css/style.css: .stage has no plain-vh height fallback, so browsers without svh collapse the reel stage');
    }
  }

  /* every photograph needs real alt text — they carry the page */
  for (const page of fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'))) {
    const html = read(page);
    for (const m of html.matchAll(/<img\b[^>]*src="(assets\/photos\/[^"]+)"[^>]*>/g)) {
      if (!/alt="[^"]+"/.test(m[0])) err(`${page}: ${m[1]} has empty alt text`);
      if (!/width="\d+"/.test(m[0]) || !/height="\d+"/.test(m[0])) {
        err(`${page}: ${m[1]} is missing width/height, so it will shift the layout`);
      }
    }
  }

  /* the school's own account of its classrooms — do not let a rewrite
     quietly soften these into generic "modern facilities" language */
  for (const key of ['room.w1.t', 'room.s1.t', 'room.f1.t']) {
    if (!index.includes(`data-i18n="${key}"`)) {
      err(`index.html: the classroom detail ${key} has been dropped`);
    }
  }
  if (!css.includes('.spec-grid')) err('css/style.css: the .spec-grid layout is missing');
  if (!read('academics.html').includes('data-i18n="room.lab.t"')) {
    err('academics.html: the lab and library detail has been dropped from the facilities list');
  }

  pass('identity layer intact (lockup, lotus mark, photographs, classroom facts)');
}

/* ------------------------------------------------------------------ */
/* 5 · Regression guards for bugs that already happened once           */
/* ------------------------------------------------------------------ */

function checkRegressions() {
  const noticesSrc = read('data/notices.json');
  const mainJs = read('js/main.js');

  /* The exam notice shipped a matrix routine that the renderer ignored
     for months. If the data uses that shape, the renderer must support it. */
  if (/"type"\s*:\s*"matrix"/.test(noticesSrc)) {
    if (!/letterhead-schedule-matrix/.test(mainJs)) {
      err('js/main.js: data/notices.json contains a matrix schedule but main.js cannot render one');
    }
    if (!/scheduleOf|matrixScheduleHTML/.test(mainJs)) {
      err('js/main.js: matrix schedules are not handled by the notice renderer');
    }
  }

  /* No third-party script may run on the page that holds the access token. */
  const adminHtml = read('admin.html');
  const adminJs = read('js/admin.js');
  for (const [file, body] of [['admin.html', adminHtml], ['js/admin.js', adminJs]]) {
    if (/unpkg\.com|cdnjs|jsdelivr|\.js\.org/.test(body)) {
      err(`${file}: loads a remote script — the admin page holds the GitHub token`);
    }
    if (/integrity="/.test(body)) {
      warn(`${file}: uses an integrity attribute; remind whoever added it that remote scripts are discouraged here`);
    }
  }

  /* The README drifted from reality once already; keep it honest. */
  const readme = read('README.md');
  const removedFiles = ['css/notice-view.css', 'js/gallery-data.js', 'adminssions.html', 'js/icons.js'];
  for (const gone of removedFiles) {
    if (readme.includes(gone)) err(`README.md: still documents "${gone}", which no longer exists`);
  }
  const documentedPages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
  for (const page of documentedPages) {
    if (page !== '404.html' && !readme.includes(page)) {
      warn(`README.md: does not mention ${page}`);
    }
  }

  /* Third-party embeds load only after a click. An eager <iframe> to
     Google would leak every visitor's IP before they asked for a map. */
  for (const page of fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'))) {
    const html = read(page);
    if (/<iframe[^>]+google\.com\/maps/i.test(html)) {
      err(`${page}: embeds Google Maps directly — use the click-to-load .map-card instead`);
    }
    if (html.includes('name="website"') && !html.includes('hp-field')) {
      err(`${page}: honeypot input is not wrapped in .hp-field`);
    }
  }

  /* Motion must degrade for people who ask it to. */
  const css = read('css/style.css');
  if (!/prefers-reduced-motion/.test(css)) {
    err('css/style.css: no prefers-reduced-motion block — the motion layer would ignore the setting');
  }
  /* A var() with no matching token silently renders as nothing. */
  const tokensUsed = new Set(Array.from(css.matchAll(/var\(--([a-z0-9-]+)/g)).map((m) => m[1]));
  const tokensDeclared = new Set(Array.from(css.matchAll(/--([a-z0-9-]+)\s*:/g)).map((m) => m[1]));
  for (const token of tokensUsed) {
    if (!tokensDeclared.has(token)) err(`css/style.css: var(--${token}) is used but never defined`);
  }

  for (const cls of ['.scroll-progress', '.mobile-cta', '.map-card', '.hp-field', '.photo-frame.is-placeholder']) {
    if (!css.includes(cls)) err(`css/style.css: ${cls} is referenced by the markup but never styled`);
  }

  /* Tokens belong in session storage, not localStorage. */
  if (/localStorage\.setItem\(\s*TOKEN_KEY/.test(adminJs)) {
    err('js/admin.js: the access token is being written to localStorage');
  }

  readyPages();
}

function readyPages() {
  const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
  for (const page of pages) {
    const html = read(page);
    /* every icon the pages advertise must exist */
    for (const m of html.matchAll(/href="(assets\/favicon[^"]+\.png|assets\/apple-touch-icon\.png)"/g)) {
      if (!exists(m[1])) err(`${page}: icon "${m[1]}" is missing`);
    }
  }
  pass('regression guards evaluated');
}

/* ------------------------------------------------------------------ */
/* run                                                                */
/* ------------------------------------------------------------------ */

checkNotices();
checkGallery();
checkI18n();
checkReferences();
checkPages();
checkContactConsistency();
checkContrast();
checkIdentity();
checkRegressions();

const line = '─'.repeat(64);
console.log(line);
for (const m of ok) console.log(`  ✔ ${m}`);
if (warnings.length) {
  console.log(line);
  for (const m of warnings) console.log(`  ! ${m}`);
}
if (errors.length) {
  console.log(line);
  for (const m of errors) console.log(`  ✘ ${m}`);
  console.log(line);
  console.log(`FAILED — ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(1);
}
console.log(line);
console.log(`OK — ${warnings.length} warning(s)`);
