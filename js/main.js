/* =========================================================
   main.js — page logic + letterhead notice modal + gallery lightbox
   ---------------------------------------------------------
   Every subsystem is initialised through guard(), so a failure in
   one of them (e.g. a blocked JSON fetch) cannot stop the rest of
   the page from working. No subsystem depends on another script
   having created an implicit global: i18n goes through
   window.GN_I18N and contact details through window.GN_LAYOUT.
   ========================================================= */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     0. Environment helpers
     --------------------------------------------------------- */

  var I18N = window.GN_I18N || null;

  function t(key) {
    if (I18N) return I18N.t(key);
    return key || '';
  }

  function lang() {
    return I18N ? I18N.getLang() : 'en';
  }

  function setLang(l) {
    if (I18N) I18N.applyLanguage(l);
  }

  /* Single source of truth for school contact details (js/layout.js). */
  var SCHOOL = (window.GN_LAYOUT && window.GN_LAYOUT.CONTACT) || {
    phoneDisplay: '',
    phoneHref: '',
    email: ''
  };

  /* Enquiry forms: leave empty to hand the enquiry to the school
     mailbox through mailto: (works with no backend, nothing is lost).
     Set this to a form service / Cloudflare Worker URL to POST JSON
     instead — see README "Enquiry forms". */
  var FORM_ENDPOINT = '';

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function guard(label, fn) {
    try {
      fn();
    } catch (err) {
      if (window.console && console.error) console.error('[GN] ' + label + ' failed:', err);
    }
  }

  function forEach(list, fn) {
    Array.prototype.forEach.call(list || [], fn);
  }

  /* ---------------------------------------------------------
     1. Overlay plumbing — focus trap, inert background
     --------------------------------------------------------- */

  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), ' +
                  'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function inertBackground(on, overlay) {
    var kids = document.body.children;
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (el === overlay || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      if (on) {
        el.setAttribute('inert', '');
        el.setAttribute('aria-hidden', 'true');
      } else {
        el.removeAttribute('inert');
        el.removeAttribute('aria-hidden');
      }
    }
  }

  /* Keeps Tab inside `root` and restores focus to the opener on release. */
  function trapFocus(root) {
    var previous = document.activeElement;

    function onKeydown(e) {
      if (e.key !== 'Tab') return;
      var items = root.querySelectorAll(FOCUSABLE);
      if (!items.length) return;
      var first = items[0];
      var last = items[items.length - 1];
      var active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !root.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !root.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    }

    root.addEventListener('keydown', onKeydown);

    var initial = root.querySelector('[data-autofocus]') ||
                  root.querySelector('.gn-modal-close, .gn-lb-close') ||
                  root.querySelector(FOCUSABLE);
    if (initial) initial.focus();

    return function release() {
      root.removeEventListener('keydown', onKeydown);
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
        previous.focus();
      }
    };
  }

  /* ---------------------------------------------------------
     2. Layout: header + footer injection
     --------------------------------------------------------- */

  function initLayout() {
    var activePage = document.body.getAttribute('data-page') || 'home';
    var headerMount = document.getElementById('header-mount');
    var footerMount = document.getElementById('footer-mount');
    if (headerMount && window.GN_LAYOUT) headerMount.innerHTML = window.GN_LAYOUT.headerHTML(activePage);
    if (footerMount && window.GN_LAYOUT) footerMount.innerHTML = window.GN_LAYOUT.footerHTML();
  }

  /* ---------------------------------------------------------
     3. Mobile nav
     --------------------------------------------------------- */

  function initNav() {
    var toggle = document.getElementById('nav-toggle');
    var nav = document.getElementById('primary-nav');
    var backdrop = document.getElementById('nav-backdrop');
    if (!toggle || !nav) return;

    function close() {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
      if (backdrop) { backdrop.classList.remove('is-open'); backdrop.hidden = true; }
    }
    function open() {
      nav.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      if (backdrop) {
        backdrop.hidden = false;
        requestAnimationFrame(function () { backdrop.classList.add('is-open'); });
      }
    }

    toggle.addEventListener('click', function () {
      if (nav.classList.contains('is-open')) close(); else open();
    });
    if (backdrop) backdrop.addEventListener('click', close);
    forEach(nav.querySelectorAll('a'), function (a) { a.addEventListener('click', close); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', function () { if (window.innerWidth >= 980) close(); });
  }

  /* ---------------------------------------------------------
     4. Language toggle + sticky header + small page behaviour
     --------------------------------------------------------- */

  function initLangToggle() {
    var btn = document.getElementById('lang-toggle');
    if (!btn) return;
    btn.addEventListener('click', function () { setLang(lang() === 'en' ? 'np' : 'en'); });
  }

  function initStickyHeader() {
    var header = document.getElementById('site-header');
    if (!header) return;
    function onScroll() { header.classList.toggle('is-stuck', window.scrollY > 8); }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* Nepali writes its numerals in Devanagari. When the site is in Nepali
     the counters, the notice counts and the mobile bar read correctly. */
  var NP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

  function localDigits(value) {
    var str = String(value);
    if (!(window.GN_I18N && window.GN_I18N.getLang() === 'np')) return str;
    return str.replace(/[0-9]/g, function (d) { return NP_DIGITS[Number(d)]; });
  }

  function initCounters() {
    var nums = document.querySelectorAll('[data-count]');
    if (!nums.length) return;

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function finalValue(el) { return parseInt(el.getAttribute('data-count'), 10) || 0; }

    /* switching language after the numbers have landed must re-render them */
    document.addEventListener('languagechange', function () {
      forEach(nums, function (el) { el.textContent = localDigits(finalValue(el)); });
    });

    function animate(el) {
      var target = finalValue(el);
      if (reduced) { el.textContent = localDigits(target); return; }
      var start = performance.now();
      function step(now) {
        var p = Math.min((now - start) / 1400, 1);
        el.textContent = localDigits(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    if (!('IntersectionObserver' in window) || reduced) {
      forEach(nums, animate);
      return;
    }

    forEach(nums, function (n) { n.textContent = '0'; });
    var io = new IntersectionObserver(function (entries) {
      forEach(entries, function (e) {
        if (e.isIntersecting) { animate(e.target); io.unobserve(e.target); }
      });
    }, { threshold: 0.4 });
    forEach(nums, function (n) { io.observe(n); });
  }

  function initToTop() {
    var btn = document.getElementById('to-top');
    if (!btn) return;
    function onScroll() { btn.classList.toggle('is-visible', window.scrollY > 500); }
    window.addEventListener('scroll', onScroll, { passive: true });
    btn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    onScroll();
  }

  /* Missing photographs degrade into a designed monogram plate with the
     subject's initials instead of a broken-image icon. */
  function initialsFrom(text) {
    var words = String(text || '').replace(/[^\p{L}\s.-]/gu, ' ').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return 'GN';
    if (words.length === 1) return words[0].charAt(0).toUpperCase();
    return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
  }

  function initPhotoFallback() {
    forEach(document.querySelectorAll('.photo-frame'), function (frame) {
      var img = frame.querySelector('img');
      var chip = frame.querySelector('.photo-fallback');
      var label = (chip && chip.textContent.trim()) || (img && img.alt) || '';

      function mark() {
        if (frame.classList.contains('is-placeholder')) return;
        frame.classList.add('is-placeholder');
        if (!frame.getAttribute('data-initials')) {
          frame.setAttribute('data-initials', initialsFrom(label));
        }
        if (!chip) {
          chip = document.createElement('span');
          chip.className = 'photo-fallback';
          chip.textContent = label || 'Photo coming soon';
          frame.appendChild(chip);
        }
        if (img) img.hidden = true;
      }

      if (!img) { mark(); return; }
      if (img.complete && img.naturalWidth === 0) { mark(); return; }
      img.addEventListener('error', mark, { once: true });
    });
  }

  /* The near Himalaya range drifts slightly against the scroll, which
     gives the footer a sense of depth without moving any content. */
  function initRidgeParallax() {
    var svg = document.querySelector('.footer-ridge svg');
    if (!svg) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var queued = false;
    function update() {
      queued = false;
      var box = svg.getBoundingClientRect();
      var vh = window.innerHeight || 0;
      if (!box.height || box.top > vh || box.bottom < 0) return;
      var progress = (vh - box.top) / (vh + box.height);
      var shift = (Math.min(Math.max(progress, 0), 1) - 0.5) * 26;
      svg.style.setProperty('--ridge-shift', shift.toFixed(1) + 'px');
    }
    window.addEventListener('scroll', function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  function initScrollProgress() {
    var bar = document.createElement('div');
    bar.className = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);

    var queued = false;
    function update() {
      queued = false;
      var scrollable = document.documentElement.scrollHeight - window.innerHeight;
      var p = scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0;
      bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      bar.classList.toggle('is-active', window.scrollY > 24);
    }
    window.addEventListener('scroll', function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  /* Persistent apply/call bar on small screens — the single most useful
     thing a prospective parent can do from a phone. */
  function initMobileCTA() {
    var page = document.body.getAttribute('data-page');
    if (page === 'admin' || page === 'admissions') return;

    var bar = document.createElement('div');
    bar.className = 'mobile-cta';
    bar.innerHTML =
      '<a class="btn btn-gold" href="admissions.html" data-i18n="cta.apply">' +
        escapeHtml(t('cta.apply')) + '</a>' +
      '<a class="btn btn-outline" href="tel:' + escapeHtml(SCHOOL.phoneHref) + '">' +
        escapeHtml(SCHOOL.phoneDisplay) + '</a>';
    document.body.appendChild(bar);
    document.body.classList.add('has-mobile-cta');

    function onScroll() { bar.classList.toggle('is-visible', window.scrollY > 420); }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* Google Maps is loaded on demand: no third-party script or iframe
     until the visitor asks for it. */
  function initMapLoader() {
    document.addEventListener('click', function (e) {
      if (!e.target || typeof e.target.closest !== 'function') return;
      var btn = e.target.closest('[data-map-load]');
      if (!btn) return;
      var card = btn.closest('.map-card');
      if (!card) return;

      var large = card.classList.contains('is-large') || btn.hasAttribute('data-map-large');
      var wrap = document.createElement('div');
      wrap.className = large ? 'map-embed is-large' : 'map-embed';
      var iframe = document.createElement('iframe');
      iframe.title = 'Gyan Niketan location map';
      iframe.src = 'https://www.google.com/maps?q=Gyan+Niketan+English+Secondary+School+Badan+Nagar+Parsa+Nepal&output=embed';
      iframe.setAttribute('loading', 'lazy');
      iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
      iframe.setAttribute('allowfullscreen', '');
      wrap.appendChild(iframe);
      card.replaceWith(wrap);
    });
  }

  function initYear() {
    var y = document.getElementById('year');
    if (y) y.textContent = new Date().getFullYear();
  }

  /* ---------------------------------------------------------
     5. Notice data helpers
     --------------------------------------------------------- */

  var NOTICE_CATS = ['exam', 'holiday', 'event', 'general'];

  var MONTHS = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July',
         'August', 'September', 'October', 'November', 'December'],
    np: ['जनवरी', 'फेब्रुअरी', 'मार्च', 'अप्रिल', 'मे', 'जुन', 'जुलाई',
         'अगस्ट', 'सेप्टेम्बर', 'अक्टोबर', 'नोभेम्बर', 'डिसेम्बर']
  };

  function formatDate(iso, l) {
    if (!iso) return '';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return String(iso);
    var m = MONTHS[l] || MONTHS.en;
    return d.getDate() + ' ' + m[d.getMonth()] + ' ' + d.getFullYear();
  }

  function todayISO() {
    var d = new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  /* Optional `expires` field: a notice disappears from the public
     site after that date but stays in the admin panel. */
  function isExpired(n) {
    return !!(n && n.expires && String(n.expires) < todayISO());
  }

  function categoryLabel(cat, l) {
    var safe = NOTICE_CATS.indexOf(cat) >= 0 ? cat : 'general';
    return t('noti.cat.' + safe);
  }

  /* Body text may come from the admin panel (`message_*`) or from
     older hand-edited data (`excerpt_*`). */
  function getMessage(n, l) {
    if (!n) return '';
    return n['message_' + l] || n['excerpt_' + l] || n.message_en || n.excerpt_en || '';
  }

  /* Normalises both schedule shapes into one of:
       { kind: 'rows',   rows:   [{ date, time, subject, grade }] }   ← legacy
       { kind: 'matrix', matrix: { type, dateLabel, classes, rows } } ← admin CSV/Excel
     Anything else returns null. */
  function scheduleOf(n) {
    var s = n && n.schedule;
    if (!s) return null;
    if (Array.isArray(s) && s.length) return { kind: 'rows', rows: s };
    if (s && s.type === 'matrix' && Array.isArray(s.rows) && s.rows.length &&
        Array.isArray(s.classes) && s.classes.length) {
      return { kind: 'matrix', matrix: s };
    }
    return null;
  }

  /* ---------------------------------------------------------
     6. Notice card
     --------------------------------------------------------- */

  function noticeCardHTML(n, l) {
    var title = n['title_' + l] || n.title_en || '';
    var excerpt = getMessage(n, l);
    var sched = scheduleOf(n);
    var badge = sched
      ? '<span class="notice-badge"><svg class="ic" aria-hidden="true"><use href="#i-calendar"/></svg>' +
        escapeHtml(t('notice.schedule')) + '</span>'
      : '';
    var safeCat = NOTICE_CATS.indexOf(n.cat) >= 0 ? n.cat : 'general';
    var safeTitle = escapeHtml(title);
    return '' +
      '<article class="notice-card" data-notice-id="' + escapeHtml(n.id) + '" tabindex="0" role="button"' +
        ' aria-label="' + safeTitle + '">' +
        '<div class="notice-meta">' +
          '<span class="notice-cat notice-cat-' + safeCat + '">' + escapeHtml(categoryLabel(safeCat, l)) + '</span>' +
          '<time datetime="' + escapeHtml(n.date) + '">' + escapeHtml(formatDate(n.date, l)) + '</time>' +
          badge +
        '</div>' +
        '<h3>' + safeTitle + '</h3>' +
        '<p>' + escapeHtml(excerpt) + '</p>' +
        '<span class="link-arrow"><span>' + escapeHtml(t('notices.readmore')) + '</span>' +
          '<svg class="ic" aria-hidden="true"><use href="#i-arrow"/></svg></span>' +
      '</article>';
  }

  /* ---------------------------------------------------------
     7. Letterhead — legacy rows table and admin matrix table
     --------------------------------------------------------- */

  function rowsScheduleHTML(rows, l) {
    var cols = ['date', 'time', 'subject', 'grade'];
    var labels = {
      date: t('notice.date'),
      time: t('notice.time'),
      subject: t('notice.subject'),
      grade: t('notice.grade')
    };
    return '' +
      '<div class="letterhead-schedule-wrap">' +
        '<table class="letterhead-schedule">' +
          '<thead><tr>' +
            cols.map(function (c) { return '<th>' + escapeHtml(labels[c]) + '</th>'; }).join('') +
          '</tr></thead>' +
          '<tbody>' +
            rows.map(function (row) {
              return '<tr>' + cols.map(function (c) {
                return '<td>' + escapeHtml(row[c] || '') + '</td>';
              }).join('') + '</tr>';
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</div>';
  }

  /* One column per class, one row per date — the shape the admin
     panel produces from a CSV/Excel upload. */
  var MATRIX_CHUNK = 7;   /* class columns per table — fits A4 portrait */

  function matrixScheduleHTML(matrix, l) {
    var classes = matrix.classes || [];
    var rows = matrix.rows || [];
    var dateLabel = matrix.dateLabel || t('notice.date');

    var chunks = [];
    for (var i = 0; i < classes.length; i += MATRIX_CHUNK) {
      chunks.push({ start: i, list: classes.slice(i, i + MATRIX_CHUNK) });
    }
    if (!chunks.length) chunks.push({ start: 0, list: [] });

    return chunks.map(function (chunk) {
      var caption = '';
      if (chunks.length > 1) {
        var first = chunk.list[0] || '';
        var last = chunk.list[chunk.list.length - 1] || '';
        caption = '<caption>' + escapeHtml(t('notice.classes')) + ' ' +
          escapeHtml(first) + (last && last !== first ? ' – ' + escapeHtml(last) : '') + '</caption>';
      }
      return '' +
        '<div class="letterhead-schedule-wrap">' +
          '<table class="letterhead-schedule letterhead-schedule-matrix">' +
            caption +
            '<thead><tr>' +
              '<th class="col-date">' + escapeHtml(dateLabel) + '</th>' +
              chunk.list.map(function (c) { return '<th>' + escapeHtml(c) + '</th>'; }).join('') +
            '</tr></thead>' +
            '<tbody>' +
              rows.map(function (row) {
                var subjects = row.subjects || [];
                return '<tr>' +
                  '<td class="col-date">' + escapeHtml(row.date || '') + '</td>' +
                  chunk.list.map(function (_, j) {
                    return '<td>' + escapeHtml(subjects[chunk.start + j] || '') + '</td>';
                  }).join('') +
                '</tr>';
              }).join('') +
            '</tbody>' +
          '</table>' +
        '</div>';
    }).join('');
  }

  function attachmentHTML(n, l) {
    if (!n || !n.attachment) return '';
    return '' +
      '<p class="letterhead-attachment">' +
        '<a href="' + escapeHtml(n.attachment) + '" download>' +
          '<svg class="ic" aria-hidden="true"><use href="#i-download"/></svg>' +
          '<span>' + escapeHtml(t('notice.download')) + '</span>' +
        '</a>' +
      '</p>';
  }

  function letterheadHTML(n, l) {
    var title = n['title_' + l] || n.title_en || '';
    var excerpt = getMessage(n, l);
    var refNum = 'GN/' + (n.date || '').replace(/-/g, '/');
    var dateStr = formatDate(n.date, l);
    var sched = scheduleOf(n);

    var scheduleHTML = '';
    if (sched && sched.kind === 'rows') scheduleHTML = rowsScheduleHTML(sched.rows, l);
    if (sched && sched.kind === 'matrix') scheduleHTML = matrixScheduleHTML(sched.matrix, l);

    var noteHTML = sched
      ? '<p class="letterhead-note">' + escapeHtml(t('notice.schedule.note')) + '</p>'
      : '';

    return '' +
      '<div class="letterhead letterhead-printable">' +
        '<img class="letterhead-watermark" src="GNlogo.jpg" alt="" aria-hidden="true">' +
        '<header class="letterhead-head">' +
          '<img class="letterhead-logo" src="GNlogo.jpg" alt="Gyan Niketan logo" width="72" height="63">' +
          '<div class="letterhead-school">' +
            '<h1>Gyan Niketan English Secondary School</h1>' +
            '<p>Badan Nagar, Parsa-32, Madhesh Province, Nepal</p>' +
            '<p>Phone: ' + escapeHtml(SCHOOL.phoneDisplay) + ' &nbsp;·&nbsp; Email: ' + escapeHtml(SCHOOL.email) + '</p>' +
            '<p class="est">Estd. 2003</p>' +
          '</div>' +
          '<div></div>' +
        '</header>' +
        '<div class="letterhead-rule"></div>' +
        '<div class="letterhead-rule thin"></div>' +
        '<div class="letterhead-ref">' +
          '<span>Ref: ' + escapeHtml(refNum) + '</span>' +
          '<span>Date: ' + escapeHtml(dateStr) + '</span>' +
        '</div>' +
        '<h2 class="letterhead-title">' + escapeHtml(t('notice.title')) + '</h2>' +
        '<h3 class="letterhead-subject">' + escapeHtml(title) + '</h3>' +
        '<div class="letterhead-body">' +
          (excerpt ? '<p>' + escapeHtml(excerpt) + '</p>' : '') +
          scheduleHTML +
          noteHTML +
          attachmentHTML(n, l) +
        '</div>' +
        '<footer class="letterhead-sign">' +
          '<div class="sign-block">' +
            '<span class="sign-line"></span>' +
            '<strong>Mrs. Bimala Singh</strong>' +
            '<span>Principal</span>' +
          '</div>' +
        '</footer>' +
        '<p class="letterhead-footnote">' +
          'This is a computer-generated notice from Gyan Niketan English Secondary School. ' +
          'For queries, please contact the school office during working hours.' +
        '</p>' +
      '</div>';
  }

  /* ---------------------------------------------------------
     8. Print setup — paper size (auto) + orientation
     --------------------------------------------------------- */

  var paperSizeMode = 'auto';        // 'auto' | 'A5' | 'A4'
  var paperOrientation = 'portrait'; // user-chosen orientation
  var orientationTouched = false;
  var autoOrientation = 'portrait';
  var detectedSize = 'A4';

  function detectAndSetPaperSize() {
    var letterhead = document.querySelector('#gn-notice-content .letterhead');
    if (!letterhead) return;

    var matrix = letterhead.querySelector('.letterhead-schedule-matrix');
    var cols = 0;
    if (matrix) {
      var headRow = matrix.querySelector('thead tr');
      cols = headRow ? headRow.children.length : 0;
    }

    var h = letterhead.getBoundingClientRect().height;

    /* A routine with 7+ class columns only stays legible on paper
       in landscape, so auto-orientation follows the table width. */
    autoOrientation = (cols >= 8) ? 'landscape' : 'portrait';
    detectedSize = (cols === 0 && h > 0 && h <= 600) ? 'A5' : 'A4';

    applyPageSettings();
    updateSizeButton();
  }

  function effectiveOrientation() {
    return orientationTouched ? paperOrientation : autoOrientation;
  }

  function applyPageSettings() {
    var size = (paperSizeMode === 'auto') ? detectedSize : paperSizeMode;
    var orientation = effectiveOrientation();

    var margin;
    if (size === 'A5') {
      margin = (orientation === 'landscape') ? '8mm 10mm' : '10mm 12mm';
    } else {
      margin = (orientation === 'landscape') ? '12mm 10mm' : '15mm 12mm';
    }

    var styleEl = document.getElementById('gn-print-orientation-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'gn-print-orientation-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      '@media print { @page { size: ' + size + ' ' + orientation + '; margin: ' + margin + '; } }';
  }

  function updateSizeButton() {
    var modal = document.getElementById('gn-notice-modal');
    var btn = modal && modal.querySelector('#gn-size-btn');
    if (!btn) return;
    if (paperSizeMode === 'auto') {
      btn.textContent = 'Paper: Auto (' + detectedSize + ')';
      btn.setAttribute('aria-pressed', 'false');
    } else {
      btn.textContent = 'Paper: ' + paperSizeMode;
      btn.setAttribute('aria-pressed', 'true');
    }
  }

  function updateOrientationButton() {
    var modal = document.getElementById('gn-notice-modal');
    var btn = modal && modal.querySelector('#gn-orientation-btn');
    if (!btn) return;
    var current = effectiveOrientation();
    /* The label shows the orientation the user will get next. */
    btn.textContent = (current === 'portrait') ? 'Landscape' : 'Portrait';
    btn.setAttribute('aria-pressed', current === 'landscape' ? 'true' : 'false');
  }

  function cyclePaperSize() {
    if (paperSizeMode === 'auto') paperSizeMode = 'A5';
    else if (paperSizeMode === 'A5') paperSizeMode = 'A4';
    else paperSizeMode = 'auto';
    applyPageSettings();
    updateSizeButton();
  }

  function cycleOrientation() {
    orientationTouched = true;
    paperOrientation = (effectiveOrientation() === 'portrait') ? 'landscape' : 'portrait';
    applyPageSettings();
    updateOrientationButton();
  }

  /* ---------------------------------------------------------
     9. Notice letterhead modal
     --------------------------------------------------------- */

  var releaseNoticeFocus = null;
  var noticeModalOpen = false;

  function ensureNoticeModal() {
    var existing = document.getElementById('gn-notice-modal');
    if (existing) return existing;

    var div = document.createElement('div');
    div.className = 'gn-modal';
    div.id = 'gn-notice-modal';
    div.hidden = true;
    div.innerHTML =
      '<div class="gn-modal-backdrop" data-close="1"></div>' +
      '<div class="gn-modal-body" role="dialog" aria-modal="true" aria-labelledby="gn-notice-title">' +
        '<button type="button" class="gn-modal-close" data-close="1" data-autofocus aria-label="">' +
          '<svg class="ic" aria-hidden="true"><use href="#i-close"/></svg>' +
        '</button>' +
        '<div class="gn-modal-actions">' +
          '<button type="button" id="gn-size-btn" aria-pressed="false">Paper: Auto</button>' +
          '<button type="button" id="gn-orientation-btn" aria-pressed="false">Landscape</button>' +
          '<button type="button" id="gn-print-btn">' +
            '<svg class="ic" aria-hidden="true"><use href="#i-print"/></svg>' +
            '<span id="gn-print-label">Print</span>' +
          '</button>' +
        '</div>' +
        '<div class="gn-modal-content" id="gn-notice-content"></div>' +
      '</div>';
    document.body.appendChild(div);

    div.addEventListener('click', function (e) {
      if (e.target.closest('[data-close="1"]')) closeNoticeModal();
    });
    div.querySelector('#gn-print-btn').addEventListener('click', function () { window.print(); });
    div.querySelector('#gn-orientation-btn').addEventListener('click', cycleOrientation);
    div.querySelector('#gn-size-btn').addEventListener('click', cyclePaperSize);
    return div;
  }

  function openNoticeModal(notice) {
    var modal = ensureNoticeModal();
    var content = modal.querySelector('#gn-notice-content');

    var closeBtn = modal.querySelector('.gn-modal-close');
    if (closeBtn) closeBtn.setAttribute('aria-label', t('notice.close'));
    var printLabel = modal.querySelector('#gn-print-label');
    if (printLabel) printLabel.textContent = t('notice.print');

    /* The dialog heading is the notice title. */
    var body = modal.querySelector('.gn-modal-body');
    if (body) body.setAttribute('aria-labelledby', 'gn-notice-title');

    paperSizeMode = 'auto';
    paperOrientation = 'portrait';
    orientationTouched = false;
    autoOrientation = 'portrait';
    updateOrientationButton();
    updateSizeButton();

    content.innerHTML = letterheadHTML(notice, lang());
    /* Give the heading an id so aria-labelledby resolves. */
    var subject = content.querySelector('.letterhead-subject');
    if (subject) subject.id = 'gn-notice-title';

    modal.hidden = false;
    noticeModalOpen = true;
    document.body.style.overflow = 'hidden';
    document.documentElement.classList.add('gn-printing-notice');
    applyPageSettings();

    if (!releaseNoticeFocus) releaseNoticeFocus = trapFocus(modal);
    inertBackground(true, modal);

    var scroller = modal.querySelector('.gn-modal-content');
    if (scroller) scroller.scrollTop = 0;

    function measure() { detectAndSetPaperSize(); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    requestAnimationFrame(measure);
  }

  function closeNoticeModal() {
    var modal = document.getElementById('gn-notice-modal');
    if (!modal || !noticeModalOpen) return;
    modal.hidden = true;
    noticeModalOpen = false;
    document.body.style.overflow = '';
    document.documentElement.classList.remove('gn-printing-notice');
    var styleEl = document.getElementById('gn-print-orientation-style');
    if (styleEl) styleEl.remove();
    inertBackground(false, modal);
    if (releaseNoticeFocus) { releaseNoticeFocus(); releaseNoticeFocus = null; }
  }

  /* ---------------------------------------------------------
     10. Gallery lightbox
     --------------------------------------------------------- */

  var currentGalleryList = [];
  var currentGalleryIndex = -1;
  var releaseLightboxFocus = null;

  function ensureLightbox() {
    var existing = document.getElementById('gn-lightbox');
    if (existing) return existing;

    var div = document.createElement('div');
    div.className = 'gn-lightbox';
    div.id = 'gn-lightbox';
    div.hidden = true;
    div.innerHTML =
      '<div class="gn-lightbox-backdrop" data-close="1"></div>' +
      '<div class="gn-lightbox-actions">' +
        '<button type="button" class="gn-lb-close" data-close="1" data-autofocus aria-label="">' +
          '<svg class="ic" aria-hidden="true"><use href="#i-close"/></svg>' +
        '</button>' +
      '</div>' +
      '<button type="button" class="gn-lb-prev" aria-label="Previous">' +
        '<svg class="ic" aria-hidden="true"><use href="#i-chev-left"/></svg>' +
      '</button>' +
      '<button type="button" class="gn-lb-next" aria-label="Next">' +
        '<svg class="ic" aria-hidden="true"><use href="#i-chev-right"/></svg>' +
      '</button>' +
      '<div class="gn-lightbox-content" role="dialog" aria-modal="true" aria-label="Gallery photo">' +
        '<div class="gn-lb-image-wrap"><img id="gn-lb-img" alt=""></div>' +
        '<p class="gn-lb-caption" id="gn-lb-caption"></p>' +
        '<span class="gn-lb-counter" id="gn-lb-counter"></span>' +
      '</div>';
    document.body.appendChild(div);

    div.addEventListener('click', function (e) {
      if (e.target.closest('[data-close="1"]')) closeLightbox();
    });
    div.querySelector('.gn-lb-prev').addEventListener('click', function (e) {
      e.stopPropagation();
      showGalleryAt(currentGalleryIndex - 1);
    });
    div.querySelector('.gn-lb-next').addEventListener('click', function (e) {
      e.stopPropagation();
      showGalleryAt(currentGalleryIndex + 1);
    });

    document.addEventListener('keydown', function (e) {
      if (div.hidden) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') showGalleryAt(currentGalleryIndex - 1);
      else if (e.key === 'ArrowRight') showGalleryAt(currentGalleryIndex + 1);
    });
    return div;
  }

  function openLightbox(list, index) {
    currentGalleryList = list;
    var box = ensureLightbox();

    var closeBtn = box.querySelector('.gn-lb-close');
    if (closeBtn) closeBtn.setAttribute('aria-label', t('notice.close'));

    showGalleryAt(index);
    document.body.style.overflow = 'hidden';
    /* Capture the opener before the background is made inert, otherwise
       the focused element is blurred and focus cannot be restored. */
    if (!releaseLightboxFocus) releaseLightboxFocus = trapFocus(box);
    inertBackground(true, box);
  }

  function showGalleryAt(idx) {
    if (!currentGalleryList.length) return;
    if (idx < 0) idx = currentGalleryList.length - 1;
    if (idx >= currentGalleryList.length) idx = 0;
    currentGalleryIndex = idx;

    var item = currentGalleryList[idx];
    var box = document.getElementById('gn-lightbox');
    if (!box) return;

    box.hidden = false;
    var l = lang();
    var caption = item['title_' + l] || item.title_en || '';
    var img = box.querySelector('#gn-lb-img');
    var cap = box.querySelector('#gn-lb-caption');
    var cnt = box.querySelector('#gn-lb-counter');

    img.src = item.src;
    img.alt = caption;
    if (cap) cap.textContent = caption;
    if (cnt) cnt.textContent = (idx + 1) + ' / ' + currentGalleryList.length;
  }

  function closeLightbox() {
    var box = document.getElementById('gn-lightbox');
    if (!box || box.hidden) return;
    box.hidden = true;
    document.body.style.overflow = '';
    inertBackground(false, box);
    if (releaseLightboxFocus) { releaseLightboxFocus(); releaseLightboxFocus = null; }
  }

  /* ---------------------------------------------------------
     11. Rendering
     --------------------------------------------------------- */

  var allNotices = [];
  var allGallery = [];
  var currentGalleryFilter = 'all';
  var dataError = false;

  var homeList = document.getElementById('notice-list');
  var noticesGrid = document.getElementById('notices-grid');
  var galleryGrid = document.getElementById('gallery-grid');

  function emptyState(message) {
    return '<p class="notices-empty">' + escapeHtml(message) + '</p>';
  }

  function visibleNotices() {
    return allNotices.filter(function (n) { return n && !isExpired(n); });
  }

  function renderHomeNotices() {
    if (!homeList) return;
    if (dataError) { homeList.innerHTML = emptyState(t('notices.load.error')); return; }
    var limit = parseInt(homeList.getAttribute('data-limit'), 10) || 4;
    var list = visibleNotices().slice(0, limit);
    homeList.innerHTML = list.length
      ? list.map(function (n) { return noticeCardHTML(n, lang()); }).join('')
      : emptyState(t('noti.empty'));
  }

  function renderNoticesPage() {
    if (!noticesGrid) return;
    if (dataError) { noticesGrid.innerHTML = emptyState(t('notices.load.error')); return; }

    var searchInput = document.getElementById('notices-search');
    var filterBtns = document.querySelectorAll('[data-notice-filter]');
    var activeFilter = 'all';
    var query = '';

    function draw() {
      var q = query.trim().toLowerCase();
      var list = visibleNotices().filter(function (n) {
        if (activeFilter !== 'all' && n.cat !== activeFilter) return false;
        if (!q) return true;
        var blob = [
          n.title_en, n.title_np,
          n.message_en, n.message_np,
          n.excerpt_en, n.excerpt_np
        ].filter(Boolean).join(' ').toLowerCase();
        return blob.indexOf(q) !== -1;
      });
      noticesGrid.innerHTML = list.length
        ? list.map(function (n) { return noticeCardHTML(n, lang()); }).join('')
        : emptyState(t('noti.empty'));
    }

    forEach(filterBtns, function (b) {
      b.addEventListener('click', function () {
        forEach(filterBtns, function (x) { x.classList.remove('is-active'); });
        b.classList.add('is-active');
        activeFilter = b.getAttribute('data-notice-filter');
        draw();
      });
    });
    if (searchInput) searchInput.addEventListener('input', function () { query = searchInput.value; draw(); });
    draw();
    document.addEventListener('languagechange', draw);
  }

  function galleryFiltered() {
    return allGallery.filter(function (g) {
      return g && g.src && (currentGalleryFilter === 'all' || g.cat === currentGalleryFilter);
    });
  }

  function drawGallery() {
    if (!galleryGrid) return;
    if (dataError) { galleryGrid.innerHTML = emptyState(t('gal.empty')); return; }
    var list = galleryFiltered();
    var l = lang();
    galleryGrid.innerHTML = list.length ? list.map(function (g) {
      var title = g['title_' + l] || g.title_en || '';
      return '<figure class="gallery-item" data-gallery-id="' + escapeHtml(g.id) + '" tabindex="0" role="button"' +
        ' style="--i: ' + Math.min(list.indexOf(g), 5) + '"' +
        ' aria-label="' + escapeHtml(title) + '">' +
        '<div class="gallery-thumb">' +
          '<img src="' + escapeHtml(g.src) + '" alt="' + escapeHtml(title) + '" loading="lazy" decoding="async">' +
        '</div>' +
        '<figcaption>' + escapeHtml(title) + '</figcaption>' +
      '</figure>';
    }).join('') : emptyState(t('gal.empty'));

    revealPlates(galleryGrid);
  }

  /* The gallery is built by script, so it cannot use the [data-reveal]
     observer: that one runs once at boot and would never see these nodes.
     This wipes each plate open from the top edge as it enters the
     viewport, and adds the class the stylesheet expects. */
  function revealPlates(root) {
    var plates = root.querySelectorAll('.gallery-item');
    if (!plates.length) return;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !('IntersectionObserver' in window)) {
      forEach(plates, function (p) { p.classList.add('plate-reveal', 'is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    forEach(plates, function (p) {
      p.classList.add('plate-reveal');
      io.observe(p);
    });
  }

  /* Categories with no photos are hidden instead of leading to an
     empty state, and the remaining ones carry their count. */
  function refreshGalleryFilters() {
    var btns = document.querySelectorAll('[data-gallery-filter]');
    var activeStillValid = false;

    forEach(btns, function (b) {
      var cat = b.getAttribute('data-gallery-filter');
      var key = b.getAttribute('data-i18n');
      var count = allGallery.filter(function (g) {
        return cat === 'all' || g.cat === cat;
      }).length;

      b.hidden = count === 0;
      b.disabled = count === 0;
      b.textContent = (key ? t(key) : b.textContent.replace(/\s*\(\d+\)$/, '')) + ' (' + count + ')';
      if (cat === currentGalleryFilter && count > 0) activeStillValid = true;
    });

    if (!activeStillValid) currentGalleryFilter = 'all';
  }

  function renderGallery() {
    if (!galleryGrid) return;
    var filterBtns = document.querySelectorAll('[data-gallery-filter]');
    refreshGalleryFilters();
    forEach(filterBtns, function (b) {
      b.addEventListener('click', function () {
        forEach(filterBtns, function (x) { x.classList.remove('is-active'); });
        b.classList.add('is-active');
        currentGalleryFilter = b.getAttribute('data-gallery-filter');
        drawGallery();
      });
    });
    drawGallery();
    document.addEventListener('languagechange', refreshGalleryFilters);
    document.addEventListener('languagechange', drawGallery);
  }

  /* ---------------------------------------------------------
     12. Event delegation
     --------------------------------------------------------- */

  function initDelegation() {
    document.addEventListener('click', function (e) {
      var noticeEl = e.target.closest('[data-notice-id]');
      if (noticeEl) {
        var id = noticeEl.getAttribute('data-notice-id');
        var notice = null;
        for (var i = 0; i < allNotices.length; i++) {
          if (allNotices[i].id === id) { notice = allNotices[i]; break; }
        }
        if (notice) { openNoticeModal(notice); return; }
      }
      var galEl = e.target.closest('[data-gallery-id]');
      if (galEl) {
        var gid = galEl.getAttribute('data-gallery-id');
        var list = galleryFiltered();
        var idx = -1;
        for (var j = 0; j < list.length; j++) {
          if (list[j].id === gid) { idx = j; break; }
        }
        if (idx >= 0) openLightbox(list, idx);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      var el = document.activeElement;
      if (el && (el.getAttribute('data-notice-id') || el.getAttribute('data-gallery-id'))) {
        e.preventDefault();
        el.click();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeNoticeModal();
    });
  }

  /* ---------------------------------------------------------
     13. Data load
     --------------------------------------------------------- */

  function initData() {
    if (!homeList && !noticesGrid && !galleryGrid) return;
    if (typeof window.loadGNData !== 'function') {
      dataError = true;
      renderHomeNotices();
      renderNoticesPage();
      renderGallery();
      return;
    }

    window.loadGNData().then(function (data) {
      allNotices = (data.notices || []).filter(Boolean).sort(function (a, b) {
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
      allGallery = (data.gallery || []).filter(function (g) { return g && g.src; });
      dataError = !!data.degraded && !allNotices.length && !allGallery.length;

      renderHomeNotices();
      renderNoticesPage();
      renderGallery();
      document.addEventListener('languagechange', renderHomeNotices);
    }).catch(function (err) {
      if (window.console && console.error) console.error('[GN] data load failed:', err);
      dataError = true;
      renderHomeNotices();
      renderNoticesPage();
      renderGallery();
    });
  }

  /* ---------------------------------------------------------
     14. Enquiry forms
     --------------------------------------------------------- */

  function showFormStatus(el, message, kind) {
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
    el.className = 'form-status' + (kind ? ' is-' + kind : '');
  }

  function clearFieldErrors(form) {
    forEach(form.querySelectorAll('.is-invalid'), function (f) {
      f.classList.remove('is-invalid');
      f.removeAttribute('aria-invalid');
    });
  }

  function markInvalid(field) {
    field.classList.add('is-invalid');
    field.setAttribute('aria-invalid', 'true');
  }

  function validateForm(form) {
    var firstEmpty = null;
    var firstBadEmail = null;
    forEach(form.querySelectorAll('input, select, textarea'), function (f) {
      if (f.disabled || f.type === 'hidden' || f.type === 'submit') return;
      var value = (f.value || '').trim();
      if (f.hasAttribute('required') && !value) {
        markInvalid(f);
        firstEmpty = firstEmpty || f;
      } else if (f.type === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
        markInvalid(f);
        firstBadEmail = firstBadEmail || f;
      }
    });
    if (firstEmpty) return { key: 'form.error.required', field: firstEmpty };
    if (firstBadEmail) return { key: 'form.error.email', field: firstBadEmail };
    return null;
  }

  function readForm(form) {
    var data = {};
    forEach(form.querySelectorAll('input, select, textarea'), function (f) {
      if (!f.name || f.type === 'submit') return;
      data[f.name] = (f.value || '').trim();
    });
    return data;
  }

  function formatEnquiry(data, isAdmission) {
    var lines = [];
    if (isAdmission) {
      lines.push('Student: ' + (data.student || ''));
      lines.push('Applying for: ' + (data.grade || ''));
    }
    lines.push('Name: ' + (data.name || ''));
    lines.push('Phone: ' + (data.phone || ''));
    if (data.email) lines.push('Email: ' + data.email);
    if (!isAdmission && data.grade) lines.push('Interested in: ' + data.grade);
    if (data.message) lines.push('', data.message);
    lines.push('', '— Sent from the school website');
    return lines.join('\n');
  }

  function initForms() {
    forEach(document.querySelectorAll('form[data-form]'), function (form) {
      var status = form.querySelector('.form-status');
      var submit = form.querySelector('button[type="submit"]');
      var idleLabel = submit ? submit.textContent : '';

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        clearFieldErrors(form);
        showFormStatus(status, '', '');

        /* Honeypot: a visually hidden field that only automated
           submissions fill in. A real visitor cannot reach it, so this
           never drops a genuine enquiry — it is only enforced when a
           form endpoint is configured (mailto: needs no protection). */
        var honey = form.querySelector('input[name="website"]');
        if (FORM_ENDPOINT && honey && honey.value) return;

        var problem = validateForm(form);
        if (problem) {
          showFormStatus(status, t(problem.key), 'error');
          if (problem.field) problem.field.focus();
          return;
        }

        var isAdmission = form.getAttribute('data-form') === 'admission';
        var data = readForm(form);
        var subject = isAdmission
          ? 'Admission enquiry — ' + (data.student || data.name || '')
          : 'Website enquiry — ' + (data.name || '');

        if (FORM_ENDPOINT) {
          showFormStatus(status, t('form.sending'), 'info');
          if (submit) submit.disabled = true;

          fetch(FORM_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
              form: form.getAttribute('data-form'),
              subject: subject,
              name: data.name || '',
              phone: data.phone || '',
              email: data.email || '',
              grade: data.grade || '',
              student: data.student || '',
              message: data.message || ''
            })
          }).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            showFormStatus(status, t(isAdmission ? 'admis.form.success' : 'cont.form.success'), 'ok');
            form.reset();
          }).catch(function () {
            showFormStatus(status, t('form.error.send'), 'error');
          }).then(function () {
            if (submit) { submit.disabled = false; submit.textContent = idleLabel; }
          });
          return;
        }

        /* No endpoint configured: hand the enquiry to the school
           mailbox so the message is not silently dropped. */
        window.location.href = 'mailto:' + SCHOOL.email +
          '?subject=' + encodeURIComponent(subject) +
          '&body=' + encodeURIComponent(formatEnquiry(data, isAdmission));

        showFormStatus(status,
          t('form.mailto.success')
            .replace('{phone}', SCHOOL.phoneDisplay)
            .replace('{email}', SCHOOL.email),
          'ok');
        form.reset();
      });
    });
  }


  /* ---------------------------------------------------------
     16. THE SCROLL MOMENT — one rAF loop for the whole page
     ---------------------------------------------------------
     Rule of the house (patterns/engine.md): a single requestAnimationFrame
     loop. Each scroll-driven section reads its own progress and writes
     styles straight onto its elements. No transition is ever put on a
     property the loop writes; nothing goes through state.
     --------------------------------------------------------- */

  var scrollMath = {
    clamp: function (v, min, max) {
      min = min === undefined ? 0 : min;
      max = max === undefined ? 1 : max;
      return Math.min(max, Math.max(min, v));
    },
    range: function (v, a, b) { return scrollMath.clamp((v - a) / (b - a)); },
    easeOutCubic: function (t) { return 1 - Math.pow(1 - t, 3); }
  };

  /* Progress through a tall section whose child is position: sticky. */
  function pinProgress(el) {
    var rect = el.getBoundingClientRect();
    var vh = window.innerHeight || 0;
    return { p: scrollMath.clamp(-rect.top / Math.max(1, rect.height - vh)), rect: rect, vh: vh };
  }

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* The reel: sideways frames on a pinned stage. */
  function initReel() {
    var stage = document.querySelector('#school-life');
    if (!stage) return;

    var track = stage.querySelector('.reel__track');
    var cards = Array.prototype.slice.call(stage.querySelectorAll('.reel__card'));
    var imgs = cards.map(function (c) { return c.querySelector('img'); });
    var bar = stage.querySelector('.bar > span');
    var now = stage.querySelector('.now');
    if (!track || !cards.length) return;

    var last = -1;
    var wide = window.innerWidth > 767;
    var travel = 0;
    var firstCentre = 0;
    var lastCentre = 0;
    var startAnchor = 0;
    var endAnchor = 0;

    /* Two anchors define the whole strip:
         k=0  the FIRST frame's centre sits in the free area beside the panel
         k=1  the LAST frame's centre sits on the focus line
       Travel is the distance between those two anchors — which is what
       makes the slide correct even though the frames differ in width. */
    var FOCUS = 0.62;   /* where a held frame sits, as a fraction of vw */

    function introWidth() {
      var intro = stage.querySelector('.reel__intro');
      return intro ? intro.getBoundingClientRect().width : 0;
    }

    function measure() {
      /* layout geometry only: offset* is unaffected by the transform and
         scale this loop writes */
      var lefts = [];
      var w = cards[0].offsetWidth;
      for (var i = 0; i < cards.length; i++) {
        lefts.push(cards[i].offsetLeft);
      }
      firstCentre = lefts[0] + w / 2;

      var last = cards[cards.length - 1];
      lastCentre = lefts[lefts.length - 1] + last.offsetWidth / 2;

      /* k=0: first frame centred in the space right of the panel */
      startAnchor = (introWidth() + window.innerWidth) / 2;

      /* k=1: last frame centred on the focus line */
      endAnchor = window.innerWidth * FOCUS;

      travel = Math.max(0, (startAnchor - firstCentre) - (endAnchor - lastCentre));
    }

    function render(p) {
      var vw = window.innerWidth;
      var k = scrollMath.range(p, 0.04, 0.96);
      var introW = introWidth();

      /* the strip's own translate: anchor the first frame, then slide by k */
      var x = ((introW + vw) / 2) - firstCentre - k * travel;
      track.style.transform = 'translate3d(' + x.toFixed(2) + 'px, -50%, 0)';

      var focus = vw * FOCUS;
      var nearest = 0;
      var best = Infinity;
      /* read all rects first, then write — one layout pass per frame */
      var rects = cards.map(function (c) { return c.getBoundingClientRect(); });
      rects.forEach(function (r, i) {
        var off = (r.left + r.width / 2 - focus) / vw;
        var a = scrollMath.clamp(Math.abs(off) * 1.6);
        /* Dim only a little. The build this replaced dropped neighbouring
           frames to 45% opacity, which read as "the photographs are faded"
           rather than as depth. 0.82 keeps every frame legible and vivid. */
        cards[i].style.opacity = String(1 - a * 0.18);
        cards[i].style.transform = 'scale(' + (1 - a * 0.05).toFixed(3) + ')';
        if (imgs[i]) {
          imgs[i].style.transform =
            'translate3d(' + (off * -60).toFixed(2) + 'px,0,0) scale(1.15)';
        }
        if (Math.abs(off) < best) { best = Math.abs(off); nearest = i; }
      });

      if (bar) bar.style.transform = 'scaleX(' + k.toFixed(3) + ')';
      if (now) now.textContent = String(Math.min(nearest + 1, cards.length)).padStart(2, '0');
    }

    function frame() {
      if (!wide) return;
      var pin = pinProgress(stage);
      if (pin.rect.bottom < 0 || pin.rect.top > pin.vh) return;
      if (Math.abs(pin.p - last) < 0.00005) return;
      last = pin.p;
      render(pin.p);
    }

    window.addEventListener('resize', function () {
      wide = window.innerWidth > 767;
      last = -1;
      measure();
      if (!wide) {
        track.style.transform = '';
        cards.forEach(function (c) { c.style.opacity = ''; c.style.transform = ''; });
        imgs.forEach(function (i) { if (i) i.style.transform = ''; });
      }
    }, { passive: true });

    /* reduced motion: the stage un-pins in CSS, so show every frame */
    measure();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { measure(); last = -1; frame(); });
    }
    if (reducedMotion()) { render(0); return; }
    requestAnimationFrame(frame);
    window.addEventListener('scroll', function () { requestAnimationFrame(frame); }, { passive: true });
    requestAnimationFrame(function () { last = -1; frame(); });
  }

  /* The wordmark is sized by measurement, not by a vw guess.
     The span is inline-block, so its width is the text's own width —
     scrollWidth on a block box would return the container and the fit
     would silently do nothing. */
  function initWordmark() {
    var mark = document.querySelector('.wordmark span');
    if (!mark) return;

    function fit() {
      var box = mark.parentElement.clientWidth;
      if (!box) return;
      mark.style.fontSize = '100px';
      var at = Math.ceil(mark.getBoundingClientRect().width);
      if (!at) return;
      /* leave a hair of slack so sub-pixel rounding cannot clip the tail */
      var size = Math.min((box / at) * 100 * 0.995, 260);
      mark.style.fontSize = size.toFixed(2) + 'px';
    }

    fit();
    window.addEventListener('resize', fit, { passive: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(fit);
    }
  }

  /* Reveals: hide only once JS is present, so no-JS shows everything. */
  function initReveals() {
    var els = document.querySelectorAll('[data-reveal]');
    /* the eyebrow hairlines ride this same observer: they grow from
       nothing as their section arrives, rather than being static type
       furniture above every heading. */
    var marks = document.querySelectorAll('.eyebrow');
    forEach(marks, function (m) { m.classList.add('rule-draw'); });
    if (!els.length && !marks.length) return;
    document.documentElement.classList.add('js');
    if (!('IntersectionObserver' in window) || reducedMotion()) {
      forEach(els, function (el) { el.classList.add('is-in'); });
      forEach(marks, function (m) { m.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      forEach(entries, function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
    forEach(els, function (el) { io.observe(el); });
    forEach(marks, function (m) { io.observe(m); });
  }

  /* ---------------------------------------------------------
     15. Boot
     --------------------------------------------------------- */

  function boot() {
    guard('layout', initLayout);
    guard('language', function () { setLang(lang()); });
    guard('nav', initNav);
    guard('language-toggle', initLangToggle);
    guard('sticky-header', initStickyHeader);
    guard('counters', initCounters);
    guard('reveals', initReveals);
    guard('reel', initReel);
    guard('wordmark', initWordmark);
    guard('back-to-top', initToTop);
    guard('scroll-progress', initScrollProgress);
    guard('ridge-parallax', initRidgeParallax);
    guard('photo-fallback', initPhotoFallback);
    guard('mobile-cta', initMobileCTA);
    guard('map-loader', initMapLoader);
    guard('year', initYear);
    guard('forms', initForms);
    guard('delegation', initDelegation);
    guard('data', initData);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
