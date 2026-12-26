import json, io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + os.sep
ZH = json.load(open(ROOT + 'tools/zh.json', encoding='utf-8'))

STATIC = {
    'Lead to Gold': '点铅成金',
    'I. Nigredo · ': '第一章 · ',
    'the Blackening': '黑化（Nigredo）',
    '🔥 Calcinate': '🔥 煅烧重生',
    '◉ The Great Work': '◉ 大功业',
    '☰ Menu': '☰ 菜单',
    'lead': '铅',
    'Click the alembic, or press ': '点击蒸馏瓶，或按 ',
    'Fire all idle ': '点燃全部空闲 ',
}

def jdump(obj, indent=2):
    return json.dumps(obj, ensure_ascii=False, indent=indent)

js = '''// =====================================================================
//  点铅成金 (Lead to Gold) — 简体中文语言层 / Simplified Chinese localization
//  由 tools/zh.json 与 tools/build_lang.py 生成，请勿手工编辑本文件。
//  英文模式逐字返回原版英文字符串；中文模式按精确键查表。
// =====================================================================
(function () {
  'use strict';
  var ZH = ''' + jdump(ZH) + ''';
  var STATIC = ''' + jdump(STATIC) + ''';
  var REV = {};
  Object.keys(ZH).forEach(function (k) { if (REV[ZH[k]] === undefined) REV[ZH[k]] = k; });
  // Longest-first phrase tables for composite runtime strings (e.g. journal lines assembled from several keys).
  var PHRASES = Object.keys(ZH).filter(function (k) { return k.length >= 8 && /[A-Za-z]/.test(k); }).sort(function (a, b) { return b.length - a.length; });
  var REV_PHRASES = Object.keys(REV).filter(function (k) { return k.length >= 4 && /[\u4e00-\u9fff]/.test(k); }).sort(function (a, b) { return b.length - a.length; });
  var CACHE = {};

  var KEY = 'leadToGold.lang';
  var lang = 'zh';
  try { var v = localStorage.getItem(KEY); if (v === 'en' || v === 'zh') lang = v; } catch (e) {}

  function t(s) {
    if (lang !== 'zh' || typeof s !== 'string') return s;
    if (ZH[s] !== undefined) return ZH[s];
    if (CACHE[s] !== undefined) return CACHE[s];
    var out = s;
    for (var i = 0; i < PHRASES.length; i++) {
      var k = PHRASES[i];
      if (out.indexOf(k) >= 0) out = out.split(k).join(ZH[k]);
    }
    CACHE[s] = out;
    return out;
  }
  function canonical(s) {
    if (typeof s !== 'string') return s;
    if (REV[s] !== undefined) return REV[s];
    var out = s;
    for (var i = 0; i < REV_PHRASES.length; i++) {
      var k = REV_PHRASES[i];
      if (out.indexOf(k) >= 0) out = out.split(k).join(REV[k]);
    }
    return out;
  }
  function trNode(v) {
    if (STATIC[v] !== undefined) return STATIC[v];
    if (ZH[v] !== undefined) return ZH[v];
    var a = v.trim();
    if (STATIC[a] !== undefined) return v.replace(a, STATIC[a]);
    if (ZH[a] !== undefined) return v.replace(a, ZH[a]);
    return v;
  }
  var SKIP = {
    'goal-text': 1, 'goal-how': 1, 'goal-reward': 1, 'counter-amt': 1,
    'counter-rate': 1, 'clock-now': 1, 'clock-effect': 1, 'clock-next': 1,
    'shop-list': 1, 'vessels': 1, 'scene': 1, 'workers': 1, 'ledger': 1,
    'journal': 1, 'spark-layer': 1, 'resbar': 1, 'main-vessel': 1
  };
  function walk(node) {
    if (node.nodeType === 3) {
      var nv = trNode(node.nodeValue);
      if (nv !== node.nodeValue) node.nodeValue = nv;
    } else if (node.nodeType === 1) {
      if (node.tagName === 'KBD' || SKIP[node.id]) return;
      ['title', 'aria-label', 'placeholder', 'alt'].forEach(function (a) {
        if (node.hasAttribute(a)) {
          var v = trNode(node.getAttribute(a));
          if (v !== node.getAttribute(a)) node.setAttribute(a, v);
        }
      });
      for (var i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i]);
    }
  }
  function applyStatic() {
    if (lang !== 'zh') return;
    document.title = trNode(document.title);
    var app = document.getElementById('app');
    if (app) walk(app);
    // CSS pseudo-element text (style.css: .item.goal-item::before { content: "goal" })
    var st = document.createElement('style');
    st.textContent = '.item.goal-item::before { content: "目标" !important; text-transform: none !important; }';
    document.head.appendChild(st);
  }
  window.L10N = {
    t: t,
    canonical: canonical,
    lang: function () { return lang; },
    label: function () { return lang === 'zh' ? '简体中文' : 'English'; },
    toggle: function () {
      try { localStorage.setItem(KEY, lang === 'zh' ? 'en' : 'zh'); } catch (e) {}
      location.reload();
    },
    applyStatic: applyStatic
  };
  applyStatic();
})();
'''

with io.open(ROOT + 'lang.js', 'w', encoding='utf-8', newline='\n') as f:
    f.write(js)
print('lang.js written:', len(js), 'bytes,', len(ZH), 'zh entries,', len(STATIC), 'static entries')
