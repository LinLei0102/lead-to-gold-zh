import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + path.sep;
const EDGE = process.env.EDGE_PATH || undefined;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpeg': 'image/jpeg', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.json': 'application/json' };

function serve(dir0) {
  const dir = path.resolve(dir0);
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      let f = path.resolve(dir, u === '/' ? 'index.html' : '.' + u);
      if (!f.startsWith(dir)) { res.writeHead(403); res.end(); return; }
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

const endgame = fs.readFileSync(ROOT + 'save/endgame-1.0.json', 'utf-8');
const zhSrv = await serve(ROOT);
const enSrcSrv = await serve(ROOT + 'backup/orig/');
const baseUrl = 'http://127.0.0.1:' + zhSrv.address().port + '/index.html';
const origUrl = 'http://127.0.0.1:' + enSrcSrv.address().port + '/index.html';

const browser = await chromium.launch({ channel: 'msedge', executablePath: EDGE, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const errors = [];
const missing = new Set();
const missingLocalized = new Set();
ctx.on('page', p => {
  p.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  p.on('response', r => {
    if (r.status() >= 400) {
      const e = r.status() + ' ' + new URL(r.url()).pathname;
      missing.add(e);
      if (r.url().includes(':' + zhSrv.address().port)) missingLocalized.add(e);
    }
  });
  p.on('requestfailed', r => {
    const e = 'FAIL ' + new URL(r.url()).pathname;
    missing.add(e);
    if (r.url().includes(':' + zhSrv.address().port)) missingLocalized.add(e);
  });
});

async function open(url, lang, save) {
  const page = await ctx.newPage();
  let payload = null;
  if (save) { const o = JSON.parse(save); o.lastSaved = Date.now(); payload = JSON.stringify(o); }
  await page.addInitScript(([lang, save]) => {
    try {
      if (!sessionStorage.getItem('__l10n_init__')) {
        localStorage.setItem('leadToGold.lang', lang);
        if (save) localStorage.setItem('leadToGold.save.v2', save);
        else localStorage.removeItem('leadToGold.save.v2');
        localStorage.setItem('leadToGold.tutorial', JSON.stringify({ alembic: 1, lead: 1, goal: 1, dream: 1, store: 1, scene: 1, push: 1, chain: 1, clock: 1 }));
        sessionStorage.setItem('__l10n_init__', '1');
      }
    } catch (e) {}
  }, [lang, payload]);
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  return page;
}

async function visibleText(page) {
  return page.evaluate(() => {
    const out = [];
    function walk(n) {
      if (n.nodeType === 1 && (n.id === 'floaters' || n.id === 'toasts')) return;
      if (n.nodeType === 3) {
        const v = n.nodeValue.trim();
        if (v && n.parentElement && n.parentElement.offsetParent !== null) out.push(v);
      } else if (n.nodeType === 1) {
        for (const a of ['title', 'aria-label', 'placeholder', 'alt']) {
          const v = n.getAttribute(a);
          if (v && n.offsetParent !== null) out.push(v);
        }
        for (const c of n.childNodes) walk(c);
      }
    }
    walk(document.body);
    return { title: document.title, text: out.join('\n') };
  });
}

async function pseudoText(page) {
  return page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('*')) {
      if (el.offsetParent === null) continue;
      for (const p of ['::before', '::after']) {
        const c = getComputedStyle(el, p).content;
        if (c && c !== 'none' && c !== 'normal' && c !== '""' && c !== "''") out.push(c);
      }
    }
    return [...new Set(out)];
  });
}

function latinWords(text) {
  const words = text.match(/[A-Za-z][A-Za-z0-9'’.-]*/g) || [];
  return [...new Set(words)];
}

const WHITELIST = new Set([
  'K', 'M', 'B', 'T', 'Qa', 'Qi', 'h', 'm', 's', 'G', 'D', 'P', 'Esc', 'Space',
  'Nigredo', 'Albedo', 'RandomMind', 'CC0', 'AI',
  'Philosophical', 'Salt', 'English', 'Language'
]);

const reports = {};
const zh = await open(baseUrl, 'zh', endgame);
await zh.screenshot({ path: ROOT + 'tools/shot-zh-main.png' });
const zhMain = await visibleText(zh);

// Traverse panels
async function collectModal(page, selector, shot) {
  await page.click(selector);
  await page.waitForTimeout(400);
  await page.screenshot({ path: ROOT + 'tools/' + shot });
  const v = await visibleText(page);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  return v;
}
const zhOpus = await collectModal(zh, '#opus-btn', 'shot-zh-opus.png');
const zhMenu = await collectModal(zh, '#menu-btn', 'shot-zh-menu.png');
const zhDream = await collectModal(zh, '#dream-call', 'shot-zh-dream.png');
const zhRebirth = await collectModal(zh, '#rebirth-btn', 'shot-zh-rebirth.png');
// win modal via natural buy trigger
await zh.evaluate(() => {
  const s = window.LTG.state(); s.books.opusNigrum = false; s.won = false;
  window.LTG.game.buy(s, 'book', 'opusNigrum');
});
await zh.waitForTimeout(900);
await zh.screenshot({ path: ROOT + 'tools/shot-zh-win.png' });
const zhWin = await visibleText(zh);
await zh.keyboard.press('Escape');
await zh.waitForTimeout(200);

reports.zh = {};
for (const [k, v] of Object.entries({ main: zhMain, opus: zhOpus, menu: zhMenu, dream: zhDream, rebirth: zhRebirth, win: zhWin })) {
  reports.zh[k] = { title: v.title, latin: latinWords(v.text).filter(w => !WHITELIST.has(w)) };
}
reports.zh.title = zhMain.title;
const BOOK_ZH = ['《朱庇特之书》', '《翡翠石板》', '《马尔斯之书》', '《哲学家玫瑰园》', '《哲学家集会》', '《黑化之作》'];
const BOOK_EN = ['Liber Jovis', 'Tabula Smaragdina', 'Liber Martis', 'Rosarium Philosophorum', 'Turba Philosophorum', 'Opus Nigrum'];
reports.zh.books = BOOK_ZH.map(b => [b, zhMain.text.includes(b)]);
// Mid-game state so the goal-highlight badge (.item.goal-item::before) is present
const midObj = JSON.parse(endgame);
midObj.goal = 2; midObj.won = false;
midObj.made = { herbs: 0, minerals: 0, salts: 0, lead: 100, tin: 0, iron: 0, essence: 0 };
midObj.res = { herbs: 50, minerals: 50, salts: 0, lead: 20, tin: 0, iron: 0, essence: 0 };
for (const k in midObj.tools) midObj.tools[k] = 0;
for (const k in midObj.appr) midObj.appr[k] = 0;
for (const k in midObj.books) midObj.books[k] = false;
midObj.vessels = midObj.vessels.slice(0, 1);
const midSave = JSON.stringify(midObj);
const midZh = await open(baseUrl, 'zh', midSave);
reports.zh.pseudo = await pseudoText(midZh);
reports.zh.goalBadge = await midZh.evaluate(() => getComputedStyle(document.querySelector('.item.goal-item'), '::before').content);
await midZh.close();
reports.zh.allLatin = [...new Set([...Object.values(reports.zh).filter(x => x && x.latin).flatMap(x => x.latin), ...latinWords(reports.zh.pseudo.join(' '))])];

// English mode via same localized build (menu toggle)
await zh.click('#menu-btn');
await zh.waitForTimeout(250);
await zh.click('#m-lang');
await zh.waitForTimeout(900);
const enAfterToggle = await visibleText(zh);
const cjk = enAfterToggle.text.match(/[\u4e00-\u9fff]/g) || [];
reports.toggle = { lang: await zh.evaluate(() => localStorage.getItem('leadToGold.lang')), cjkCount: cjk.length, cjkStrings: enAfterToggle.text.split('\n').filter(x => /[\u4e00-\u9fff]/.test(x)).slice(0, 10), title: enAfterToggle.title };
await zh.click('#menu-btn');
await zh.waitForTimeout(250);
await zh.click('#m-lang');
await zh.waitForTimeout(900);
reports.toggle.roundTrip = await zh.evaluate(() => localStorage.getItem('leadToGold.lang'));
await zh.close();

// English localized build + original baseline comparison
const en = await open(baseUrl, 'en', endgame);
const orig = await open(origUrl, 'en', endgame);
const enText = await visibleText(en);
const origText = await visibleText(orig);
const enModal = await collectModal(en, '#menu-btn', 'shot-en-menu.png');
const origModal = await collectModal(orig, '#menu-btn', 'shot-orig-menu.png');
const norm = s => s.replace(/[0-9]+(?:\.[0-9]+)?/g, '#').replace(/\s+/g, ' ').trim();
const STATIC_ROWS = new Set(['Language', 'Switch language', 'English', 'Export file', 'Import file']);
const diffLines = (a, b) => {
  const A = a.split('\n').map(norm).filter(x => x && !STATIC_ROWS.has(x));
  const B = b.split('\n').map(norm).filter(x => x && !STATIC_ROWS.has(x));
  const sa = new Set(A), sb = new Set(B);
  return { onlyLocalized: [...sa].filter(x => !sb.has(x)).slice(0, 30), onlyOriginal: [...sb].filter(x => !sa.has(x)).slice(0, 30) };
};
const midEn = await open(baseUrl, 'en', midSave);
const midOrig = await open(origUrl, 'en', midSave);
const enBadge = await midEn.evaluate(() => getComputedStyle(document.querySelector('.item.goal-item'), '::before').content);
const origBadge = await midOrig.evaluate(() => getComputedStyle(document.querySelector('.item.goal-item'), '::before').content);
await midEn.close(); await midOrig.close();
const mainNorm = diffLines(enText.text, origText.text);
const menuNorm = diffLines(enModal.text, origModal.text);
reports.en = {
  title: enText.title,
  cjkCount: ((enText.text + enModal.text).match(/[\u4e00-\u9fff]/g) || []).length,
  mainNormalizedEqual: mainNorm.onlyLocalized.length === 0 && mainNorm.onlyOriginal.length === 0,
  menuNormalizedEqual: menuNorm.onlyLocalized.length === 0 && menuNorm.onlyOriginal.length === 0,
  titleEqualsOriginal: enText.title === origText.title,
  books: BOOK_EN.map(b => [b, enText.text.includes(b)]),
  goalBadgeEqualsOriginal: enBadge === origBadge,
  enGoalBadge: enBadge,
  origGoalBadge: origBadge,
  mainDiff: mainNorm,
  menuDiff: menuNorm,
};
await en.close(); await orig.close();

// Fresh start / intro film + static translations
const fresh = await open(baseUrl, 'zh', null);
const freshVis = await visibleText(fresh);
await fresh.screenshot({ path: ROOT + 'tools/shot-zh-intro.png' });
const filmImg = await fresh.locator('.film-stage img').count();
const filmTitle = await fresh.locator('.film-title h1').textContent().catch(() => '');
const beginText = await fresh.locator('.film-title button').textContent().catch(() => '');
await fresh.locator('.film-title button').click();
await fresh.waitForTimeout(700);
reports.fresh = { title: freshVis.title, filmImg, filmTitle, hasBegin: beginText, filmSkip: await fresh.locator('.film-skip').textContent().catch(() => ''), filmImgAfterBegin: await fresh.locator('.film-stage img').count(), filmLine: await fresh.locator('.film-text').textContent().catch(() => '') };
await fresh.close();

const freshEn = await open(baseUrl, 'en', null);
reports.freshEn = { filmTitle: await freshEn.locator('.film-title h1').textContent().catch(() => ''), filmSkip: await freshEn.locator('.film-skip').textContent().catch(() => '') };
await freshEn.close();

// File export round trip
const exp = await open(baseUrl, 'zh', endgame);
await exp.click('#menu-btn');
await exp.waitForTimeout(200);
const [dl] = await Promise.all([exp.waitForEvent('download'), exp.click('#m-export-file')]);
const dlPath = await dl.path();
const exported = fs.readFileSync(dlPath, 'utf-8');
const decoded = JSON.parse(Buffer.from(exported.trim(), 'base64').toString('utf-8'));
reports.fileExport = { filename: dl.suggestedFilename(), valid: decoded.goal === 25 && decoded.vessels.length === 4 };
await exp.close();

// save/import.html end-to-end (offline import page)
const imp = await ctx.newPage();
await imp.goto(baseUrl.replace('index.html', 'save/import.html'), { waitUntil: 'load' });
await imp.evaluate(() => localStorage.setItem('leadToGold.userMarker', 'keep-me'));
await imp.click('button:has-text("写入残局存档")');
await imp.waitForTimeout(200);
const impState = await imp.evaluate(() => ({
  status: document.getElementById('status').textContent,
  lang: localStorage.getItem('leadToGold.lang'),
  saved: !!localStorage.getItem('leadToGold.save.v2'),
  marker: localStorage.getItem('leadToGold.userMarker'),
  backup: !!localStorage.getItem('leadToGold.backupBeforeEndgame')
}));
await imp.click('#go');
await imp.waitForTimeout(600);
const impGame = await visibleText(imp);
reports.importPage = { ...impState, gameTitle: impGame.title, hasChineseGoal: impGame.text.includes('点击蒸馏瓶制造铅') || impGame.text.includes('煅烧重生') };
await imp.close();

reports.errors = errors;
reports.missingLocalized = [...missingLocalized].sort();
reports.missingBaselineCount = missing.size - missingLocalized.size;
console.log(JSON.stringify(reports, null, 2));
fs.writeFileSync(ROOT + 'tools/verify-report.json', JSON.stringify(reports, null, 2) + '\n', 'utf-8');
await browser.close();
zhSrv.close(); enSrcSrv.close();
