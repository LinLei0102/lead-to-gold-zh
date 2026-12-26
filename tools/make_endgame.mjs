// 生成「点铅成金」残局存档（沿用游戏原生 localStorage 存档结构）
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + path.sep;
const B = require(ROOT + 'backup/orig/balance.js');
const G = require(ROOT + 'backup/orig/game.js');

const s = G.create();
s.goal = B.goals.length;
s.won = true;
s.wonAt = 5421;
s.playTime = 7200;
s.clicks = 412;
s.res = { herbs: 120000, minerals: 120000, salts: 120000, lead: 2500000, tin: 480000, iron: 190000, essence: 9600000 };
s.made = { herbs: 0, minerals: 0, salts: 0, lead: 2500000, tin: 480000, iron: 190000, essence: 9600000 };
s.gathered = { herbs: 120000, minerals: 120000, salts: 120000 };
s.tools = { sickle: 15, pick: 15, bellows: 10, glassware: 5, cucurbit: 1, saltpan: 15, athanor: 1, ironTools: 3, crucible: 1 };
s.appr = { gatherer: 15, digger: 15, stoker: 4, boiler: 15 };
for (const k of Object.keys(B.books)) s.books[k] = true;
s.stats = { fires: 260, boosted: 40, sparks: 12, pushed: 160, cracks: 2, dreams: 5 };
for (const d of B.discoveries) s.discoveries[d.id] = true;
s.dreams = B.dreams.map((d, i) => ({ id: d.id, r: i % d.readings.length }));
s.dream = 'dog';
s.dreamTimer = 10;
s.meta = { salt: 5, totalSalt: 5, rebirths: 5, wins: 1, bestWin: 5421 };
s.clock = 42;
s.spark = 8;
s.sparkX = 0.62;
s.sparkY = 0.34;
s.fervor = 22;
s.sparksCaught = 4;
s.journal = [
  'The furnace is cold. The shelf is empty. Begin.',
  'The calx turns black and heavy. Saturn’s metal: your first lead.',
  'The tower furnace is built. Its fire never sleeps.'
];
s.vessels = [
  { recipe: 'lead', cur: 'lead', running: true, t: 0.6, n: 6, push: false, heat: 0, cool: 0 },
  { recipe: 'tin', cur: 'tin', running: true, t: 1.4, n: 6, push: true, heat: 0.45, cool: 0 },
  { recipe: 'iron', cur: 'iron', running: false, t: 0, n: 0, push: false, heat: 0, cool: 0 },
  { recipe: 'tin', cur: 'tin', running: true, t: 2.1, n: 6, push: false, heat: 0, cool: 0 }
];
s.lastSaved = Date.now();

// 断言：所有目标、发现、配方、行星时均已解锁
if (s.goal !== B.goals.length) throw new Error('goal not complete');
if (Object.keys(s.discoveries).length !== B.discoveries.length) throw new Error('not all discoveries');
if (!G.canRebirth(s)) throw new Error('rebirth not available');
if (!G.planetsOn(s)) throw new Error('planets not on');
if (G.vesselCount(s) !== 4) throw new Error('vessel count mismatch');

const dir = ROOT + 'save/';
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(dir + 'endgame-1.0.json', JSON.stringify(s, null, 2) + '\n', 'utf-8');
const b64 = Buffer.from(JSON.stringify(s), 'utf-8').toString('base64');
fs.writeFileSync(dir + 'endgame-1.0.b64.txt', b64 + '\n', 'utf-8');

const importer = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>点铅成金 · 残局存档导入</title>
<style>
  body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; background: #241c16; color: #f4ead0; max-width: 720px; margin: 40px auto; padding: 0 20px; line-height: 1.7; }
  h1 { color: #e2c27a; border-bottom: 2px double #b8862b; padding-bottom: 10px; }
  code { background: #3a2e24; padding: 2px 6px; border-radius: 4px; color: #e2c27a; }
  button { font-size: 16px; padding: 10px 20px; margin: 8px 8px 8px 0; border: 1px solid #b8862b; border-radius: 5px; background: #b8862b; color: #241c16; cursor: pointer; font-weight: bold; }
  button.ghost { background: transparent; color: #e2c27a; }
  .note { background: #3a2e24; border-left: 4px solid #b8862b; padding: 12px 16px; margin: 18px 0; }
  #status { margin-top: 14px; font-weight: bold; color: #e2c27a; }
</style>
</head>
<body>
<h1>点铅成金 · 残局存档导入</h1>
<p>本页离线可用：一键把全解锁残局存档写入 <code>leadToGold.save.v2</code>，并切换为简体中文。</p>
<div class="note">
  <b>安全说明：</b>只写入专用存档位 <code>leadToGold.save.v2</code>，不删除、不覆盖任何其他 localStorage 键。<br>
  若你已有进度，请先在游戏「菜单 → 导出 / 导入存档」中导出备份；如需恢复，把备份文本粘回「导入」即可。
</div>
<script>
var SAVE_KEY = 'leadToGold.save.v2';
var LANG_KEY = 'leadToGold.lang';
var SAVE_B64 = ${JSON.stringify(b64)};
function install() {
  try {
    var backup = localStorage.getItem(SAVE_KEY);
    if (backup && !localStorage.getItem('leadToGold.backupBeforeEndgame')) {
      localStorage.setItem('leadToGold.backupBeforeEndgame', backup);
    }
    localStorage.setItem(SAVE_KEY, SAVE_B64 ? decodeURIComponent(escape(atob(SAVE_B64.trim()))) : '{}');
    localStorage.setItem(LANG_KEY, 'zh');
    document.getElementById('status').textContent = '导入成功！已写入残局存档并设为简体中文。';
    document.getElementById('go').style.display = 'inline-block';
  } catch (e) {
    document.getElementById('status').textContent = '导入失败：' + e.message + '（请通过本地 HTTP 服务打开，或允许本页使用 localStorage）';
  }
}
</script>
<button onclick="install()">写入残局存档</button>
<button id="go" class="ghost" style="display:none" onclick="location.href='../index.html'">进入游戏 →</button>
<p id="status"></p>
<p style="font-size:13px;color:#dcc896">存档内容：全部 25 项目标、8 本古籍、9 种器具、4 类学徒、4 座器皿、15 项发现、5 个梦境解读、行星时与炽热增益、可煅烧重生。进入游戏后可在「菜单 → Language / 语言」切回英文对照原文。</p>
</body>
</html>
`;
fs.writeFileSync(dir + 'import.html', importer, 'utf-8');
console.log('endgame save generated:', s.vessels.length, 'vessels,', s.goal, 'goals,', Object.keys(s.discoveries).length, 'discoveries, b64', b64.length, 'chars');
