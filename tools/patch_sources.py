import sys, os, json
SKILL_SCRIPTS = os.environ.get('GAME_LOCALIZATION_SCRIPTS') or os.path.expanduser('~/.workbuddy/skills/game-localization/scripts')
sys.path.insert(0, SKILL_SCRIPTS)
import jslex

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + os.sep
ORIG = ROOT + 'backup/orig/'
ZH = json.load(open(ROOT + 'tools/zh.json', encoding='utf-8'))

def sub(src, old, new, tag):
    n = src.count(old)
    assert n == 1, ('override %s: expected 1 match, got %d' % (tag, n))
    return src.replace(old, new, 1)

# ---------------- balance.js overrides ----------------
def patch_balance(src):
    src = sub(src,
        r'''  function text(t, c) {   // "Make 15 tin" -> "Make 150 tin"
    return c && c.made ? t.replace(/^Make (\d+)/, function (_, n) { return 'Make ' + n * K; }) : t;
  }''',
        r'''  function text(t, c) {   // "Make 15 tin" -> "Make 150 tin" / "制造 15 锡" -> "制造 150 锡"
    return c && c.made ? t.replace(/^(Make|制造)\s*(\d+)/, function (_, verb, n) { return verb + ' ' + n * K; }) : t;
  }''', 'balance.scaleMetals.text')
    return src

# ---------------- ui.js overrides ----------------
def patch_ui(src):
    # 1) fmtTime localization
    src = sub(src,
        r'''    if (h) return h + 'h ' + m + 'm';''',
        r'''    if (h) return h + (L10N.lang() === 'zh' ? ' 小时 ' + m + ' 分' : 'h ' + m + 'm');''',
        'fmtTime')

    # 2) renderWorkers: plural-safe "tending N alembics"
    src = sub(src,
        r'''      var what = a.produces ? fmtRate(G.apprRate(s, a.produces)) + ' ' + resName(a.produces).toLowerCase() + '/s' : 'tending ' + Math.min(n, s.vessels.length) + ' alembic' + (n > 1 ? 's' : '');''',
        r'''      var what = a.produces ? fmtRate(G.apprRate(s, a.produces)) + ' ' + resName(a.produces).toLowerCase() + '/s'
        : L10N.lang() === 'zh' ? '照看 ' + Math.min(n, s.vessels.length) + ' 座蒸馏瓶'
        : 'tending ' + Math.min(n, s.vessels.length) + ' alembic' + (n > 1 ? 's' : '');''',
        'renderWorkers.what')

    # 3) nextLocked: plural-safe teaser
    src = sub(src,
        r'''    return ids.length + ' more ' + (kind === 'book' ? 'book' + (ids.length > 1 ? 's' : '') + ' on a high shelf' : kind === 'appr' ? 'apprentice' + (ids.length > 1 ? 's' : '') + ' looking for work' : 'instrument' + (ids.length > 1 ? 's' : '') + ' yet to be discovered') + '\u2026';''',
        r'''    if (L10N.lang() === 'zh') return '还有 ' + ids.length + (kind === 'book' ? ' 本高阁之上的书' : kind === 'appr' ? ' 名待雇学徒' : ' 件尚未发现的器具') + '\u2026';
    return ids.length + ' more ' + (kind === 'book' ? 'book' + (ids.length > 1 ? 's' : '') + ' on a high shelf' : kind === 'appr' ? 'apprentice' + (ids.length > 1 ? 's' : '') + ' looking for work' : 'instrument' + (ids.length > 1 ? 's' : '') + ' yet to be discovered') + '\u2026';''',
        'nextLocked')

    # 4) change(): separate resource id from display name so translated names never index recipes
    src = sub(src,
        r'''    var rid = (s.vessels[0] && s.vessels[0].recipe) || 'lead', metal = resName(Object.keys(B.recipes[rid].out)[0]).toLowerCase();''',
        r'''    var rid = (s.vessels[0] && s.vessels[0].recipe) || 'lead', mid = Object.keys(B.recipes[rid].out)[0], metal = resName(mid).toLowerCase();''',
        'change.mid')
    src = sub(src,
        r'''      var per = B.recipes[rid].out[metal] || 1;
      row(metal.charAt(0).toUpperCase() + metal.slice(1) + ' per firing', fmtN(G.batchSize(s) * per), fmtN(G.batchSize(c) * per));''',
        r'''      var per = B.recipes[rid].out[mid] || 1;
      row((L10N.lang() === 'zh' ? metal + ' 每次烧炼' : metal.charAt(0).toUpperCase() + metal.slice(1) + ' per firing'), fmtN(G.batchSize(s) * per), fmtN(G.batchSize(c) * per));''',
        'change.per')

    # 5) renderChain: 'next' is also a state token, handle display separately
    src = sub(src,
        r'''      var sub = made ? fmt(s.res[m.id]) : state === 'next' ? 'next' : state === 'goal' ? 'the goal' : state === 'locked' ? m.phase : '';''',
        r'''      var sub = made ? fmt(s.res[m.id]) : state === 'next' ? (L10N.lang() === 'zh' ? '下一步' : 'next') : state === 'goal' ? L10N.t('the goal') : state === 'locked' ? L10N.t(m.phase) : '';''',
        'renderChain.sub')

    # 6) journal: store canonical English in save, translate on render
    src = sub(src,
        r'''  function journal(text) {
    s.journal.push(text);''',
        r'''  function journal(text) {
    s.journal.push(L10N.canonical(text));''',
        'journal.push')
    src = sub(src,
        r'''    s.journal.slice(-3).forEach(function (t) { j.appendChild(el('div', '', t)); });''',
        r'''    s.journal.slice(-3).forEach(function (t) { j.appendChild(el('div', '', L10N.t(t))); });''',
        'renderJournal')

    # 7) natural punctuation for discovery journal line
    src = sub(src,
        r'''      journal('Discovery \u2014 ' + d.name + ': ' + d.desc.toLowerCase() + '.');''',
        r'''      journal('Discovery \u2014 ' + d.name + (L10N.lang() === 'zh' ? '：' : ': ') + d.desc.toLowerCase() + (L10N.lang() === 'zh' ? '。' : '.'));''',
        'discovery.journal')

    # 7b) studied book list: Chinese uses dunhao between translated titles
    src = sub(src,
        r'''      if (studied.length) list.appendChild(el('div', 'owned', 'Studied: ' + studied.map(function (id) { return B.books[id].name; }).join(', ')));''',
        r'''      if (studied.length) list.appendChild(el('div', 'owned', L10N.t('Studied: ') + studied.map(function (id) { return B.books[id].name; }).join(L10N.lang() === 'zh' ? '、' : ', ')));''',
        'studied.join')

    # 8) readingEffects: natural Chinese phrasing, English keeps original verbatim
    src = sub(src,
        r'''    if (rd.gift) put(true, 'Now: ' + Object.keys(rd.gift).map(function (r) { return '+' + fmt(rd.gift[r]) + ' ' + resName(r).toLowerCase(); }).join(', '));
    if (rd.lose) put(false, 'Now: lose ' + Math.round(rd.lose[Object.keys(rd.lose)[0]] * 100) + '% of your ' + Object.keys(rd.lose).map(function (r) { return resName(r).toLowerCase(); }).join(' and '));
    if (m.speed) put(m.speed > 1, 'Alembics ' + pct(m.speed) + (m.speed > 1 ? ' faster' : ' slower'));
    if (m.essence) put(m.essence > 1, 'Essence ' + (m.essence > 1 ? '+' : '\u2212') + pct(m.essence));
    if (m.appr) put(m.appr > 1, 'Apprentices gather ' + pct(m.appr) + (m.appr > 1 ? ' more' : ' less'));
    if (m.planet) put(m.planet > 0, 'Planetary bonus ' + (m.planet > 0 ? '+' : '\u2212') + Math.abs(m.planet));
    if (m.risk) put(m.risk < 1, 'Pushed glass cracks ' + pct(m.risk) + (m.risk < 1 ? ' less' : ' more') + ' often');
    if (m.heat) put(m.heat > 1, 'A pushed fire heats ' + pct(m.heat) + (m.heat > 1 ? ' more slowly' : ' faster'));
    if (m.cool) put(m.cool < 1, 'The glass cools ' + pct(m.cool) + (m.cool < 1 ? ' faster' : ' more slowly'));
    if (m.push) put(m.push > 1, 'Pushing gives \u00D7' + fmtMult(B.push.mult * m.push) + ' instead of \u00D7' + B.push.mult);''',
        r'''    if (L10N.lang() === 'zh') {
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
      if (rd.gift) put(true, 'Now: ' + Object.keys(rd.gift).map(function (r) { return '+' + fmt(rd.gift[r]) + ' ' + resName(r).toLowerCase(); }).join(', '));
      if (rd.lose) put(false, 'Now: lose ' + Math.round(rd.lose[Object.keys(rd.lose)[0]] * 100) + '% of your ' + Object.keys(rd.lose).map(function (r) { return resName(r).toLowerCase(); }).join(' and '));
      if (m.speed) put(m.speed > 1, 'Alembics ' + pct(m.speed) + (m.speed > 1 ? ' faster' : ' slower'));
      if (m.essence) put(m.essence > 1, 'Essence ' + (m.essence > 1 ? '+' : '\u2212') + pct(m.essence));
      if (m.appr) put(m.appr > 1, 'Apprentices gather ' + pct(m.appr) + (m.appr > 1 ? ' more' : ' less'));
      if (m.planet) put(m.planet > 0, 'Planetary bonus ' + (m.planet > 0 ? '+' : '\u2212') + Math.abs(m.planet));
      if (m.risk) put(m.risk < 1, 'Pushed glass cracks ' + pct(m.risk) + (m.risk < 1 ? ' less' : ' more') + ' often');
      if (m.heat) put(m.heat > 1, 'A pushed fire heats ' + pct(m.heat) + (m.heat > 1 ? ' more slowly' : ' faster'));
      if (m.cool) put(m.cool < 1, 'The glass cools ' + pct(m.cool) + (m.cool < 1 ? ' faster' : ' more slowly'));
      if (m.push) put(m.push > 1, 'Pushing gives \u00D7' + fmtMult(B.push.mult * m.push) + ' instead of \u00D7' + B.push.mult);
    }''',
        'readingEffects')

    # 9) Menu: language switch + file export/import (settings panel, next to existing save controls)
    src = sub(src,
        r'''      '<div class="menu-row"><span>Saved automatically every ' + B.autosaveSeconds + ' s</span><button class="small" id="m-save">Save now</button></div>' +''',
        r'''      '<div class="menu-row"><span>' + L10N.t('Language') + '</span><button class="small" id="m-lang" title="' + L10N.t('Switch language') + '">' + L10N.label() + '</button></div>' +
      '<div class="menu-row"><span>Saved automatically every ' + B.autosaveSeconds + ' s</span><button class="small" id="m-save">Save now</button></div>' +''',
        'menu.lang.row')
    src = sub(src,
        r'''      '<div class="menu-row"><span>Export / import save</span><span><button class="small" id="m-export">Export</button> <button class="small" id="m-import">Import</button></span></div>' +''',
        r'''      '<div class="menu-row"><span>Export / import save</span><span><button class="small" id="m-export">Export</button> <button class="small" id="m-import">Import</button> <button class="small" id="m-export-file">Export file</button> <button class="small" id="m-import-file">Import file</button></span></div>' +''',
        'menu.file.row')
    src = sub(src,
        r'''    $('m-save').onclick = function () { save(); this.textContent = 'Saved \u2713'; };''',
        r'''    $('m-lang').onclick = function () { save(); L10N.toggle(); };
    $('m-save').onclick = function () { save(); this.textContent = L10N.t('Saved \u2713'); };''',
        'menu.lang.handler')
    src = sub(src,
        r'''    $('m-reset').onclick = function () {''',
        r'''    $('m-export-file').onclick = function () {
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
    $('m-reset').onclick = function () {''',
        'menu.file.handler')
    return src

def wrap_literals(src, fn):
    ss, cs = jslex.scan(src)
    # Exclude non-display data tokens: balance.js resources[k].kind === 'metal'
    excluded = set()
    if fn == 'balance.js':
        excluded = {(39, 'metal'), (40, 'metal'), (41, 'metal')}
    edits = []
    counts = {}
    for l in ss:
        val = jslex.decode_js_string(l['raw'], l['quote'])
        try:
            val = val.encode('utf-16', 'surrogatepass').decode('utf-16')
        except UnicodeError:
            pass
        if val not in ZH:
            continue
        line = src[:l['start']].count('\n') + 1
        if (line, val) in excluded:
            continue
        # guard: do not re-wrap literals inserted by overrides (L10N.t('...'))
        if src[max(0, l['start'] - 10):l['start']].endswith('L10N.t('):
            continue
        edits.append((l['start'], l['end'], 'L10N.t(' + l['quote'] + l['raw'] + l['quote'] + ')'))
        counts[val] = counts.get(val, 0) + 1
    for start, end, repl in reversed(edits):
        src = src[:start] + repl + src[end:]
    return src, len(edits), counts

def main():
    # index.html: add lang.js, drop itch.io platform wrapper
    html = open(ORIG + 'index.html', encoding='utf-8').read()
    html = sub(html, '<script src="balance.js"></script>',
               '<script src="lang.js"></script>\n<script src="balance.js"></script>', 'index.lang.script')
    html = sub(html, '\n<script defer src="https://static.itch.io/htmlgame.js" type="text/javascript"></script>', '', 'index.drop.itch')
    open(ROOT + 'index.html', 'w', encoding='utf-8', newline='\n').write(html)

    # style.css & game.js unchanged
    for fn in ['style.css', 'game.js']:
        open(ROOT + fn, 'w', encoding='utf-8', newline='\n').write(open(ORIG + fn, encoding='utf-8').read())

    total = 0
    for fn in ['balance.js', 'ui.js']:
        src = open(ORIG + fn, encoding='utf-8').read()
        if fn == 'balance.js':
            src = patch_balance(src)
        else:
            src = patch_ui(src)
        src, n, counts = wrap_literals(src, fn)
        total += n
        print(fn, 'wrapped literals:', n, 'unique keys:', len(counts))
        open(ROOT + fn, 'w', encoding='utf-8', newline='\n').write(src)
    print('total wrapped:', total)
    # check unused dictionary keys
    all_src = open(ROOT + 'balance.js', encoding='utf-8').read() + open(ROOT + 'ui.js', encoding='utf-8').read()
    ss, _ = jslex.scan(all_src)
    def norm(v):
        try: return v.encode('utf-16', 'surrogatepass').decode('utf-16')
        except UnicodeError: return v
    wrapped = set(norm(jslex.decode_js_string(l['raw'], l['quote'])) for l in ss)
    unused = [k for k in ZH if k not in wrapped]
    print('dict keys not wrapped:', len(unused))
    for k in unused:
        print('  UNWRAPPED', repr(k))

if __name__ == '__main__':
    main()
