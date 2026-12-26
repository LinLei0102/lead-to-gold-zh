# 术语表 · 点铅成金（Lead to Gold）

## 一、游戏名定译

| 原文 | 定译 | 说明 |
|---|---|---|
| Lead to Gold | **点铅成金** | 沿用「点石成金」的汉语成语结构，贴合炼金术题材；已统一用于页面标题、开场画面、README、残局存档导入页与验收报告。英文模式恢复原版名称。 |

## 二、绝对保留原文

- **存档键与程序标识**：`leadToGold.save.v2`、`leadToGold.lang`、`leadToGold.tutorial`、`BALANCE`、`Game`、`L10N`、`LTG`、所有资源/物品/书籍/梦境 ID（`herbs`、`sickle`、`liberJovis`、`dog` 等）。
- **大数与时间单位后缀**：`K` / `M` / `B` / `T` / `Qa` / `Qi`、`s`（秒）、`h` / `m`（英文模式）。
- **古典术语括注**：`Albedo`（「白化（Albedo）」括注中保留拉丁名，英文模式恢复原文）。
- **第三方署名与许可**：`RandomMind`、`CC0`、`AI`。
- **快捷键与按键名**：`Space`、`Esc`、`G`、`D`、`P`。

## 三、古籍书名定译表

六部拉丁古籍书名全部中文化，统一加书名号《》；英文模式逐字恢复原版拉丁文。译法与菜单版权行已有的《翡翠石板》《哲学家玫瑰园》保持一致，不重复造名。

| 拉丁原名 | 定译 | 备注 |
|---|---|---|
| `Liber Jovis` | 《朱庇特之书》 | Jovis = 朱庇特（木星）；书房首本典籍 |
| `Liber Martis` | 《马尔斯之书》 | Martis = 马尔斯（火星） |
| `Tabula Smaragdina` | 《翡翠石板》 | 与版权行 `Emerald Tablet` 定译统一 |
| `Rosarium Philosophorum` | 《哲学家玫瑰园》 | 与版权行定译统一 |
| `Turba Philosophorum` | 《哲学家集会》 | Turba 取「集会、众议」义 |
| `Opus Nigrum` | 《黑化之作》 | 呼应 `Nigredo` →「黑化」与 `The Great Work` →「大功业」；Buy 后通关 |

## 四、必译统一表

| 英文 | 中文 | 备注 |
|---|---|---|
| alembic | 蒸馏瓶 | 全篇统一；cucurbit → 葫芦瓶，athanor → 塔炉，crucible → 铁坩埚 |
| The Laboratory | 实验室 | |
| The Store | 商店 | |
| The Great Work | 大功业 | |
| Nigredo / Albedo / Citrinitas / Rubedo | 黑化 / 白化 / 黄化 / 赤化 | 首次提及可括注拉丁名 |
| Calcinate | 煅烧重生 | 按钮与事件统一 |
| Philosophical Salt | 哲人之盐 | |
| Apprentices | 学徒 | Furnace Boy → 炉童；Herb Gatherer → 草药采集者；Stone Digger → 碎石工；Brine Boiler → 煮盐工 |
| Essence | 精华 | |
| Herbs / Minerals / Salts | 草药 / 矿石 / 盐 | |
| Lead / Tin / Iron / Copper / Quicksilver / Silver / Gold | 铅 / 锡 / 铁 / 铜 / 水银 / 银 / 黄金 | |
| Calcination / Dissolution / Fixation | 煅烧 / 溶解 / 凝固 | |
| Planetary hours | 行星时 | 土星、木星、火星、太阳、金星、水星、月亮 |
| will-o'-the-wisp | 鬼火 | |
| Fervor | 炽热 | |
| The Doctor of Souls | 灵魂医师 | |
| Push the fire | 猛推炉火 | |
| Hire / Study / Buy | 雇佣 / 研读 / 购买 | |
| Fire / Tended / Working… | 点火 / 自动照看 / 烧炼中… | |
| Discovery | 发现 | |
| Goal complete | 目标达成 | |

## 五、标点与排版规范

- 译文统一使用全角中文标点（：，。、「」），但保留原版 HTML 标签、占位符、乘号 `×`、箭头 `→` 与数字格式。
- 古籍书名统一加书名号《》；引号统一为「」；仅 `Albedo` 等阶段名括注保留拉丁原文。
- 术语并列使用顿号 `、`，不使用连字符 `-`（避免与 id 掩码冲突）。
- 数字缩放规则同步中英双语：`Make 12 tin` → `Make 120 tin` / `制造 12 锡` → `制造 120 锡`；`balance.js` 的 `scaleMetals.text()` 已兼容两种前缀。
- 复数拼接不套用英文 `s`：中文使用「N 座蒸馏瓶」「N 本高阁之上的书」等中性量词，由 `L10N.lang()` 分支处理。

## 六、实现路线

**路线 B：构建期源码补丁 + 双语精确词典**。

- 所有展示字符串在源码中以 `L10N.t('原文')` 包装；中文模式查 `lang.js` 精确词典，英文模式逐字返回原版英文字符串。
- 存档内Journal条目以规范英文存储、渲染时按语言查表，保证中英切换不污染存档。
- 中英切换入口位于游戏「菜单」设置面板内，非角落浮动按钮；默认简体中文。
- CSS 伪元素展示文本（`style.css` 的 `.item.goal-item::before { content: "goal" }`）由 `lang.js` 在中文模式注入 `content: "目标"` 覆盖规则，英文模式维持原版。
