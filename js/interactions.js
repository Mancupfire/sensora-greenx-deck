/* Interactive parts of the slides: videos (07, 08), chapter buttons that seek inside
   the cabin video (07), and the six riders that move from front to rear (08). */
(function () {
  'use strict';
  var Deck = window.Deck;
  if (!Deck) return;
  var html = document.documentElement;

  function slideAt(i) { return Deck.slides[i]; }

  /* ---------- Videos: load the current and the next slide's video, play on enter, rewind on leave. ---------- */
  function videosOf(slide) { return slide ? Array.prototype.slice.call(slide.querySelectorAll('video[data-src]')) : []; }
  function load(v) {
    if (!v.getAttribute('src')) { v.setAttribute('src', v.getAttribute('data-src')); v.load(); }
  }
  function playBtn(v) { return v.parentNode.querySelector('.play-btn'); }
  function play(v) {
    load(v);
    if (v.ended) { try { v.currentTime = 0; } catch (e) { /* not loaded yet */ } }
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
        if (en.isIntersecting) { if (!en.target.ended) play(en.target); } else en.target.pause();
      });
    }, { threshold: 0.4 });
    document.querySelectorAll('video[data-src]').forEach(function (v) { io.observe(v); });
  }

  /* ---------- Chapter buttons seek inside the video; the active one follows the time ---------- */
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
        var seek = function () { v.currentTime = starts[n] + 0.01; mark(); if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } };
        if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
      });
    });
    v.addEventListener('timeupdate', mark);
    v.addEventListener('seeked', mark);
  });

  /* ---------- 08: six riders move between simulation A (front) and B (rear). Illustration only. ---------- */
  (function () {
    var box = document.getElementById('riders-08');
    if (!box) return;
    var riders = box.querySelectorAll('.rider');
    function setSim(sim) {
      riders.forEach(function (r) { r.style.transform = sim === 'b' ? 'translateX(400px)' : 'translateX(0px)'; });
      box.querySelectorAll('[data-sim]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sim') === sim ? 'true' : 'false'); });
      box.setAttribute('data-sim-now', sim);
    }
    box.querySelectorAll('[data-sim]').forEach(function (b) {
      b.addEventListener('click', function () { setSim(b.getAttribute('data-sim')); });
    });
    Deck.on('step', function (slide, k) { if (slide.id === 'slide-08') setSim(k >= 2 ? 'b' : 'a'); });
    setSim('a');
  })();
})();
