# 点铅成金（Lead to Gold）· 简体中文汉化版

> 一款以 1503 年佛罗伦萨为背景的炼金术增量游戏：从采集草药与矿石、点燃蒸馏瓶炼出铅开始，逐步解锁溶解、凝固、行星时、学徒、古籍与梦境，走完「黑化（Nigredo）」之章。

## 一、原版提取信息

- **上游地址**：<https://html-classic.itch.zone/html/21843843/index.html?v=1798087643>
- **提取日期**：2026-12-26
- **基线备份**：`backup/orig/`（原版文件逐字节保存，未作任何修改）
- **原版 MD5**：

| 文件 | MD5 | 大小 |
|---|---|---|
| `index.html` | `c555a9eb72fd19c9de8f2c6cd62dad28` | 3,325 B |
| `style.css` | `0504bdd4527b011b8bc359d3411d3f62` | 47,403 B |
| `balance.js` | `39e20a126ef5f8062bbc3a22444a67a0` | 24,503 B |
| `game.js` | `627b2473627c97bd797b40e1be2901ce` | 22,712 B |
| `ui.js` | `dab9adc6e5de4c1f3c77aabb9a7fb7ae` | 97,685 B |

- **完整资源清单**：`art/` 下 43 张 JPEG（背景、4 幅开场画作、4 种器皿、4 类学徒、9 种器具、8 本古籍、6 幅梦境、7 种资源图标），`music/` 下 4 个音频文件（`bards-tale` 与 `old-tower-inn` 各含 `.ogg`/`.mp3`）。全部本地化，运行时**不依赖任何外部网络请求**（已移除 itch.io 平台注入脚本 `static.itch.io/htmlgame.js`）。

## 二、运行

- **在线试玩（GitHub Pages）**：<https://linlei0102.github.io/lead-to-gold-zh/>
- **本地离线**：直接双击 `index.html` 即可离线游玩；若浏览器限制 `file://` 下的 localStorage，可在项目根目录启动任意静态服务，例如：

```bash
python -m http.server 8080
# 浏览器打开 http://127.0.0.1:8080/index.html
```

默认进入**简体中文**，标题定译为**《点铅成金》**。

## 三、简体中文汉化

- **路线**：路线 B（构建期源码补丁 + 双语精确词典）。源码中全部展示文本以 `L10N.t('原版英文')` 包装；中文模式按 `lang.js` 中的 466 条精确词典显示译文，英文模式逐字返回原版英文字符串。CSS 伪元素文本（`.item.goal-item::before`）由 `lang.js` 在中文模式注入覆盖规则译为「目标」。游戏 ID、存档键、配方键、数值逻辑、大数后缀均未改动。
- **中英切换**：点击右上角「☰ 菜单」→「语言」一栏的按钮（显示当前语言），即在简体中文 / English 间切换。切换前自动保存当前进度；入口位于设置面板内，不是画面角落浮动按钮。
- **术语表**：见 `glossary.md`。
- **存档文件导出增强**：原版仅提供文本复制式导出/导入；汉化版在「菜单 → 导出 / 导入存档」中复用原生存档序列化逻辑，新增「导出文件 / 导入文件」按钮（`.txt`），入口紧邻原有存档控件。
- **残局存档**：`save/endgame-1.0.json`（游戏原生 localStorage 存档结构）+ `save/import.html`（离线免安装导入页，双击即可一键写入）。
  - 内容：25 项目标、8 本古籍、9 种器具、4 类学徒、4 座器皿、15 项发现、5 个梦境解读、行星时与炽热状态、可煅烧重生。
  - 安全：只写 `leadToGold.save.v2`，不触碰其他 localStorage 键；导入前会自动把原存档另存至 `leadToGold.backupBeforeEndgame`。若已有进度，请先在游戏「菜单 → 导出 / 导入存档」导出备份，需要时粘回「导入」即可恢复。
  - 导入后默认简体中文，到「菜单 → 语言」可切回英文对照原文。
- **复现构建**（从 `backup/orig/` 干净重放）：

```bash
python tools/build_lang.py      # 由 tools/zh.json 生成 lang.js
python tools/patch_sources.py   # 回填 index.html / balance.js / ui.js
node tools/make_endgame.mjs     # 生成残局存档与导入页
cd tools && npm install && node verify.mjs   # 无头 Edge 全面板验证（需本机安装 Edge）
```

- **跟版步骤**：上游更新后，用 `backup/orig/` 与新版原版做 diff；把新增/改动的展示字符串补进 `tools/zh.json`，重跑上述四条命令，再跑 `verify.mjs` 确认中英往返与零漏译。若上游改动了 `balance.js` 的数字缩放或 `ui.js` 的复数拼接，需要同步调整 `tools/patch_sources.py` 中的对应覆盖段。

## 四、已知限制

- 六部拉丁古籍书名按术语表全部译为《朱庇特之书》《马尔斯之书》《翡翠石板》《哲学家玫瑰园》《哲学家集会》《黑化之作》，英文模式恢复拉丁原名；古典阶段名 `Albedo` 在括注中保留原文，`Nigredo` 等阶段名译作「黑化 / 白化 / 黄化 / 赤化」。
- 大数后缀 `K / M / B / T / Qa / Qi` 与快捷键字母（`Space`、`Esc`、`G`、`D`、`P`）按惯例保留原文。
- 语言切换通过重载页面完成，以重置所有 DOM 缓存与动态模板；切换前会自动保存，进度不会丢失。
- 原版 `ui.js` 的 `loadArt()` 会依次探测 `png/jpg/jpeg/webp` 四种扩展名，缺失探测会在控制台产生 404，属原版设计，不影响运行。

## 五、许可与致谢

原版未附独立许可文件。据游戏菜单署名：音乐由 **RandomMind** 创作（**CC0**）；美术由 AI 生成并为本作改编；古籍引言改写自《翡翠石板》与《哲学家玫瑰园》的公有领域译本。本仓库仅包含从公开 itch.io 页面提取的原版文件与简体中文汉化层，请尊重原作者权益；如原作者要求下架，请直接联系。
