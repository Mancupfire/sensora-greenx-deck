// Browser tests for the deck (development only). Usage:
//   node scripts/test_deck.mjs                 test the local folder (starts its own small web server)
//   node scripts/test_deck.mjs https://…/      test a published copy
// Needs: npm install, and a browser that plays H.264 MP4 (Google Chrome is used when found;
// set CHROME=/path/to/chrome to choose). Screenshots go to screenshots/ (not published).
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'screenshots');
const VIEWPORTS = [[1600, 900], [1366, 768], [1920, 1080], [390, 844]];
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/data.json'), 'utf8'));
const script = fs.readFileSync(path.join(ROOT, 'content/SCRIPT_EN.md'), 'utf8');
const failures = [];
const notes = [];
let checks = 0;
function ok(cond, msg) { checks++; if (!cond) { failures.push(msg); console.log('  FAIL ' + msg); } }
function info(msg) { notes.push(msg); console.log('  INFO ' + msg); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(SHOTS, { recursive: true });

/* ---------- Static server (local mode) ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const f = path.join(ROOT, path.normalize(u === '/' ? '/index.html' : u));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      const size = fs.statSync(f).size, type = TYPES[path.extname(f)] || 'application/octet-stream';
      const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      if (range) {
        const start = range[1] ? +range[1] : 0, end = range[2] ? +range[2] : size - 1;
        res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
        fs.createReadStream(f, { start, end }).on('error', () => res.end()).pipe(res);
      } else {
        res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size });
        fs.createReadStream(f).on('error', () => res.end()).pipe(res);
      }
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

/* ---------- Page helpers ---------- */
function watch(page, origin, label) {
  page.on('console', m => { if (m.type() === 'error') failures.push(`${label}: console error: ${m.text()}`); });
  page.on('pageerror', e => failures.push(`${label}: page error: ${e.message}`));
  page.on('requestfailed', r => {
    const err = r.failure() ? r.failure().errorText : '';
    // Chrome cancels its own media range requests when a video is paused or seeks; that is not a failed file.
    if (/\.mp4(\?|$)/.test(r.url()) && /ERR_ABORTED/.test(err)) return;
    failures.push(`${label}: request failed: ${r.url()} ${err}`);
  });
  page.on('response', r => { if (r.status() >= 400) failures.push(`${label}: HTTP ${r.status()} ${r.url()}`); });
  page.on('request', r => {
    const u = r.url();
    if (/^(data|blob|about):/.test(u)) return;
    if (!u.startsWith(origin)) failures.push(`${label}: request to another domain: ${u}`);
  });
}
// Wait until the notes files have finished loading, so leaving the page does not cancel them.
async function notesLoaded(page) {
  await page.waitForFunction(() => ['content/SCRIPT_EN.md', 'content/data.json'].every(f => performance.getEntriesByName(new URL(f, location.href).href).some(e => e.responseEnd > 0)), null, { timeout: 20000 }).catch(() => {});
}
async function settle(page) {
  await page.waitForTimeout(250);
  await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
  await page.waitForTimeout(1400); // CSS transitions with delays
}

// Layout check inside the page: everything inside its slide, no clipped text, no overlapping text.
function layoutProbe(slideId) {
  const slide = document.getElementById(slideId);
  const S = slide.getBoundingClientRect();
  const tol = 1.5, problems = [];
  function hidden(el) {
    for (let e = el; e && e !== slide.parentNode; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return true;
    }
    return false;
  }
  function name(el) { return el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') + ' "' + (el.textContent || '').trim().slice(0, 40) + '"'; }
  // 1. Boxes inside the slide
  slide.querySelectorAll('*').forEach(el => {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') return;
    if (el.closest('.sr-only') || hidden(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    if (r.left < S.left - tol || r.top < S.top - tol || r.right > S.right + tol || r.bottom > S.bottom + tol) problems.push('outside the slide: ' + name(el));
  });
  // 2. Text nodes: inside their clipping box and not on top of each other
  const rects = [];
  const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest('.sr-only, title, style, script') || hidden(el)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    let clip = el; while (clip && clip !== slide && getComputedStyle(clip).overflow === 'visible') clip = clip.parentElement;
    const C = (clip || slide).getBoundingClientRect();
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      if (r.left < C.left - tol || r.right > C.right + tol || r.top < C.top - tol || r.bottom > C.bottom + tol) problems.push('text cut off: ' + name(el));
      rects.push({ r, el, n });
    }
  }
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    if (a.n === b.n) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 2 && h > Math.min(a.r.height, b.r.height) * 0.3) problems.push('text overlaps: ' + name(a.el) + ' / ' + name(b.el));
  }
  return [...new Set(problems)].slice(0, 12);
}

/* ---------- Tests ---------- */
async function desktop(browser, base, w, h) {
  const label = `${w}x${h}`;
  console.log(`\n== ${label}`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  watch(page, new URL(base).origin, label);
  const url = base + 'index.html';
  await page.goto(url + '#slide-01');
  await page.waitForFunction(() => window.Deck && Deck.index === 0);
  await notesLoaded(page);
  const ids = await page.evaluate(() => Deck.slides.map(s => s.id));
  const steps = await page.evaluate(() => Deck.slides.map((s, i) => Deck.stepsOf(i)));
  const MAIN = await page.evaluate(() => Deck.MAIN);
  ok(ids.length === 14 && MAIN === 9, `${label}: 14 slides with 9 main ones (found ${ids.length}, ${MAIN})`);
  ok(steps.every(s => s <= 4), `${label}: 4 reveals or fewer per slide`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `${label}: no scrollbars in present mode`);

  // QR code to the live web demo: on the cover (48 px from the top and right edges) and large on the demo slide 07
  const qr07 = await page.evaluate(() => {
    const a = document.querySelector('#slide-07 a.demo-qr'), img = a && a.querySelector('img');
    const b = document.querySelector('#slide-07 a.demo-link');
    return { href: a && a.getAttribute('href'), target: a && a.target, img: img && img.getAttribute('src'), w: img && +img.getAttribute('width'),
      cssW: img && parseFloat(getComputedStyle(img).width), btn: b && b.textContent.trim(), bhref: b && b.getAttribute('href') };
  });
  ok(qr07.href === 'https://mancupfire.github.io/sensora-bus-digital-twin/#overview' && qr07.target === '_blank' && qr07.img === 'assets/img/qr-web-demo.svg', `${label}: slide 07 has the same QR code and link as the cover`);
  ok(qr07.cssW >= 230 && qr07.cssW <= 250, `${label}: slide 07 QR code is about 240 px (got ${qr07.cssW})`);
  ok(qr07.btn === 'Open the live demo' && qr07.bhref === qr07.href, `${label}: slide 07 button "Open the live demo" opens the demo`);
  const qr = await page.evaluate(() => {
    const links = [...document.querySelectorAll('.slide a.cover-qr')];
    const a = links[0], s = document.getElementById('slide-01');
    const q = a.getBoundingClientRect(), S = s.getBoundingClientRect(), k = S.width / 1600;
    let moved = false;
    a.addEventListener('click', e => e.preventDefault(), { once: true });
    const before = Deck.index; a.click(); moved = Deck.index !== before;
    return { n: links.length, inSlide: a.closest('.slide').id, href: a.getAttribute('href'), target: a.target, rel: a.rel, aria: a.getAttribute('aria-label'),
      img: a.querySelector('img').getAttribute('src'), caption: a.textContent.trim(),
      top: Math.round((q.top - S.top) / k), right: Math.round((S.right - q.right) / k), moved };
  });
  ok(qr.n === 1 && qr.inSlide === 'slide-01', `${label}: cover QR box only on slide 01`);
  ok(qr.href === 'https://mancupfire.github.io/sensora-bus-digital-twin/#overview' && qr.target === '_blank' && /noopener/.test(qr.rel) && !!qr.aria, `${label}: QR link, new tab, noopener, aria-label`);
  ok(qr.img === 'assets/img/qr-web-demo.svg' && qr.caption === 'Scan to open the live web demo', `${label}: QR image and caption`);
  ok(qr.top === 48 && qr.right === 48, `${label}: QR box 48 px from top and right (got ${qr.top}, ${qr.right})`);
  ok(!qr.moved, `${label}: clicking the QR code does not change slide`);

  // Deep links: a fresh load of each #slide-NN opens that slide in its first state
  for (let i = 0; i < ids.length; i++) {
    await page.goto('about:blank');
    await page.goto(url + '#' + ids[i]);
    await page.waitForFunction(() => window.Deck && Deck.index >= 0);
    await notesLoaded(page);
    const st = await page.evaluate(() => ({ i: Deck.index, k: Deck.step, cur: document.querySelector('.slide.is-current').id, counter: document.getElementById('counter').textContent }));
    ok(st.i === i && st.k === 0 && st.cur === ids[i], `${label}: deep link #${ids[i]} opens it (got ${st.cur}, step ${st.k})`);
    const want = i < MAIN ? `${String(i + 1).padStart(2, '0')} / 09` : `Backup ${i - MAIN + 1} / 5`;
    ok(st.counter === want, `${label}: counter on ${ids[i]} reads "${want}" (got "${st.counter}")`);
  }

  // Full run forwards with the right arrow, then backwards with the left arrow
  await page.goto('about:blank'); await page.goto(url + '#slide-01');
  await page.waitForFunction(() => window.Deck && Deck.index === 0);
  await notesLoaded(page);
  const expectFwd = steps.slice(0, MAIN).reduce((a, b) => a + b, 0) + MAIN - 1;
  let seq = [];
  for (let n = 0; n < expectFwd; n++) { await page.keyboard.press('ArrowRight'); seq.push(await page.evaluate(() => [Deck.index, Deck.step])); }
  const end = seq[seq.length - 1];
  ok(end[0] === MAIN - 1 && end[1] === steps[MAIN - 1], `${label}: → from 01 reaches the last step of 09 in ${expectFwd} presses (got ${end})`);
  let monotonic = seq.every((s, n) => n === 0 || s[0] > seq[n - 1][0] || (s[0] === seq[n - 1][0] && s[1] === seq[n - 1][1] + 1));
  ok(monotonic, `${label}: each → plays one reveal or moves one slide`);
  await page.keyboard.press('ArrowRight');
  const stop = await page.evaluate(() => ({ i: Deck.index, cta: !document.getElementById('backup-cta').hidden }));
  ok(stop.i === MAIN - 1 && stop.cta, `${label}: → at the end of 09 stops and shows the Backup slides button`);
  await page.keyboard.press('PageUp');
  seq = [];
  for (let n = 0; n < expectFwd + 2; n++) { await page.keyboard.press('ArrowLeft'); seq.push(await page.evaluate(() => [Deck.index, Deck.step])); }
  ok(seq[seq.length - 1][0] === 0 && seq[seq.length - 1][1] === 0, `${label}: ← runs back to slide 01`);
  // Clicker keys and browser history
  await page.keyboard.press('PageDown');
  ok(await page.evaluate(() => Deck.index === 1), `${label}: PageDown (clicker) moves forward`);
  await page.keyboard.press('PageDown'); await page.keyboard.press('PageUp');
  ok(await page.evaluate(() => Deck.index === 1 && Deck.step === 0), `${label}: PageUp (clicker) goes back one reveal`);
  await page.evaluate(() => Deck.go(4, 0)); await page.evaluate(() => Deck.go(6, 0));
  await page.goBack(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => location.hash === '#slide-05' && Deck.index === 4), `${label}: browser back returns to the previous slide`);
  await page.goForward(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => Deck.index === 6), `${label}: browser forward works`);
  await page.keyboard.press('End');
  ok(await page.evaluate(() => Deck.index === 8), `${label}: End jumps to slide 09`);
  await page.keyboard.press('Home');
  ok(await page.evaluate(() => Deck.index === 0), `${label}: Home jumps to slide 01`);

  // Layout: first and last state of every slide
  for (let i = 0; i < ids.length; i++) {
    for (const k of [...new Set([0, steps[i]])]) {
      await page.evaluate(([i, k]) => Deck.go(i, k), [i, k]);
      await settle(page);
      const probs = await page.evaluate(layoutProbe, ids[i]);
      ok(probs.length === 0, `${label}: ${ids[i]} step ${k} layout: ${probs.join('; ')}`);
      await page.screenshot({ path: path.join(SHOTS, `${label}-${ids[i]}-step${k}.png`) });
    }
  }
  // Slide 08 riders: front at the start, step 2 moves them to the rear (simulation B)
  await page.evaluate(() => Deck.go(7, 1)); await settle(page);
  ok(await page.evaluate(() => document.getElementById('riders-08').getAttribute('data-sim-now') === 'a'), `${label}: slide 08 step 1 shows simulation A`);
  await page.evaluate(() => Deck.go(7, 2)); await settle(page);
  ok(await page.evaluate(() => document.getElementById('riders-08').getAttribute('data-sim-now') === 'b'), `${label}: slide 08 step 2 shows simulation B`);
  // Limits are never hidden behind a step
  const hiddenLimits = await page.evaluate(() => [...document.querySelectorAll('.slide .limit')].filter(l => l.closest('[data-step]')).map(l => l.closest('.slide').id));
  ok(hiddenLimits.length === 0, `${label}: every Limit line is visible from the first state (${hiddenLimits.join(', ')})`);
  // Slide 04 maps share one size so steps 1 and 3 can be compared
  const mapSizes = await page.evaluate(() => [...document.querySelectorAll('#slide-04 figure.dark img')].slice(0, 3).map(im => Math.round(im.getBoundingClientRect().width) + 'x' + Math.round(im.getBoundingClientRect().height)));
  ok(new Set(mapSizes).size === 1, `${label}: slide 04 maps 1 to 3 have the same size (${mapSizes.join(', ')})`);
  // Text never smaller than 18 px on the 1600 x 900 stage (chart pictures excluded)
  const small = await page.evaluate(() => [...document.querySelectorAll('.slide *')].filter(el => {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) return false;
    if (el.closest('.sr-only, title')) return false;
    return parseFloat(getComputedStyle(el).fontSize) < 18;
  }).map(el => el.closest('.slide').id + ' ' + el.tagName + ' "' + el.textContent.trim().slice(0, 30) + '"'));
  ok(small.length === 0, `${label}: no slide text below 18 px: ${small.slice(0, 6).join('; ')}`);

  // Images all loaded
  const badImg = await page.evaluate(() => [...document.images].filter(im => !im.complete || im.naturalWidth === 0).map(im => im.getAttribute('src')));
  ok(badImg.length === 0, `${label}: all images load (${badImg.join(', ')})`);

  if (w === 1600) await keyboardAndPanels(ctx, page, label, ids, steps);
  if (w === 1600) await videos(page, label);
  await ctx.close();
}

async function keyboardAndPanels(ctx, page, label) {
  // Notes
  await page.evaluate(() => Deck.go(2, 0));
  await page.keyboard.press('n'); await page.waitForTimeout(600);
  const n = await page.evaluate(() => ({ open: !document.getElementById('notes').hidden, text: document.getElementById('notes-body').textContent, meta: document.getElementById('notes-meta').textContent }));
  ok(n.open && n.text.includes('So we use a virtual sensor.'), `${label}: N opens notes with the script of slide 03`);
  ok(/Target 00:50/.test(n.meta) && /02:15 of 08:25/.test(n.meta), `${label}: notes show target time and running total (got "${n.meta}")`);
  ok((await page.evaluate(layoutProbe, 'slide-03')).length === 0, `${label}: slide 03 still fits with notes open`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-notes.png`) });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.getElementById('notes').hidden), `${label}: Esc closes notes`);
  // Contents
  await page.keyboard.press('t'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !document.getElementById('contents').hidden && document.querySelectorAll('#toc button').length === 14), `${label}: T opens contents with 14 entries`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-contents.png`) });
  await page.evaluate(() => { const b = [...document.querySelectorAll('#toc button')][10]; b.click(); });
  ok(await page.evaluate(() => Deck.index === 10 && document.getElementById('contents').hidden), `${label}: contents entry opens backup slide 2 and closes`);
  ok(await page.evaluate(() => [...document.querySelectorAll('#toc button')].map(b => b.textContent).join('|').includes('Demo: the bus cabin')), `${label}: contents shows the slide 07 title`);
  // Timer: starts on slide 02, pause, reset, amber at 10:00, red at 11:00
  await page.evaluate(() => { Deck.timer.reset(); Deck.go(0, 0); });
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1300);
  const t1 = await page.evaluate(() => ({ run: Deck.timer.state().running, sec: Deck.timer.elapsed() }));
  ok(t1.run && t1.sec > 0.5, `${label}: timer starts when slide 02 opens`);
  await page.click('#timer-toggle'); const a = await page.evaluate(() => Deck.timer.elapsed()); await page.waitForTimeout(700);
  ok(await page.evaluate(x => !Deck.timer.state().running && Deck.timer.elapsed() === x, a), `${label}: timer pauses`);
  await page.evaluate(() => Deck.timer.setElapsed(10 * 60 - 2)); await page.waitForTimeout(100);
  ok(await page.evaluate(() => !document.getElementById('timer').classList.contains('is-warn')), `${label}: timer still normal just before 10:00`);
  await page.evaluate(() => Deck.timer.setElapsed(10 * 60)); await page.waitForTimeout(100);
  ok(await page.evaluate(() => document.getElementById('timer').classList.contains('is-warn') && /10 min/.test(document.getElementById('timer-flag').textContent)), `${label}: timer turns amber with a word at 10:00`);
  await page.evaluate(() => Deck.timer.setElapsed(11 * 60)); await page.waitForTimeout(100);
  ok(await page.evaluate(() => document.getElementById('timer').classList.contains('is-over')), `${label}: timer turns red at 11:00`);
  await page.click('#timer-reset');
  ok(await page.evaluate(() => Deck.timer.elapsed() === 0 && document.getElementById('timer-time').textContent === '00:00'), `${label}: timer resets`);
  // Presenter window in sync through BroadcastChannel
  await page.evaluate(() => Deck.go(5, 0));
  const [pw] = await Promise.all([ctx.waitForEvent('page'), page.keyboard.press('s')]);
  await pw.waitForLoadState('load'); await pw.waitForTimeout(1200);
  ok(/^06 · Framework to apply/.test(await pw.textContent('#p-title')), `${label}: S opens the presenter window on the current slide`);
  ok(/These steps are not only for this bus/.test(await pw.textContent('#p-notes')), `${label}: presenter window shows the notes`);
  await page.keyboard.press('ArrowRight'); await pw.waitForTimeout(400);
  ok(/Step 1 of 3/.test(await pw.textContent('#p-meta')), `${label}: presenter follows the main window`);
  await pw.keyboard.press('ArrowRight'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => Deck.index === 5 && Deck.step === 2), `${label}: keys in the presenter window drive the main window`);
  ok(/Demo: the bus cabin/.test(await pw.textContent('#p-next')), `${label}: presenter shows the next slide title`);
  await pw.screenshot({ path: path.join(SHOTS, `${label}-presenter.png`) });
  await pw.close();
  // Full screen
  await page.keyboard.press('f'); await page.waitForTimeout(500);
  const fs1 = await page.evaluate(() => !!document.fullscreenElement);
  if (fs1) { ok(true, ''); await page.keyboard.press('f'); await page.waitForTimeout(400); ok(await page.evaluate(() => !document.fullscreenElement), `${label}: F leaves full screen`); }
  else info(`${label}: full screen request was not granted in this browser mode (the key handler ran; check by hand)`);
  // Print: P shows every reveal, then the page returns to where it was
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; Deck.go(2, 0); });
  await page.keyboard.press('p'); await page.waitForTimeout(300);
  const pr = await page.evaluate(() => ({ called: window.__printed, all: [...document.querySelectorAll('.slide [data-step]')].every(e => e.classList.contains('on') || e.hasAttribute('data-until')) }));
  ok(pr.called === 1 && pr.all, `${label}: P prints with all reveals shown`);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  ok(await page.evaluate(() => Deck.index === 2 && document.querySelector('#slide-03 .closing').classList.contains('on') === false), `${label}: after printing the slide returns to its state`);
}

async function videos(page, label) {
  for (const [i, id] of [[6, 'video-cabin'], [7, 'video-heat']]) {
    await page.evaluate(i => Deck.go(i, 0), i);
    const ready = await page.waitForFunction(id => document.getElementById(id).readyState >= 3, id, { timeout: 20000 }).then(() => true, () => false);
    const t0 = await page.evaluate(id => document.getElementById(id).currentTime, id);
    await page.waitForTimeout(1500);
    const v = await page.evaluate(id => { const v = document.getElementById(id); const r = v.getBoundingClientRect(); return { t: v.currentTime, rs: v.readyState, w: v.videoWidth, h: v.videoHeight, bw: r.width, bh: r.height, paused: v.paused, fit: getComputedStyle(v).objectFit, filter: getComputedStyle(v).filter }; }, id);
    ok(ready && v.rs >= 3, `${label}: ${id} reaches readyState 3 or more (got ${v.rs})`);
    ok(v.t > t0, `${label}: ${id} plays (currentTime ${t0.toFixed(2)} → ${v.t.toFixed(2)})`);
    ok(Math.abs(v.w / v.h - 16 / 9) < 0.01 && Math.abs(v.bw / v.bh - 16 / 9) < 0.02 && v.fit === 'contain' && v.filter === 'none', `${label}: ${id} shown at 16:9, uncropped, no filter (${v.w}x${v.h}, box ${v.bw.toFixed(0)}x${v.bh.toFixed(0)})`);
  }
  // Leaving a slide pauses and rewinds its video; the next slide's video is fetched early
  const deckUrl = page.url().replace(/#.*$/, '');
  await page.goto('about:blank'); await page.goto(deckUrl + '#slide-06');
  await page.waitForFunction(() => window.Deck && Deck.index === 5); await page.waitForTimeout(600);
  ok(await page.evaluate(() => !!document.getElementById('video-cabin').getAttribute('src')), `${label}: on slide 06 the slide-07 video is fetched early`);
  await page.evaluate(() => Deck.go(6, 0)); await page.waitForTimeout(1500);
  await page.evaluate(() => Deck.go(5, 0)); await page.waitForTimeout(400);
  const left = await page.evaluate(() => { const v = document.getElementById('video-cabin'); return { paused: v.paused, t: v.currentTime }; });
  ok(left.paused && left.t === 0, `${label}: leaving slide 07 pauses and rewinds its video`);
  // Chapter buttons
  await page.evaluate(() => Deck.go(6, 0)); await page.waitForTimeout(800);
  await page.click('#slide-07 .chapters button:nth-child(3)'); await page.waitForTimeout(600);
  const ch = await page.evaluate(() => ({ t: document.getElementById('video-cabin').currentTime, on: [...document.querySelectorAll('#slide-07 .chapters button')].map(b => b.getAttribute('aria-pressed')).join() }));
  ok(ch.t >= 11.0 && ch.t < 13 && ch.on === 'false,false,true,false', `${label}: chapter 3 seeks to 11.0 s and becomes active (t=${ch.t.toFixed(2)}, ${ch.on})`);
  // Playback quality over 10 seconds
  await page.evaluate(() => { const v = document.getElementById('video-cabin'); v.currentTime = 0; });
  await page.waitForTimeout(400);
  const q0 = await page.evaluate(() => { const q = document.getElementById('video-cabin').getVideoPlaybackQuality(); return [q.totalVideoFrames, q.droppedVideoFrames]; });
  await page.waitForTimeout(10000);
  const q1 = await page.evaluate(() => { const q = document.getElementById('video-cabin').getVideoPlaybackQuality(); return [q.totalVideoFrames, q.droppedVideoFrames]; });
  info(`${label}: cabin video, 10 s of playback: ${q1[0] - q0[0]} frames shown, ${q1[1] - q0[1]} dropped (browser mode: ${process.env.HEADED ? 'headed window' : 'headless'})`);
}

async function phone(browser, base) {
  const label = '390x844';
  console.log(`\n== ${label}`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  watch(page, new URL(base).origin, label);
  await page.goto(base + 'index.html#slide-05');
  await page.waitForFunction(() => window.Deck);
  await page.waitForTimeout(800);
  const st = await page.evaluate(() => ({ present: document.documentElement.classList.contains('present'), sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight }));
  ok(!st.present && st.sw <= st.iw && st.sh > 5000, `${label}: slides stacked as a scrolling page, no sideways scroll (width ${st.sw}, height ${st.sh})`);
  ok(await page.evaluate(() => [...document.querySelectorAll('.slide [data-step]')].every(e => e.classList.contains('on') || e.hasAttribute('data-until'))), `${label}: every reveal is shown on the phone`);
  const ids = await page.evaluate(() => Deck.slides.map(s => s.id));
  for (const id of ids) {
    const probs = await page.evaluate(id => {
      const s = document.getElementById(id), S = s.getBoundingClientRect();
      const out = [];
      s.querySelectorAll('*').forEach(el => {
        if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') return;
        const cs = getComputedStyle(el); if (cs.display === 'none') return;
        if (el.closest('table')) return; // tables scroll sideways inside their own box
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > S.right + 1.5 || r.left < S.left - 1.5)) out.push(el.tagName + '.' + el.className);
      });
      return [...new Set(out)].slice(0, 5);
    }, id);
    ok(probs.length === 0, `${label}: ${id} fits the phone width: ${probs.join(', ')}`);
    await page.evaluate(id => document.getElementById(id).scrollIntoView(), id);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOTS, `${label}-${id}.png`) });
  }
  await ctx.close();
}

async function content(browser, base) {
  console.log('\n== content');
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto(base + 'index.html');
  const text = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.slide')].map(s => [s.id.slice(-2), s.textContent.replace(/\s+/g, ' ')])));
  const norm = s => String(s).replace(/\s+/g, ' ');
  const need = (slide, vals, what) => vals.forEach(v => ok(text[slide].includes(norm(v)), `slide ${slide}: "${v}" (${what}) appears exactly as written`));
  for (const c of data.cabinPoints) if (c.show) { need('02', [c.name, ...c.slide02], c.name); need('12', [c.name, ...c.slide12], c.name); }
  for (const c of data.checks) need(c.slide, c.text, 'data.json checks');
  // Slide 02: four cards in bus order, front to rear; cards 1 and 3 are highlighted at the end
  await page.evaluate(() => Deck.go(1, Deck.stepsOf(1)));
  const cards = await page.evaluate(() => [...document.querySelectorAll('#slide-02 .cards4 .pt')].map(li => [li.querySelector('b').textContent, li.classList.contains('hl')]));
  ok(cards.map(c => c[0]).join('|') === data.cabinPoints.map(c => c.name).join('|'), `slide 02: cards in bus order (${cards.map(c => c[0]).join(', ')})`);
  ok(cards.map(c => c[1]).join() === 'true,false,true,false', 'slide 02: first and third cards highlighted');
  // Slide 05 bars: drawn from zero, lengths follow data.json, labels match data.json
  const bars = await page.evaluate(() => [...document.querySelectorAll('#bars-05 li')].map(li => {
    const t = li.querySelector('.bt').getBoundingClientRect(), b = li.querySelector('.bt i').getBoundingClientRect();
    return { label: li.querySelector('.bl').textContent.trim(), value: li.querySelector('b').textContent.trim(), left: li.querySelector('.bt i').offsetLeft, w: li.querySelector('.bt i').offsetWidth, track: li.querySelector('.bt').clientWidth };
  }));
  const H = data.hiddenBlockTest.temperatureMAE_C, max = Math.max(...H.map(h => h[1]));
  ok(bars.length === H.length && H.every(([lab, v], k) => bars[k].label === lab && bars[k].value === v.toFixed(2) + ' °C'), 'slide 05: bar labels and values come from data.json');
  ok(bars.every((b, k) => Math.abs(b.left) < 0.5 && Math.abs(b.w / b.track - H[k][1] / max) < 0.01), `slide 05: bars start at zero and their lengths follow data.json (${bars.map(b => (b.w / b.track).toFixed(3)).join(', ')})`);
  ok(text['05'].includes(data.hiddenBlockTest.points.toLocaleString('en-US')), 'slide 05: number of test points from data.json');
  // Slide 07 chapters
  const chapters = await page.evaluate(() => [...document.querySelectorAll('#slide-07 .chapters button')].map(b => [b.textContent.replace(/^\d/, '').trim(), parseFloat(b.getAttribute('data-t'))]));
  ok(data.videoChapters.slide === '07', 'data.json: video chapters belong to slide 07');
  data.videoChapters.chapters.forEach((c, n) => ok(chapters[n] && chapters[n][0] === c.label && chapters[n][1] === c.start, `slide 07: chapter "${c.label}" starts at ${c.start} s`));
  // Story tracker on 02 to 09, Method 1/2 and 2/2
  const tracks = await page.evaluate(() => [...document.querySelectorAll('.slide')].map(s => { const t = s.querySelector('.tracker'); return t ? [s.id.slice(-2), [...t.children].map(li => li.textContent).join('>'), (t.querySelector('[aria-current]') || {}).textContent] : null; }).filter(Boolean));
  ok(tracks.map(t => t[0]).join() === '02,03,04,05,06,07,08,09', `tracker on slides 02 to 09 only (${tracks.map(t => t[0]).join()})`);
  const wantCur = { '02': 'Problem', '03': 'Problem', '04': 'Method 1/2', '05': 'Method 2/2', '06': 'Framework', '07': 'Demo', '08': 'Next', '09': 'Next' };
  ok(tracks.every(t => t[1].replace(/ [12]\/2/, '') === 'Problem>Method>Framework>Demo>Next' && t[2] === wantCur[t[0]]), 'tracker reads Problem → Method → Framework → Demo → Next, current step right on each slide');
  // Notes: every main slide has a script section with a target that matches data.json
  for (let i = 1; i <= 9; i++) {
    const k = String(i).padStart(2, '0'), m = new RegExp('^## ' + k + ' .*\\nTarget: (\\d+) seconds', 'm').exec(script);
    ok(m && +m[1] === data.targetSeconds[k], `script has a section for slide ${k} with the target from data.json`);
  }
  ok(!/^## 1\d /m.test(script), 'script has no sections past slide 09');
  // Page title
  ok(await page.title() === 'Sensora Bus: virtual sensing for bus cabins', 'page title');
  // Words that must not appear: on the slides, in the notes, in the titles and alt texts
  const all = Object.values(text).join(' ');
  const attrs = await page.evaluate(() => [...document.querySelectorAll('[alt],[aria-label],[title],[data-title]')].map(e => [e.getAttribute('alt'), e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('data-title')].join(' ')).join(' ') + ' ' + document.title + ' ' + document.querySelector('meta[name=description]').content);
  // Old wording from earlier versions is checked by private/check_site.py (run at the end), so it is not repeated here.
  const banned = [/AI prediction/i, /CFD simulation/i, /MLP|XGBoost|LightGBM/, /novel/i, /patent/i, /comfort(?!able)/i, /energy sav/i, /validated on a real bus/i];
  for (const w of banned) {
    ok(!w.test(all.replace(/any energy or comfort claim/, '')), `slides do not contain ${w}`);
    ok(!w.test(script), `notes do not contain ${w}`);
    ok(!w.test(attrs), `titles and alt texts do not contain ${w}`);
  }
  await page.close();
}

/* ---------- Main ---------- */
const arg = process.argv[2];
let srv = null, base;
if (arg) base = arg.endsWith('/') ? arg : arg + '/';
else { srv = await serve(); base = `http://127.0.0.1:${srv.address().port}/`; }
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: chrome, headless: !process.env.HEADED, args: ['--autoplay-policy=no-user-gesture-required'] });
console.log(`Testing ${base} with ${chrome || 'Playwright Chromium'} (${process.env.HEADED ? 'headed' : 'headless'})`);
try {
  await content(browser, base);
  for (const [w, h] of VIEWPORTS) { if (w < 760) await phone(browser, base); else await desktop(browser, base, w, h); }
} finally {
  await browser.close();
  if (srv) srv.close();
}
if (!arg && fs.existsSync(path.join(ROOT, 'private/check_site.py'))) {
  console.log('\n== check_site.py');
  try { console.log(execFileSync('python3', ['private/check_site.py', '.'], { cwd: ROOT, encoding: 'utf8' }).trim()); ok(true, ''); }
  catch (e) { console.log((e.stdout || '') + (e.stderr || '')); ok(false, 'check_site.py reported problems'); }
}
console.log(`\n${checks} checks, ${failures.length} failed.`);
notes.forEach(n => console.log('INFO ' + n));
if (failures.length) { console.log('\nFailures:\n' + [...new Set(failures)].map(f => ' - ' + f).join('\n')); process.exit(1); }
