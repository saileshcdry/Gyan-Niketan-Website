/**
 * admin.js — Gyan Niketan admin panel
 * Matches admin.html element IDs. Uses `hidden` attribute for view toggling.
 * Notices use the public schema: { id, date, cat, title_en, title_np, excerpt_en, excerpt_np, schedule? }
 * Markup emitted here matches the selectors in css/admin.css.
 *
 * Exam routines (schedules) can be uploaded as CSV or Excel and are
 * stored on the notice as { type: 'matrix', dateLabel, classes, rows }.
 */
(function () {
  'use strict';

  var TOKEN_KEY  = 'gn-gh-token';
  var REPO_KEY   = 'gn-gh-repo';
  var BRANCH_KEY = 'gn-gh-branch';
  var NOTICE_CATS  = ['general', 'exam', 'holiday', 'event'];
  /* The file input's `accept` attribute is a hint, not a check: a crafted
     File object can carry any name. Only these become a repo path, so an
     extension such as `../../.github/workflows/x` cannot reach the API. */
  var PHOTO_EXT = ['jpg', 'jpeg', 'png', 'webp'];

  var GALLERY_CATS = ['school', 'classroom', 'lab', 'sports', 'event'];
  var API = 'https://api.github.com/repos/';

  /* ---------- helpers ---------- */

  function log() {
    var a = Array.prototype.slice.call(arguments);
    a.unshift('[ADMIN]');
    console.log.apply(console, a);
  }
  function $(id) { return document.getElementById(id); }
  function show(el) { if (el) el.hidden = false; }
  function hide(el) { if (el) el.hidden = true; }
  function setStatus(el, msg, type) {
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
    el.className = 'admin-status' + (type ? ' is-' + type : '');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  /* ---------- auth ----------
     The token is kept in sessionStorage only: it disappears when the
     tab closes, and any token left in localStorage by an older version
     of this page is migrated once and then deleted. */

  function storeGet(key) {
    try {
      return sessionStorage.getItem(key) || '';
    } catch (e) {
      return '';
    }
  }
  function storeSet(key, value) {
    try {
      sessionStorage.setItem(key, value);
      localStorage.removeItem(key);
    } catch (e) { /* private mode — sign-in simply won't persist */ }
  }
  function storeClear(key) {
    try {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    } catch (e) {}
  }
  /* One-time cleanup of tokens written by the old localStorage version. */
  function migrateLegacyToken() {
    try {
      var legacy = localStorage.getItem(TOKEN_KEY);
      if (legacy) {
        sessionStorage.setItem(TOKEN_KEY, legacy);
        localStorage.removeItem(TOKEN_KEY);
        log('Migrated token from localStorage to sessionStorage');
      }
      var legacyRepo = localStorage.getItem(REPO_KEY);
      if (legacyRepo) {
        if (!storeGet(REPO_KEY)) sessionStorage.setItem(REPO_KEY, legacyRepo);
        localStorage.removeItem(REPO_KEY);
      }
    } catch (e) {}
  }

  function getCreds() {
    return {
      token:  storeGet(TOKEN_KEY),
      repo:   storeGet(REPO_KEY),
      branch: storeGet(BRANCH_KEY) || 'main'
    };
  }
  function isSignedIn() {
    var c = getCreds();
    return !!(c.token && c.repo);
  }
  function signIn() {
    var token  = (($('token')  || {}).value || '').trim();
    var repo   = (($('repo')   || {}).value || '').trim();
    var branch = (($('branch') || {}).value || '').trim() || 'main';
    if (!token || !repo) {
      setStatus($('login-status'), 'Please enter both repository and token.', 'error');
      return;
    }
    if (!/^[^\s\/]+\/[^\s\/]+$/.test(repo)) {
      setStatus($('login-status'), 'Repository must look like owner/name.', 'error');
      return;
    }
    storeSet(TOKEN_KEY, token);
    storeSet(REPO_KEY, repo);
    storeSet(BRANCH_KEY, branch);
    log('Signing in with repo=' + repo + ' branch=' + branch);
    return checkAuth();
  }
  /* Verifies the token actually works before showing the dashboard,
     so an expired PAT fails loudly instead of looking like an empty repo. */
  function checkAuth() {
    var c = getCreds();
    setStatus($('login-status'), 'Checking token…', 'info');
    return fetch('https://api.github.com/repos/' + c.repo, {
      headers: { 'Authorization': 'token ' + c.token, 'Accept': 'application/vnd.github+json' }
    }).then(function (res) {
      if (res.status === 401) throw new Error('That token was rejected. Check that it is valid and not expired.');
      if (res.status === 403) throw new Error('GitHub rate limit or permission problem (403). Try again in a minute.');
      if (res.status === 404) throw new Error('Repository not found, or the token has no access to it.');
      if (!res.ok) throw new Error('GitHub returned ' + res.status + '.');
      setStatus($('login-status'), '', '');
      showDash();
    }).catch(function (err) {
      storeClear(TOKEN_KEY);
      storeClear(REPO_KEY);
      storeClear(BRANCH_KEY);
      showLogin();
      setStatus($('login-status'), 'Sign-in failed: ' + err.message, 'error');
    });
  }
  function signOut() {
    storeClear(TOKEN_KEY);
    storeClear(REPO_KEY);
    storeClear(BRANCH_KEY);
    log('Sign out clicked');
    showLogin();
  }
  function showLogin() {
    show($('login-view'));
    hide($('dash-view'));
    setStatus($('login-status'), '', '');
  }
  function showDash() {
    hide($('login-view'));
    show($('dash-view'));
    loadData();
  }

  /* ---------- GitHub API ---------- */

  function ghFetch(method, path, body) {
    var c = getCreds();
    if (!c.token || !c.repo) return Promise.reject(new Error('Not signed in'));
    var url = API + c.repo + '/contents/' + path;
    var opts = {
      method: method,
      headers: {
        'Authorization': 'token ' + c.token,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      }
    };
    if (body) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    log('GitHub API ' + method + ' ' + path);
    return fetch(url, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var msg = (data && data.message) || res.statusText || ('HTTP ' + res.status);
          if (res.status === 401) {
            signOut();
            msg = 'Your token was rejected or has expired. Please sign in again.';
          }
          if (res.status === 403 && /rate limit/i.test(msg)) {
            msg = 'GitHub rate limit reached. Wait a minute and retry.';
          }
          if (res.status === 409) msg = 'Someone else changed this file. Reload the dashboard and try again.';
          if (res.status === 422 && /sha/i.test(msg)) {
            msg = 'The file changed on GitHub since you loaded it. Reload the dashboard and try again.';
          }
          var err = new Error(msg);
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }
  function b64encode(str) { return btoa(unescape(encodeURIComponent(str))); }
  function b64decode(str) { return decodeURIComponent(escape(atob(str.replace(/\s/g, '')))); }
  function activeBranch() { return getCreds().branch || 'main'; }

  function readJSONFile(path) {
    return ghFetch('GET', path + '?ref=' + encodeURIComponent(activeBranch())).then(function (data) {
      return { data: JSON.parse(b64decode(data.content)), sha: data.sha };
    });
  }
  function writeJSONFile(path, data, sha, message) {
    var body = {
      message: message || 'Update ' + path,
      content: b64encode(JSON.stringify(data, null, 2)),
      branch: activeBranch()
    };
    if (sha) body.sha = sha;
    return ghFetch('PUT', path, body);
  }
  function writeBinaryFile(path, base64Content, message, sha) {
    var body = {
      message: message,
      content: base64Content,
      branch: activeBranch()
    };
    /* Replacing a file that already exists requires its current sha. */
    if (sha) body.sha = sha;
    return ghFetch('PUT', path, body);
  }

  function getSha(path) {
    return ghFetch('GET', path + '?ref=' + encodeURIComponent(activeBranch()))
      .then(function (data) { return data.sha; });
  }
  /* Removes a blob from the repo so replaced/deleted photos don't
     accumulate in git history forever. Failures are non-fatal. */
  function deleteBlob(path, message) {
    if (!path || !/^assets\//.test(path)) return Promise.resolve();
    return ghFetch('GET', path + '?ref=' + encodeURIComponent(activeBranch()))
      .then(function (data) {
        return ghFetch('DELETE', path, {
          message: message || ('Delete ' + path),
          sha: data.sha,
          branch: activeBranch()
        });
      })
      .catch(function (err) {
        log('Could not delete ' + path + ': ' + err.message);
      });
  }

  /* ---------- schema normalisation ---------- */
  function normalizeNotice(n) {
    if (!n) return n;
    if (!n.cat && n.category) n.cat = n.category;
    if (!n.excerpt_en && n.message_en) n.excerpt_en = n.message_en;
    if (!n.excerpt_np && n.message_np) n.excerpt_np = n.message_np;
    return n;
  }

  /* ---------- state ---------- */

  var state = {
    notices: [],
    gallery: [],
    noticesSha: null,
    gallerySha: null,
    error: null
  };

  /* While a load has failed we must not write: a PUT built from an
     empty in-memory list would wipe the file on GitHub. */
  function setReadOnly(readOnly, message) {
    state.error = readOnly ? (message || 'Could not load data') : null;
    ['add-notice-btn', 'add-photo-btn'].forEach(function (id) {
      var btn = $(id);
      if (btn) btn.disabled = !!readOnly;
    });
  }

  /* Schedule currently attached to the notice being edited/created.
     null = none. Object with { type: 'matrix', ... } = attached. */
  var currentSchedule = null;

  /* A missing file is fine (first run); any other failure is not. */
  function loadJSONFile(path) {
    return readJSONFile(path)
      .then(function (r) { return { data: r.data, sha: r.sha, error: null }; })
      .catch(function (err) {
        if (err && err.status === 404) return { data: [], sha: null, error: null };
        log('Load error for ' + path + ': ' + err.message);
        return { data: null, sha: null, error: err.message || 'Unknown error' };
      });
  }

  function loadData() {
    setStatus($('status'), 'Loading…', 'info');
    Promise.all([
      loadJSONFile('data/notices.json'),
      loadJSONFile('data/gallery.json')
    ]).then(function (r) {
      var problems = [r[0].error, r[1].error].filter(Boolean);
      if (problems.length) {
        setReadOnly(true, problems[0]);
        state.notices = []; state.gallery = [];
        state.noticesSha = null; state.gallerySha = null;
        setStatus($('status'),
          'Could not load the content from GitHub: ' + problems[0] +
          ' — editing is disabled until this works, so nothing can be overwritten.',
          'error');
        renderNotices();
        renderGallery();
        return;
      }
      setReadOnly(false);
      state.notices    = (r[0].data || []).map(normalizeNotice);
      state.noticesSha = r[0].sha;
      state.gallery    = r[1].data || [];
      state.gallerySha = r[1].sha;
      setStatus($('status'), '', '');
      renderNotices();
      renderGallery();
    }).catch(function (err) {
      setReadOnly(true, err.message);
      log('Load error: ' + err.message);
      setStatus($('status'), 'Failed to load data: ' + err.message, 'error');
    });
  }

  /* ---------- modal helpers ----------
     Backdrop click and Escape both close, focus moves into the dialog
     and returns to the button that opened it. */

  var lastFocused = null;
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), ' +
                  'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function showModal(el) {
    if (!el) return;
    lastFocused = document.activeElement;
    show(el);
    var first = el.querySelector('input:not([type="hidden"]), select, textarea, button');
    if (first) first.focus();
  }
  function hideModal(el) {
    if (!el) return;
    hide(el);
    if (lastFocused && document.contains(lastFocused) && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
    }
    lastFocused = null;
  }
  function trapTab(e, root) {
    if (e.key !== 'Tab') return;
    var items = root.querySelectorAll(FOCUSABLE);
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    var active = document.activeElement;
    if (e.shiftKey && (active === first || !root.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !root.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  }
  function setupModals() {
    [['notice-modal', closeNoticeModal], ['photo-modal', closePhotoModal]].forEach(function (pair) {
      var el = $(pair[0]);
      if (!el) return;
      el.addEventListener('click', function (e) {
        if (e.target === el) pair[1]();
      });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); pair[1](); return; }
        trapTab(e, e.currentTarget);
      });
    });
  }

  /* ---------- notices ---------- */

  function renderNotices() {
    var list = $('notices-list');
    if (!list) return;
    list.innerHTML = '';
    if (state.error) {
      list.innerHTML = '<p>Content could not be loaded — editing is disabled. ' +
        'Check the message above, then reload the page.</p>';
      return;
    }
    if (!state.notices.length) {
      list.innerHTML = '<p>No notices yet. Click "+ Add Notice" to create one.</p>';
      return;
    }
    state.notices.forEach(function (n) {
      var hasSched = !!(n.schedule && (
        (n.schedule.type === 'matrix' && n.schedule.rows && n.schedule.rows.length) ||
        (Array.isArray(n.schedule) && n.schedule.length)
      ));
      var div = document.createElement('div');
      div.className = 'admin-row';
      div.innerHTML =
        '<div>' +
          '<div class="title">' + esc(n.title_en || n.title_np || 'Untitled') + '</div>' +
          '<div class="meta">' + esc(n.date || '') + ' · ' + esc(n.cat || '') +
            (hasSched ? ' · 📅 routine attached' : '') +
          '</div>' +
        '</div>' +
        '<div class="actions">' +
          '<button type="button" class="edit-notice" data-id="' + esc(n.id) + '">Edit</button>' +
          '<button type="button" class="danger delete-notice" data-id="' + esc(n.id) + '">Delete</button>' +
        '</div>';
      list.appendChild(div);
    });
    Array.prototype.forEach.call(list.querySelectorAll('.edit-notice'), function (b) {
      b.addEventListener('click', function () { editNotice(b.getAttribute('data-id')); });
    });
    Array.prototype.forEach.call(list.querySelectorAll('.delete-notice'), function (b) {
      b.addEventListener('click', function () { deleteNotice(b.getAttribute('data-id')); });
    });
  }

  /* Opens the notice form. `fresh` is used by the "+ Add Notice"
     button; editing keeps whatever routine the notice already has. */
  function openNoticeModal(fresh) {
    if (fresh) currentSchedule = null;
    var fileInput = $('n-schedule-file');
    if (fileInput) fileInput.value = '';
    updateScheduleStatus();
    showModal($('notice-modal'));
  }
  function closeNoticeModal() {
    hideModal($('notice-modal'));
    var f = $('notice-form'); if (f) f.reset();
    if ($('n-id')) $('n-id').value = '';
    if ($('notice-modal-title')) $('notice-modal-title').textContent = 'Add Notice';
    currentSchedule = null;
    var fileInput = $('n-schedule-file');
    if (fileInput) fileInput.value = '';
    updateScheduleStatus();
  }

  function editNotice(id) {
    var n = null;
    for (var i = 0; i < state.notices.length; i++) {
      if (state.notices[i].id === id) { n = state.notices[i]; break; }
    }
    if (!n) return;
    $('notice-modal-title').textContent = 'Edit Notice';
    $('n-id').value = n.id || '';
    $('n-date').value = n.date || '';
    $('n-cat').value = n.cat || n.category || 'general';
    $('n-title-en').value = n.title_en || '';
    $('n-title-np').value = n.title_np || '';
    $('n-ex-en').value = n.excerpt_en || n.message_en || '';
    $('n-ex-np').value = n.excerpt_np || n.message_np || '';

    /* Keep the existing routine so editing a notice can never
       silently drop it. "Remove routine" clears it explicitly. */
    currentSchedule = n.schedule || null;

    var fileInput = $('n-schedule-file');
    if (fileInput) fileInput.value = '';
    updateScheduleStatus();

    if ($('n-expires')) $('n-expires').value = n.expires || '';

    openNoticeModal(false);
  }

  function saveNotice(e) {
    if (e) e.preventDefault();
    if (state.error) {
      setStatus($('status'), 'Editing is disabled until the content loads.', 'error');
      return;
    }
    var id = $('n-id').value || 'n-' + Date.now();
    var patch = {
      id: id,
      date: $('n-date').value,
      cat: $('n-cat').value,
      title_en: $('n-title-en').value.trim(),
      title_np: $('n-title-np').value.trim(),
      excerpt_en: $('n-ex-en').value,
      excerpt_np: $('n-ex-np').value
    };
    if (!patch.title_en && !patch.title_np) { alert('Title is required.'); return; }
    if (NOTICE_CATS.indexOf(patch.cat) === -1) { alert('Invalid category.'); return; }
    if (patch.date && !/^\d{4}-\d{2}-\d{2}$/.test(patch.date)) { alert('Date must be YYYY-MM-DD.'); return; }

    var expires = ($('n-expires') && $('n-expires').value || '').trim();
    if (expires) patch.expires = expires;

    commitNotice(patch, expires ? null : 'expires');
  }

  /* `dropKey` removes an optional field that the form cleared. */
  function commitNotice(patch, dropKey) {
    var list = state.notices.slice();
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === patch.id) { idx = i; break; }
    }

    var record;
    if (idx >= 0) {
      /* Start from the stored record so fields the form does not know
         about (attachment, legacy message_*, etc.) survive an edit. */
      record = {};
      for (var key in list[idx]) {
        if (Object.prototype.hasOwnProperty.call(list[idx], key)) record[key] = list[idx][key];
      }
      for (var key2 in patch) {
        if (Object.prototype.hasOwnProperty.call(patch, key2)) record[key2] = patch[key2];
      }
    } else {
      record = patch;
    }

    if (dropKey) delete record[dropKey];

    /* The routine is owned by currentSchedule, not the text fields. */
    if (currentSchedule) record.schedule = currentSchedule;
    else delete record.schedule;

    if (idx >= 0) list[idx] = record; else list.push(record);
    var notice = record;
    setStatus($('status'), 'Saving notice…', 'info');
    writeJSONFile('data/notices.json', list, state.noticesSha, 'Save notice ' + notice.id)
      .then(function () {
        log('Notice saved: ' + notice.id);
        closeNoticeModal();
        setStatus($('status'), 'Notice saved.', 'ok');
        loadData();
      })
      .catch(function (err) {
        log('Save failed: ' + err.message);
        setStatus($('status'), 'Save failed: ' + err.message, 'error');
      });
  }

  function deleteNotice(id) {
    if (!confirm('Delete this notice?')) return;
    var list = state.notices.filter(function (n) { return n.id !== id; });
    setStatus($('status'), 'Deleting notice…', 'info');
    writeJSONFile('data/notices.json', list, state.noticesSha, 'Delete notice ' + id)
      .then(function () { setStatus($('status'), 'Notice deleted.', 'ok'); loadData(); })
      .catch(function (err) { setStatus($('status'), 'Delete failed: ' + err.message, 'error'); });
  }

  /* ---------- schedule parsing ---------- */

  /* Detect delimiter by inspecting the first line.
     Returns a string (',' or '\t') or the regex /\s{2,}/. */
  function detectDelimiter(text) {
    var firstLine = (text.split(/\r?\n/)[0] || '');
    if (firstLine.indexOf('\t') !== -1) return '\t';
    if (firstLine.indexOf(',')  !== -1) return ',';
    return /\s{2,}/;
  }

  /* Parse CSV text into a 2-D array. Handles quoted fields when the
     delimiter is a single character; falls back to regex split for
     double-space-delimited files. */
  function parseCSVText(text) {
    if (!text || !text.trim()) return [];
    var delim = detectDelimiter(text);

    if (typeof delim !== 'string') {
      /* Regex split — no quote handling (fine for well-formatted tables) */
      return text.split(/\r?\n/)
        .filter(function (l) { return l.trim().length; })
        .map(function (l) { return l.trim().split(delim).map(function (c) { return c.trim(); }); });
    }

    var rows = [];
    var row = [];
    var cur = '';
    var inQuotes = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = false;
        } else {
          cur += c;
        }
      } else {
        if (c === '"') inQuotes = true;
        else if (c === delim) { row.push(cur); cur = ''; }
        else if (c === '\n') {
          row.push(cur);
          if (row.some(function (x) { return x !== ''; })) rows.push(row);
          row = []; cur = '';
        }
        else if (c === '\r') { /* skip */ }
        else cur += c;
      }
    }
    if (cur !== '' || row.length) {
      row.push(cur);
      if (row.some(function (x) { return x !== ''; })) rows.push(row);
    }
    return rows;
  }

  /* Convert a 2-D rows array (header + data rows) into a matrix schedule. */
  function rowsToSchedule(rows) {
    if (!rows || rows.length < 2) return null;
    var header = rows[0].map(function (c) { return String(c == null ? '' : c).trim(); });
    var dateLabel = header[0] || 'Date';

    /* Strip optional leading "Class " prefix from each column header */
    var classes = header.slice(1).map(function (c) {
      var s = c.replace(/^Class\s+/i, '').trim();
      return s || '—';
    });
    if (!classes.length) return null;

    var dataRows = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      if (!r || !r.length) continue;
      var date = String(r[0] == null ? '' : r[0]).trim();
      if (!date) continue;
      var subjects = [];
      for (var j = 0; j < classes.length; j++) {
        var v = String(r[j + 1] == null ? '' : r[j + 1]).trim();
        subjects.push(v || '—');
      }
      dataRows.push({ date: date, subjects: subjects });
    }
    if (!dataRows.length) return null;

    return {
      type: 'matrix',
      dateLabel: dateLabel,
      classes: classes,
      rows: dataRows
    };
  }

  /* File input change handler — reads the file and parses to a schedule. */
  function handleScheduleFile(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var ext = (file.name.split('.').pop() || '').toLowerCase();

    function fail(msg) { alert('Could not parse file: ' + msg); }

    if (ext === 'csv' || ext === 'txt') {
      file.text().then(function (text) {
        var rows = parseCSVText(text);
        var schedule = rowsToSchedule(rows);
        if (!schedule) { fail('No data rows found.'); return; }
        applySchedule(schedule);
      }).catch(function (err) { fail(err.message); });

    } else if (ext === 'xlsx' || ext === 'xls') {
      /* Deliberately no in-browser Excel parser: it would mean loading a
         third-party script into the page that holds the access token.
         Exporting to CSV is one menu click in Excel and LibreOffice. */
      fail('Excel files are not read in the browser. In Excel use File → Save As → CSV, then upload the .csv.');
    } else {
      fail('Unsupported file type. Upload a .csv file.');
    }
  }

  function applySchedule(schedule) {
    currentSchedule = schedule;
    updateScheduleStatus();
  }

  function clearSchedule() {
    currentSchedule = null;
    var fileInput = $('n-schedule-file');
    if (fileInput) fileInput.value = '';
    updateScheduleStatus();
  }

  function updateScheduleStatus() {
    var el = $('n-schedule-status');
    var clearBtn = $('n-schedule-clear');
    if (!el) return;
    if (currentSchedule && currentSchedule.type === 'matrix') {
      var rowCount = currentSchedule.rows.length;
      var colCount = currentSchedule.classes.length;
      el.textContent = '📅 Exam routine attached — ' + rowCount + ' date' +
                       (rowCount === 1 ? '' : 's') + ' × ' + colCount + ' classes.';
      el.hidden = false;
      if (clearBtn) clearBtn.hidden = false;
    } else if (Array.isArray(currentSchedule) && currentSchedule.length) {
      el.textContent = '📅 Legacy routine attached — ' + currentSchedule.length + ' rows.';
      el.hidden = false;
      if (clearBtn) clearBtn.hidden = false;
    } else {
      el.textContent = '';
      el.hidden = true;
      if (clearBtn) clearBtn.hidden = true;
    }
  }

  /* ---------- gallery ---------- */

  function renderGallery() {
    var list = $('gallery-list');
    if (!list) return;
    list.innerHTML = '';
    if (state.error) {
      list.innerHTML = '<p>Content could not be loaded — editing is disabled.</p>';
      return;
    }
    if (!state.gallery.length) {
      list.innerHTML = '<p>No photos yet. Click "+ Upload Photo" to add one.</p>';
      return;
    }
    state.gallery.forEach(function (g) {
      var div = document.createElement('div');
      div.className = 'thumb';
      div.innerHTML =
        '<img src="' + esc(g.src) + '" alt="" loading="lazy">' +
        '<div class="cap">' +
          '<span class="cap-title">' + esc(g.title_en || g.title_np || 'Untitled') + '</span>' +
          '<span class="cap-actions">' +
            '<button type="button" class="edit-photo" data-id="' + esc(g.id) + '">Edit</button>' +
            '<button type="button" class="delete-photo" data-id="' + esc(g.id) + '">Delete</button>' +
          '</span>' +
        '</div>';
      list.appendChild(div);
    });
    /* Inline event handlers are blocked by the page's CSP, so broken
       thumbnails are dimmed through a delegated capture listener. */
    if (!list.dataset.errorBound) {
      list.addEventListener('error', function (ev) {
        if (ev.target && ev.target.tagName === 'IMG') ev.target.classList.add('is-missing');
      }, true);
      list.dataset.errorBound = '1';
    }
    Array.prototype.forEach.call(list.querySelectorAll('.edit-photo'), function (b) {
      b.addEventListener('click', function () { editPhoto(b.getAttribute('data-id')); });
    });
    Array.prototype.forEach.call(list.querySelectorAll('.delete-photo'), function (b) {
      b.addEventListener('click', function () { deletePhoto(b.getAttribute('data-id')); });
    });
  }

  function openPhotoModal() { showModal($('photo-modal')); }
  function closePhotoModal() {
    hideModal($('photo-modal'));
    var f = $('photo-form'); if (f) f.reset();
    if ($('p-id')) $('p-id').value = '';
    if ($('p-existing-src')) $('p-existing-src').value = '';
    if ($('photo-modal-title')) $('photo-modal-title').textContent = 'Upload Photo';
  }

  function editPhoto(id) {
    var g = null;
    for (var i = 0; i < state.gallery.length; i++) {
      if (state.gallery[i].id === id) { g = state.gallery[i]; break; }
    }
    if (!g) return;
    $('photo-modal-title').textContent = 'Edit Photo';
    $('p-id').value = g.id || '';
    $('p-existing-src').value = g.src || '';
    $('p-cat').value = g.cat || 'school';
    $('p-title-en').value = g.title_en || '';
    $('p-title-np').value = g.title_np || '';
    openPhotoModal();
  }

  function savePhoto(e) {
    if (e) e.preventDefault();
    if (state.error) {
      setStatus($('status'), 'Editing is disabled until the content loads.', 'error');
      return;
    }
    var id = $('p-id').value || 'g-' + Date.now();
    var cat = $('p-cat').value;
    var titleEn = $('p-title-en').value.trim();
    var titleNp = $('p-title-np').value.trim();
    var existingSrc = $('p-existing-src').value;
    var fileInput = $('p-file');

    if (!titleEn && !titleNp) { alert('Title is required.'); return; }
    if (GALLERY_CATS.indexOf(cat) === -1) { alert('Invalid category.'); return; }

    if (!fileInput || !fileInput.files || !fileInput.files[0]) {
      if (!existingSrc) { alert('Please choose a photo.'); return; }
      updateGalleryEntry(id, cat, titleEn, titleNp, existingSrc);
      return;
    }

    var file = fileInput.files[0];
    if (file.size > 2 * 1024 * 1024) { alert('Photo must be under 2 MB.'); return; }

    var reader = new FileReader();
    reader.onload = function () {
      var base64 = reader.result.split(',')[1];
      var ext = file.name.split('.').pop().toLowerCase();
      if (PHOTO_EXT.indexOf(ext) === -1) {
        setStatus($('status'), 'That file type is not allowed. Use JPG, PNG or WebP.', 'error');
        return;
      }
      /* `id` is typed into the form, and it becomes part of a repo path.
         Reduce it to characters a filename can safely carry before it is
         joined into `assets/gallery/…` — otherwise "g-1/../../x" decides
         where the API writes. */
      var safeId = String(id).replace(/[^A-Za-z0-9._-]/g, '-');
      if (!safeId) {
        setStatus($('status'), 'That photo needs a valid ID.', 'error');
        return;
      }
      var filename = safeId + '.' + ext;
      var path = 'assets/gallery/' + filename;
      setStatus($('status'), 'Uploading photo…', 'info');
      var isReplace = existingSrc === path;
      var message = existingSrc ? ('Replace gallery photo ' + filename) : ('Upload gallery photo ' + filename);

      /* Same filename means the blob already exists: look up its sha first. */
      (isReplace ? getSha(path).catch(function () { return null; }) : Promise.resolve(null))
        .then(function (sha) { return writeBinaryFile(path, base64, message, sha); })
        .then(function () {
          updateGalleryEntry(id, cat, titleEn, titleNp, path, existingSrc);
        })
        .catch(function (err) {
          setStatus($('status'), 'Upload failed: ' + err.message, 'error');
        });
    };
    reader.readAsDataURL(file);
  }

  function updateGalleryEntry(id, cat, titleEn, titleNp, src, oldSrc) {
    var list = state.gallery.slice();
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { idx = i; break; }
    }
    var entry = { id: id, cat: cat, title_en: titleEn, title_np: titleNp, src: src };
    if (idx >= 0) list[idx] = entry; else list.push(entry);
    setStatus($('status'), 'Saving gallery…', 'info');
    writeJSONFile('data/gallery.json', list, state.gallerySha, 'Save gallery photo ' + id)
      .then(function () {
        /* If the new upload has a different filename, remove the old blob. */
        if (oldSrc && oldSrc !== src) {
          return deleteBlob(oldSrc, 'Remove replaced photo ' + oldSrc);
        }
      })
      .then(function () {
        closePhotoModal();
        setStatus($('status'), 'Photo saved.', 'ok');
        loadData();
      })
      .catch(function (err) {
        setStatus($('status'), 'Save failed: ' + err.message, 'error');
      });
  }

  function deletePhoto(id) {
    if (!confirm('Delete this photo? The image file is removed from the repository too.')) return;
    var removed = null;
    for (var i = 0; i < state.gallery.length; i++) {
      if (state.gallery[i].id === id) { removed = state.gallery[i]; break; }
    }
    var list = state.gallery.filter(function (g) { return g.id !== id; });
    setStatus($('status'), 'Deleting photo…', 'info');
    writeJSONFile('data/gallery.json', list, state.gallerySha, 'Delete photo ' + id)
      .then(function () {
        if (removed && removed.src) return deleteBlob(removed.src, 'Remove photo ' + removed.src);
      })
      .then(function () { setStatus($('status'), 'Photo deleted.', 'ok'); loadData(); })
      .catch(function (err) { setStatus($('status'), 'Delete failed: ' + err.message, 'error'); });
  }

  /* ---------- tabs ---------- */

  function setupTabs() {
    var tabs = document.querySelectorAll('.admin-tabs button[data-tab]');
    Array.prototype.forEach.call(tabs, function (btn) {
      btn.addEventListener('click', function () {
        Array.prototype.forEach.call(tabs, function (b) { b.classList.remove('is-active'); });
        btn.classList.add('is-active');
        var name = btn.getAttribute('data-tab');
        Array.prototype.forEach.call(document.querySelectorAll('[id^="tab-"]'), function (el) { el.hidden = true; });
        var panel = document.getElementById('tab-' + name);
        if (panel) panel.hidden = false;
      });
    });
  }

  /* ---------- init ---------- */

  function init() {
    log('Script starting…');
    try {
      var required = ['login-btn', 'repo', 'token', 'dash-view', 'login-view'];
      var missing = required.filter(function (id) { return !document.getElementById(id); });
      if (missing.length) log('Missing elements: ' + missing.join(', '));
      log('DOMContentLoaded — wiring up UI');

      migrateLegacyToken();

      var creds = getCreds();
      if ($('repo') && !$('repo').value) {
        $('repo').value = creds.repo || 'saileshcdry/Gyan-Niketan-Website';
      }
      if ($('branch') && !$('branch').value) {
        $('branch').value = creds.branch || 'main';
      }

      if ($('token')) {
        $('token').addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); signIn(); }
        });
      }
      if ($('login-btn'))   $('login-btn').addEventListener('click', signIn);
      if ($('signout-btn')) $('signout-btn').addEventListener('click', signOut);

      if ($('notice-form')) $('notice-form').addEventListener('submit', saveNotice);
      if ($('photo-form'))  $('photo-form').addEventListener('submit', savePhoto);

      if ($('add-notice-btn')) $('add-notice-btn').addEventListener('click', function () { openNoticeModal(true); });
      if ($('add-photo-btn'))  $('add-photo-btn').addEventListener('click', openPhotoModal);
      if ($('notice-cancel'))  $('notice-cancel').addEventListener('click', closeNoticeModal);
      if ($('photo-cancel'))   $('photo-cancel').addEventListener('click', closePhotoModal);

      /* Schedule file input + clear button */
      if ($('n-schedule-file'))  $('n-schedule-file').addEventListener('change', handleScheduleFile);
      if ($('n-schedule-clear')) $('n-schedule-clear').addEventListener('click', clearSchedule);

      setupTabs();
      setupModals();

      log('All event listeners attached. Ready.');

      if (isSignedIn()) {
        log('Found saved credentials — showing dashboard');
        showDash();
      } else {
        showLogin();
      }
    } catch (err) {
      log('Fatal error: ' + err.message);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
