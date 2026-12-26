// =====================================================================
//  LEAD TO GOLD — game.js
//  Pure game logic. No DOM here, so Node (sim.js) can run it too.
// =====================================================================
(function (root) {
  'use strict';
  var B = root.BALANCE || (typeof require !== 'undefined' ? require('./balance.js') : null);

  var SAVE_VERSION = 1;
  var RES = Object.keys(B.resources);

  // ---------- state ----------------------------------------------------
  function create() {
    var s = {
      saveVersion: SAVE_VERSION,
      res: {}, made: {}, gathered: {},
      tools: {}, appr: {}, books: {},
      vessels: [],
      goal: 0,
      clock: 0,            // game time that drives the planetary hours
      playTime: 0,         // seconds actually played (online)
      clicks: 0,
      won: false, wonAt: null,
      lastSaved: Date.now(),
      journal: [],
      settings: { sound: true, music: 'soft', notation: 'short' },
      sparkTimer: B.spark.firstDelay, spark: 0,   // spark: seconds left while visible (0 = none)
      sparkX: 0.5, sparkY: 0.5, fervor: 0, sparksCaught: 0,
      stats: { fires: 0, boosted: 0, sparks: 0, pushed: 0, cracks: 0, dreams: 0 }, discoveries: {},
      dreams: [],          // readings chosen in this run: [{ id, r }]
      dream: '', dreamTimer: 0,   // dream waiting to be told ('' = none), seconds before the next may come
      meta: { salt: 0, totalSalt: 0, rebirths: 0, wins: 0, bestWin: 0 },   // survives rebirth
    };
    RES.forEach(function (r) { s.res[r] = 0; s.made[r] = 0; s.gathered[r] = 0; });
    Object.keys(B.tools).forEach(function (k) { s.tools[k] = 0; });
    Object.keys(B.apprentices).forEach(function (k) { s.appr[k] = 0; });
    Object.keys(B.books).forEach(function (k) { s.books[k] = false; });
    syncVessels(s);
    return s;
  }

  // Deep-merge a save over a fresh state, so balance changes never break old saves.
  function load(obj) {
    var s = create();
    if (!obj || typeof obj !== 'object') return s;
    (function merge(dst, src) {
      Object.keys(src).forEach(function (k) {
        if (!(k in dst)) return;
        var d = dst[k], v = src[k];
        if (Array.isArray(d)) dst[k] = Array.isArray(v) ? v : d;
        else if (d && typeof d === 'object') { if (v && typeof v === 'object') merge(d, v); }
        else if (typeof v === typeof d || d === null) dst[k] = v;
      });
    })(s, obj);
    if (obj.discoveries && typeof obj.discoveries === 'object') {
      (B.discoveries || []).forEach(function (d) { if (obj.discoveries[d.id]) s.discoveries[d.id] = true; });
    }
    s.dreams = s.dreams.filter(function (d) { return d && dreamOf(d.id) && dreamOf(d.id).readings[d.r]; }).map(function (d) { return { id: d.id, r: d.r }; });
    if (!dreamOf(s.dream)) s.dream = '';
    s.vessels = s.vessels.filter(function (v) { return v && typeof v === 'object'; }).map(function (v) {
      var rec = B.recipes[v.recipe] ? v.recipe : 'lead';
      return { recipe: rec, cur: B.recipes[v.cur] ? v.cur : rec, running: !!v.running, t: +v.t || 0, n: +v.n || 0, push: false, heat: 0, cool: +v.cool || 0 };
    });
    syncVessels(s);
    s.saveVersion = SAVE_VERSION;
    return s;
  }

  function syncVessels(s) {
    var want = vesselCount(s);
    while (s.vessels.length < want) { var r0 = bestUnlockedRecipe(s); s.vessels.push({ recipe: r0, cur: r0, running: false, t: 0, n: 0, push: false, heat: 0, cool: 0 }); }
    if (s.vessels.length > want) s.vessels.length = want;
  }

  // ---------- conditions ------------------------------------------------
  function check(s, c) {
    if (!c) return true;
    var k;
    if (c.made) for (k in c.made) if ((s.made[k] || 0) < c.made[k]) return false;
    if (c.gathered) for (k in c.gathered) if ((s.gathered[k] || 0) < c.gathered[k]) return false;
    if (c.tools) for (k in c.tools) if ((s.tools[k] || 0) < c.tools[k]) return false;
    if (c.appr) for (k in c.appr) if ((s.appr[k] || 0) < c.appr[k]) return false;
    if (c.books) for (var i = 0; i < c.books.length; i++) if (!s.books[c.books[i]]) return false;
    if (c.apprTotal && apprTotal(s) < c.apprTotal) return false;
    if (c.vessels && vesselCount(s) < c.vessels) return false;
    if (c.clicks && s.clicks < c.clicks) return false;
    if (c.stats) for (k in c.stats) if ((s.stats[k] || 0) < c.stats[k]) return false;
    return true;
  }

  function apprTotal(s) { var t = 0; for (var k in s.appr) t += s.appr[k]; return t; }

  // ---------- derived stats ----------------------------------------------
  function planet(s) {
    var n = B.planets.length;
    var idx = Math.floor(s.clock / B.planetHourSeconds) % n;
    var into = s.clock % B.planetHourSeconds;
    return { idx: idx, planet: B.planets[idx], left: B.planetHourSeconds - into, frac: into / B.planetHourSeconds };
  }
  function planetMult(s) { return (s.books.astrolabe ? B.planetBonusAstrolabe : B.planetBonusBase) + dreamMod(s, 'planet'); }
  function planetsOn(s) { return check(s, B.planetsUnlock || {}); }
  function planetIs(s, effect, target) {
    if (!planetsOn(s)) return false;
    var p = planet(s).planet;
    return p.effect === effect && (target === undefined || p.target === target);
  }

  function vesselCount(s) {
    var n = B.baseVessels;
    for (var k in B.tools) if (B.tools[k].effect === 'vessel') n += (s.tools[k] || 0) * B.tools[k].value;
    return n;
  }
  function batchSize(s) {
    var n = B.baseBatch;
    for (var k in B.tools) if (B.tools[k].effect === 'batch') n += (s.tools[k] || 0) * B.tools[k].value;
    return n;
  }
  // v (optional): a vessel, so a pushed fire counts
  function speed(s, rid, v) {
    var m = 1;
    for (var k in B.tools) if (B.tools[k].effect === 'speed') m += (s.tools[k] || 0) * B.tools[k].value;
    for (k in B.books) if (B.books[k].effect === 'speedMult' && s.books[k]) m *= B.books[k].value;
    m *= 1 + discoveryCount(s) * (B.discoveryBonus || 0);
    m *= saltMult(s);
    var metal = Object.keys(B.recipes[rid].out)[0];
    if (planetIs(s, 'recipe', metal)) m *= planetMult(s);
    if (planetIs(s, 'speed')) m *= planetMult(s);
    if (s.fervor > 0) m *= B.spark.blessings[0].mult;
    if (v && v.push) m *= pushMult(s);
    m *= dreamMod(s, 'speed');
    return m;
  }
  // ---- rebirth
  function saltMult(s) { return 1 + (s.meta ? s.meta.salt : 0) * B.rebirth.bonusPerSalt; }
  function pendingSalt(s) { return Math.floor(Math.sqrt((s.made.essence || 0) / B.rebirth.saltDivisor)); }
  function canRebirth(s) { return s.meta.wins > 0 && pendingSalt(s) >= 1; }
  // Returns a fresh state that keeps salt, records, discoveries and settings.
  function rebirth(s) {
    var n = create(), got = pendingSalt(s);
    n.meta = JSON.parse(JSON.stringify(s.meta));
    n.meta.salt += got; n.meta.totalSalt += got; n.meta.rebirths++;
    n.settings = s.settings; n.discoveries = s.discoveries;
    n.stats = s.stats;
    headStart(n).forEach(function (h) { if (h.kind === 'tool') n.tools[h.id]++; else n.appr[h.id]++; });
    syncVessels(n); checkGoals(n);
    emit('rebirth', { salt: got, total: n.meta.salt });
    return n;
  }
  function headStart(s) { return (B.rebirth.headStart || []).filter(function (h) { return s.meta.rebirths >= h.after; }); }
  function essenceMult(s) {
    var m = 1;
    for (var k in B.books) if (B.books[k].effect === 'essenceMult' && s.books[k]) m *= B.books[k].value;
    if (planetIs(s, 'essence')) m *= planetMult(s);
    return m * dreamMod(s, 'essence');
  }
  function perClick(s, r) {
    var g = B.gather[r]; if (!g) return 0;
    var n = g.perClick, mult = 1;
    for (var k in B.tools) {
      var t = B.tools[k];
      if (t.effect === 'click' && t.target === r) n += (s.tools[k] || 0) * t.value;
      if (t.effect === 'clickMult') mult *= Math.pow(t.value, s.tools[k] || 0);
    }
    if (planetIs(s, 'clicks')) mult *= planetMult(s);
    if (r === 'herbs' && planetIs(s, 'herbs')) mult *= planetMult(s);
    return n * mult * saltMult(s);
  }
  function apprRate(s, r) {
    var total = 0;
    for (var k in B.apprentices) { var a = B.apprentices[k]; if (a.produces === r) total += a.rate * (s.appr[k] || 0); }
    var m = 1;
    for (k in B.books) if (B.books[k].effect === 'apprMult' && s.books[k]) m *= B.books[k].value;
    // hand tools also equip the apprentices who gather the same material
    for (k in B.tools) {
      var t = B.tools[k];
      if (t.apprBonus && t.target === r) m *= 1 + t.apprBonus * (s.tools[k] || 0);
      if (t.apprAll) m *= Math.pow(t.apprAll, s.tools[k] || 0);
    }
    if (planetIs(s, 'apprentices')) m *= planetMult(s);
    if (r === 'herbs' && planetIs(s, 'herbs')) m *= planetMult(s);
    m *= saltMult(s);
    return total * m * dreamMod(s, 'appr');
  }
  function stokers(s) { return Math.min(s.appr.stoker || 0, s.vessels.length); }

  // ---------- costs & purchases ------------------------------------------
  function defOf(kind, id) { return kind === 'tool' ? B.tools[id] : kind === 'appr' ? B.apprentices[id] : B.books[id]; }
  function levelOf(s, kind, id) { return kind === 'tool' ? s.tools[id] : kind === 'appr' ? s.appr[id] : (s.books[id] ? 1 : 0); }
  function maxOf(s, kind, id) {
    var d = defOf(kind, id);
    if (kind === 'book') return 1;
    if (kind === 'appr' && id === 'stoker') return Math.min(d.max, vesselCount(s));
    return d.max;
  }
  function costOf(s, kind, id) {
    var d = defOf(kind, id), lvl = levelOf(s, kind, id), g = d.growth || 1, out = {};
    for (var r in d.cost) out[r] = Math.ceil(d.cost[r] * Math.pow(g, lvl));
    return out;
  }
  function canAfford(s, cost) { for (var r in cost) if ((s.res[r] || 0) < cost[r]) return false; return true; }
  function pay(s, cost) { for (var r in cost) s.res[r] -= cost[r]; }
  function isUnlocked(s, kind, id) { return check(s, defOf(kind, id).unlock); }
  function isMaxed(s, kind, id) { return levelOf(s, kind, id) >= maxOf(s, kind, id); }
  function canBuy(s, kind, id) {
    return isUnlocked(s, kind, id) && !isMaxed(s, kind, id) && canAfford(s, costOf(s, kind, id));
  }

  function buy(s, kind, id) {
    if (!canBuy(s, kind, id)) return false;
    var d = defOf(kind, id);
    pay(s, costOf(s, kind, id));
    if (kind === 'tool') { s.tools[id]++; if (d.effect === 'vessel') syncVessels(s); }
    else if (kind === 'appr') s.appr[id]++;
    else {
      s.books[id] = true;
      if (d.effect === 'unlockRecipe') {
        // Point idle vessels that are still on the default recipe to nothing new: player chooses.
      }
      if (d.effect === 'win') {
        s.won = true; s.wonAt = s.playTime; s.meta.wins++;
        if (!s.meta.bestWin || s.playTime < s.meta.bestWin) s.meta.bestWin = s.playTime;
        emit('win', {});
      }
    }
    emit('buy', { kind: kind, id: id });
    checkGoals(s);
    return true;
  }

  // ---------- gathering --------------------------------------------------
  function gatherUnlocked(s, r) { return !!B.gather[r] && check(s, B.gather[r].unlock); }
  function gather(s, r) {
    if (!gatherUnlocked(s, r)) return 0;
    var n = perClick(s, r);
    add(s, r, n, true);
    s.clicks++;
    checkGoals(s);
    return n;
  }
  function add(s, r, n, byHand) {
    s.res[r] += n;
    if (B.resources[r].kind === 'material') s.gathered[r] += n;
    else s.made[r] += n;
  }

  // ---------- alembic ----------------------------------------------------
  function recipeUnlocked(s, rid) { return check(s, B.recipes[rid].unlock); }
  function bestUnlockedRecipe(s) {
    var best = 'lead';
    for (var rid in B.recipes) if (recipeUnlocked(s, rid)) best = rid;
    return best;
  }
  function setRecipe(s, vi, rid) {
    var v = s.vessels[vi];
    // While a batch is cooking, this sets the recipe of the NEXT batch.
    if (!v || !recipeUnlocked(s, rid)) return false;
    v.recipe = rid; return true;
  }
  function affordableBatches(s, rid) {
    var inp = B.recipes[rid].in, n = Infinity;
    for (var r in inp) n = Math.min(n, Math.floor((s.res[r] || 0) / inp[r]));
    return n;
  }
  function fire(s, vi, auto) {
    var v = s.vessels[vi];
    if (!v || v.running || v.cool > 0 || !recipeUnlocked(s, v.recipe)) return false;
    var n = Math.min(batchSize(s), affordableBatches(s, v.recipe));
    if (n < 1) return false;
    var inp = B.recipes[v.recipe].in;
    for (var r in inp) s.res[r] -= inp[r] * n;
    v.running = true; v.t = 0; v.n = n; v.cur = v.recipe;
    s.stats.fires++;
    if (planetIs(s, 'recipe', Object.keys(B.recipes[v.recipe].out)[0])) s.stats.boosted++;
    emit('fire', { vi: vi, auto: !!auto });
    return true;
  }
  // the gatherable material furthest from covering `batches` batches of a recipe (null: enough of all)
  function shortest(s, rid, batches) {
    var inp = B.recipes[rid].in, best = null, worst = 1;
    for (var r in inp) {
      if (!gatherUnlocked(s, r)) continue;
      var f = s.res[r] / (inp[r] * batches);
      if (f < worst) { worst = f; best = r; }
    }
    return best;
  }
  // One click on a vessel: light it if it can be lit, else gather what its next batch lacks.
  // Clicking never speeds up the cooking, and only handsPerSecond clicks a second gather.
  // did: 'fire' | 'gather' | 'tired' (clicking too fast) | 'wait' (working, next batch ready) | 'stuck'
  function handClick(s, vi) {
    var v = s.vessels[vi];
    if (!v) return { did: 'stuck' };
    if (!v.running && fire(s, vi)) return { did: 'fire' };
    var r = shortest(s, v.recipe, v.running ? batchSize(s) : 1);
    if (!r) return { did: v.running ? 'wait' : 'stuck' };
    if (hands(s) < 1) return { did: 'tired', r: r };
    s.hands = hands(s) - 1;
    return { did: 'gather', r: r, n: gather(s, r) };
  }
  function hands(s) { return s.hands === undefined ? B.handsPerSecond : s.hands; }
  // ---- risk: push the fire. Faster, but the heat rises, and a hot vessel may crack and lose its batch.
  function pushOn(s) { return check(s, B.push.unlock); }
  function setPush(s, vi, on) {
    var v = s.vessels[vi];
    if (!v || !pushOn(s) || (on && v.cool > 0)) return false;
    v.push = !!on; return true;
  }
  // chance per second of cracking at this heat (0..1)
  function crackRate(s, heat) { return B.push.risk * Math.pow(heat, B.push.curve) * dreamMod(s, 'risk'); }
  function pushMult(s) { return B.push.mult * dreamMod(s, 'push'); }
  function crack(s, vi) {
    var v = s.vessels[vi];
    v.running = false; v.t = 0; v.n = 0; v.push = false; v.heat = 0; v.cool = B.push.crackSeconds;
    s.stats.cracks++;
    emit('crack', { vi: vi });
  }
  function heatTick(s, vi, dt, offline) {
    var v = s.vessels[vi];
    if (v.cool > 0) v.cool = Math.max(0, v.cool - dt);
    if (offline) v.push = false;
    if (v.push && v.running) {
      v.heat = Math.min(1, v.heat + dt / (B.push.heatSeconds * dreamMod(s, 'heat')));
      if (Math.random() < crackRate(s, v.heat) * dt) crack(s, vi);
    } else v.heat = Math.max(0, v.heat - dt / (B.push.coolSeconds * dreamMod(s, 'cool')));
  }
  function fireAll(s) { var c = 0; for (var i = 0; i < s.vessels.length; i++) if (fire(s, i)) c++; return c; }

  function finish(s, vi) {
    var v = s.vessels[vi], rec = B.recipes[v.cur || v.recipe], got = {};
    for (var r in rec.out) {
      var n = rec.out[r] * v.n;
      if (r === 'essence') n *= essenceMult(s);
      add(s, r, n); got[r] = n;
    }
    if (v.push) s.stats.pushed++;
    v.running = false; v.t = 0; v.n = 0;
    emit('done', { vi: vi, got: got });
  }

  // ---------- dreams ------------------------------------------------------
  function dreamOf(id) { for (var i = 0; i < B.dreams.length; i++) if (B.dreams[i].id === id) return B.dreams[i]; return null; }
  function dreamRead(s, id) { return s.dreams.some(function (d) { return d.id === id; }); }
  // product of the chosen readings' effect on `key` (sum for 'planet')
  function dreamMod(s, key) {
    var add = key === 'planet', m = add ? 0 : 1;
    for (var i = 0; i < s.dreams.length; i++) {
      var x = (dreamOf(s.dreams[i].id).readings[s.dreams[i].r].mods || {})[key];
      if (x !== undefined) m = add ? m + x : m * x;
    }
    return m;
  }
  function dreamTick(s, dt, offline) {
    if (offline || s.dream) return;
    if (s.dreamTimer > 0) { s.dreamTimer -= dt; return; }
    for (var i = 0; i < B.dreams.length; i++) {
      var d = B.dreams[i];
      if (!dreamRead(s, d.id) && check(s, d.when)) { s.dream = d.id; emit('dream', { dream: d }); return; }
    }
  }
  function readDream(s, r) {
    var d = dreamOf(s.dream), rd = d && d.readings[r], k;
    if (!rd) return null;
    for (k in rd.lose || {}) s.res[k] -= s.res[k] * rd.lose[k];
    for (k in rd.gift || {}) add(s, k, rd.gift[k]);
    s.dreams.push({ id: d.id, r: r });
    s.dream = ''; s.dreamTimer = B.dreamGap; s.stats.dreams++;
    emit('dreamRead', { dream: d, reading: rd });
    checkGoals(s);
    return rd;
  }

  // ---------- spark -------------------------------------------------------
  function sparkTick(s, dt, offline) {
    if (s.fervor > 0) s.fervor = Math.max(0, s.fervor - dt);
    if (offline || !check(s, B.spark.unlock)) return;
    if (s.spark > 0) {
      s.spark -= dt;
      if (s.spark <= 0) { s.spark = 0; s.sparkTimer = rnd(B.spark.minDelay, B.spark.maxDelay); emit('sparkGone', {}); }
      return;
    }
    s.sparkTimer -= dt;
    if (s.sparkTimer <= 0) {
      s.spark = B.spark.life; s.sparkX = Math.random(); s.sparkY = Math.random();
      emit('spark', {});
    }
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clickSpark(s, pick) {
    if (!(s.spark > 0)) return null;
    s.spark = 0; s.sparkTimer = rnd(B.spark.minDelay, B.spark.maxDelay); s.sparksCaught++; s.stats.sparks++;
    var list = B.spark.blessings, tot = 0, i;
    for (i = 0; i < list.length; i++) tot += list[i].weight;
    var r = Math.random() * tot, b = list[0];
    for (i = 0; i < list.length; i++) { r -= list[i].weight; if (r <= 0) { b = list[i]; break; } }
    if (pick) for (i = 0; i < list.length; i++) if (list[i].id === pick) b = list[i];
    var got = {};
    if (b.id === 'fervor') s.fervor = b.seconds;
    if (b.id === 'essence') { got.essence = Math.max(b.min, Math.floor(s.res.essence * b.pct)); }
    if (b.id === 'harvest') for (var m in B.gather) if (gatherUnlocked(s, m)) got[m] = Math.max(b.min, Math.floor(apprRate(s, m) * b.seconds));
    for (var k in got) add(s, k, got[k]);
    var res = { blessing: b, got: got };
    emit('blessing', res);
    return res;
  }

  // ---------- time ---------------------------------------------------------
  function tick(s, dt, offline) {
    if (dt <= 0) return;
    s.clock += dt;
    if (!offline) s.playTime += dt;
    s.hands = Math.min(B.handsPerSecond, hands(s) + dt * B.handsPerSecond);
    sparkTick(s, dt, offline);
    dreamTick(s, dt, offline);
    // apprentices
    for (var r in B.gather) if (gatherUnlocked(s, r)) {
      var rate = apprRate(s, r);
      if (rate > 0) add(s, r, rate * dt);
    }
    // vessels
    var st = stokers(s);
    for (var i = 0; i < s.vessels.length; i++) {
      var v = s.vessels[i];
      heatTick(s, i, dt, offline);
      if (v.running) {
        v.t += dt * speed(s, v.cur, v);
        // fast vessels can finish several batches in one tick: carry the extra time over
        var guard = 0;
        while (v.running && v.t >= B.recipes[v.cur].time && guard++ < 1000) {
          var carry = (v.t - B.recipes[v.cur].time) / speed(s, v.cur, v);   // in real seconds
          finish(s, i);
          if (i < st && fire(s, i, true)) v.t = carry * speed(s, v.cur, v);
        }
      }
      if (!v.running && i < st) fire(s, i, true);
    }
    checkGoals(s);
  }

  // Offline: simulate in coarse steps, capped.
  function offline(s, seconds) {
    var cap = B.offlineCapHours * 3600;
    seconds = Math.max(0, Math.min(seconds, cap));
    var before = {}; RES.forEach(function (r) { before[r] = s.res[r]; });
    var quiet = muted; muted = true;
    s.vessels.forEach(function (v) { v.push = false; });   // nobody watches the fire while you are away
    var step = 1, left = seconds;
    while (left > 0) { var d = Math.min(step, left); tick(s, d, true); left -= d; }
    muted = quiet;
    var gained = {}; RES.forEach(function (r) { var g = s.res[r] - before[r]; if (g > 0.5) gained[r] = g; });
    return { seconds: seconds, gained: gained };
  }

  // ---------- discoveries ------------------------------------------------
  function discoveryCount(s) { var n = 0; for (var k in s.discoveries) if (s.discoveries[k]) n++; return n; }
  function checkDiscoveries(s) {
    var list = B.discoveries || [];
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (!s.discoveries[d.id] && check(s, d.cond)) { s.discoveries[d.id] = true; emit('discovery', d); }
    }
  }

  // ---------- goals --------------------------------------------------------
  function currentGoal(s) { return B.goals[s.goal] || null; }
  function checkGoals(s) {
    checkDiscoveries(s);
    var guard = 0;
    while (s.goal < B.goals.length && check(s, B.goals[s.goal].cond) && guard++ < 50) {
      var g = B.goals[s.goal];
      for (var r in g.reward) s.res[r] += g.reward[r];
      s.goal++;
      emit('goal', { goal: g, index: s.goal - 1 });
    }
  }

  // ---------- events ---------------------------------------------------------
  var listeners = [], muted = false;
  function on(fn) { listeners.push(fn); }
  function emit(type, data) { if (muted) return; for (var i = 0; i < listeners.length; i++) listeners[i](type, data); }

  var Game = {
    B: B, create: create, load: load, check: check, tick: tick, offline: offline,
    planet: planet, planetsOn: planetsOn, planetMult: planetMult, vesselCount: vesselCount, batchSize: batchSize, speed: speed,
    essenceMult: essenceMult, perClick: perClick, apprRate: apprRate, apprTotal: apprTotal, stokers: stokers,
    costOf: costOf, canAfford: canAfford, canBuy: canBuy, buy: buy, isUnlocked: isUnlocked, isMaxed: isMaxed,
    levelOf: levelOf, maxOf: maxOf, defOf: defOf,
    gather: gather, gatherUnlocked: gatherUnlocked,
    recipeUnlocked: recipeUnlocked, setRecipe: setRecipe, fire: fire, handClick: handClick, fireAll: fireAll, pushOn: pushOn, setPush: setPush, crackRate: crackRate, pushMult: pushMult, dreamOf: dreamOf, dreamMod: dreamMod, readDream: readDream, affordableBatches: affordableBatches,
    saltMult: saltMult, headStart: headStart, pendingSalt: pendingSalt, canRebirth: canRebirth, rebirth: rebirth,
    clickSpark: clickSpark, currentGoal: currentGoal, discoveryCount: discoveryCount, checkGoals: checkGoals, on: on,
    _setMuted: function (m) { muted = m; },
  };
  root.Game = Game;
  if (typeof module !== 'undefined') module.exports = Game;
})(typeof window !== 'undefined' ? window : globalThis);
