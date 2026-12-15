/* Interactive parts of each slide: videos, chapter buttons (02), zone fill (03),
   CFD/AI chart (05), 75 room cases (06), riders A/B (08). */
(function () {
  'use strict';
  var Deck = window.Deck;
  if (!Deck) return;
  var html = document.documentElement;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function svgEl(name, attrs, text) {
    var e = document.createElementNS(SVGNS, name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  function slideAt(i) { return Deck.slides[i]; }

  /* ---------- Videos: load the current and the next slide's video, play on enter, rewind on leave ---------- */
  function videosOf(slide) { return slide ? Array.prototype.slice.call(slide.querySelectorAll('video[data-src]')) : []; }
  function load(v) {
    if (!v.getAttribute('src')) { v.setAttribute('src', v.getAttribute('data-src')); v.load(); }
  }
  function playBtn(v) { return v.parentNode.querySelector('.play-btn'); }
  function play(v) {
    load(v);
    var p = v.play();
    var btn = playBtn(v);
    if (p && p.then) {
      p.then(function () { if (btn) btn.hidden = true; })
       .catch(function (err) { if (err && err.name === 'AbortError') return; if (btn) btn.hidden = false; });
    }
  }
  function stop(v) {
    v.pause();
    try { v.currentTime = 0; } catch (e) { /* not loaded yet */ }
    var btn = playBtn(v); if (btn) btn.hidden = true;
  }
  document.querySelectorAll('.play-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { var v = btn.parentNode.querySelector('video'); if (v) play(v); });
  });
  document.querySelectorAll('video[data-src]').forEach(function (v) {
    v.addEventListener('playing', function () { var b = playBtn(v); if (b) b.hidden = true; });
  });
  var printMode = html.classList.contains('print-mode');
  Deck.on('enter', function (slide, i) {
    if (!Deck.isPresent() || printMode) return;
    videosOf(slide).forEach(play);
    videosOf(slideAt(i + 1)).forEach(load);   // fetch the next slide's video early
    videosOf(slideAt(i - 1)).forEach(load);
  });
  Deck.on('leave', function (slide) { videosOf(slide).forEach(stop); });
  Deck.on('print', function (on) { if (on) document.querySelectorAll('video').forEach(function (v) { v.pause(); }); });

  // Phones (flow mode): load and play a video only while it is on screen.
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (Deck.isPresent()) return;
        if (en.isIntersecting) play(en.target); else en.target.pause();
      });
    }, { threshold: 0.4 });
    document.querySelectorAll('video[data-src]').forEach(function (v) { io.observe(v); });
  }

  /* ---------- 02: chapter buttons seek inside the video; the active one follows the time ---------- */
  document.querySelectorAll('.chapters[data-video]').forEach(function (group) {
    var v = document.getElementById(group.getAttribute('data-video'));
    var btns = Array.prototype.slice.call(group.querySelectorAll('button[data-t]'));
    var starts = btns.map(function (b) { return parseFloat(b.getAttribute('data-t')); });
    function mark() {
      var t = v.currentTime || 0, k = 0;
      starts.forEach(function (s, n) { if (t >= s - 0.05) k = n; });
      btns.forEach(function (b, n) { b.setAttribute('aria-pressed', n === k ? 'true' : 'false'); });
    }
    btns.forEach(function (b, n) {
      b.addEventListener('click', function () {
        load(v);
        var seek = function () { v.currentTime = starts[n] + 0.01; mark(); if (v.paused) play(v); };
        if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
      });
    });
    v.addEventListener('timeupdate', mark);
    v.addEventListener('seeked', mark);
  });

  /* ---------- 03: zones on the right fill one by one ---------- */
  Deck.on('step', function (slide, k) {
    if (slide.id !== 'slide-03') return;
    var z = slide.querySelector('svg.zones');
    if (z) z.classList.toggle('zones-on', k >= 2);
  });

  /* ---------- 05: CFD and AI pairs, temperature (dot plot 21 to 24 °C) or airspeed (bars from zero) ---------- */
  (function () {
    var table = document.getElementById('t-05');
    if (!table) return;
    var rows = Array.prototype.slice.call(table.querySelectorAll('tbody tr'));
    var W = 310, X0 = 46, X1 = 236, LAB = 250;
    var scales = {
      t: { min: 21, max: 24, ticks: [21, 22, 23, 24], unit: '°C', col: [0, 1] },
      v: { min: 0, max: 0.4, ticks: [0, 0.1, 0.2, 0.3, 0.4], unit: 'm/s', col: [2, 3] }
    };
    function x(sc, val) { return X0 + (X1 - X0) * (val - sc.min) / (sc.max - sc.min); }
    function render(mode, animate) {
      var sc = scales[mode];
      rows.forEach(function (tr) {
        var cells = tr.querySelectorAll('td');
        var cell = tr.querySelector('td.viz');
        var cfdTxt = cells[sc.col[0]].textContent.trim(), aiTxt = cells[sc.col[1]].textContent.trim();
        var warn = !!cells[sc.col[1]].querySelector('[data-warn]');
        var vals = [parseFloat(cfdTxt), parseFloat(aiTxt)];
        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' 50', role: 'img',
          'aria-label': (mode === 't' ? 'Temperature' : 'Airspeed') + ': CFD ' + cfdTxt + ', AI ' + aiTxt });
        ['CFD', 'AI'].forEach(function (name, n) {
          var y = n === 0 ? 14 : 38;
          var cls = n === 0 ? 'vz-cfd' : (warn && mode === 'v' ? 'vz-warn' : 'vz-ai');
          svg.appendChild(svgEl('text', { x: 0, y: y + 6, 'class': 'vz-lab' }, name));
          if (mode === 't') {
            svg.appendChild(svgEl('line', { x1: X0, x2: X1, y1: y, y2: y, 'class': 'vz-axis', 'stroke-dasharray': '2 5' }));
            svg.appendChild(svgEl('circle', { cx: x(sc, vals[n]).toFixed(1), cy: y, r: 8, 'class': cls }));
          } else {
            svg.appendChild(svgEl('rect', { x: X0, y: y - 8, height: 16, rx: 3, width: Math.max(2, x(sc, vals[n]) - X0).toFixed(1), 'class': cls }));
          }
          svg.appendChild(svgEl('text', { x: LAB, y: y + 6, 'class': 'vz-val' }, n === 0 ? cfdTxt : aiTxt));
        });
        cell.textContent = '';
        cell.appendChild(svg);
        if (animate && !reduce.matches && svg.animate) svg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
      });
      var axisCell = table.querySelector('td.viz-axis');
      var ax = svgEl('svg', { viewBox: '0 0 ' + W + ' 30', 'aria-hidden': 'true' });
      ax.appendChild(svgEl('line', { x1: X0, x2: X1, y1: 4, y2: 4, 'class': 'vz-axis' }));
      sc.ticks.forEach(function (t, n) {
        var tx = x(sc, t);
        ax.appendChild(svgEl('line', { x1: tx, x2: tx, y1: 0, y2: 9, 'class': 'vz-axis' }));
        if (mode === 'v' && n % 2 === 1) return; // keep labels apart
        ax.appendChild(svgEl('text', { x: tx, y: 28, 'text-anchor': 'middle', 'class': 'vz-tick' }, String(t)));
      });
      ax.appendChild(svgEl('text', { x: LAB, y: 28, 'class': 'vz-tick' }, sc.unit));
      axisCell.textContent = '';
      axisCell.appendChild(ax);
      table.querySelectorAll('[data-viz]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-viz') === mode ? 'true' : 'false'); });
      table.setAttribute('data-mode', mode);
    }
    table.querySelectorAll('[data-viz]').forEach(function (b) {
      b.addEventListener('click', function () { render(b.getAttribute('data-viz'), true); });
    });
    render('t');
    Deck.on('enter', function (slide) { if (slide.id === 'slide-05' && table.getAttribute('data-mode') !== 't') render('t'); });
    Deck.on('print', function (on) { if (on) render('t'); });
  })();

  /* ---------- 06: 75 squares split into 51, 12 and 12 ---------- */
  (function () {
    var box = document.getElementById('cases-06');
    if (!box) return;
    box.querySelectorAll('.sqs[data-n]').forEach(function (g) {
      var n = +g.getAttribute('data-n');
      for (var i = 0; i < n; i++) { var s = document.createElement('i'); s.className = 'sq'; g.appendChild(s); }
    });
    function set(k) { box.classList.toggle('split', !Deck.isPresent() || k >= 1); }
    Deck.on('step', function (slide, k) { if (slide.id === 'slide-06') set(k); });
    set(0);
  })();

  /* ---------- 08: six riders walk between Simulation A (front) and Simulation B (rear) ---------- */
  (function () {
    var box = document.getElementById('riders-08');
    if (!box) return;
    var riders = box.querySelectorAll('.rider');
    function setSim(sim) {
      riders.forEach(function (r) { r.style.transform = sim === 'b' ? 'translateX(-400px)' : 'translateX(0px)'; });
      box.querySelectorAll('[data-sim]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sim') === sim ? 'true' : 'false'); });
      box.setAttribute('data-sim-now', sim);
    }
    box.querySelectorAll('[data-sim]').forEach(function (b) {
      b.addEventListener('click', function () { setSim(b.getAttribute('data-sim')); });
    });
    Deck.on('step', function (slide, k) { if (slide.id === 'slide-08') setSim(k >= 3 ? 'b' : 'a'); });
    setSim('a');
  })();
})();
