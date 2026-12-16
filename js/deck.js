/* Deck frame: stage scaling, navigation and steps, deep links, timer, contents, notes,
   presenter window (BroadcastChannel), full screen and print. No libraries. */
(function () {
  'use strict';
  var html = document.documentElement;
  var isPresenter = html.classList.contains('presenter');
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var stage = document.getElementById('stage');
  var viewport = document.getElementById('viewport');
  var MAIN = slides.filter(function (s) { return !s.classList.contains('backup'); }).length;
  var TIMER_WARN = 10 * 60, TIMER_OVER = 11 * 60;
  var listeners = {};
  var cur = -1, step = 0;
  var notes = {}, targets = {};
  var channel = ('BroadcastChannel' in window) ? new BroadcastChannel('sensora-bus-deck') : null;

  function $(id) { return document.getElementById(id); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function num(i) { return pad(i + 1); }
  function fmt(sec) { sec = Math.max(0, Math.floor(sec)); return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60); }
  function emit(name, a, b, c) { (listeners[name] || []).forEach(function (fn) { try { fn(a, b, c); } catch (e) { console.error(e); } }); }
  function stepsOf(i) {
    var s = slides[i];
    if (s.hasAttribute('data-steps')) return +s.getAttribute('data-steps');
    var max = 0;
    s.querySelectorAll('[data-step]').forEach(function (el) { max = Math.max(max, +el.getAttribute('data-step')); });
    return max;
  }
  function isBackup(i) { return slides[i].classList.contains('backup'); }
  function indexFromHash() {
    var m = /^#slide-(\d\d)$/.exec(location.hash);
    if (!m) return -1;
    for (var i = 0; i < slides.length; i++) if (slides[i].id === 'slide-' + m[1]) return i;
    return -1;
  }

  /* ---------- Steps ---------- */
  function applyStep(i, k, dir) {
    var s = slides[i];
    s.querySelectorAll('[data-step]').forEach(function (el) {
      var on = k >= +el.getAttribute('data-step');
      if (el.hasAttribute('data-until')) on = on && k < +el.getAttribute('data-until');
      el.classList.toggle('on', on);
    });
    s.querySelectorAll('[data-hl]').forEach(function (el) { el.classList.toggle('hl', k >= +el.getAttribute('data-hl')); });
    s.setAttribute('data-at', k);
    emit('step', s, k, dir || 0);
  }

  /* ---------- Navigation ---------- */
  function go(i, k, opts) {
    opts = opts || {};
    i = Math.max(0, Math.min(slides.length - 1, i));
    k = Math.max(0, Math.min(stepsOf(i), k || 0));
    var prev = cur;
    if (i !== prev) {
      if (prev >= 0) { slides[prev].classList.remove('is-current'); emit('leave', slides[prev], prev); }
      slides[i].classList.add('is-current');
      cur = i;
      if (opts.push !== false) {
        var h = '#' + slides[i].id;
        if (location.hash !== h) history.pushState({ i: i }, '', h);
      }
      emit('enter', slides[i], i, prev);
      if (slides[i].id === 'slide-02') timer.autoStart();
    }
    step = k;
    applyStep(i, k, opts.dir);
    hideBackupCta();
    updateChrome();
    broadcast();
  }
  function next() {
    if (step < stepsOf(cur)) { go(cur, step + 1, { dir: 1 }); return; }
    if (cur === MAIN - 1) { showBackupCta(); return; }   // End of the talk: stop here.
    if (cur < slides.length - 1) go(cur + 1, 0, { dir: 1 });
  }
  function prev() {
    hideBackupCta();
    if (step > 0) { go(cur, step - 1, { dir: -1 }); return; }
    if (cur > 0) go(cur - 1, stepsOf(cur - 1), { dir: -1 });
  }
  function showBackupCta() { var b = $('backup-cta'); if (b) b.hidden = false; }
  function hideBackupCta() { var b = $('backup-cta'); if (b) b.hidden = true; }

  /* ---------- Chrome: progress, counter, title ---------- */
  function buildChrome() {
    var prog = $('progress');
    if (prog) {
      for (var i = 0; i < MAIN; i++) {
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', 'Slide ' + num(i) + ': ' + slides[i].getAttribute('data-title'));
        b.title = num(i) + ' ' + slides[i].getAttribute('data-title');
        b.appendChild(document.createElement('i'));
        b.addEventListener('click', (function (n) { return function () { go(n, 0); }; })(i));
        prog.appendChild(b);
      }
    }
    var toc = $('toc');
    if (toc) {
      var h = document.createElement('h3'); h.textContent = 'Talk'; toc.appendChild(h);
      slides.forEach(function (s, i) {
        if (i === MAIN) { var hb = document.createElement('h3'); hb.textContent = 'Backup slides'; toc.appendChild(hb); }
        var b = document.createElement('button');
        b.type = 'button';
        var sp = document.createElement('span'); sp.textContent = isBackup(i) ? 'B' + (i - MAIN + 1) : num(i);
        b.appendChild(sp); b.appendChild(document.createTextNode(s.getAttribute('data-title')));
        b.addEventListener('click', function () { go(i, 0); closePanels(); });
        toc.appendChild(b);
      });
    }
  }
  function counterText(i) {
    return isBackup(i) ? 'Backup ' + (i - MAIN + 1) + ' / ' + (slides.length - MAIN) : num(i) + ' / ' + pad(MAIN);
  }
  function updateChrome() {
    var prog = $('progress');
    if (prog) {
      Array.prototype.forEach.call(prog.children, function (b, n) {
        b.classList.toggle('done', n < cur || isBackup(cur));
        b.classList.toggle('current', n === cur);
        var bar = b.firstChild, total = stepsOf(n);
        if (n === cur) bar.style.width = (total ? Math.round(100 * step / total) : 100) + '%';
        else bar.style.width = '';
        if (n === cur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
    }
    var c = $('counter'); if (c) c.textContent = counterText(cur);
    var t = $('bar-title'); if (t) t.textContent = slides[cur].getAttribute('data-title');
    var toc = $('toc');
    if (toc) toc.querySelectorAll('button').forEach(function (b, n) { b.setAttribute('aria-current', n === cur ? 'true' : 'false'); });
    renderNotes();
  }

  /* ---------- Stage scaling ---------- */
  function fit() {
    if (!html.classList.contains('present') || html.classList.contains('print-mode')) { stage.style.transform = ''; return; }
    var w = viewport.clientWidth, h = viewport.clientHeight;
    var s = Math.min(w / 1600, h / 900);
    var x = Math.round((w - 1600 * s) / 2), y = Math.round((h - 900 * s) / 2);
    stage.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
  }
  var mq = window.matchMedia('(min-width: 760px)');
  function onMode() {
    if (isPresenter || html.classList.contains('print-mode')) return;
    var present = mq.matches;
    html.classList.toggle('present', present);
    if (!present) { closePanels(); slides.forEach(function (s, i) { applyStep(i, stepsOf(i), 0); }); }
    else slides.forEach(function (s, i) { if (i !== cur) applyStep(i, 0, 0); else applyStep(i, step, 0); });
    fit();
  }

  /* ---------- Timer ---------- */
  var timer = (function () {
    var KEY = 'sensora-deck-timer';
    var st = { running: false, base: 0, since: 0, auto: false };
    try { var saved = JSON.parse(sessionStorage.getItem(KEY)); if (saved) st = saved; } catch (e) { /* ignore */ }
    function elapsed() { return st.base + (st.running ? (Date.now() - st.since) / 1000 : 0); }
    function save() { try { sessionStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }
    function start() { if (!st.running) { st.running = true; st.since = Date.now(); st.auto = true; save(); render(); broadcast(); } }
    function pause() { if (st.running) { st.base = elapsed(); st.running = false; save(); render(); broadcast(); } }
    function toggle() { st.running ? pause() : start(); }
    function reset() { st = { running: false, base: 0, since: 0, auto: false }; save(); render(); broadcast(); }
    function autoStart() { if (!st.running && !st.auto && st.base === 0) start(); }
    function level(sec) { return sec >= TIMER_OVER ? 'over' : sec >= TIMER_WARN ? 'warn' : ''; }
    function render() {
      var sec = elapsed(), lv = level(sec);
      var t = $('timer'), tt = $('timer-time'), tf = $('timer-flag'), tg = $('timer-toggle');
      if (tt) tt.textContent = fmt(sec);
      if (t) { t.classList.toggle('is-warn', lv === 'warn'); t.classList.toggle('is-over', lv === 'over'); }
      if (tf) tf.textContent = lv === 'over' ? 'Over 11 min' : lv === 'warn' ? 'Past 10 min' : '';
      if (tg) {
        tg.setAttribute('aria-label', st.running ? 'Pause timer' : 'Start timer');
        tg.querySelector('use').setAttribute('href', st.running ? '#i-pause' : '#i-play');
      }
      var pt = $('p-timer');
      if (pt && !isPresenter) { pt.textContent = fmt(sec); }
    }
    setInterval(function () { if (st.running) { render(); broadcast(); } }, 500);
    // setElapsed exists for rehearsal and the browser tests (for example, jump to 10:00 to see the warning).
    function setElapsed(sec) { st.base = sec; st.since = Date.now(); save(); render(); broadcast(); }
    return { start: start, pause: pause, toggle: toggle, reset: reset, autoStart: autoStart, render: render, elapsed: elapsed, setElapsed: setElapsed, state: function () { return st; }, level: level };
  })();

  /* ---------- Notes (content/SCRIPT_EN.md) and time targets (content/data.json) ---------- */
  function parseScript(md) {
    var out = {}, curKey = null;
    md.split(/\r?\n/).forEach(function (line) {
      var m = /^##\s+(\d\d)\s+(.*)$/.exec(line);
      if (m) { curKey = m[1]; out[curKey] = { title: m[2].trim(), target: '', paras: [] }; return; }
      if (!curKey) return;
      var t = /^Target:\s*(.*)$/.exec(line);
      if (t) { out[curKey].target = t[1].trim(); return; }
      if (line.trim()) {
        var p = out[curKey].paras;
        if (p._open) p[p.length - 1] += ' ' + line.trim(); else p.push(line.trim());
        p._open = true;
      } else if (out[curKey].paras) out[curKey].paras._open = false;
    });
    return out;
  }
  function loadText(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.text(); });
  }
  function loadNotes() {
    if (location.protocol === 'file:') { renderNotes(); return Promise.resolve(); }
    return Promise.all([
      loadText('content/SCRIPT_EN.md').then(function (t) { notes = parseScript(t); }),
      loadText('content/data.json').then(function (t) { targets = JSON.parse(t).targetSeconds || {}; })
    ]).catch(function (e) { console.warn('Notes could not be loaded:', e.message); }).then(renderNotes);
  }
  function plan(i) {
    var key = slides[i].id.slice(-2), total = 0, upto = 0;
    Object.keys(targets).forEach(function (k) { total += targets[k]; if (k <= key) upto += targets[k]; });
    if (isBackup(i) || !targets[key]) return { target: null, upto: null, total: total };
    return { target: targets[key], upto: upto, total: total };
  }
  function notesHtmlInto(el, i) {
    el.textContent = '';
    var key = slides[i].id.slice(-2), n = notes[key];
    if (n) n.paras.forEach(function (p) { var e = document.createElement('p'); e.textContent = p; el.appendChild(e); });
    else {
      var e = document.createElement('p'); e.className = 'muted';
      e.textContent = isBackup(i) ? 'Backup slide. Open it only if someone asks. No script.'
        : (location.protocol === 'file:' ? 'Notes load only when the deck is served by a web server (see README).' : 'No notes for this slide.');
      el.appendChild(e);
    }
  }
  function planText(i) {
    var p = plan(i);
    if (p.target == null) return 'Backup slide';
    return 'Target ' + fmt(p.target) + ' · planned total at end of slide ' + fmt(p.upto) + ' of ' + fmt(p.total);
  }
  function renderNotes() {
    if (cur < 0) return;
    var body = $('notes-body'); if (!body) return;
    var key = slides[cur].id.slice(-2);
    $('notes-title').textContent = (isBackup(cur) ? 'Backup ' + (cur - MAIN + 1) : key) + ' · ' + slides[cur].getAttribute('data-title');
    var meta = $('notes-meta'); meta.textContent = '';
    var b = document.createElement('b'); b.textContent = planText(cur); meta.appendChild(b);
    var st = document.createElement('span'); st.textContent = 'Step ' + step + ' of ' + stepsOf(cur); meta.appendChild(st);
    notesHtmlInto(body, cur);
  }

  /* ---------- Panels ---------- */
  function setPanel(id, open) {
    var p = $(id); if (!p) return;
    p.hidden = !open;
    var btn = document.querySelector('[data-action="' + id + '"]');
    if (btn) btn.setAttribute('aria-pressed', open ? 'true' : 'false');
    if (id === 'notes') { html.classList.toggle('notes-open', open); setTimeout(fit, 10); setTimeout(fit, 480); }
  }
  function toggle(id) {
    var p = $(id); if (!p) return;
    var open = p.hidden;
    if (id === 'contents' && open) setPanel('contents', true);
    else setPanel(id, open);
    if (id === 'contents' && open) { var c = $('toc').querySelector('[aria-current="true"]'); if (c) c.focus(); }
  }
  function closePanels() { setPanel('contents', false); setPanel('notes', false); }
  function closeTop() {
    if (!$('contents').hidden) { setPanel('contents', false); return true; }
    if (!$('notes').hidden) { setPanel('notes', false); return true; }
    if (!$('backup-cta').hidden) { hideBackupCta(); return true; }
    return false;
  }

  /* ---------- Full screen, print, presenter ---------- */
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (html.requestFullscreen) html.requestFullscreen().catch(function () { /* not allowed */ });
  }
  var printBackup = null;
  function preparePrint() {
    if (printBackup) return;
    printBackup = { i: cur, k: step };
    slides.forEach(function (s, i) { applyStep(i, stepsOf(i), 0); });
    emit('print', true);
  }
  function restorePrint() {
    if (!printBackup) return;
    var b = printBackup; printBackup = null;
    emit('print', false);
    slides.forEach(function (s, i) { if (i !== b.i) applyStep(i, 0, 0); });
    applyStep(b.i, b.k, 0);
  }
  window.addEventListener('beforeprint', preparePrint);
  window.addEventListener('afterprint', restorePrint);
  function print() { preparePrint(); setTimeout(function () { window.print(); }, 60); }
  var presenterWin = null;
  function openPresenter() {
    var url = location.pathname + '?presenter' + location.hash;
    presenterWin = window.open(url, 'sensora-presenter', 'width=1100,height=760');
    setTimeout(broadcast, 600);
  }

  /* ---------- Presenter sync ---------- */
  function state() {
    var ts = timer.state();
    return { type: 'state', i: cur, step: step, steps: stepsOf(cur), elapsed: timer.elapsed(), running: ts.running };
  }
  function broadcast() { if (channel && !isPresenter && cur >= 0) channel.postMessage(state()); }
  if (channel) {
    channel.onmessage = function (ev) {
      var m = ev.data || {};
      if (isPresenter) { if (m.type === 'state') presenterRender(m); return; }
      if (m.type === 'hello') broadcast();
      else if (m.type === 'cmd') {
        if (m.cmd === 'next') next();
        else if (m.cmd === 'prev') prev();
        else if (m.cmd === 'timer') timer.toggle();
        else if (m.cmd === 'go' && typeof m.i === 'number') go(m.i, 0);
      }
    };
  }
  function presenterRender(m) {
    var i = m.i;
    $('p-title').textContent = (isBackup(i) ? 'Backup ' + (i - MAIN + 1) : num(i)) + ' · ' + slides[i].getAttribute('data-title');
    $('p-meta').textContent = 'Step ' + m.step + ' of ' + m.steps + ' · ' + counterText(i);
    notesHtmlInto($('p-notes'), i);
    var pt = $('p-timer'); pt.textContent = fmt(m.elapsed);
    var lv = timer.level(m.elapsed);
    pt.classList.toggle('is-warn', lv === 'warn'); pt.classList.toggle('is-over', lv === 'over');
    $('p-now').textContent = slides[i].getAttribute('data-title');
    var nx = (i === MAIN - 1) ? 'End of talk (backup slides follow)' : (i < slides.length - 1 ? num(i + 1) + ' · ' + slides[i + 1].getAttribute('data-title') : 'Last slide');
    if (m.step < m.steps) nx = 'Same slide, step ' + (m.step + 1) + '. Then: ' + nx;
    $('p-next').textContent = nx;
    $('p-plan').textContent = planText(i) + (m.running ? '' : ' · timer paused');
    document.title = 'Presenter · ' + slides[i].getAttribute('data-title');
  }
  function sendCmd(cmd) { if (channel) channel.postMessage({ type: 'cmd', cmd: cmd }); }

  /* ---------- Keyboard and buttons ---------- */
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || '';
    var onControl = /^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(tag) || (e.target && e.target.getAttribute && e.target.getAttribute('role') === 'link');
    var k = e.key;
    if (isPresenter) {
      if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !onControl)) { e.preventDefault(); sendCmd('next'); }
      else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); sendCmd('prev'); }
      return;
    }
    if (!html.classList.contains('present')) return;
    if ((k === ' ' || k === 'Enter') && onControl) return; // let the focused control act
    switch (k) {
      case 'ArrowRight': case 'PageDown': case ' ': case 'ArrowDown':
        e.preventDefault(); next(); break;
      case 'ArrowLeft': case 'PageUp': case 'ArrowUp':
        e.preventDefault(); prev(); break;
      case 'Home': e.preventDefault(); go(0, 0); break;
      case 'End': e.preventDefault(); go(MAIN - 1, 0); break;
      case 'f': case 'F': e.preventDefault(); fullscreen(); break;
      case 'n': case 'N': e.preventDefault(); toggle('notes'); break;
      case 't': case 'T': e.preventDefault(); toggle('contents'); break;
      case 'p': case 'P': e.preventDefault(); print(); break;
      case 's': case 'S': e.preventDefault(); openPresenter(); break;
      case 'Escape': if (closeTop()) e.preventDefault(); break;
      default: break;
    }
  }
  function onClick(e) {
    var a = e.target.closest('[data-action],[data-p],[data-goto]');
    if (!a) return;
    if (a.hasAttribute('data-p')) { sendCmd(a.getAttribute('data-p')); return; }
    if (a.hasAttribute('data-goto')) {
      var target = document.getElementById('slide-' + a.getAttribute('data-goto'));
      if (target) go(slides.indexOf(target), 0);
      return;
    }
    var act = a.getAttribute('data-action');
    if (act === 'next') next();
    else if (act === 'prev') prev();
    else if (act === 'contents' || act === 'notes') toggle(act);
    else if (act === 'close') closePanels();
    else if (act === 'fullscreen') fullscreen();
    else if (act === 'presenter') openPresenter();
    if (e.detail > 0 && a.blur && a.closest('.bottombar')) a.blur(); // mouse click: keep keys for the deck
  }

  /* ---------- Start ---------- */
  function init() {
    if (isPresenter) {
      loadNotes().then(function () { if (channel) channel.postMessage({ type: 'hello' }); });
      document.addEventListener('keydown', onKey);
      document.addEventListener('click', onClick);
      if (!channel) $('p-notes').textContent = 'This browser cannot sync windows (BroadcastChannel missing).';
      return;
    }
    buildChrome();
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', function (e) {
      var row = e.target.closest && e.target.closest('[data-goto]');
      if (row && (e.key === 'Enter') ) { e.preventDefault(); row.click(); }
    });
    $('timer-toggle').addEventListener('click', function () { timer.toggle(); });
    $('timer-reset').addEventListener('click', function () { timer.reset(); });
    $('backup-cta').addEventListener('click', function () { go(MAIN, 0); });
    window.addEventListener('resize', fit);
    document.addEventListener('fullscreenchange', function () { setTimeout(fit, 50); });
    if (mq.addEventListener) mq.addEventListener('change', onMode); else mq.addListener(onMode);
    window.addEventListener('popstate', function () { var i = indexFromHash(); if (i >= 0 && i !== cur) go(i, 0, { push: false }); });
    window.addEventListener('hashchange', function () { var i = indexFromHash(); if (i >= 0 && i !== cur) go(i, 0, { push: false }); });

    var start = indexFromHash();
    if (start < 0) { start = 0; history.replaceState(null, '', '#' + slides[0].id); }
    slides.forEach(function (s, i) { applyStep(i, 0, 0); });
    go(start, 0, { push: false });
    timer.render();
    onMode();
    fit();
    loadNotes();
    if (html.classList.contains('print-mode')) { preparePrint(); html.setAttribute('data-print-ready', '1'); }
  }

  window.Deck = {
    on: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    go: function (i, k) { go(i, k || 0); },
    next: next, prev: prev,
    get index() { return cur; }, get step() { return step; },
    stepsOf: stepsOf, slides: slides, MAIN: MAIN,
    timer: timer, print: print, openPresenter: openPresenter, toggle: toggle,
    isPresent: function () { return html.classList.contains('present'); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
