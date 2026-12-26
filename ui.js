// =====================================================================
//  LEAD TO GOLD — ui.js   (DOM, input, sound, save/load)
// =====================================================================
(function () {
  'use strict';
  var B = window.BALANCE, G = window.Game;
  var SAVE_KEY = 'leadToGold.save.v2';   // v2: metal amounts x10
  var $ = function (id) { return document.getElementById(id); };
  var s;                       // game state
  var tab = 'tool';
  var seen = { tool: {}, appr: {}, book: {}, res: {} };   // for "new" highlights (not saved)
  var MATERIALS = ['herbs', 'minerals', 'salts'];
  var GLYPH = { lead: '\u2644', tin: '\u2643', iron: '\u2642' };

  // ---------------------------------------------------------- utils
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function fmt(n) {
    if (n === undefined || n === null || isNaN(n)) return '0';
    var a = Math.abs(n);
    if (a < 1000) return String(Math.floor(n + 1e-9));
    if (s && s.settings.notation === 'sci') return n.toExponential(2).replace('e+', 'e');
    var u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'], i = 0;
    while (a >= 1000 && i < u.length - 1) { a /= 1000; n /= 1000; i++; }
    return (a < 10 ? n.toFixed(2) : a < 100 ? n.toFixed(1) : Math.floor(n)) + u[i];
  }
  function fmtRate(n) { return n >= 10 ? fmt(n) : n.toFixed(1); }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
    if (h) return h + (L10N.lang() === 'zh' ? ' 小时 ' + m + ' 分' : 'h ' + m + 'm');
    return m + ':' + (x < 10 ? '0' : '') + x;
  }
  function icon(r, big) { return '<span class="icon ' + r + (big ? ' big' : '') + '">' + (GLYPH[r] || '') + '</span>'; }
  function costHTML(cost, mult) {
    mult = mult || 1;
    return Object.keys(cost).map(function (r) {
      var need = cost[r] * mult, short = s.res[r] < need;
      return '<span class="chip' + (short ? ' short' : '') + '">' + icon(r) + fmt(need) + '</span>';
    }).join(' ');
  }
  function resName(r) { return B.resources[r].name; }

  // ---------------------------------------------------------- sound (tiny synth)
  var actx = null;
  // Browsers only allow audio after a click or key press: create/resume the context then.
  function unlockAudio() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (e) { /* no audio */ }
  }
  document.addEventListener('pointerdown', unlockAudio, true);
  document.addEventListener('keydown', unlockAudio, true);
  function tone(freq, dur, type, vol, slide) {
    if (!s || !s.settings.sound || !actx || actx.state !== 'running') return;
    try {
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* audio not available */ }
  }
  // Ambient furnace: soft filtered noise that grows with the number of lit vessels, plus crackles.
  var amb = null;
  function ambience() {
    if (!actx || !s || actx.state !== 'running') return;
    if (!amb) {
      try {
        var len = actx.sampleRate * 2, buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0), last = 0;
        for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        var src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
        var lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
        var g = actx.createGain(); g.gain.value = 0;
        src.connect(lp); lp.connect(g); g.connect(actx.destination); src.start();
        amb = { gain: g };
      } catch (e) { amb = { gain: null }; return; }
    }
    if (!amb.gain) return;
    s.vessels.forEach(function (v) { if (v.push && v.heat >= 0.7 && Math.random() < 0.15 + v.heat * 0.2) tone(2400 + Math.random() * 900, 0.04, 'square', 0.012); });
    var lit = s.vessels.filter(function (v) { return v.running; }).length;
    var target = s.settings.sound && !document.hidden ? Math.min(0.12, lit * 0.03) : 0;
    amb.gain.gain.setTargetAtTime(target, actx.currentTime, 0.4);
    if (target > 0 && Math.random() < 0.04 * lit) tone(1800 + Math.random() * 2400, 0.03, 'square', 0.006 + Math.random() * 0.006);
  }
  var sfx = {
    gather: function () { tone(500 + Math.random() * 160, 0.06, 'triangle', 0.035); },
    fire:   function () { whoosh(0.45, 0.25); tone(110, 0.35, 'sine', 0.04, 60); },
    done:   function () { tone(880, 0.6, 'triangle', 0.04); tone(1320, 0.5, 'sine', 0.025); tone(2217, 0.25, 'sine', 0.012); },
    buy:    function () { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, 0.22, 'triangle', 0.045); }, i * 45); }); whoosh(0.15, 0.08); },
    goal:   function () { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, 0.35, 'sine', 0.05); }, i * 90); }); },
    no:     function () { tone(180, 0.12, 'square', 0.02); },
  };

  // ---------------------------------------------------------- music (files in music/, see B.music)
  // Plays one loop a few times, fades it out, leaves a pause, then plays the next. Missing files = silence.
  var MUSIC_LEVELS = { off: 0, soft: 0.22, loud: 0.5 }, MUSIC_NAMES = { off: L10N.t('Off'), soft: L10N.t('Soft'), loud: L10N.t('Loud') };
  var mus = { el: null, i: -1, state: 'idle', next: 0, fails: 0 };
  function musicLevel() { return MUSIC_LEVELS[s && s.settings.music] === undefined ? MUSIC_LEVELS.soft : MUSIC_LEVELS[s.settings.music]; }
  function musicStart() {
    var list = B.music.tracks;
    mus.i = (mus.i + 1) % list.length;
    var a = new Audio(), ext = a.canPlayType('audio/ogg; codecs="vorbis"') ? '.ogg' : '.mp3';
    a.src = 'music/' + list[mus.i].file + ext; a.volume = 0;
    a.onended = musicRest;
    a.onerror = function () { if (++mus.fails >= list.length) mus.state = 'none'; else musicRest(); };
    a.onplaying = function () { mus.fails = 0; };
    a.loop = B.music.repeats > 1;   // gapless repeats; the last one is ended by the fade in musicTick
    mus.el = a; mus.state = 'play'; mus.loops = 0; mus.last = 0;
    var p = a.play(); if (p && p.catch) p.catch(function () { if (mus.el === a && mus.state === 'play') { mus.state = 'idle'; mus.i--; } });
  }
  function musicRest() { if (mus.el) mus.el.pause(); mus.el = null; mus.state = 'rest'; mus.next = Date.now() + B.music.pauseSeconds * 1000; }
  function musicTick() {
    if (!s || !actx || actx.state !== 'running' || mus.state === 'none') return;   // only after the first click
    var level = document.hidden ? 0 : musicLevel(), a = mus.el;
    if (!a) { if (level > 0 && (mus.state === 'idle' || Date.now() >= mus.next)) musicStart(); return; }
    if (a.currentTime < mus.last - 1) mus.loops++;
    mus.last = a.currentTime;
    // fade out over the last seconds of the last repeat
    if (mus.loops >= B.music.repeats - 1 && a.duration && a.duration - a.currentTime < B.music.fadeSeconds) level *= Math.max(0, (a.duration - a.currentTime - 0.3) / B.music.fadeSeconds);
    if (mus.loops >= B.music.repeats || (mus.loops === B.music.repeats - 1 && a.duration && a.duration - a.currentTime < 0.35)) { musicRest(); return; }
    var v = a.volume + Math.max(-0.05, Math.min(0.01, level - a.volume));
    a.volume = Math.max(0, Math.min(1, v));
    if (level === 0 && a.volume === 0 && !a.paused && (document.hidden || musicLevel() === 0)) a.pause();
    else if (level > 0 && a.paused) a.play();
  }
  setInterval(musicTick, 100);

  // ---------------------------------------------------------- floaters / toasts / journal
  function floater(x, y, text, gold) {
    var f = el('div', 'floater' + (gold ? ' gold' : ''), text);
    f.style.left = x + 'px'; f.style.top = y + 'px';
    $('floaters').appendChild(f);
    setTimeout(function () { f.remove(); }, 1000);
  }
  function floaterAt(node, text, gold) {
    var r = node.getBoundingClientRect();
    floater(r.left + r.width * 0.68 + (Math.random() * 30 - 15), r.top + r.height * 0.25, text, gold);
  }
  // ---- juice: flying metal, bursts, bubbles
  function centre(node) { var r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function flyTo(fromNode, toNode, r, count) {
    if (!fromNode || !toNode) return;
    var a = centre(fromNode), b = centre(toNode);
    for (var i = 0; i < count; i++) (function (i) {
      var f = el('div', 'flyer', icon(r, false));
      var dx = (Math.random() - 0.5) * 60, dy = -30 - Math.random() * 40;
      f.style.left = a.x + 'px'; f.style.top = a.y + 'px';
      $('floaters').appendChild(f);
      // two-step path: pop up, then fly to the target
      setTimeout(function () { f.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.3)'; }, 10 + i * 60);
      setTimeout(function () {
        f.style.transition = 'transform .55s cubic-bezier(.5,0,.8,.4), opacity .55s';
        f.style.transform = 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px) scale(.7)';
      }, 230 + i * 60);
      setTimeout(function () {
        f.remove();
        if (i === count - 1) { toNode.classList.remove('bump'); void toNode.offsetWidth; toNode.classList.add('bump'); tone(1320 + Math.random() * 80, 0.07, 'triangle', 0.02); }
      }, 800 + i * 60);
    })(i);
  }
  function burst(node, n, cls) {
    if (!node) return;
    var c = centre(node);
    for (var i = 0; i < n; i++) {
      var p = el('div', 'spark-p ' + (cls || ''), '\u2726');
      var ang = (i / n) * Math.PI * 2 + Math.random() * 0.4, dist = 40 + Math.random() * 30;
      p.style.left = c.x + 'px'; p.style.top = c.y + 'px';
      p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(0) + 'px');
      p.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(0) + 'px');
      $('floaters').appendChild(p);
      setTimeout(function (p) { return function () { p.remove(); }; }(p), 700);
    }
  }
  function bubbles(node) {
    if (!node) return;
    var r = node.getBoundingClientRect();
    for (var i = 0; i < 3; i++) {
      var b = el('div', 'bub');
      b.style.left = (r.left + r.width * (0.38 + Math.random() * 0.24)) + 'px';
      b.style.top = (r.top + r.height * 0.55) + 'px';
      b.style.animationDelay = (i * 0.08) + 's';
      $('floaters').appendChild(b);
      setTimeout(function (b) { return function () { b.remove(); }; }(b), 900);
    }
  }
  // short filtered noise: whoosh of the fire
  function whoosh(dur, vol) {
    if (!s || !s.settings.sound || !actx || actx.state !== 'running') return;
    try {
      var len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
      src.buffer = buf; f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.7; g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(actx.destination); src.start();
    } catch (e) { /* no audio */ }
  }

  function toast(html) {
    var t = el('div', 'toast', html);
    $('toasts').appendChild(t);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(function () { t.remove(); }, 3800);
  }
  function journal(text) {
    s.journal.push(L10N.canonical(text));
    if (s.journal.length > 20) s.journal.shift();
    renderJournal();
  }
  function renderJournal() {
    var j = $('journal'); j.innerHTML = '';
    s.journal.slice(-3).forEach(function (t) { j.appendChild(el('div', '', L10N.t(t))); });
  }

  // ---------------------------------------------------------- planet clock
  function buildClock() {
    var svg = $('clock-svg'), n = B.planets.length, html = '';
    for (var i = 0; i < n; i++) {
      var a0 = (i / n) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
      var R = 46, r = 22;
      var p = function (a, rad) { return (Math.cos(a) * rad).toFixed(2) + ',' + (Math.sin(a) * rad).toFixed(2); };
      html += '<path class="sector" id="sec' + i + '" d="M' + p(a0, r) + ' L' + p(a0, R) + ' A' + R + ',' + R + ' 0 0 1 ' + p(a1, R) + ' L' + p(a1, r) + ' A' + r + ',' + r + ' 0 0 0 ' + p(a0, r) + 'Z"/>';
      var am = (a0 + a1) / 2;
      html += '<text class="glyph" id="gly' + i + '" x="' + (Math.cos(am) * 34).toFixed(1) + '" y="' + (Math.sin(am) * 34).toFixed(1) + '">' + B.planets[i].glyph + '</text>';
    }
    html += '<line class="hand" id="hand" x1="0" y1="0" x2="0" y2="-20"/><circle class="hub" r="4"/>';
    svg.innerHTML = html;
  }
  var lastPlanet = -1;
  function renderClock() {
    var pl = G.planet(s), n = B.planets.length, mult = G.planetMult(s);
    for (var i = 0; i < n; i++) {
      $('sec' + i).setAttribute('class', 'sector' + (i === pl.idx ? ' on' : ''));
      $('gly' + i).setAttribute('class', 'glyph' + (i === pl.idx ? ' on' : ''));
    }
    var ang = ((pl.idx + pl.frac) / n) * 360;
    $('hand').setAttribute('transform', 'rotate(' + ang.toFixed(1) + ')');
    var p = pl.planet, nx = B.planets[(pl.idx + 1) % n];
    $('clock-now').textContent = L10N.t('Hour of ') + p.name + ' ' + p.glyph;
    var dormant = (p.effect === 'recipe' && !G.recipeUnlocked(s, p.target)) || (p.effect === 'apprentices' && G.apprTotal(s) === 0);
    $('clock-effect').textContent = dormant ? p.text + L10N.t(' (nothing to bless yet)') : p.text + ' \u00D7' + mult;
    $('clock-effect').style.opacity = dormant ? 0.55 : 1;
    $('clock-next').textContent = L10N.t('Next: ') + nx.name + L10N.t(' (') + nx.text.toLowerCase() + L10N.t(') in ') + fmtTime(pl.left);
    if (pl.idx !== lastPlanet) {
      if (lastPlanet !== -1 && !dormant) tone(392, 0.6, 'sine', 0.025);
      lastPlanet = pl.idx;
    }
  }

  // ---------------------------------------------------------- resources bar
  function visibleRes(r) {
    if (B.resources[r].kind === 'material') return G.gatherUnlocked(s, r);
    return s.made[r] > 0 || s.res[r] > 0;
  }
  var resNodes = {};
  function renderRes() {
    var bar = $('resbar');
    Object.keys(B.resources).forEach(function (r) {
      if (!visibleRes(r)) return;
      var n = resNodes[r];
      if (!n) {
        n = el('div', 'res' + (seen.res._init ? ' new' : ''), icon(r, false) + '<div class="col"><span class="amt"></span><span class="nm">' + resName(r) + ' <span class="rate"></span></span></div>');
        n.title = resTip(r);
        bar.appendChild(n); resNodes[r] = n;
        // keep order
        Object.keys(B.resources).forEach(function (k) { if (resNodes[k]) bar.appendChild(resNodes[k]); });
      }
      n.querySelector('.amt').textContent = fmt(s.res[r]);
      var rate = B.gather[r] ? G.apprRate(s, r) : 0;
      n.querySelector('.rate').textContent = rate > 0 ? '+' + fmtRate(rate) + '/s' : '';
    });
    seen.res._init = true;
  }
  function resTip(r) {
    var made = [], used = [];
    for (var rid in B.recipes) {
      if (B.recipes[rid].out[r]) made.push(B.recipes[rid].name);
      if (B.recipes[rid].in[r]) used.push(B.recipes[rid].name);
    }
    var t = resName(r);
    if (B.gather[r]) t += L10N.t(': gathered by clicking the alembic, and by apprentices.');
    else if (made.length) t += L10N.t(': made by ') + made.join(', ') + '.';
    if (used.length) t += L10N.t(' Used in ') + used.join(', ') + '.';
    if (B.resources[r].kind !== 'material') t += L10N.t(' Spent on instruments, apprentices and books.');
    return t;
  }
  function popRes(r) { var n = resNodes[r]; if (!n) return; n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); setTimeout(function () { n.classList.remove('pop'); }, 250); }

  // ---------------------------------------------------------- shelf
  // The alembic is the only thing to click: materials are shown as a stock list, not as buttons.
  function renderShelf() {
    var needs = idleNeeds();
    MATERIALS.forEach(function (r) { if (resNodes[r]) resNodes[r].classList.toggle('need', !!needs[r]); });
  }
  var WCOL = { gatherer: '#5f7a3a', digger: '#7a6a58', boiler: '#a59e8a', stoker: '#8b2e1f' };
  function renderWorkers() {
    var rows = Object.keys(B.apprentices).filter(function (k) { return s.appr[k] > 0; }).map(function (k) {
      var a = B.apprentices[k], n = s.appr[k], dots = '';
      for (var i = 0; i < Math.min(n, 30); i++) dots += '<span class="wdot" style="background:' + WCOL[k] + '"></span>';
      var what = a.produces ? fmtRate(G.apprRate(s, a.produces)) + ' ' + resName(a.produces).toLowerCase() + '/s'
        : L10N.lang() === 'zh' ? '照看 ' + Math.min(n, s.vessels.length) + ' 座蒸馏瓶'
        : 'tending ' + Math.min(n, s.vessels.length) + ' alembic' + (n > 1 ? 's' : '');
      return '<div class="wrow" data-id="' + k + '"><span class="wpic"></span><div class="wn"><span>' + a.name + ' \u00D7' + n + '</span><span>' + what + '</span></div><div class="wdots">' + dots + (n > 30 ? ' +' + (n - 30) : '') + '</div></div>';
    }).join('');
    var h = rows ? L10N.t('<h3>At work</h3>') + rows : '';
    var w = $('workers');
    if (w._h !== h) { w.innerHTML = h; w._h = h; }
  }
  // materials that an idle vessel is waiting for
  function idleNeeds() {
    var out = {};
    s.vessels.forEach(function (v) {
      if (v.running) return;
      var inp = B.recipes[v.recipe].in;
      for (var r in inp) if (s.res[r] < inp[r]) out[r] = true;
    });
    return out;
  }

  // ---------------------------------------------------------- vessels
  var vNodes = [];
  // One vessel is shown up close on the left; the scene shows them all. Clicking one in the scene selects it.
  var sel = 0;
  function sceneBox(i) { return document.querySelector('#scene .sc-vessel[data-vi="' + i + '"]'); }
  function anchor(i) { return i === sel && vNodes[i] ? vNodes[i].querySelector('.vart') : sceneBox(i) || (vNodes[i] && vNodes[i].querySelector('.vart')); }
  function togglePush(i) {
    var v = s.vessels[i]; if (!v) return;
    if (G.setPush(s, i, !v.push)) { if (v.push) { whoosh(0.5, 0.2); tone(90, 0.4, 'sawtooth', 0.03, 140); } else tone(300, 0.15, 'sine', 0.03, 200); render(); }
    else sfx.no();
  }
  function heatColor(h) { return h < 0.4 ? '#7a9a3a' : h < 0.7 ? '#d08a1f' : '#b8321f'; }
  function select(i) {
    if (i === sel || !vNodes[i]) return;
    sel = i;
    vNodes.forEach(function (c, k) { c.classList.toggle('main', k === sel); (k === sel ? $('main-vessel') : $('vessels')).appendChild(c); });
    sceneKey = '';
  }
  var VESSEL_NAMES = [L10N.t('The Alembic'), L10N.t('The Cucurbit'), L10N.t('The Athanor'), L10N.t('The Iron Crucible')];
  var LIQUID = { lead: '#3d3d46', tin: '#a9b6bc', iron: '#9a4027' };
  // Each vessel has its own silhouette, so the lab visibly grows.
  var SHAPES = [
    { // round alembic with a beak
      body: 'M40 20 L40 52 C18 60 14 96 34 108 C46 116 74 116 86 108 C106 96 102 60 80 52 L80 20 Z',
      extra: '<path class="flask" d="M36 20 L84 20"/><path class="flask" style="fill:none" d="M80 26 C96 24 104 30 108 44 L110 70"/><circle class="drip" cx="110" cy="74" r="3"/>',
      furnace: '<rect class="furnace-body" x="22" y="112" width="76" height="26" rx="3"/><line class="brick" x1="22" y1="125" x2="98" y2="125"/><line class="brick" x1="47" y1="112" x2="47" y2="125"/><line class="brick" x1="73" y1="112" x2="73" y2="125"/><line class="brick" x1="60" y1="125" x2="60" y2="138"/>',
      flame: [60, 118], bottom: 112, span: 90 },
    { // cucurbit: a gourd with a long neck
      body: 'M46 8 L46 30 C32 34 32 50 42 58 C22 66 20 98 36 108 C48 116 72 116 84 108 C100 98 98 66 78 58 C88 50 88 34 74 30 L74 8 Z',
      extra: '<path class="flask" d="M42 8 L78 8"/><path class="flask" style="fill:none" d="M74 14 C92 12 102 20 106 34 L108 64"/><circle class="drip" cx="108" cy="68" r="3"/>',
      furnace: '<rect class="furnace-body" x="22" y="112" width="76" height="26" rx="3"/><line class="brick" x1="22" y1="125" x2="98" y2="125"/><line class="brick" x1="40" y1="112" x2="40" y2="125"/><line class="brick" x1="80" y1="112" x2="80" y2="125"/><line class="brick" x1="60" y1="125" x2="60" y2="138"/>',
      flame: [60, 118], bottom: 112, span: 100 },
    { // athanor: a brick tower with a vessel on top
      body: 'M48 6 L48 24 C34 30 32 52 42 62 C50 68 70 68 78 62 C88 52 86 30 72 24 L72 6 Z',
      extra: '<path class="flask" d="M44 6 L76 6"/><path class="flask" style="fill:none" d="M72 12 C88 10 96 18 98 30 L100 50"/><circle class="drip" cx="100" cy="54" r="3"/>',
      furnace: '<path class="furnace-body" d="M30 66 L90 66 L94 138 L26 138 Z"/><line class="brick" x1="28" y1="86" x2="92" y2="86"/><line class="brick" x1="27" y1="106" x2="93" y2="106"/><line class="brick" x1="50" y1="66" x2="50" y2="86"/><line class="brick" x1="72" y1="86" x2="72" y2="106"/><path d="M50 138 L50 122 C50 112 70 112 70 122 L70 138 Z" fill="#2a1e16"/>',
      flame: [60, 132], bottom: 66, span: 60 },
    { // iron crucible: a squat pot on a grate
      body: 'M24 52 L96 52 L90 100 C88 112 32 112 30 100 Z',
      extra: '<path class="flask" style="stroke-width:4" d="M20 52 L100 52"/><path class="flask" style="fill:none" d="M30 52 C30 40 90 40 90 52"/>',
      furnace: '<rect class="furnace-body" x="18" y="112" width="84" height="26" rx="2"/><line class="brick" x1="30" y1="112" x2="30" y2="138"/><line class="brick" x1="50" y1="112" x2="50" y2="138"/><line class="brick" x1="70" y1="112" x2="70" y2="138"/><line class="brick" x1="90" y1="112" x2="90" y2="138"/>',
      flame: [60, 118], bottom: 110, span: 56 },
  ];
  function vesselSVG(i) {
    var sh = SHAPES[i % SHAPES.length], fx = sh.flame[0], fy = sh.flame[1];
    return '<svg viewBox="0 0 120 140" class="v-svg">' +
      '<defs><clipPath id="clip' + i + '"><path d="' + sh.body + '"/></clipPath></defs>' +
      sh.furnace +
      '<g class="flame" style="transform-origin:' + fx + 'px ' + (fy + 10) + 'px"><ellipse cx="' + fx + '" cy="' + fy + '" rx="16" ry="10" fill="#e07a1f"/><ellipse cx="' + fx + '" cy="' + (fy + 2) + '" rx="9" ry="6" fill="#ffd27a"/></g>' +
      '<rect class="liquid" clip-path="url(#clip' + i + ')" x="0" y="100" width="120" height="140" fill="#3d3d46"/>' +
      '<g transform="translate(0,' + (sh.bottom - 112) + ')"><circle class="bubble b1" cx="52" cy="100" r="2.5"/><circle class="bubble b2" cx="64" cy="102" r="2"/><circle class="bubble b3" cx="70" cy="98" r="1.8"/></g>' +
      '<path class="flask" d="' + sh.body + '"/>' + sh.extra +
      '</svg>';
  }
  // One click on an alembic does the obvious thing: light it, or gather what its next batch lacks (rules in game.js).
  function smartClick(i, card) {
    var art = anchor(i), res = G.handClick(s, i);
    art.classList.remove('squash'); void art.offsetWidth; art.classList.add('squash');
    bubbles(art);
    if (res.did === 'gather') {
      sfx.gather();
      floaterAt(art, '+' + fmt(res.n) + ' ' + resName(res.r).toLowerCase());
      popRes(res.r);
    } else if (res.did === 'tired' || res.did === 'wait') {
      tone(220 + Math.random() * 60, 0.08, 'sawtooth', 0.015);   // still alive under the finger, but nothing gained
      card.classList.remove('stoked'); void card.offsetWidth; card.classList.add('stoked');
    } else if (res.did === 'stuck') sfx.no();
    render();
  }
  function buildVessels() {
    var wrap = $('vessels'); wrap.innerHTML = ''; $('main-vessel').innerHTML = ''; vNodes = [];
    s.vessels.forEach(function (v, i) {
      var card = el('div', 'vessel' + (i === sel ? ' main' : ''));
      card.dataset.vi = i;
      card.innerHTML =
        '<div class="vhead"><span>' + (VESSEL_NAMES[i] || L10N.t('Vessel ') + (i + 1)) + L10N.t('</span><span class="badge off">by hand</span></div>') +
        '<div class="vart">' + vesselSVG(i) + '</div>' +
        '<div class="rtabs"></div>' +
        '<div class="recipe-line"></div>' +
        '<div class="pbar"><div class="pfill"></div></div>' +
        L10N.t('<div class="vfoot"><span class="vinfo"></span><button class="fire">Fire</button></div>') +
        L10N.t('<div class="pushrow"><button class="push" title="Push the fire (P): three times faster, but the glass may crack">Push the fire</button><div class="heat"><i></i><span></span></div></div>');
      var tabs = card.querySelector('.rtabs');
      Object.keys(B.recipes).forEach(function (rid) {
        var metal = Object.keys(B.recipes[rid].out)[0];
        var b = el('button', 'rtab', resName(metal));
        b.dataset.rid = rid;
        b.title = B.recipes[rid].name + ': ' + B.recipes[rid].desc;
        b.addEventListener('click', function () { if (G.setRecipe(s, i, rid)) { sfx.gather(); render(); } });
        tabs.appendChild(b);
      });
      var art = card.querySelector('.vart');
      art.title = L10N.t('Click the alembic: it gathers what the next batch needs, then lights the fire');
      art.addEventListener('mousedown', function (e) {
        e.preventDefault();
        smartClick(i, card);
      });
      card.querySelector('.push').addEventListener('click', function () { togglePush(i); });
      card.querySelector('.fire').addEventListener('click', function (e) {
        if (G.fire(s, i)) render(); else sfx.no();
      });
      (i === sel ? $('main-vessel') : wrap).appendChild(card);
      vNodes.push(card);
    });
  }
  function renderVessels() {
    if (vNodes.length !== s.vessels.length) {
      var had = vNodes.length; buildVessels();
      for (var k = had; k < vNodes.length && had > 0; k++) vNodes[k].classList.add('new');
    }
    var st = G.stokers(s), bs = G.batchSize(s);
    $('vessels').className = 'n' + (s.vessels.length - 1);
    var goalRecipe = goalTarget().recipe || null;
    var anyOn = goalRecipe && s.vessels.some(function (v) { return v.recipe === goalRecipe; });
    s.vessels.forEach(function (v, i) {
      var c = vNodes[i], showR = v.running ? v.cur : v.recipe, rec = B.recipes[showR];
      var metal = Object.keys(rec.out)[0];
      c.classList.toggle('running', v.running);
      c.querySelector('.vhead').style.display = s.vessels.length > 1 ? '' : 'none';   // a name is only needed once there is a choice
      var badge = c.querySelector('.badge');
      badge.textContent = i < st ? L10N.t('Furnace Boy') : L10N.t('by hand');
      badge.classList.toggle('off', i >= st);
      c.querySelectorAll('.rtab').forEach(function (b) {
        var rid = b.dataset.rid, m = Object.keys(B.recipes[rid].out)[0];
        var un = G.recipeUnlocked(s, rid);
        b.style.display = un ? '' : 'none';
        b.classList.toggle('on', rid === v.recipe);
        b.classList.toggle('boost', G.planet(s).planet.effect === 'recipe' && G.planet(s).planet.target === m);
        b.classList.toggle('goal-hint', goalRecipe === rid && !anyOn);
        b.disabled = false;
      });
      // hide tab row entirely while only one recipe exists
      c.querySelector('.rtabs').style.display = G.recipeUnlocked(s, 'tin') ? '' : 'none';
      var n = v.running ? v.n : Math.max(1, Math.min(bs, G.affordableBatches(s, v.recipe)));
      var line = Object.keys(rec.in).map(function (r) {
        var need = rec.in[r] * n, short = !v.running && s.res[r] < need;
        return '<span class="chip' + (short ? ' short' : '') + '">' + icon(r) + fmt(need) + '</span>';
      }).join(' ') + '<span class="arrow">\u2192</span>' +
        Object.keys(rec.out).map(function (r) {
          var amt = rec.out[r] * n * (r === 'essence' ? G.essenceMult(s) : 1);
          return '<span class="chip">' + icon(r) + fmt(amt) + '</span>';
        }).join(' ');
      var rl = c.querySelector('.recipe-line');
      if (rl._h !== line) { rl.innerHTML = line; rl._h = line; }
      var sp = G.speed(s, showR, v), frac = v.running ? Math.min(1, v.t / rec.time) : 0;
      c.querySelector('.pfill').style.width = (frac * 100).toFixed(1) + '%';
      var liq = c.querySelector('.liquid');
      var level = v.running ? 0.25 + frac * 0.6 : 0.12;
      var sh = SHAPES[i % SHAPES.length];
      liq.setAttribute('y', (sh.bottom + 2 - level * sh.span).toFixed(1));
      liq.setAttribute('fill', LIQUID[metal]);
      var info = c.querySelector('.vinfo');
      var fb = c.querySelector('.fire');
      if (v.running) {
        info.textContent = v.recipe !== v.cur ? L10N.t('next: ') + B.recipes[v.recipe].name : rec.name + ' \u00B7 ' + ((rec.time - v.t) / sp).toFixed(1) + 's';
        fb.disabled = true; fb.textContent = i < st ? L10N.t('Tended') : L10N.t('Working\u2026'); fb.classList.remove('ready');
      } else {
        var can = G.affordableBatches(s, v.recipe) >= 1;
        var missing = Object.keys(rec.in).filter(function (r) { return s.res[r] < rec.in[r]; }).map(function (r) { return resName(r).toLowerCase(); });
        info.textContent = !can && i < st ? L10N.t('Waiting for ') + missing.join(' & ') : rec.name + ' \u00B7 ' + (rec.time / sp).toFixed(1) + 's' + (bs > 1 ? L10N.t(' \u00B7 batch ') + bs : '');
        fb.disabled = !can; fb.textContent = can ? L10N.t('Fire') : L10N.t('Need ') + (missing.length === 1 ? missing[0] : L10N.t('materials'));
        fb.classList.toggle('ready', can && i >= st);
      }
      var pon = G.pushOn(s), pr = c.querySelector('.pushrow');
      pr.style.display = pon ? '' : 'none';
      if (pon) {
        var pb = c.querySelector('.push'), hb = c.querySelector('.heat i'), hs = c.querySelector('.heat span');
        pb.classList.toggle('on', !!v.push); pb.disabled = v.cool > 0;
        pb.textContent = v.cool > 0 ? 'Cracked: ' + Math.ceil(v.cool) + 's' : v.push ? L10N.t('Release the fire') : L10N.t('Push the fire \u00D7') + fmtMult(G.pushMult(s));
        hb.style.width = (v.heat * 100).toFixed(0) + '%'; hb.style.background = heatColor(v.heat);
        hs.textContent = v.heat > 0.02 ? L10N.t('heat ') + Math.round(v.heat * 100) + '%' + (v.heat >= 0.7 ? L10N.t(' \u2013 may crack!') : '') : (v.push ? L10N.t('heating\u2026') : L10N.t('cold'));
        c.classList.toggle('pushed', !!v.push); c.classList.toggle('cracked', v.cool > 0);
        if (v.cool > 0 && !v.running) { fb.disabled = true; fb.textContent = L10N.t('Cracked'); info.textContent = L10N.t('Mending the glass\u2026 ') + Math.ceil(v.cool) + 's'; }
      }
    });
    $('fire-all').style.visibility = s.vessels.length > 1 ? 'visible' : 'hidden';
  }

  // ---------------------------------------------------------- shop
  function defs(kind) { return kind === 'tool' ? B.tools : kind === 'appr' ? B.apprentices : B.books; }
  var shopKey = '', lastBought = null, goalShown = -1;
  // What the current goal points at, so the UI can highlight it.
  function goalTarget() {
    var g = G.currentGoal(s); if (!g) return {};
    var c = g.cond;
    if (c.tools) return { kind: 'tool', id: Object.keys(c.tools)[0] };
    if (c.appr) return { kind: 'appr', id: Object.keys(c.appr)[0] };
    if (c.books) return { kind: 'book', id: c.books[0] };
    if (c.apprTotal) return { kind: 'appr', id: null };
    if (c.made) { var m = Object.keys(c.made)[0]; if (m !== 'lead') return { recipe: m }; }
    return {};
  }
  var buyMode = 1;
  var KIND_ORDER = [['book', L10N.t('Library')], ['appr', L10N.t('Apprentices')], ['tool', L10N.t('Instruments')]];
  var BOOK_GLYPH = { liberJovis: '\u2643', lens: '\u25CE', astrolabe: '\u2609', tabula: '\u2637', liberMartis: '\u2642', rosarium: '\u273F', turba: '\u2638', opusNigrum: '\u25C9' };
  var ITEM_GLYPH = { gatherer: '\u2618', digger: '\u2692', stoker: '\u2668', boiler: '\u2652',
    sickle: '\u263D', pick: '\u2692', bellows: '\u224B', glassware: '\u2697', cucurbit: '\u2697', saltpan: '\u25A4', athanor: '\u25B2', ironTools: '\u2694', crucible: '\u25BC' };
  // how many to buy and what that costs, for the current buy mode
  function bulk(kind, id) {
    var d = defOf2(kind, id), lvl = G.levelOf(s, kind, id), mx = G.maxOf(s, kind, id), g = d.growth || 1;
    var want = kind === 'book' ? 1 : buyMode === 'max' ? Infinity : buyMode;
    var total = {}, n = 0, have = {};
    for (var r in s.res) have[r] = s.res[r];
    while (n < want && lvl + n < mx) {
      var step = {}, ok = true;
      for (r in d.cost) { step[r] = Math.ceil(d.cost[r] * Math.pow(g, lvl + n)); if (have[r] < step[r]) ok = false; }
      if (buyMode === 'max' && !ok) break;
      for (r in step) { total[r] = (total[r] || 0) + step[r]; have[r] -= step[r]; }
      n++;
      if (buyMode === 'max' && n >= 200) break;
    }
    if (n === 0) { total = G.costOf(s, kind, id); n = 1; }
    var can = true; for (r in total) if (s.res[r] < total[r]) can = false;
    return { n: n, cost: total, can: can && G.isUnlocked(s, kind, id) && !G.isMaxed(s, kind, id) };
  }
  function defOf2(kind, id) { return defs(kind)[id]; }
  function renderShop() {
    var gt = goalTarget();
    var list = $('shop-list'), rebuilt = null;
    var key = buyMode + '|' + (s.goal >= 6) + '|' + KIND_ORDER.map(function (k) {
      return Object.keys(defs(k[0])).filter(function (id) { return G.isUnlocked(s, k[0], id); })
        .map(function (id) { return id + G.levelOf(s, k[0], id) + G.maxOf(s, k[0], id); }).join(',');
    }).join('/');
    if (key !== shopKey) {
      // rebuilding must not move the list: keep the item just bought (or else the scroll) where it was
      var box0 = $('shop'), scroll0 = box0.scrollTop, find = function () { return lastBought && list.querySelector('.item[data-id="' + lastBought + '"]'); };
      var old = find(), top0 = old && old.getBoundingClientRect().top;
      list.style.minHeight = list.offsetHeight + 'px';
      shopKey = key; list.innerHTML = '';
      KIND_ORDER.forEach(function (k) {
        var kind = k[0];
        var open = Object.keys(defs(kind)).filter(function (id) { return G.isUnlocked(s, kind, id) && !G.isMaxed(s, kind, id); });
        var teaser = s.goal >= 6 ? nextLocked(kind) : '';
        if (!open.length && !teaser) return;
        list.appendChild(el('h3', 'shop-head', k[1]));
        var box = el('div', kind === 'book' ? 'books' : 'rows');
        open.forEach(function (id) {
          var d = defs(kind)[id];
          var it = el('div', 'item ' + kind);
          it.dataset.id = id; it.dataset.kind = kind;
          if (!seen[kind][id]) it.classList.add('fresh');
          var lvl = G.levelOf(s, kind, id), mx = G.maxOf(s, kind, id);
          var lvlText = kind === 'book' ? '' : kind === 'appr' ? (lvl ? '\u00D7' + lvl : '') : (mx > 1 ? L10N.t('lv ') + lvl + '/' + mx : '');
          var verb = kind === 'appr' ? L10N.t('Hire') : kind === 'book' ? L10N.t('Study') : L10N.t('Buy');
          var glyph = (kind === 'book' ? BOOK_GLYPH : ITEM_GLYPH)[id] || '\u2726';
          if (kind === 'book') {
            it.innerHTML = '<div class="bglyph">' + glyph + '</div><div class="iname">' + d.name + '</div><div class="ichange"></div><div class="icost"></div>' +
              '<button class="buy">' + verb + '</button>';
            it.title = d.name + ' \u2014 ' + d.desc + (d.quote ? '\n\u201C' + d.quote + '\u201D' : '');
          } else {
            it.innerHTML = '<div class="iglyph ' + kind + '">' + glyph + '</div>' +
              '<div class="imain"><div><span class="iname">' + d.name + '</span> <span class="ilvl">' + lvlText + '</span></div>' +
              '<div class="idesc">' + (WHY[id] || d.desc) + '</div><div class="ichange"></div><div class="icost"></div></div>' +
              '<div class="ibuy"><button class="buy">' + verb + '</button></div>';
          }
          it.querySelector('.buy').addEventListener('click', function (e) { doBuy(kind, id, it, e.shiftKey); });
          box.appendChild(it);
        });
        list.appendChild(box);
        if (teaser) list.appendChild(el('div', 'teaser', teaser));
      });
      if (!list.children.length) list.appendChild(el('div', 'lab-note', L10N.t('Nothing for sale yet. Make your first lead and the shops of Florence will open to you.')));
      var studied = Object.keys(B.books).filter(function (id) { return s.books[id]; });
      if (studied.length) list.appendChild(el('div', 'owned', L10N.t('Studied: ') + studied.map(function (id) { return B.books[id].name; }).join(L10N.lang() === 'zh' ? '、' : ', ')));
      rebuilt = function () {
        var now = find(), z = parseFloat($('app').style.zoom) || 1;
        list.style.minHeight = '';
        box0.scrollTop = scroll0;
        if (old && now) box0.scrollTop += (now.getBoundingClientRect().top - top0) / z;
      };
    }
    // live parts
    list.querySelectorAll('.item').forEach(function (it) {
      var id = it.dataset.id, kind = it.dataset.kind, bk = bulk(kind, id);
      var ch = change(kind, id, bk.n), cn = it.querySelector('.ichange');
      if (cn && cn._h !== ch) { cn.innerHTML = ch; cn._h = ch; }
      var h = costHTML(bk.cost), ic = it.querySelector('.icost');
      if (ic._h !== h) { ic.innerHTML = h; ic._h = h; }
      it.classList.toggle('afford', bk.can);
      var isGoal = gt.kind === kind && (gt.id === id || (gt.id === null && kind === 'appr'));
      // only while the first goals teach the store: later, never move the list under the player's mouse
      if (isGoal && s.goal <= 5 && goalShown !== s.goal) { goalShown = s.goal; setTimeout(function () { it.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 50); }
      it.classList.toggle('goal-item', isGoal);
      var btn = it.querySelector('.buy');
      btn.disabled = !bk.can;
      var verb = kind === 'appr' ? L10N.t('Hire') : kind === 'book' ? L10N.t('Study') : L10N.t('Buy');
      var lbl = verb + (bk.n > 1 ? ' \u00D7' + bk.n : '');
      if (btn.textContent !== lbl) btn.textContent = lbl;
      seen[kind][id] = bk.can ? 'aff' : 'unaff';
    });
    if (rebuilt) rebuilt();
  }
  // ---- "what does buying this change?" : before -> after, computed on a copy of the state
  function fmtN(n) { return n >= 100 ? fmt(n) : (Math.round(n * 10) / 10).toString(); }
  function change(kind, id, n) {
    var d = defs(kind)[id], c = JSON.parse(JSON.stringify(s));
    n = n || 1;
    if (kind === 'tool') c.tools[id] += n; else if (kind === 'appr') c.appr[id] += n; else c.books[id] = true;
    var lines = [];
    function row(label, a, b, unit) { lines.push(label + ': <b>' + a + (unit || '') + '</b> \u2192 <b class="up">' + b + (unit || '') + '</b>'); }
    var rid = (s.vessels[0] && s.vessels[0].recipe) || 'lead', mid = Object.keys(B.recipes[rid].out)[0], metal = resName(mid).toLowerCase();
    var e = d.effect;
    if (kind === 'appr') {
      if (d.produces) row(resName(d.produces) + L10N.t(' per second'), fmtN(G.apprRate(s, d.produces)), fmtN(G.apprRate(c, d.produces)));
      else row(L10N.t('Alembics that fire themselves'), G.stokers(s), Math.min(c.appr[id], G.vesselCount(s)));
    } else if (e === 'click') {
      row(resName(d.target) + L10N.t(' per click'), fmtN(G.perClick(s, d.target)), fmtN(G.perClick(c, d.target)));
      if (d.apprBonus && G.apprRate(s, d.target) > 0) row(L10N.t('Apprentices'), fmtN(G.apprRate(s, d.target)), fmtN(G.apprRate(c, d.target)), '/s');
    }
    else if (e === 'clickMult') {
      row(L10N.t('Herbs per click'), fmtN(G.perClick(s, 'herbs')), fmtN(G.perClick(c, 'herbs')));
      var b0 = 0, b1 = 0; MATERIALS.forEach(function (r) { b0 += G.apprRate(s, r); b1 += G.apprRate(c, r); });
      if (b0 > 0) row(L10N.t('Apprentices gather'), fmtN(b0), fmtN(b1), '/s');
    }
    else if (e === 'speed' || e === 'speedMult') row(L10N.t('Time for one ') + metal + L10N.t(' batch'), (B.recipes[rid].time / G.speed(s, rid)).toFixed(1), (B.recipes[rid].time / G.speed(c, rid)).toFixed(1), 's');
    else if (e === 'batch') {
      var per = B.recipes[rid].out[mid] || 1;
      row((L10N.lang() === 'zh' ? metal + ' 每次烧炼' : metal.charAt(0).toUpperCase() + metal.slice(1) + L10N.t(' per firing')), fmtN(G.batchSize(s) * per), fmtN(G.batchSize(c) * per));
      row(L10N.t('Ingredients per firing'), '\u00D7' + G.batchSize(s), '\u00D7' + G.batchSize(c));
    }
    else if (e === 'vessel') row(L10N.t('Alembics on the furnace'), G.vesselCount(s), G.vesselCount(c));
    else if (e === 'essenceMult') row(L10N.t('Essence per firing'), '\u00D7' + fmtN(G.essenceMult(s)), '\u00D7' + fmtN(G.essenceMult(c)));
    else if (e === 'apprMult') { var a0 = 0, a1 = 0; MATERIALS.forEach(function (r) { a0 += G.apprRate(s, r); a1 += G.apprRate(c, r); }); row(L10N.t('Apprentices gather'), fmtN(a0), fmtN(a1), '/s'); }
    else if (e === 'astrolabe') row(L10N.t('Planetary hour bonus'), '\u00D7' + B.planetBonusBase, '\u00D7' + B.planetBonusAstrolabe);
    else if (e === 'unlockRecipe') lines.push(L10N.t('New: make <b class="up">') + resName(d.target) + L10N.t('</b> in your alembics'));
    else if (e === 'win') lines.push(L10N.t('<b class="up">Completes the Nigredo</b>'));
    return lines.join('<br>');
  }
  // one short line on WHY it helps, in plain words
  var WHY = {
    sickle: L10N.t('Better herbs for you and your Herb Gatherers.'), pick: L10N.t('Better minerals for you and your Stone Diggers.'), saltpan: L10N.t('More salt from you and your Brine Boilers.'),
    bellows: L10N.t('Every alembic makes metal faster.'), glassware: L10N.t('Bigger flasks: each firing turns more ingredients into more metal at once.'),
    cucurbit: L10N.t('Two alembics make metal at the same time.'), athanor: L10N.t('One more alembic working.'), crucible: L10N.t('One more alembic working.'),
    ironTools: L10N.t('Double for your hands, half again for every apprentice.'),
    gatherer: L10N.t('Herbs arrive by themselves, even when you do not click.'), digger: L10N.t('Minerals arrive by themselves.'),
    boiler: L10N.t('Salt arrives by themselves.'), stoker: L10N.t('Lights an alembic again by itself: you can stop clicking it.'),
  };
  function effectLine(kind, id) {
    if (kind === 'appr') {
      var a = B.apprentices[id];
      if (a.produces) return L10N.t(' <i>(') + a.rate + ' ' + resName(a.produces).toLowerCase() + L10N.t('/s each)</i>');
      return L10N.t(' <i>(one per alembic)</i>');
    }
    return '';
  }
  function nextLocked(kind) {
    var ids = Object.keys(defs(kind)).filter(function (id) { return !G.isUnlocked(s, kind, id); });
    if (!ids.length) return '';
    if (L10N.lang() === 'zh') return '还有 ' + ids.length + (kind === 'book' ? ' 本高阁之上的书' : kind === 'appr' ? ' 名待雇学徒' : ' 件尚未发现的器具') + '\u2026';
    return ids.length + ' more ' + (kind === 'book' ? 'book' + (ids.length > 1 ? 's' : '') + ' on a high shelf' : kind === 'appr' ? 'apprentice' + (ids.length > 1 ? 's' : '') + ' looking for work' : 'instrument' + (ids.length > 1 ? 's' : '') + ' yet to be discovered') + '\u2026';
  }
  function doBuy(kind, id, node, many) {
    var want = many ? 200 : kind === 'book' ? 1 : buyMode === 'max' ? 200 : buyMode;
    var bk = bulk(kind, id);
    lastBought = id;
    if (!bk.can) { sfx.no(); return; }
    var n = 0, what = change(kind, id, Math.min(want, bk.n));
    while (n < want && G.buy(s, kind, id)) n++;
    if (n && what) toast('<b>' + defs(kind)[id].name + (n > 1 ? ' \u00D7' + n : '') + '</b><br>' + what);
    if (!n) { sfx.no(); return; }
    if (node) {
      floaterAt(node.querySelector('.buy'), (kind === 'appr' ? L10N.t('Hired') : kind === 'book' ? L10N.t('Studied') : L10N.t('Bought')) + (n > 1 ? ' \u00D7' + n : '!'), true);
      burst(node.querySelector('.buy'), 10);
      node.classList.remove('bought'); void node.offsetWidth; node.classList.add('bought');
    }
    render();
  }

  // ---------------------------------------------------------- goal bar
  function goalProgress(g) {
    var c = g.cond, parts = [];
    if (c.made) for (var k in c.made) parts.push(Math.min(1, s.made[k] / c.made[k]));
    if (c.gathered) for (k in c.gathered) parts.push(Math.min(1, s.gathered[k] / c.gathered[k]));
    if (c.stats) for (k in c.stats) parts.push(Math.min(1, (s.stats[k] || 0) / c.stats[k]));
    if (c.apprTotal) parts.push(Math.min(1, G.apprTotal(s) / c.apprTotal));
    var buyables = [['tools', 'tool'], ['appr', 'appr']];
    buyables.forEach(function (p) {
      if (c[p[0]]) for (var id in c[p[0]]) parts.push(affordFrac(p[1], id));
    });
    if (c.books) c.books.forEach(function (id) { parts.push(G.isUnlocked(s, 'book', id) ? affordFrac('book', id) : 0); });
    if (!parts.length) return 0;
    return parts.reduce(function (a, b) { return a + b; }, 0) / parts.length;
  }
  function affordFrac(kind, id) {
    if (G.isMaxed(s, kind, id) && G.levelOf(s, kind, id) > 0) return 1;
    var cost = G.costOf(s, kind, id), f = 1;
    for (var r in cost) f = Math.min(f, s.res[r] / cost[r]);
    return Math.max(0, Math.min(0.99, f));
  }
  function renderGoal() {
    var g = G.currentGoal(s);
    if (!g) { $('goal-text').textContent = s.won ? (G.canRebirth(s) ? L10N.t('Calcinate the workshop (top right) to begin again, stronger') : L10N.t('The Nigredo is complete. The Albedo awaits\u2026')) : ''; $('goal-fill').style.width = '100%'; $('goal-reward').innerHTML = ''; return; }
    $('goal-text').textContent = g.text;
    $('goal-fill').style.width = (goalProgress(g) * 100).toFixed(0) + '%';
    var rw = Object.keys(g.reward);
    var h = rw.length ? L10N.t('Reward ') + rw.map(function (r) { return '<span class="chip">' + icon(r) + fmt(g.reward[r]) + '</span>'; }).join(' ') : '';
    if ($('goal-reward')._h !== h) { $('goal-reward').innerHTML = h; $('goal-reward')._h = h; }
  }

  // ---------------------------------------------------------- spark & fervor
  var sparkNode = null;
  function renderSpark() {
    var layer = $('spark-layer');
    if (s.spark > 0) {
      if (!sparkNode) {
        sparkNode = el('button', 'spark', '\u2726');
        sparkNode.title = L10N.t('A will-o\u2019-the-wisp! Click it.');
        sparkNode.addEventListener('mousedown', function (e) {
          e.preventDefault();
          var r = G.clickSpark(s);
          if (r) floater(e.clientX, e.clientY - 10, r.blessing.text, true);
          render();
        });
        layer.appendChild(sparkNode);
      }
      sparkNode.style.left = (8 + s.sparkX * 84) + '%';
      sparkNode.style.top = (18 + s.sparkY * 64) + '%';
      sparkNode.classList.toggle('fading', s.spark < 3);
    } else if (sparkNode) { sparkNode.remove(); sparkNode = null; }
    var fv = $('fervor');
    fv.classList.toggle('hidden', !(s.fervor > 0));
    if (s.fervor > 0) fv.textContent = L10N.t('Fervor \u00D72 \u00B7 ') + Math.ceil(s.fervor) + 's';
  }

  // ---------------------------------------------------------- ledger (production per minute)
  var history = [], lastHist = 0;
  function renderLedger() {
    var now = s.playTime;
    if (now - lastHist >= 1 || !history.length) {
      lastHist = now;
      history.push({ t: now, made: JSON.parse(JSON.stringify(s.made)), gathered: JSON.parse(JSON.stringify(s.gathered)) });
      while (history.length > 31) history.shift();
    }
    var first = history[0], last = history[history.length - 1], span = last.t - first.t;
    var parts = [];
    if (span >= 3) {
      ['lead', 'tin', 'iron', 'essence'].forEach(function (r) {
        if (!(s.made[r] > 0)) return;
        var perMin = Math.max(0, (last.made[r] - first.made[r]) / span * 60);
        parts.push('<span>' + icon(r) + ' ' + fmtRate(perMin) + L10N.t('/min</span>'));
      });
    }
    var h = parts.length ? L10N.t('<span class="lt">Ledger</span>') + parts.join('') : '';
    var L = $('ledger');
    if (L._h !== h) { L.innerHTML = h; L._h = h; }
  }

  // ---------------------------------------------------------- coach: the ONE thing to do next
  var TABNAME = { tool: L10N.t('Instruments'), appr: L10N.t('Apprentices'), book: L10N.t('Library') };
  var lastInput = 0;
  function nextAction() {
    var gt = goalTarget();
    // 1. the goal's purchase, if it can be afforded now
    if (gt.kind) {
      var ids = gt.id ? [gt.id] : Object.keys(defs(gt.kind));
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        if (!G.canBuy(s, gt.kind, id)) continue;
        var d = defs(gt.kind)[id], verb = gt.kind === 'appr' ? L10N.t('Hire') : gt.kind === 'book' ? L10N.t('Study') : L10N.t('Buy');
        var it = document.querySelector('#shop-list .item[data-kind="' + gt.kind + '"][data-id="' + id + '"] .buy');
        return { node: it, label: verb + L10N.t(' it!'), hint: verb.toLowerCase() + L10N.t(' the ') + d.name + L10N.t(' in the store') };
      }
    }
    // 1b. the goal asks to push the fire
    var gg = G.currentGoal(s);
    if (gg && gg.cond.stats && gg.cond.stats.pushed && vNodes[sel] && !s.vessels[sel].push && !(s.vessels[sel].cool > 0) && G.pushOn(s)) {
      return { node: vNodes[sel].querySelector('.push'), label: L10N.t('Push the fire!'), hint: L10N.t('push the fire on the alembic, and release it before it gets too hot') };
    }
    // 1c. the goal asks for a dream
    if (gg && gg.cond.stats && gg.cond.stats.dreams) {
      if (s.dream) return { node: $('dream-call'), label: L10N.t('Tell the dream'), hint: L10N.t('open the dream above the laboratory, and choose how to read it') };
      if (!gt.recipe && s.vessels.every(function (v) { return v.recipe === 'lead'; })) gt.recipe = 'tin';
    }
    // 2. a goal recipe that no alembic is set to
    if (gt.recipe && !s.vessels.some(function (v) { return v.recipe === gt.recipe; }) && vNodes[sel]) {
      var rt = vNodes[sel].querySelector('.rtab[data-rid="' + gt.recipe + '"]');
      if (rt && rt.style.display !== 'none') return { node: rt, label: L10N.t('Pick ') + resName(gt.recipe), hint: L10N.t('pick ') + resName(gt.recipe) + L10N.t(' on the alembic') };
    }
    // 3. an idle alembic (not tended by a Furnace Boy) that could be fired
    var st = G.stokers(s), k;
    for (k = st; k < s.vessels.length; k++) {
      var v = s.vessels[k];
      if (!v.running && G.affordableBatches(s, v.recipe) >= 1 && vNodes[k]) {
        var why = gt.kind ? L10N.t('more ') + shortOf(gt) : L10N.t('more metal');
        return { node: anchor(k), label: L10N.t('Click to fire!'), hint: L10N.t('click the alembic to fire it, for ') + why };
      }
    }
    // 4. an alembic (idle, or working by hand) whose next batch is short of something gatherable
    for (k = 0; k < s.vessels.length; k++) {
      var w = s.vessels[k];
      if (w.running && k < st) continue;
      var inp = B.recipes[w.recipe].in;
      // a click takes whatever is scarcest: the label stays general, the hint under the goal names what is short
      var lack = Object.keys(inp).filter(function (r) { return s.res[r] < inp[r] && G.gatherUnlocked(s, r); }).map(function (r) { return resName(r).toLowerCase(); }).join(L10N.t(' and '));
      if (lack && vNodes[k]) {
        return { node: anchor(k), label: L10N.t('Click to gather ingredients'), hint: L10N.t('click the alembic to gather ') + lack + (gt.kind ? L10N.t(', to make more ') + shortOf(gt) : '') };
      }
    }
    // 5. everything is ready and an alembic works by hand: nothing to click, say so
    for (k = st; k < s.vessels.length; k++) if (s.vessels[k].running) {
      return { node: null, hint: L10N.t('the next batch is ready: wait for the alembic to finish') };
    }
    return null;
  }
  // which resource the goal's purchase is short of, e.g. "lead"
  function shortOf(gt) {
    var id = gt.id || Object.keys(defs(gt.kind)).filter(function (x) { return G.isUnlocked(s, gt.kind, x); })[0];
    if (!id) return L10N.t('metal');
    var cost = G.costOf(s, gt.kind, id), miss = [];
    for (var r in cost) if (s.res[r] < cost[r]) miss.push(resName(r).toLowerCase());
    return miss.length ? miss.join(L10N.t(' and ')) : L10N.t('metal');
  }
  var coachNode = null;
  function renderDream() { $('dream-call').classList.toggle('hidden', !s.dream); }
  function renderCoach() {
    if (!coachNode) { coachNode = el('div', 'coach hidden'); document.body.appendChild(coachNode); }
    var a = nextAction();
    var early = s.goal <= 5;                                   // until the Furnace Boy is hired
    var idle = (Date.now() - lastInput) > 12000;               // later: only if the player seems stuck
    var show = a && a.node && a.node.offsetParent !== null && (early || idle) && $('modal').classList.contains('hidden') && (!tutCur || tutCur.id === 'alembic');
    $('goal-how').textContent = a ? '→ ' + a.hint : (!G.currentGoal(s) ? '' : (G.currentGoal(s).cond.stats || {}).dreams ? L10N.t('→ keep making tin: the dream will come') : L10N.t('→ wait, your workers are on it'));
    document.querySelectorAll('.coached').forEach(function (n) { if (!show || n !== a.node) n.classList.remove('coached'); });
    if (!show) { coachNode.classList.add('hidden'); return; }
    a.node.classList.add('coached');
    var r = a.node.getBoundingClientRect();
    if (coachNode._l !== a.label) { coachNode.textContent = a.label; coachNode._l = a.label; }
    coachNode.classList.remove('hidden');
    var cw = coachNode.offsetWidth, ch = coachNode.offsetHeight;
    var x = r.left + r.width / 2 - cw / 2, y = r.top - ch - 12, below = false;
    if (y < 6) { y = r.bottom + 12; below = true; }
    x = Math.max(6, Math.min(window.innerWidth - cw - 6, x));
    coachNode.style.left = x + 'px'; coachNode.style.top = y + 'px';
    coachNode.classList.toggle('below', below);
  }

  // ---------------------------------------------------------- the laboratory scene (grows as you buy)
  var VESSEL_TOOLS = [null, 'cucurbit', 'athanor', 'crucible'];
  var VSLOT = [{ x: 8 }, { x: 30 }, { x: 52 }, { x: 74 }];
  var WZONE = { digger: { x: 2, y: 3 }, gatherer: { x: 58, y: 3 }, boiler: { x: 58, y: 27 }, stoker: { x: 2, y: 27 } };
  var sceneKey = '', sceneToolLv = {};
  function renderScene() {
    var sc = $('scene');
    var nextAppr = Object.keys(B.apprentices).filter(function (k) { return !s.appr[k] && G.isUnlocked(s, 'appr', k); })[0];
    var key = s.vessels.length + '|' + JSON.stringify(s.appr) + '|' + nextAppr + '|' + VESSEL_TOOLS.map(function (t) { return t ? +G.isUnlocked(s, 'tool', t) : 1; }).join('') + '|' + Object.keys(B.books).filter(function (b) { return s.books[b]; }).join(',') + '|' + JSON.stringify(s.tools);
    if (key !== sceneKey) {
      sceneKey = key; sc.innerHTML = '';
      // apprentices: one medallion per trade with a count badge, in a tidy row
      ['gatherer', 'digger', 'boiler', 'stoker'].forEach(function (k, idx) {
        var n = s.appr[k] || 0;
        if (!n && k !== nextAppr) return;
        var grp = el('div', 'sc-group'); grp.style.left = VSLOT[idx].x + '%';
        var w = el('div', 'sc-worker' + (n ? '' : ' empty'), n ? (ITEM_GLYPH[k] || '\u263A') : '+'); w.dataset.id = k;
        w.title = n ? B.apprentices[k].name + ' \u00D7' + n : L10N.t('Hire a ') + B.apprentices[k].name + L10N.t(' in the store');
        grp.appendChild(w);
        if (n > 1) grp.appendChild(el('span', 'sc-count', '\u00D7' + n));
        grp.appendChild(el('span', 'sc-label', n ? B.apprentices[k].name : L10N.t('Hire one')));
        sc.appendChild(grp);
      });
      // instruments hang on the wall rack, with their level
      var rack = el('div', 'sc-rack');
      ['sickle', 'pick', 'saltpan', 'bellows', 'glassware', 'ironTools'].forEach(function (k) {
        var lv = s.tools[k] || 0; if (!lv || !B.tools[k]) return;
        var t = el('div', 'sc-tool' + (lv > (sceneToolLv[k] || 0) ? ' new' : ''), ITEM_GLYPH[k] || '\u2692'); t.dataset.id = k;
        sceneToolLv[k] = lv;
        t.title = B.tools[k].name + L10N.t(' level ') + lv;
        t.appendChild(el('span', 'sc-lv', String(lv)));
        rack.appendChild(t);
      });
      if (rack.childNodes.length) sc.appendChild(rack);
      // vessels and empty plots
      VSLOT.forEach(function (p, i) {
        var box;
        if (i < s.vessels.length) {
          box = el('div', 'sc-vessel', vesselSVG(i)); box.dataset.vi = i;
          box.title = (VESSEL_NAMES[i] || L10N.t('Vessel')) + L10N.t(': click to work it and see it up close on the left');
          box.addEventListener('mousedown', function (e) { e.preventDefault(); if (vNodes[i]) { select(i); smartClick(i, vNodes[i]); render(); } });
          box.appendChild(el('div', 'sc-steam'));
          // a plate behind it (outside the art's mask): highlight when selected, and the batch progress bar
          var plate = el('div', 'sc-plate', '<div class="sc-bar"><i></i></div>'); plate.dataset.vi = i; plate.style.left = p.x + '%';
          sc.appendChild(plate);
        } else {
          var t = VESSEL_TOOLS[i], open = t && G.isUnlocked(s, 'tool', t);
          box = el('div', 'sc-vessel empty' + (open ? ' open' : ''), '<span>' + (open ? B.tools[t].name + L10N.t('<br><small>build it in the store</small>') : '?') + '</span>');
        }
        box.style.left = p.x + '%';
        sc.appendChild(box);
      });
    }
    sc.querySelectorAll('.sc-vessel[data-vi]').forEach(function (b) {
      var k = +b.dataset.vi, v = s.vessels[k], rec = v && B.recipes[v.running ? v.cur : v.recipe];
      b.classList.toggle('running', !!(v && v.running));
      b.classList.toggle('pushed', !!(v && v.push)); b.classList.toggle('cracked', !!(v && v.cool > 0));
      b.style.setProperty('--heat', v ? v.heat.toFixed(2) : 0);
      b.classList.toggle('hot', !!(v && v.heat >= 0.7));
      var plate = sc.querySelector('.sc-plate[data-vi="' + k + '"]');
      if (plate) plate.classList.toggle('sel', k === sel && s.vessels.length > 1);
      if (plate) { plate.classList.toggle('pushed', !!(v && v.push)); plate.classList.toggle('hot', !!(v && v.push && v.heat >= 0.7)); }
      var bar = plate && plate.querySelector('.sc-bar i'); if (bar && v) bar.style.width = (v.running ? Math.min(100, v.t / rec.time * 100) : 0).toFixed(1) + '%';
    });
  }

  // ---------------------------------------------------------- the road to gold (always visible goal)
  var CHAIN = [
    { id: 'lead', name: L10N.t('Lead'), glyph: '\u2644', phase: L10N.t('Nigredo') },
    { id: 'tin', name: L10N.t('Tin'), glyph: '\u2643', phase: L10N.t('Nigredo') },
    { id: 'iron', name: L10N.t('Iron'), glyph: '\u2642', phase: L10N.t('Nigredo') },
    { id: 'copper', name: L10N.t('Copper'), glyph: '\u2640', phase: L10N.t('Albedo') },
    { id: 'quicksilver', name: L10N.t('Quicksilver'), glyph: '\u263F', phase: L10N.t('Albedo') },
    { id: 'silver', name: L10N.t('Silver'), glyph: '\u263D', phase: L10N.t('Albedo') },
    { id: 'gold', name: L10N.t('Gold'), glyph: '\u2609', phase: L10N.t('Rubedo') },
  ];
  var chainNodes = null;
  function renderChain() {
    var bar = $('chain');
    if (!chainNodes) {
      chainNodes = {};
      CHAIN.forEach(function (m, i) {
        if (i) bar.appendChild(el('span', 'clink', '\u2192'));
        var n = el('div', 'cmetal ' + m.id, '<span class="cg">' + m.glyph + '</span><span class="cn">' + m.name + '</span><span class="cs"></span>');
        bar.appendChild(n); chainNodes[m.id] = n;
      });
    }
    var nextFound = false;
    CHAIN.forEach(function (m) {
      var n = chainNodes[m.id], known = !!B.resources[m.id], made = known && s.made[m.id] > 0;
      var state = made ? 'made' : (!nextFound && known) ? 'next' : known ? 'later' : m.id === 'gold' ? 'goal' : 'locked';
      if (state === 'next') nextFound = true;
      if (n._st !== state) { n.className = 'cmetal ' + m.id + ' ' + state; n._st = state; }
      var sub = made ? fmt(s.res[m.id]) : state === 'next' ? (L10N.lang() === 'zh' ? '下一步' : 'next') : state === 'goal' ? L10N.t('the goal') : state === 'locked' ? L10N.t(m.phase) : '';
      var cs = n.querySelector('.cs');
      if (cs.textContent !== sub) cs.textContent = sub;
      n.title = made ? m.name + L10N.t(': you have ') + fmt(s.res[m.id]) :
        state === 'next' ? m.name + L10N.t(' is the next metal: follow the goals to make it.') :
        state === 'goal' ? L10N.t('Gold: the end of the Great Work.') :
        state === 'locked' ? m.name + L10N.t(' comes in the ') + m.phase + L10N.t(', the next chapter of the Great Work.') : m.name;
    });
  }

  // ---------------------------------------------------------- progressive reveal
  var planetsWereOn = null;
  var shownLead = 0;
  function renderCounter() {
    var target = s.res.lead;
    shownLead = Math.abs(target - shownLead) < 1 ? target : shownLead + (target - shownLead) * 0.3;
    $('counter-amt').textContent = fmt(shownLead);
    var h = history.length > 1 ? history : null, rate = 0;
    if (h) { var f = h[0], l = h[h.length - 1], span = l.t - f.t; if (span >= 3) rate = Math.max(0, (l.made.lead - f.made.lead) / span); }
    $('counter-rate').textContent = s.made.lead > 0 ? L10N.t('made per second: ') + (rate >= 10 ? fmt(rate) : rate.toFixed(1)) : L10N.t('click the alembic below');
  }
  function renderReveal() {
    var on = G.planetsOn(s);
    if (planetsWereOn === false && on) {
      toast(L10N.t('<b>The planets now turn above your furnace.</b> Each hour blesses one work \u00D7') + G.planetMult(s) + L10N.t(' (see the clock in the Laboratory).'));
      journal(L10N.t('With tin on the shelf, the sky begins to matter: every half minute, a new planet rules the lab.'));
    }
    planetsWereOn = on;
    $('clock').classList.toggle('hidden', !on);
    $('opus-btn').classList.toggle('hidden', !(s.made.tin > 0 || s.won));
    var canR = G.canRebirth(s), pend = G.pendingSalt(s);
    $('rebirth-btn').classList.toggle('hidden', !canR);
    if (canR) { var rl = L10N.t('\uD83D\uDD25 Calcinate (+') + pend + L10N.t(' salt)'); if ($('rebirth-btn')._l !== rl) { $('rebirth-btn').textContent = rl; $('rebirth-btn')._l = rl; } }
    $('salt-chip').classList.toggle('hidden', !s.meta.salt);
    if (s.meta.salt) { var sl = '\u00B7 \u2726 ' + s.meta.salt + L10N.t(' salt (\u00D7') + G.saltMult(s).toFixed(1) + ')'; if ($('salt-chip')._l !== sl) { $('salt-chip').textContent = sl; $('salt-chip')._l = sl; } }
    $('journal').classList.toggle('hidden', !(s.made.lead > 0));
    $('shelf-hint').classList.toggle('hidden', s.goal >= 6);
  }

  // ---------------------------------------------------------- optional art
  // Drop images into art/ (see ART_PROMPTS.md). Each one that exists replaces its placeholder shape;
  // missing files are simply ignored, so the game always runs.
  function loadArt() {
    var css = [], pending = 0, sheet = el('style'); document.head.appendChild(sheet);
    function put(file, rules) {
      ['png', 'jpg', 'jpeg', 'webp'].forEach(function (ext, n) {
        pending++;
        var img = new Image();
        img.onload = function () {
          if (rules._done) return; rules._done = true;
          var url = 'art/' + file + '.' + ext;
          css.push(rules.map(function (r) { return r.replace(/URL/g, 'url("' + url + '")'); }).join('\n'));
          sheet.textContent = css.join('\n');
          document.body.classList.add('has-art');
        };
        img.src = 'art/' + file + '.' + ext;
      });
    }
    put('background', ['body.has-art { background: linear-gradient(rgba(244,234,208,.55), rgba(220,200,150,.65)), URL center/cover fixed; }',
      '#scene { background: linear-gradient(rgba(250,243,225,.2), rgba(250,243,225,.2)), URL center 60% / cover; }']);
    ['alembic', 'cucurbit', 'athanor', 'crucible'].forEach(function (f, i) {
      put('vessel-' + f, ['.sc-vessel[data-vi="' + i + '"] svg { display: none; }',
        '.sc-vessel[data-vi="' + i + '"] { background: URL center bottom / auto 100% no-repeat; -webkit-mask-image: radial-gradient(ellipse 50% 50% at center, #000 62%, transparent 100%); mask-image: radial-gradient(ellipse 50% 50% at center, #000 62%, transparent 100%); }',
        '.vessel[data-vi="' + i + '"] .vart svg { display: none; }',
        '.vessel[data-vi="' + i + '"] .vart { background: URL center 58% / auto 150% no-repeat !important; border-radius: 0 !important; mix-blend-mode: multiply; -webkit-mask-image: radial-gradient(ellipse 50% 50% at center, #000 70%, transparent 100%); mask-image: radial-gradient(ellipse 50% 50% at center, #000 70%, transparent 100%); }',
        '.vessel[data-vi="' + i + '"] .vart::after { content: ""; }']);
    });
    Object.keys(B.apprentices).forEach(function (k) {
      var zoom = { digger: 150, boiler: 150 }[k] || 128;   // some portraits have a wider margin
      put('appr-' + k, ['.sc-worker[data-id="' + k + '"], .item[data-id="' + k + '"] .iglyph, .wrow[data-id="' + k + '"] .wpic { background: URL center 42% / ' + zoom + '% no-repeat; font-size: 0; display: block; }',
        '.item[data-id="' + k + '"] .iglyph { width: 52px; height: 52px; box-shadow: 0 0 0 2px var(--gold); }',
        '.item[data-id="' + k + '"] { grid-template-columns: 54px 1fr auto !important; }']);
    });
    Object.keys(B.tools).forEach(function (k) {
      put('tool-' + k, ['.item[data-id="' + k + '"] .iglyph { background: URL center/cover no-repeat; font-size: 0; width: 52px; height: 52px; border-radius: 8px; box-shadow: 0 0 0 1px var(--gold); }',
        '.item[data-id="' + k + '"] { grid-template-columns: 54px 1fr auto !important; }',
        '.sc-tool[data-id="' + k + '"] { background: URL center/cover no-repeat; font-size: 0; }', '.sc-tool[data-id="' + k + '"] .sc-lv { font-size: 10px; }']);
    });
    Object.keys(B.books).forEach(function (k) {
      put('book-' + k, ['.item[data-id="' + k + '"] .bglyph { background: URL center/cover no-repeat; font-size: 0; width: 56px; height: 56px; border-radius: 6px; box-shadow: 0 0 0 1px var(--gold); }']);
    });
    Object.keys(B.dreamers).forEach(function (k) { put('dream-' + k, ['.dream-doc[data-who="' + k + '"] { display: block; background: URL center/cover no-repeat; }']); });
    B.dreams.forEach(function (d) { put('dream-' + d.id, ['.dream-frame[data-dream="' + d.id + '"] { background: URL center/cover no-repeat; }', '.dream-frame[data-dream="' + d.id + '"] .dream-art { display: none; }']); });
    Object.keys(B.resources).forEach(function (r) {
      put('res-' + r, ['.icon.big.' + r + ', #resbar .icon.' + r + ' { background: URL center / contain no-repeat !important; clip-path: none !important; border: none !important; border-radius: 0 !important; color: transparent !important; mix-blend-mode: multiply; -webkit-mask-image: radial-gradient(circle at center, #000 55%, transparent 72%); mask-image: radial-gradient(circle at center, #000 55%, transparent 72%); }']);
    });
  }

  // ---------------------------------------------------------- tutorial: one spotlight at a time, when it matters
  var TUT_KEY = 'leadToGold.tutorial';
  var tutDone = {}; try { tutDone = JSON.parse(localStorage.getItem(TUT_KEY)) || {}; } catch (e) { tutDone = {}; }
  var TUT = [
    { id: 'alembic', target: '#main-vessel', side: 'right', title: L10N.t('Your alembic'),
      text: L10N.t('Click it. Each click gathers herbs and minerals, lights the fire and turns them into lead.'),
      when: function () { return true; }, until: function () { return s.made.lead > 0; } },
    { id: 'lead', target: '#counter', side: 'right', title: L10N.t('Lead is your money'),
      text: L10N.t('Everything you make is counted here. You spend lead to grow the laboratory.'),
      when: function () { return s.made.lead > 0; } },
    { id: 'goal', target: '#goal', side: 'below', title: L10N.t('The next goal'),
      text: L10N.t('Up here you always see what to do next. Each goal gives you a reward.'),
      when: function () { return tutDone.lead; } },
    { id: 'dream', target: '#dream-call', side: 'below', title: L10N.t('A dream is waiting'),
      text: L10N.t('Open it when you like: it does not run away. You choose how to read it, and each reading changes the laboratory for the rest of the chapter, for better and for worse.'),
      when: function () { return !!s.dream; } },
    { id: 'store', target: '#shop', side: 'left', title: L10N.t('The Store'),
      text: L10N.t('Each item says what it changes, before \u2192 after. Hand tools also help the apprentices of the same trade.'),
      when: function () { return !!document.querySelector('#shop-list .item, #shop-list .wrow'); } },
    { id: 'scene', target: '#scene', side: 'below', title: L10N.t('Your laboratory'),
      text: L10N.t('Everything you buy appears here; dashed spots show what comes next. Click a vessel to work it: the one you pick is shown up close on the left.'),
      when: function () { return G.apprTotal(s) > 0; } },
    { id: 'push', target: '#main-vessel .pushrow', side: 'right', title: L10N.t('Push the fire'),
      text: L10N.t('Three times faster, but the heat rises. The hotter it is, the more likely the glass cracks: the batch is lost and the vessel rests a while. Release it, let it cool, push again.'),
      when: function () { return G.pushOn(s); } },
    { id: 'chain', target: '#chain', side: 'below', title: L10N.t('The road to gold'),
      text: L10N.t('Each metal is made from the one before. Now pick Tin on an alembic: it needs lead and salt.'),
      when: function () { return !!s.books.liberJovis; } },
    { id: 'clock', target: '#clock', side: 'below', title: L10N.t('Planetary hours'),
      text: L10N.t('Every half minute a planet blesses one part of the work. Make the metal it favours while its hour lasts.'),
      when: function () { return G.planetsOn(s) && $('clock').offsetParent !== null; } },
  ];
  var tutCur = null, tutNodes = null;
  function tutOpen() { return !!tutCur; }
  function tutFinish() {
    if (!tutCur) return;
    tutDone[tutCur.id] = 1; try { localStorage.setItem(TUT_KEY, JSON.stringify(tutDone)); } catch (e) {}
    tutCur = null; tutNodes.hole.classList.add('hidden'); tutNodes.box.classList.add('hidden');
  }
  function renderTutorial() {
    if (!tutNodes) {
      tutNodes = { hole: el('div', 'tut-hole hidden'), box: el('div', 'tut-box hidden') };
      document.body.appendChild(tutNodes.hole); document.body.appendChild(tutNodes.box);
    }
    if (!$('modal').classList.contains('hidden')) { tutNodes.hole.classList.add('hidden'); tutNodes.box.classList.add('hidden'); return; }
    if (tutCur && tutCur.until && tutCur.until()) tutFinish();
    if (!tutCur) {
      tutCur = TUT.filter(function (t) { var n = document.querySelector(t.target); return !tutDone[t.id] && n && n.offsetParent !== null && t.when(); })[0] || null;
      if (!tutCur) return;
      var n = TUT.indexOf(tutCur) + 1;
      tutNodes.box.innerHTML = L10N.t('<div class="tut-step">Tip ') + n + L10N.t(' of ') + TUT.length + '</div><h3>' + tutCur.title + '</h3><p>' + tutCur.text + '</p>' +
        (tutCur.until ? '' : L10N.t('<button class="tut-ok">Got it</button>'));
      var ok = tutNodes.box.querySelector('.tut-ok'); if (ok) ok.onclick = tutFinish;
    }
    var t = document.querySelector(tutCur.target); if (!t) return;
    var r = t.getBoundingClientRect(), h = tutNodes.hole, b = tutNodes.box;
    h.classList.remove('hidden'); b.classList.remove('hidden');
    h.style.left = (r.left - 6) + 'px'; h.style.top = (r.top - 6) + 'px'; h.style.width = (r.width + 12) + 'px'; h.style.height = (r.height + 12) + 'px';
    var bw = b.offsetWidth, bh = b.offsetHeight, W = innerWidth, H = innerHeight, x, y;
    if (tutCur.side === 'right') { x = r.right + 18; y = r.top + 20; }
    else if (tutCur.side === 'left') { x = r.left - bw - 18; y = r.top + 40; }
    else { x = r.left + r.width / 2 - bw / 2; y = r.bottom + 16; if (y + bh > H - 8) y = r.top + 16; }
    b.style.left = Math.max(8, Math.min(W - bw - 8, x)) + 'px'; b.style.top = Math.max(8, Math.min(H - bh - 8, y)) + 'px';
  }

  // ---------------------------------------------------------- render
  function render() {
    renderReveal(); renderChain(); renderScene(); renderCounter(); renderRes(); renderShelf(); renderWorkers(); renderVessels(); renderShop(); renderGoal(); if (G.planetsOn(s)) renderClock(); renderSpark(); renderDream(); renderLedger(); renderCoach(); renderTutorial(); ambience();
  }

  // ---------------------------------------------------------- events from the game
  G.on(function (type, d) {
    if (type === 'crack') {
      var at = anchor(d.vi), name = VESSEL_NAMES[d.vi] || L10N.t('The vessel');
      burst(at, 22, 'boom'); floaterAt(at, L10N.t('CRACK!'), false);
      whoosh(0.8, 0.6); tone(70, 0.7, 'sawtooth', 0.08, 30); tone(1900, 0.15, 'square', 0.03, 600);
      var scn = $('scene'); scn.classList.remove('shake'); void scn.offsetWidth; scn.classList.add('shake');
      toast('<b>' + name + L10N.t(' cracked!</b> The batch is lost. The glass is mended in ') + B.push.crackSeconds + L10N.t(' s.'));
      journal(name + L10N.t(' split with a crack like a pistol shot. Too much fire.'));
      return;
    }
    if (type === 'done') {
      var c = vNodes[d.vi], nowT = Date.now();
      // fast, tended vessels would spam: show at most one floater per vessel every 1.2 s
      if (c && (!c._lastF || nowT - c._lastF > 1200)) {
        c._lastF = nowT;
        var parts = Object.keys(d.got).map(function (r) { return '+' + fmt(d.got[r]) + ' ' + resName(r).toLowerCase(); });
        floaterAt(anchor(d.vi), parts.join(', '), true);
        Object.keys(d.got).forEach(function (r) {
          if (r === 'essence') return;
          var to = r === 'lead' ? $('counter-amt') : (chainNodes && chainNodes[r]);
          flyTo(anchor(d.vi), to, r, Math.min(5, 2 + Math.floor(d.got[r] / 20)));
        });
        c.classList.remove('just-done'); void c.offsetWidth; c.classList.add('just-done');
      }
      Object.keys(d.got).forEach(popRes);
      if (!sfx._lastDone || nowT - sfx._lastDone > 1500) { sfx._lastDone = nowT; sfx.done(); }
      firstTimeLines(d);
    }
    if (type === 'fire' && !d.auto) sfx.fire();
    if (type === 'buy') { sfx.buy(); onBuyJournal(d); }
    if (type === 'goal') {
      sfx.goal();
      var rw = Object.keys(d.goal.reward).map(function (r) { return '+' + fmt(d.goal.reward[r]) + ' ' + resName(r).toLowerCase(); }).join(', ');
      toast(L10N.t('Goal complete: <b>') + d.goal.text + '</b>' + (rw ? ' \u00B7 ' + rw : ''));
      var gnode = $('goal'); gnode.classList.remove('flash'); void gnode.offsetWidth; gnode.classList.add('flash');
    }
    if (type === 'win') setTimeout(showWin, 600);
    if (type === 'discovery') {
      setTimeout(function () { tone(784, 0.3, 'triangle', 0.04); tone(1175, 0.4, 'triangle', 0.03); }, 200);
      toast(L10N.t('Discovery: <b>') + d.name + L10N.t('</b> \u00B7 alembics +') + Math.round(B.discoveryBonus * 100) + L10N.t('% faster'));
      journal(L10N.t('Discovery \u2014 ') + d.name + (L10N.lang() === 'zh' ? '：' : ': ') + d.desc.toLowerCase() + (L10N.lang() === 'zh' ? '。' : '.'));
    }
    if (type === 'dream') { tone(330, 1.6, 'sine', 0.05, 247); setTimeout(function () { tone(494, 1.8, 'sine', 0.03, 440); }, 350); journal(L10N.t('You slept badly. A dream is still with you.')); }
    if (type === 'dreamRead') { tone(392, 1.2, 'sine', 0.04, 523); journal(L10N.t('Dream \u2014 ') + d.dream.name + ': \u201C' + d.reading.text + '\u201D'); }
    if (type === 'spark') { tone(1318, 0.25, 'sine', 0.03); setTimeout(function () { tone(1760, 0.3, 'sine', 0.025); }, 120); }
    if (type === 'blessing') {
      sfx.goal();
      var gotTxt = Object.keys(d.got).map(function (r) { return '+' + fmt(d.got[r]) + ' ' + resName(r).toLowerCase(); }).join(', ');
      toast('<b>' + d.blessing.text + '</b>' + (gotTxt ? ': ' + gotTxt : ''));
      if (s.sparksCaught === 1) journal(L10N.t('A will-o\u2019-the-wisp rose from the coals. Your master spoke of such signs.'));
    }
  });

  var FIRSTS = {
    lead: L10N.t('The calx turns black and heavy. Saturn\u2019s metal: your first lead.'),
    tin: L10N.t('Out of the brine rises a pale, bright metal. Jupiter answers.'),
    iron: L10N.t('Red and stubborn, the iron of Mars is fixed at last.'),
  };
  function firstTimeLines(d) {
    for (var r in d.got) if (FIRSTS[r] && Math.abs(s.made[r] - d.got[r]) < 1e-9) journal(FIRSTS[r]);
  }
  function onBuyJournal(d) {
    var def = G.defOf(d.kind, d.id), lvl = G.levelOf(s, d.kind, d.id);
    if (d.kind === 'book') {
      journal(L10N.t('You study the ') + def.name + ': \u201C' + def.quote + '\u201D');
      if (def.effect === 'unlockRecipe') toast(L10N.t('New recipe: <b>') + B.recipes[def.target].name + '</b> (' + resName(def.target) + ')');
    } else if (lvl === 1) {
      var lines = {
        gatherer: L10N.t('A girl from the village agrees to pick herbs for a few lead coins.'),
        digger: L10N.t('A broad-shouldered lad starts breaking stone on the hillside.'),
        stoker: L10N.t('A Furnace Boy now feeds the fire and decants the alembic for you.'),
        boiler: L10N.t('An old salter sets his pans boiling by the door.'),
        cucurbit: L10N.t('A second vessel joins the first above the coals.'),
        athanor: L10N.t('The tower furnace is built. Its fire never sleeps.'),
        crucible: L10N.t('An iron crucible, forged from your own iron.'),
      };
      if (lines[d.id]) journal(lines[d.id]);
    }
  }

  // ---------------------------------------------------------- input
  document.addEventListener('mousedown', function () { lastInput = Date.now(); }, true);
  document.addEventListener('keydown', function (e) {
    lastInput = Date.now();
    if (film) { filmKey(e); return; }
    if (!$('modal').classList.contains('hidden')) { if (e.key === 'Escape') closeModal(); return; }
    if (e.repeat) return;
    if (e.key === ' ') { e.preventDefault(); if (G.fireAll(s)) render(); else smartClick(sel, vNodes[sel]); }   // same as clicking the alembic
    else if (e.key === 'p' || e.key === 'P') togglePush(sel);
    else if ((e.key === 'd' || e.key === 'D') && s.dream) showDream();
    else if (e.key === 'Escape') showMenu();
    else if (e.key === 'g' || e.key === 'G') showOpus();
  });
  $('fire-all').addEventListener('click', function () { if (G.fireAll(s)) render(); else sfx.no(); });
  document.querySelectorAll('.tab').forEach(function (b) {
    b.addEventListener('click', function () {
      tab = b.dataset.tab; shopKey = '';
      document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('active', x === b); });
      render();
    });
  });
  document.querySelectorAll('#buymode .bm').forEach(function (b) {
    b.addEventListener('click', function () {
      buyMode = b.dataset.n === 'max' ? 'max' : +b.dataset.n; shopKey = '';
      document.querySelectorAll('#buymode .bm').forEach(function (x) { x.classList.toggle('on', x === b); });
      render();
    });
  });
  $('menu-btn').addEventListener('click', showMenu);
  $('opus-btn').addEventListener('click', showOpus);
  $('rebirth-btn').addEventListener('click', showRebirth);

  // ---------------------------------------------------------- modal
  function modal(html, actions) {
    $('modal').classList.remove('dreaming');
    $('modal-body').innerHTML = html;
    var a = $('modal-actions'); a.innerHTML = '';
    (actions || [{ label: L10N.t('Close'), primary: true }]).forEach(function (ac) {
      var b = el('button', 'mbtn' + (ac.primary ? ' primary' : '') + (ac.danger ? ' danger' : ''), ac.label);
      b.addEventListener('click', function () { if (!ac.keep) closeModal(); if (ac.fn) ac.fn(); });
      a.appendChild(b);
    });
    $('modal').classList.remove('hidden');
  }
  function closeModal() { $('modal').classList.add('hidden'); $('modal').classList.remove('dreaming'); }

  // ---------------------------------------------------------- dreams
  // one line per effect, good ones first: what a reading does, in the words the rest of the game uses
  function readingEffects(rd) {
    var out = [], k, m = rd.mods || {};
    function pct(x) { return Math.round(Math.abs(x - 1) * 100) + '%'; }
    function put(good, t) { out.push({ good: good, t: t }); }
    if (L10N.lang() === 'zh') {
      if (rd.gift) put(true, '即刻：' + Object.keys(rd.gift).map(function (r) { return '+' + fmt(rd.gift[r]) + ' ' + resName(r).toLowerCase(); }).join('、'));
      if (rd.lose) put(false, '即刻：失去 ' + Math.round(rd.lose[Object.keys(rd.lose)[0]] * 100) + '% 的' + Object.keys(rd.lose).map(function (r) { return resName(r).toLowerCase(); }).join('、'));
      if (m.speed) put(m.speed > 1, '蒸馏瓶速度 ' + pct(m.speed) + (m.speed > 1 ? ' 提升' : ' 降低'));
      if (m.essence) put(m.essence > 1, '精华 ' + (m.essence > 1 ? '+' : '\u2212') + pct(m.essence));
      if (m.appr) put(m.appr > 1, '学徒采集 ' + pct(m.appr) + (m.appr > 1 ? ' 增多' : ' 减少'));
      if (m.planet) put(m.planet > 0, '行星加成 ' + (m.planet > 0 ? '+' : '\u2212') + Math.abs(m.planet));
      if (m.risk) put(m.risk < 1, '猛火炸裂率 ' + pct(m.risk) + (m.risk < 1 ? ' 降低' : ' 升高'));
      if (m.heat) put(m.heat > 1, '猛火升温 ' + pct(m.heat) + (m.heat > 1 ? ' 变慢' : ' 变快'));
      if (m.cool) put(m.cool < 1, '玻璃冷却 ' + pct(m.cool) + (m.cool < 1 ? ' 加快' : ' 减慢'));
      if (m.push) put(m.push > 1, '猛推倍率 \u00D7' + fmtMult(B.push.mult * m.push) + '（原 \u00D7' + B.push.mult + '）');
    } else {
      if (rd.gift) put(true, L10N.t('Now: ') + Object.keys(rd.gift).map(function (r) { return '+' + fmt(rd.gift[r]) + ' ' + resName(r).toLowerCase(); }).join(', '));
      if (rd.lose) put(false, L10N.t('Now: lose ') + Math.round(rd.lose[Object.keys(rd.lose)[0]] * 100) + L10N.t('% of your ') + Object.keys(rd.lose).map(function (r) { return resName(r).toLowerCase(); }).join(L10N.t(' and ')));
      if (m.speed) put(m.speed > 1, 'Alembics ' + pct(m.speed) + (m.speed > 1 ? ' faster' : ' slower'));
      if (m.essence) put(m.essence > 1, 'Essence ' + (m.essence > 1 ? '+' : '\u2212') + pct(m.essence));
      if (m.appr) put(m.appr > 1, 'Apprentices gather ' + pct(m.appr) + (m.appr > 1 ? ' more' : ' less'));
      if (m.planet) put(m.planet > 0, 'Planetary bonus ' + (m.planet > 0 ? '+' : '\u2212') + Math.abs(m.planet));
      if (m.risk) put(m.risk < 1, 'Pushed glass cracks ' + pct(m.risk) + (m.risk < 1 ? ' less' : ' more') + ' often');
      if (m.heat) put(m.heat > 1, 'A pushed fire heats ' + pct(m.heat) + (m.heat > 1 ? ' more slowly' : ' faster'));
      if (m.cool) put(m.cool < 1, 'The glass cools ' + pct(m.cool) + (m.cool < 1 ? ' faster' : ' more slowly'));
      if (m.push) put(m.push > 1, 'Pushing gives \u00D7' + fmtMult(B.push.mult * m.push) + ' instead of \u00D7' + B.push.mult);
    }
    out.sort(function (a, b) { return b.good - a.good; });
    return out.map(function (e) { return '<span class="fx ' + (e.good ? 'good' : 'bad') + '">' + (e.good ? '\u25B2 ' : '\u25BC ') + e.t + '</span>'; }).join('');
  }
  function fmtMult(x) { return String(Math.round(x * 10) / 10); }
  function dreamHead(d, body) { return '<div class="dream-head"><div class="dream-frame" data-dream="' + d.id + '"><div class="dream-art"></div></div><div><h1>' + d.name + '</h1>' + body + '</div></div>'; }
  function showDream() {
    var d = G.dreamOf(s.dream); if (!d) return;
    var who = B.dreamers[d.who];
    s.vessels.forEach(function (v, i) { if (v.push) G.setPush(s, i, false); });   // nobody watches the fire while you dream
    modal((s.stats.dreams ? '' : '<div class="dream-meet"><div class="dream-doc" data-who="' + d.who + '"></div><p class="dream-intro">' + who.intro + '</p></div>') + dreamHead(d, '<p class="dream-text">' + d.text + '</p>') +
      L10N.t('<p class="dream-ask">How do you read it?</p>') +
      d.readings.map(function (r, i) { return '<button class="reading" data-r="' + i + '"><b>' + r.text + '</b>' + readingEffects(r) + '</button>'; }).join('') +
      L10N.t('<p style="font-size:12px;color:#6b5640;margin:4px 0 0">The effect lasts for the whole chapter.</p>'), [{ label: L10N.t('Not now') }]);
    $('modal').classList.add('dreaming');
    document.querySelectorAll('.reading').forEach(function (b) {
      b.onclick = function () {
        var rd = G.readDream(s, +b.dataset.r); if (!rd) return;
        modal(dreamHead(d, '<p class="dream-text">\u201C' + rd.text + '\u201D</p>') + '<div class="dream-meet"><div class="dream-doc" data-who="' + d.who + L10N.t('"></div><div><p class="dream-say">The doctor writes it down. ') + rd.say + '</p><p>' + readingEffects(rd) + '</p></div></div>', [{ label: L10N.t('Wake up'), primary: true }]);
        $('modal').classList.add('dreaming');
        shopKey = ''; render();
      };
    });
  }
  function dreamNotebook() {
    if (!s.dreams.length) return '';
    return L10N.t('<h1 style="font-size:20px;margin-top:16px">The doctor\u2019s notebook ') + s.dreams.length + '/' + B.dreams.length + '</h1><ul class="goal-list">' +
      s.dreams.map(function (x) { var d = G.dreamOf(x.id), r = d.readings[x.r]; return '<li class="done">' + d.name + ' \u2014 \u201C' + r.text + '\u201D<br>' + readingEffects(r) + '</li>'; }).join('') + '</ul>';
  }
  $('dream-call').addEventListener('click', showDream);

  // The opening story: full-screen paintings with a slow camera, a trembling flame and one line each.
  // It opens on a title with a button because browsers allow music only after a click.
  var film = null;
  function showIntro() {
    if (film) return;
    var probe = new Image();
    probe.onload = function () { filmOpen(false); };
    probe.onerror = introText;                    // no paintings: the old text window
    probe.src = 'art/' + B.intro[0].file + '.jpeg';
  }
  function filmOpen(replay) {
    if (film) return;
    var n = el('div', ''); n.id = 'film';
    n.innerHTML = '<div class="film-stage"></div><div class="film-shade"></div>' +
      L10N.t('<div class="film-title"><h1>Lead to Gold</h1><p>The alchemist\u2019s story</p><button class="mbtn primary">Begin</button></div>') +
      '<div class="film-foot"><p class="film-text" aria-live="polite"></p><button class="mbtn primary film-go hidden"></button></div>' +
      L10N.t('<button class="film-skip">Skip \u203A</button>');
    document.body.appendChild(n);
    B.intro.forEach(function (sc) { new Image().src = 'art/' + sc.file + '.jpeg'; });
    film = { node: n, i: -1, timer: 0, at: Date.now(), replay: replay };
    n.querySelector('.film-skip').onclick = function (e) { e.stopPropagation(); filmClose(); };
    n.querySelector('.film-title button').onclick = function (e) { e.stopPropagation(); filmNext(); };
    n.querySelector('.film-go').onclick = function (e) { e.stopPropagation(); filmClose(); };
    n.onclick = function () { if (film && film.i >= 0 && film.i < B.intro.length - 1 && Date.now() - film.at > 500) filmNext(); };
  }
  function filmNext() {
    clearTimeout(film.timer);
    var i = ++film.i, sc = B.intro[i], n = film.node, stage = n.querySelector('.film-stage');
    if (!sc) { filmClose(); return; }
    film.at = Date.now();
    n.classList.add('playing');
    var old = stage.lastChild, cam = el('div', 'film-cam');
    cam.innerHTML = '<img alt="" src="art/' + sc.file + '.jpeg"><i style="left:' + sc.glow[0] + '%;top:' + sc.glow[1] + '%;width:' + sc.glow[2] + '%"></i>';
    stage.appendChild(cam);
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var tf = sc.cam.map(function (c) { return { transform: 'scale(' + c[0] + ') translate(' + c[1] + '%,' + c[2] + '%)' }; });
    cam.animate(still ? [tf[0], tf[0]] : tf, { duration: (sc.seconds || 12) * 1000 + 1500, easing: 'ease-in-out', fill: 'both' });
    cam.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1200, fill: 'both' });
    if (old) setTimeout(function () { old.remove(); }, 1300);
    var t = n.querySelector('.film-text'); t.textContent = sc.text;
    t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1400, delay: 500, fill: 'both' });
    if (sc.button) {
      n.classList.add('last');
      var go = n.querySelector('.film-go'); go.textContent = film.replay ? L10N.t('Back to the lab') : sc.button; go.classList.remove('hidden');
      n.querySelector('.film-skip').classList.add('hidden');
    }
    if (sc.seconds) film.timer = setTimeout(filmNext, sc.seconds * 1000);
  }
  function filmClose() {
    if (!film) return;
    var n = film.node; clearTimeout(film.timer); film = null; lastInput = Date.now();
    n.classList.add('leaving'); setTimeout(function () { n.remove(); }, 700);
    render();
  }
  function filmKey(e) {
    if (e.key === 'Escape') filmClose();
    else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); if (film.i < 0 || Date.now() - film.at > 500) filmNext(); }
  }

  function introText() {
    modal(L10N.t('<h1>Lead to Gold</h1>') +
      L10N.t('<p>Florence, 1503. Your master has died and left you his laboratory.</p>') +
      L10N.t('<p>Click the big alembic: it gathers herbs and minerals, lights the fire and turns them into lead. The red label always shows what to do next.</p>'),
      [{ label: L10N.t('Light the furnace'), primary: true }]);
  }

  function showMenu() {
    modal(L10N.t('<h1>Menu</h1>') +
      L10N.t('<div class="menu-row"><span>Sound effects</span><button class="small" id="m-sound">') + (s.settings.sound ? L10N.t('On') : L10N.t('Off')) + '</button></div>' +
      L10N.t('<div class="menu-row"><span>Music</span><button class="small" id="m-music">') + MUSIC_NAMES[s.settings.music || 'soft'] + '</button></div>' +
      L10N.t('<div class="menu-row"><span>Number format</span><button class="small" id="m-notation">') + (s.settings.notation === 'sci' ? L10N.t('Scientific (1.23e4)') : L10N.t('Short (12.3K)')) + '</button></div>' +
      '<div class="menu-row"><span>' + L10N.t('Language') + '</span><button class="small" id="m-lang" title="' + L10N.t('Switch language') + '">' + L10N.label() + '</button></div>' +
      L10N.t('<div class="menu-row"><span>Saved automatically every ') + B.autosaveSeconds + L10N.t(' s</span><button class="small" id="m-save">Save now</button></div>') +
      L10N.t('<div class="menu-row"><span>Time played</span><span>') + fmtTime(s.playTime) + '</span></div>' +
      L10N.t('<div class="menu-row"><span>Export / import save</span><span><button class="small" id="m-export">Export</button> <button class="small" id="m-import">Import</button> <button class="small" id="m-export-file">Export file</button> <button class="small" id="m-import-file">Import file</button></span></div>') +
      L10N.t('<div class="menu-row"><span>Tutorial tips</span><button class="small" id="m-tut">Show again</button></div>') +
      L10N.t('<div class="menu-row"><span>Opening story</span><button class="small" id="m-film">Watch</button></div>') +
      L10N.t('<div class="menu-row"><span>Start over</span><button class="small" id="m-reset" style="color:#8b2e1f">Reset save</button></div>') +
      L10N.t('<p style="font-size:12px;color:#6b5640;margin-top:14px">Lead to Gold \u00B7 prototype \u00B7 Nigredo chapter. Music: ') + B.music.tracks.map(function (t) { return '\u201C' + t.title + '\u201D'; }).join(L10N.t(' and ')) + L10N.t(' by RandomMind (CC0). Art generated with AI and edited for the game. Quotes adapted from public-domain translations of the Emerald Tablet and the Rosarium Philosophorum.</p>'),
      [{ label: L10N.t('Back to the lab'), primary: true }]);
    $('m-sound').onclick = function () { s.settings.sound = !s.settings.sound; this.textContent = s.settings.sound ? L10N.t('On') : L10N.t('Off'); };
    $('m-music').onclick = function () { s.settings.music = { soft: 'loud', loud: 'off', off: 'soft' }[s.settings.music || 'soft']; this.textContent = MUSIC_NAMES[s.settings.music]; };
    $('m-notation').onclick = function () { s.settings.notation = s.settings.notation === 'sci' ? 'short' : 'sci'; this.textContent = s.settings.notation === 'sci' ? L10N.t('Scientific (1.23e4)') : L10N.t('Short (12.3K)'); shopKey = ''; };
    $('m-lang').onclick = function () { save(); L10N.toggle(); };
    $('m-save').onclick = function () { save(); this.textContent = L10N.t('Saved \u2713'); };
    $('m-tut').onclick = function () { tutDone = {}; localStorage.removeItem(TUT_KEY); this.textContent = L10N.t('They will show again \u2713'); };
    $('m-film').onclick = function () { closeModal(); filmOpen(true); };
    $('m-export').onclick = function () {
      save();
      modal(L10N.t('<h1>Export save</h1><p>Copy this text somewhere safe.</p><textarea class="savebox" readonly>') + btoa(unescape(encodeURIComponent(JSON.stringify(s)))) + '</textarea>');
      var ta = document.querySelector('.savebox'); ta.focus(); ta.select();
    };
    $('m-import').onclick = function () {
      modal(L10N.t('<h1>Import save</h1><p>Paste a save text below.</p><textarea class="savebox" id="m-imp"></textarea>'), [
        { label: L10N.t('Cancel') },
        { label: L10N.t('Import'), primary: true, fn: function () {} , keep: true },
      ]);
      var btn = $('modal-actions').lastChild;
      btn.onclick = function () {
        try {
          var obj = JSON.parse(decodeURIComponent(escape(atob($('m-imp').value.trim()))));
          s = G.load(obj); afterLoad(); save(); closeModal(); toast(L10N.t('Save imported'));
        } catch (e) { btn.textContent = L10N.t('Invalid save'); }
      };
    };
    $('m-export-file').onclick = function () {
      save();
      var data = btoa(unescape(encodeURIComponent(JSON.stringify(s))));
      var blob = new Blob([data], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'lead-to-gold-save-' + new Date().toISOString().slice(0, 10) + '.txt';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    };
    var fileIn = el('input'); fileIn.type = 'file'; fileIn.accept = '.txt,.json,text/plain'; fileIn.style.display = 'none';
    document.body.appendChild(fileIn);
    $('m-import-file').onclick = function () { fileIn.click(); };
    fileIn.onchange = function () {
      var f = fileIn.files && fileIn.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var obj = JSON.parse(decodeURIComponent(escape(atob(String(rd.result).trim()))));
          s = G.load(obj); afterLoad(); save(); closeModal(); toast(L10N.t('Save imported'));
        } catch (e) { toast(L10N.t('Invalid save')); }
      };
      rd.readAsText(f);
      fileIn.value = '';
    };
    $('m-reset').onclick = function () {
      modal(L10N.t('<h1>Reset?</h1><p>This erases your laboratory and all progress. It cannot be undone.</p>'), [
        { label: L10N.t('Keep playing'), primary: true },
        { label: L10N.t('Erase everything'), danger: true, fn: function () { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(TUT_KEY); tutDone = {}; tutFinish(); s = G.create(); afterLoad(); save(); showIntro(); } },
      ]);
    };
  }

  function showOpus() {
    var phases = [
      { n: L10N.t('Nigredo'), c: '#241c16', t: L10N.t('Lead \u00B7 Tin \u00B7 Iron') },
      { n: L10N.t('Albedo'), c: '#f4f1e8', t: L10N.t('Copper \u00B7 Quicksilver \u00B7 Silver') },
      { n: L10N.t('Citrinitas'), c: '#d9a62b', t: L10N.t('The solar light') },
      { n: L10N.t('Rubedo'), c: '#9b2a1c', t: L10N.t('The Stone') },
    ];
    var done = s.goal, total = B.goals.length;
    var ph = phases.map(function (p, i) {
      var cls = i === 0 ? (s.won ? '' : 'current') : 'locked';
      var sub = i === 0 ? (s.won ? L10N.t('Complete') : Math.floor(done / total * 100) + '%') : L10N.t('Not yet written');
      return '<div class="phase ' + cls + '"><div class="disc" style="background:' + p.c + '"></div><div class="pn">' + p.n + '</div><div>' + p.t + '</div><div><i>' + sub + '</i></div></div>';
    }).join('');
    var gl = B.goals.map(function (g, i) {
      var cls = i < done ? 'done' : i === done ? 'now' : 'todo';
      return '<li class="' + cls + '">' + (i < done ? '\u2713 ' : i === done ? '\u25B8 ' : '\u00B7 ') + (i <= done ? g.text : '???') + '</li>';
    }).join('');
    var dl = (B.discoveries || []).map(function (d) {
      var has = !!s.discoveries[d.id];
      return '<li class="' + (has ? 'done' : 'todo') + '">' + (has ? '\u2726 ' + d.name + ' \u2014 ' : '\u00B7 ') + d.desc + '</li>';
    }).join('');
    var dc = G.discoveryCount(s);
    modal(L10N.t('<h1>The Great Work</h1><p>Four stages lead from black lead to the red Stone. You are in the first.</p>') +
      '<div class="phases">' + ph + '</div><ul class="goal-list">' + gl + '</ul>' +
      L10N.t('<h1 style="font-size:20px;margin-top:16px">Discoveries ') + dc + '/' + B.discoveries.length + '</h1>' +
      L10N.t('<p style="font-size:13px;margin-top:0">Each discovery makes every alembic ') + Math.round(B.discoveryBonus * 100) + L10N.t('% faster (now +') + Math.round(dc * B.discoveryBonus * 100) + L10N.t('%).</p>') +
      '<ul class="goal-list">' + dl + '</ul>' + dreamNotebook(), [{ label: L10N.t('Back to the lab'), primary: true }]);
  }

  function showOffline(sum) {
    var rows = Object.keys(sum.gained).map(function (r) { return '<tr><td>' + icon(r) + ' ' + resName(r) + '</td><td>+' + fmt(sum.gained[r]) + '</td></tr>'; }).join('');
    modal(L10N.t('<h1>While you were away</h1><p>You were gone for ') + fmtTime(sum.seconds) + (sum.capped ? L10N.t(' (the apprentices work at most ') + B.offlineCapHours + L10N.t(' hours without you)') : '') + L10N.t('. The workshop kept going:</p>') +
      (rows ? '<table>' + rows + '</table>' : L10N.t('<p><i>Nothing happened. Hire apprentices and Furnace Boys to keep working while you are gone.</i></p>')),
      [{ label: L10N.t('Back to work'), primary: true }]);
  }

  function showWin() {
    var rows = ['lead', 'tin', 'iron', 'essence'].map(function (r) { return '<tr><td>' + icon(r) + ' ' + resName(r) + L10N.t(' made</td><td>') + fmt(s.made[r]) + '</td></tr>'; }).join('');
    modal(L10N.t('<h1>The Nigredo is complete</h1>') +
      L10N.t('<p>The matter has been blackened, dissolved and fixed. Lead, tin and iron obey your fire. In the bottom of the vessel, for a moment, something white glimmers.</p>') +
      L10N.t('<p class="quote">\u201COur stone is the dragon that devours its own tail.\u201D</p>') +
      L10N.t('<table><tr><td>Time played</td><td>') + fmtTime(s.wonAt || s.playTime) + '</td></tr>' + rows +
      L10N.t('<tr><td>Apprentices</td><td>') + G.apprTotal(s) + L10N.t('</td></tr><tr><td>Gathers by hand</td><td>') + fmt(s.clicks) + '</td></tr></table>' +
      (s.meta.wins === 1 ? L10N.t('<p><b>New: Calcinate the workshop.</b> Burn everything down to ash and begin the Nigredo again, keeping <b>') + G.pendingSalt(s) + L10N.t(' Philosophical Salt</b>. Each salt makes your apprentices, vessels and hands ') + Math.round(B.rebirth.bonusPerSalt * 100) + L10N.t('% faster, forever. Every new run goes further.</p>')
        : L10N.t('<p>You can calcinate again for <b>+') + G.pendingSalt(s) + L10N.t(' salt</b>, or keep playing to make more essence first (more essence, more salt).</p>')) +
      L10N.t('<p style="font-size:13px;color:#6b5640">The next chapter, the <i>Albedo</i> (copper, quicksilver and silver), is not written yet.</p>'),
      [{ label: L10N.t('Keep playing') }, { label: L10N.t('Calcinate (+') + G.pendingSalt(s) + L10N.t(' salt)'), primary: true, fn: doRebirth }]);
  }
  function showRebirth() {
    var got = G.pendingSalt(s), after = s.meta.salt + got;
    modal(L10N.t('<h1>Calcinate the workshop?</h1>') +
      L10N.t('<p>Everything returns to ash: metals, apprentices, instruments, books and vessels. You start the Nigredo again from the first alembic.</p>') +
      L10N.t('<p>You keep <b>') + after + L10N.t(' Philosophical Salt</b> (+') + got + L10N.t(' now). Your whole workshop will work <b>\u00D7') + (1 + after * B.rebirth.bonusPerSalt).toFixed(1) + L10N.t('</b> as fast') + (s.meta.salt ? L10N.t(' (now \u00D7') + G.saltMult(s).toFixed(1) + ')' : '') + L10N.t('.</p>') +
      (function () {
        var nx = (B.rebirth.headStart || []).filter(function (h) { return h.after === s.meta.rebirths + 1; })[0];
        return nx ? L10N.t('<p><b>Ash memory:</b> from now on every run starts with a <b>') + G.defOf(nx.kind, nx.id).name + L10N.t('</b>.</p>') : '';
      })() +
      L10N.t('<p style="font-size:13px;color:#6b5640">Salt comes from all the essence made in this run: more essence before you calcinate means more salt. Discoveries and settings are kept.</p>'),
      [{ label: L10N.t('Not yet') }, { label: L10N.t('Calcinate'), primary: true, fn: doRebirth }]);
  }
  function doRebirth() {
    if (!G.canRebirth(s)) return;
    s = G.rebirth(s); afterLoad(); save();
    sfx.goal();
    toast(L10N.t('Calcinated. ') + s.meta.salt + L10N.t(' Philosophical Salt: everything works \u00D7') + G.saltMult(s).toFixed(1) + L10N.t(' as fast.'));
  }

  // ---------------------------------------------------------- save / load
  function save() {
    s.lastSaved = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { /* storage full or blocked */ }
  }
  function afterLoad() {
    vNodes = []; resNodes = {}; $('resbar').innerHTML = ''; seen = { tool: {}, appr: {}, book: {}, res: {} };
    shopKey = ''; lastPlanet = -1;
    // mark everything already unlocked as seen so it does not flash on load
    ['tool', 'appr', 'book'].forEach(function (k) { Object.keys(defs(k)).forEach(function (id) { if (G.isUnlocked(s, k, id)) seen[k][id] = 'aff'; }); });
    buildVessels(); renderJournal(); render();
  }
  // Scale the whole lab: up on big screens (designed for 1280x800), down on small
  // windows or a small itch.io embed (it stays usable down to about 1000x640).
  function fitScreen() {
    var app = $('app'), w = window.innerWidth, h = window.innerHeight;
    var z = Math.min(w / 1280, h / 800) >= 1 ? Math.min(w / 1280, h / 800, 1.8) : Math.min(1, w / 1000, h / 640);
    app.style.zoom = z;
    app.style.height = (window.innerHeight / z) + 'px';
  }
  window.addEventListener('resize', fitScreen);

  function boot() {
    fitScreen();
    var raw = null, obj = null;
    try { raw = localStorage.getItem(SAVE_KEY); obj = raw ? JSON.parse(raw) : null; }
    catch (e) {
      obj = null;
      // keep a copy of an unreadable save instead of overwriting it silently
      try { localStorage.setItem(SAVE_KEY + '.corrupt-' + Date.now(), raw); } catch (e2) { /* ignore */ }
    }
    s = G.load(obj);
    loadArt(); buildClock(); afterLoad();
    if (!obj || !obj.playTime) {                   // new game, or closed during the opening story
      journal(L10N.t('The furnace is cold. The shelf is empty. Begin.'));
      showIntro();
    } else {
      var away = (Date.now() - (s.lastSaved || Date.now())) / 1000;
      if (away > B.offlineMinSeconds) {
        var sum = G.offline(s, away);
        sum.capped = away > B.offlineCapHours * 3600;
        render(); showOffline(sum);
      }
    }
    // main loop. Wall-clock based: if the tab was throttled or the PC slept,
    // the missing time is simulated as offline time (capped in balance.js).
    var last = Date.now();
    setInterval(function () {
      var now = Date.now(), dt = (now - last) / 1000; last = now;
      if (film) return;                            // the laboratory waits while the story plays
      if (dt > 3) {
        var sum = G.offline(s, dt);
        if (dt > B.offlineMinSeconds) { sum.capped = dt > B.offlineCapHours * 3600; showOffline(sum); }
      } else G.tick(s, dt);
      if (!document.hidden) render();
    }, B.tickMs);
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    setInterval(save, B.autosaveSeconds * 1000);
    window.addEventListener('beforeunload', save);
    window.LTG = { state: function () { return s; }, save: save, game: G };   // for debugging in the console
  }
  boot();
})();
