# 《问心秘境》统一游戏级视觉设计系统规范（UI Visual System v2.0）

> **设计派系**：**清雅留白派 · 宣纸云烟**（对标《绘真·妙笔千山》《鬼谷八荒》文人山水长卷审美）  
> **单一事实源（SSOT）权责划分**：  
> - [UI_UX_SPEC.md](file:///f:/AIGame/WenXinMiJing/docs/UI_UX_SPEC.md)：仅定义页面流转、信息架构、业务规则与交互流；  
> - **本文档（UI_VISUAL_SYSTEM.md）**：唯一权威定义画布适配、字体排版、色彩语义、通用组件与交互状态、切图与资产命名、交互动效、`z-index` 层级及全场景视觉接线标准；  
> - [WXMJ_ArtStyleGuide.md](file:///f:/AIGame/WenXinMiJing/docs/WXMJ_ArtStyleGuide.md)：仅定义手绘画风、AI 生成提示词规则、素材分层/抠图与入库 QA 标准。  
> **兼容性红线**：100% 兼容 F2 开发态可视化布局编辑器与元素覆写系统（[uiLayoutConfig.json](file:///f:/AIGame/WenXinMiJing/src/data/uiLayoutConfig.json)）。

---

## 一、画布与适配规范（Canvas & Responsive · 方案 A + 宗门 2b）

### 1.1 方案 A：固定逻辑画布 1600×900 等比居中缩放（唯一基准）
- **逻辑基准**：全游戏所有场景、弹窗、宗门建筑精灵、多边形轮廓、F2 坐标系统统一以 **`1600×900`（`16:9`，`--stage-w` / `--stage-h`）** 为唯一坐标系。
- **缩放公式**：`scale = Math.min(vw / 1600, vh / 900)`，舞台 `.wxmj-stage` 固定 `1600px × 900px`，以 `transform: translate(-50%, -50%) scale(var(--wxmj-stage-scale))` 居中缩放；运行时由 `ViewportStage` 实时写入 `document.documentElement.style` 的 `--wxmj-stage-scale`，并监听 `window.resize` + `visualViewport.resize`。
- **宣纸云烟装裱外延**：外层 `.wxmj-viewport` 占满 `100vw × 100vh`，以宣纸底色 + 淡墨云烟径向渐层 + 细框装裱阴影承托舞台，**禁止生硬纯黑边**；极端小窗/竖屏时底部显示可点击关闭的 `.wxmj-viewport-hint` 轻提示，不阻塞底部点击。
- **零视口单位红线**：舞台内部（`.wxmj-app` 及其全部场景/弹窗/组件）**严禁 `vw` / `vh` 单位与视口宽高 `@media` 断点**，一律使用基于 `1600×900` 的固定逻辑像素或百分比；仅 `.wxmj-viewport`、`.wxmj-dev-editor` 与 `.ink-tooltip.is-portal` 面向真实浏览器视口。保留 `@media (prefers-reduced-motion: reduce)` 无障碍降级。
- **目标分辨率矩阵**（`scale` / 居中留白）：

| 视口 | `scale` | 缩放后尺寸 | 居中偏移 `(offsetX, offsetY)` | 提示 |
| :--- | :---: | :---: | :---: | :--- |
| `1280×720` | `0.8` | `1280×720` | `(0, 0)` | 无 |
| `1366×768` | `0.8533` | `1365.33×768` | `(0.33, 0)` | 无 |
| `1440×1050` | `0.9` | `1440×810` | `(0, 120)` | 无 |
| `1920×1080` | `1.2` | `1920×1080` | `(0, 0)` | 无 |
| `2560×1440` | `1.6` | `2560×1440` | `(0, 0)` | 无 |
| `3840×2160` | `2.4` | `3840×2160` | `(0, 0)` | 无 |
| `2560×1080` (21:9) | `1.2` | `1920×1080` | `(320, 0)` | 无 |
| `800×450` | `0.5` | `800×450` | `(0, 0)` | `isCompactWarning=true` |
| `480×800` (竖屏) | `0.3` | `480×270` | `(0, 265)` | `isPortrait=true, isCompactWarning=true` |

> 非法/非正数入参（`0×0` / `NaN` / `Infinity`）安全回退 `scale = 1, offset = (0, 0)`；`getCurrentStageScale()` 读取 `--wxmj-stage-scale` 且严格 `> 0`，供开发态元素拖拽 `offsetX/offsetY` 除以缩放系数换算回逻辑坐标。

### 1.2 场景配额与宗门 2b 常驻分栏
1. **战斗场景**：`.wxmj-scene` 占满 `100% (900px)`，顶栏约 `52px`，`.ink-stage-panel` 自适应填充中间约 `592px`，`.combat-bottom-dock` 固定 `height: 256px`、`grid-template-columns: 260px 1fr 488px`（当前属性 / 灵技施放 / 12 格行囊），内部主体 `overflow-y: auto`，零裁剪。
2. **宗门 2b**：右侧「内门弟子名册」恢复 `320px` 常驻分栏（`.sect-roster-col: flex: 0 0 320px; width: 320px; height: 100%; position: relative; z-index: 2;`），头像 `54px`、姓名 `14px` 保证弟子全名无截断；左侧剩余 `1280×900` 区域由 `.sect-map-stage` 以柔和宣纸留白过渡底色承载 `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid meet">`，按 `contain` 完整缩放 `1600×900` 长卷（等效缩放 `0.8` → `1280×720` 居中），5 座建筑零裁切，静心观蒲团拖拽、建筑点击与 F2 轮廓拖拽（`getScreenCTM`）全部正常。
3. **弹窗安全区与弟子面板统一尺寸**：常规居中模态弹窗统一 `width: 1080px`（窄版 `540px`、词典 `880px`、宝肆 `940px`）、`max-width: 1360px`、`max-height: 820px`；`DisciplePanel` 无论从宗门、前院待选、整备、探索还是战斗打开，外框均锁定 `1120px × 740px`（`.ink-modal.is-disciple-modal` / `.sect-map-modal.is-disciple` 统一 `width: 1120px; max-width: 1120px; height: 740px; max-height: 740px; flex: 0 0 auto;`），`.sect-map-modal-mask.is-disciple` 居中对齐，内部三栏独立 `overflow-y: auto`，绝不跳变高度或产生浏览器外层滚动条。

### 1.3 四档浏览器实机验收标准
在 **`1280×720`、`1920×1080`、`2560×1440`、`3840×2160`** 四档（另加 `2560×1080` 21:9）浏览器中逐一打开战斗、探索、宗门、整备、商店、主菜单，必须同时满足：
1. `data-stage-scale` 与公式 `Math.min(vw/1600, vh/900)` 一致（误差 `≤ 0.0001`），全分辨率画面 **100% 像素级同构**；
2. 零裁切、零双倍缩放、零浏览器外层滚动条；
3. 宗门长卷 5 建筑完整可见，右侧 320px 常驻名册拖拽弟子至静心观蒲团可用，弟子面板恒为 1120×740；
4. 弹窗、Tooltip（`z-index: 500`）与 F2 开发编辑器（`z-index: 600`）定位正确，无层级遮挡。

### 1.4 F2 覆写红线
F2 编辑器仅应在 `1600×900` 逻辑坐标系内微调宗门舞台建筑或局部相对偏移，禁止对顶栏/全局 CTA 持久化跨屏超大绝对像素偏移；`ElementPickerOverlay` 的拖拽增量须除以 `getCurrentStageScale()` 换算回逻辑坐标。

---

## 二、字体与排版规范（Typography · 零外网依赖）

### 2.1 字体族令牌与使用红线
| Token | 字体回退栈 | 唯一适用范围与禁用边界 |
| :--- | :--- | :--- |
| `--font-display` | `"STXingkai", "华文行楷", "STKaiti", "KaiTi", "Kaiti SC", "Noto Serif SC", serif` | **仅限 `≥ 20px` 的装饰性大字**（结算/遁走横幅、加载页标题、宗门建筑名牌、启动篆印、主菜单无图回退字）；**严禁用于正文、按钮描述或密集数据表**。 |
| `--font-serif` | `"Noto Serif SC", "Source Han Serif SC", "STZhongsong", "Songti SC", "STSong", serif` | 全站正文、弹窗标题、卡片主名、按钮、技能描述、Tooltip、导航标签。 |
| `--font-num` | `"Noto Serif SC", "Georgia", serif` | 配合 `font-variant-numeric: tabular-nums; letter-spacing: 0;` 用于灵石余额、HP/道心/迷障数值、倍率/概率、AP 计数。 |

### 2.2 离散字号、字重、行高与字间距 Token 标尺
> **清晰度与收口红线**：废除模糊区间写法。主界面严格收口为 **7 档离散字号 + 4 档字间距 + 4 档行高**；全站字重仅允许 **`400`（常规）/ `500`（微标）/ `600`（标题/主名）/ `700`（关键数字）**；除 F2 开发态编辑器（`.wxmj-dev-*`）外，主界面严禁 `< 12px` 字号，禁止在 `.tsx` 中内联手写 `fontSize` / `letterSpacing`，禁止自造 `15px / 18px / 22px / 28px / 34px` 等中间字号。

#### 字间距与行高令牌
| 类别 | Token | 值 | 用途 |
| :--- | :--- | :---: | :--- |
| **字间距** | `--tracking-tight` | `0.02em` | 辅助文案、属性键值、微标角标（纯数字强制 `0`） |
| **字间距** | `--tracking-normal` | `0.04em` | 默认正文、卡片主名、常规按钮 |
| **字间距** | `--tracking-heading` | `0.14em` | 顶栏标题、面板/弹窗标题、次级素绢横条、建筑名牌 |
| **字间距** | `--tracking-seal` | `0.20em` | 朱砂主印 CTA、横幅大字、加载页标题、启动篆印 |
| **行高** | `--leading-tight` | `1.2` | 单行角标、横幅主字、按钮标签 |
| **行高** | `--leading-snug` | `1.35` | 卡片主名、弹窗/面板标题 |
| **行高** | `--leading-normal` | `1.45` | 属性键值、技能效果摘要 |
| **行高** | `--leading-relaxed` | `1.5` | 全站多行正文、锦囊提示、Tooltip 详情 |

#### 七级离散字号标尺
| 层级 Token | 字号 | 字重 | 行高 | 字间距 | 字体族 | 适用场景 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `--type-micro` | `12px` | `500` | `1.2` | `0.02em` | `--font-serif` | 仅品阶/调息/数量角标（`×N`）、快捷键 `1–4`、横幅英文/小副标 |
| `--type-caption` | `13px` | `400` | `1.45` | `0.02em` | `--font-serif` | 属性键值、技能消耗、强化/修习附注、Tooltip 正文 |
| `--type-body` | `14px` | `400` | `1.5` | `0.04em` | `--font-serif` | 全站默认正文、列表项、常规按钮（`MD`）、技能/性格标签 |
| `--type-subhead` | `16px` | `600` | `1.35` | `0.04em` / `0.14em` | `--font-serif` | 卡片主名与弟子姓名（`0.04em`）、`XuanPanel` 与顶栏标题（`0.14em`）、`LG` 按钮字 |
| `--type-title` | `20px` | `600` | `1.35` | `0.14em` | `--font-display` | 弹窗主标题、宗门建筑悬浮名牌、战斗飘字基准 |
| `--type-banner` | `24px` | `600` | `1.2` | `0.20em` | `--font-display` | 结算/遁走横幅主字、加载页场景名、Cut-in 印文、暴击飘字 |
| `--type-hero` | `56px` | `600` | `1.1` | `0.20em` | `--font-display` | 仅主菜单 `ui.title_logo` 缺失时的回退文字标题 |

---

## 三、色彩语义规范（两层 Token：基础色板 → 语义令牌）

> **编码红线**：主墨色全站统一 `--ink-text: #1e242b`（废除混用的 `#1f2328`）；正文对比度 `≥ 4.5:1`，标题/图标/关键边框对比度 `≥ 3:1`；`.tsx` 中严禁新写裸 hex 色值，统一消费 CSS 变量或语义类。

### 3.1 基础色板（70 / 20 / 10 配比）
| 层级配比 | Token | 色值 | 用途 |
| :--- | :--- | :--- | :--- |
| **70% 宣纸留白** | `--ink-paper` | `#f7f3e9` | 全局主宣纸底色 |
| | `--ink-paper-soft` | `#faf7f0` | 面板、弹窗与卡片表层纸底 |
| | `--ink-paper-glass` | `rgba(250, 247, 240, 0.88)` | 悬浮顶栏、宗门浮签、半透云纱衬底 |
| | `--ink-silk` | `#efe9dc` | 素绢次级底色、槽位与按钮常规底 |
| **20% 徽墨与淡彩** | `--ink-text` | `#1e242b` | 主墨正文字、标题、强调数值 |
| | `--ink-text-soft` | `#52575c` | 副标题、次级标签、属性名 |
| | `--ink-text-muted` | `#645f57` | 辅助说明、调息/消耗提示、空槽引导（满足 `≥ 4.5:1`） |
| | `--ink-line` | `rgba(68, 61, 51, 0.22)` | 极细内框分割线、渐隐分隔线、内容图标细墨框 |
| | `--ink-line-strong` | `rgba(68, 61, 51, 0.48)` | 铁线外框、卡片高亮边、按钮描边 |
| | `--ink-jade` | `#5a7d65` | 我方气血条、正向气韵、安全状态 |
| | `--ink-indigo` | `#476a7c` | 道心澄澈、灵气、清朗迷障 |
| | `--ink-ochre` | `#9e7b4f` | 灵石、品阶装饰、强化进阶辅色 |
| **10% 朱砂与泥金** | `--ink-cinnabar` | `#b33a2e` | 主行动印章、当前节点/选中态、焦点环、重要数值 |
| | `--ink-cinnabar-hover` | `#c64538` | 朱砂交互悬停提亮 |
| | `--ink-cinnabar-deep` | `#8c2a21` | 印章暗边、敌方气血、危险警告 |
| | `--ink-cinnabar-soft` | `rgba(179, 58, 46, 0.10)` | 选中态底晕、合法目标高亮晕染 |
| | `--ink-gold` | `#b68b45` | 天级法宝、性格固化金印、通明点缀 |

### 3.2 四组正式语义色令牌

1. **系统反馈与禁用语义**
   | Token | 值 | 适用场景 |
   | :--- | :--- | :--- |
   | `--state-success` | `#4d7354` | 疗养/强化成功、合规就绪态 |
   | `--state-info` | `#3f6a82` | 中性指引、常规提示、清朗加成 |
   | `--state-warn` | `#9e7338` | 灵石紧张提醒、双刃性格警示 |
   | `--state-danger` | `#a8352b` | 规则拦截红框（重名/超天级/超等级）、危险操作（外门置业/遁走/覆盖存档）、灵石不足高亮 |
   | `--state-danger-soft` | `rgba(168, 53, 43, 0.10)` | 危险/冲突态浅晕底色 |
   | `--state-disabled-fg` | `#8c867c` | 禁用态文字与图标色 |
   | `--state-disabled-bg` | `rgba(239, 235, 227, 0.58)` | 禁用态底色 |
   | `--state-disabled-border` | `rgba(68, 61, 51, 0.20)` | 禁用态描边 |

2. **道心四态语义**
   | Token | 值 | 对应道心阶段 |
   | :--- | :--- | :--- |
   | `--dao-clear` | `#476a7c` | 澄澈（`-99 ~ 99`） |
   | `--dao-enlightened` | `#5a7d65` | 通明（`100 ~ 200`，配 `--ink-gold` 点缀） |
   | `--dao-dusty` | `#a8352b` | 蒙尘·入魔（`-199 ~ -100`） |
   | `--dao-broken` | `#6d468a` | 破碎·魔化（`-200`）及心魔镜像 |

3. **五行灵根统一语义（名册竖条 / 灵根徽章 / 技能悬停框共用）**
   | 属性 | `--el-{x}-fg` | `--el-{x}-bg` | `--el-{x}-border` |
   | :---: | :---: | :---: | :---: |
   | **金（`metal`）** | `#6b4c10` | `#f6ead0` | `#a67c22` |
   | **木（`wood`）** | `#24502b` | `#dff0e1` | `#3d7a47` |
   | **水（`water`）** | `#1d4964` | `#d9ecf7` | `#2f6c91` |
   | **火（`fire`）** | `#85271d` | `#f8dfd9` | `#b84437` |
   | **土（`earth`）** | `#543a21` | `#eee1ce` | `#825e3c` |

4. **四阶品阶与性格八阶纸纹语义**
   - **品阶令牌**：
     - 黄级（`huang`）：`--tier-huang-fg: #52575c` / `--tier-huang-bg: #efe9dc` / `--tier-huang-border: rgba(68, 61, 51, 0.42)`
     - 玄级（`xuan`）：`--tier-xuan-fg: #44604f` / `--tier-xuan-bg: #e5efe8` / `--tier-xuan-border: #8fa999`
     - 地级（`di`）：`--tier-di-fg: #3c5b6b` / `--tier-di-bg: #e3edf3` / `--tier-di-border: #82a0b2`
     - 天级（`tian`）：`--tier-tian-fg: #7a5f24` / `--tier-tian-bg: #f3ead5` / `--tier-tian-border: #b99a5c`
   - **性格标签底色令牌（宣纸降饱和体系，同步约束 `WXMJ_ArtStyleGuide.md`）**：
     - 正面 1–4 阶：`--trait-pos-1: #dfe9e2` / `--trait-pos-2: #cfe9dc` / `--trait-pos-3: #d5e3ee` / `--trait-pos-4: #efe2c9`
     - 负面 1–4 阶：`--trait-neg-1: #e4e4e4` / `--trait-neg-2: #f0dfd0` / `--trait-neg-3: #eecfcb` / `--trait-neg-4: #e2d2ee`

### 3.3 间距、圆角与投影标尺
| 类别 | Token | 值 | 适用场景 |
| :--- | :--- | :---: | :--- |
| **间距** | `--ink-space-1` ~ `--ink-space-5` | `4px / 8px / 12px / 16px / 24px` | 紧贴微距 / 胶囊内距 / 卡片栏距 / 面板内边距 / 场景外边距 |
| **圆角** | `--ink-radius-sm` / `md` / `lg` | `3px / 4px / 6px` | 内容图标与徽标 / 按钮与常规面板 / 大屏弹窗与遮罩卡 |
| **投影** | `--ink-shadow` / `-deep` / `-cinnabar` | `0.08 / 0.18 / 0.26` | 轻卡片浮影 / 弹窗重影 / 朱砂大印落影 |

---

## 四、通用组件与状态规范（按钮、图标、装裱与 6 态矩阵）

### 4.1 按钮标准矩阵（5 语义 × 3 尺寸）

| 尺寸档 | 高度 (`min-height`) | 水平内距 | 字号 / 字距 | 图标钮尺寸 | 适用场景 |
| :---: | :---: | :---: | :---: | :---: | :--- |
| **SM** | `28px` | `10px` | `13px / 0.04em` | `28×28px` | 卡片内微操作（移出）、弹窗关闭 `×`、单席蒲团清除 `×`、紧凑工具钮 |
| **MD（默认）** | `36px` | `16px` | `14px / 0.04em`（素绢横条 `0.14em`） | `36×36px` | 全站常规操作钮、顶栏入口、次级素绢横条、换位/结束回合 |
| **LG** | `46px` | `26px` | `16px / 0.20em` | — | **仅朱砂主印 CTA**（每屏/每弹窗最多 1 枚，如「秘境出征」「继续问心」） |

- **5 种语义样式**：
  1. **Primary（朱砂主印）**：`ui.btn_seal_vermilion` 九宫格贴图 + 纸白字，仅用于每屏主推进 CTA；
  2. **Secondary（素绢横条）**：`ui.btn_silk_secondary` 九宫格云纹底 + 朱砂字（`VermilionSealButton ghost / variant="secondary"`）；
  3. **Default（素宣细墨）**：`.ink-btn`，浅宣纸渐变底 + 雕纹微边；
  4. **Danger（朱砂警示）**：`.ink-btn.is-danger` 或 `VermilionSealButton variant="danger"`，用于「外门置业」「战斗遁走」「覆盖存档」，边框与文字采用 `--state-danger`，悬停铺 `--state-danger-soft`；
  5. **Ghost / Icon（透明图标钮）**：`.ink-close` / `.settlement-banner-close` / `.sect-single-cushion-clear`，固定 `28×28px`、圆角 `3px`（横幅内圆形 `50%`）。
- **按钮配图标**：`SM` 配 `16px`（`--ink-icon-xs`），`MD / LG` 配 `20px`（`--ink-icon-sm`），图文间距统一 `6px`。

### 4.2 六档标准图标尺寸标尺
> **组件实现红线**：`InkAssetImage` 必须通过 `size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'fill'` 控制固定档位尺寸（禁止默认 `width: 100%` 迫使 CSS 使用 `!important` 补丁）；SVG 线条图标统一 `viewBox="0 0 24 24"`、`strokeWidth="1.6"`、`stroke="currentColor"`。

| Token | 尺寸 | 装裱样式 | 适用位置 |
| :--- | :---: | :--- | :--- |
| `--ink-icon-xs` | `16px × 16px` | 无框透底 | 性格固化金印（`ui.trait_lock_seal`）、行内灵根微标、SM 按钮图标 |
| `--ink-icon-sm` | `20px × 20px` | 无框透底 | 顶栏灵石、战利品胶囊、战斗底栏已装备法宝微标、迷障云徽、地标锁印、MD 按钮图标 |
| `--ink-icon-md` | `32px × 32px` | `1px solid var(--ink-line)` + `3px` 圆角 | 战斗招式图标、藏经阁技能卡、弟子面板出战/备选技能格、属性/异常图标 |
| `--ink-icon-lg` | `44px × 44px` | 细墨框或方槽框 | 战前商店货架、12 格行囊槽主视觉（`BackpackGrid`）、宗门宝库与秘境宝肆法宝卡 |
| `--ink-icon-xl` | `56px × 56px` | 回纹方框 / 无框透底 | 九州大地图地标印记、宗门建筑内景动作方图、炼器属性图标（收口原 `64px`） |
| `--ink-icon-2xl` | `84px × 84px` | 双墨方槽框 | 静心观/戒律院/炼器坊/藏经阁蒲团槽位与半身像替换位（收口原 `92px`） |

### 4.3 容器装裱决策表
| 容器类型 | 装裱策略 | 精准实现 |
| :--- | :--- | :--- |
| **一级主框架 / 弹窗 / 独立常驻槽位** | **PNG 九宫格贴图**（`border-image`） | `ui.panel_frame_9slice`（`slice: 66 fill; width: 24px`）、`ui.slot_frame_square`（`slice: 34 fill; width: 12px`） |
| **主行动 / 次级长条大按钮** | **PNG 九宫格贴图** | `ui.btn_seal_vermilion`（`slice: 64 fill; width: 18px`）、`ui.btn_silk_secondary`（`slice: 28 124 28 124 fill; width: 10px 30px`） |
| **五大建筑大屏弹窗内卡片** | **CSS 鎏金回纹角框**（半透云纱衬内景） | `--ink-frame-bevel` + `--ink-corner-gold` + `backdrop-filter: blur(2px)` |
| **嵌入式内容图标（法宝 / 道具 / 技能）** | **极细墨框** | `1px solid var(--ink-line)` + `border-radius: var(--ink-radius-sm)` + `object-fit: cover` |

### 4.4 六态交互、键盘焦点与极值溢出规则
1. **交互 6 态统一标准**：
   - **Default（常规）**：按语义底色与细墨描边；
   - **Hover（悬停）**：`translateY(-1px)` + 边框提亮至 `--ink-text` 或 `--ink-cinnabar`；
   - **Active（按下）**：`translateY(1px)` + 收起投影；
   - **Focus-Visible（键盘焦点）**：所有按钮、槽位、关闭钮、名册弟子卡片、地标、舆图节点及可点击标签（含 `TraitBadge` 的 `tabIndex={0}` + `Enter/Space`）统一配置 `:focus-visible { outline: 2px solid var(--ink-cinnabar); outline-offset: 2px; }`；
   - **Selected（选中 / 合法目标）**：朱砂边框 `--ink-cinnabar` + `--ink-cinnabar-soft` 晕染（战场脚底叠加 `ui.combat_target_ring`）；
   - **Disabled（常规禁用：CD / AP 不足 / 灵石不足 / 行囊满）**：全站统一 **`opacity: 0.46; filter: saturate(0.4); cursor: not-allowed;`**（不标红、不取消九宫格结构改成生硬灰块）；
   - **Blocked（规则冲突拦截：同名法宝 / 多件天级 / 超等级进本）**：保留可读并附加 `1.5px solid var(--state-danger)` + `--state-danger-soft` + 明确原因 Tooltip。
2. **极值与溢出规则**：
   - 槽位与卡片名称超宽时统一单行 `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`，完整名与数值放入 `Tooltip`；
   - 结算战利品区、弟子面板、藏经阁技能列表均设 `max-height` + 宣纸细滚动条，防止满格数据撑爆弹窗。

---

## 五、切图与资产命名规范（英文语义名标准）

### 5.1 命名铁律与目录结构
1. **目录职责**：`public/assets/images/` 仅存放**运行时直接引用的成品图**，必须满足 `磁盘文件数 === IMPLEMENTED_ASSET_KEYS.length`（0 孤儿文件）；合集套件原图、定标母本与历史废弃版一律归档至 `material/archive_legacy/`。
2. **命名语法**：
   - **AssetKey**：统一全小写 `<domain>.<category>.<english_slug>`（如 `ui.tier.mystic`、`icon.treasure.clear_heart_jade`、`icon.skill.metal_1`），禁止拼音与英文混拼、禁止段词重复（如 `treasure_001`）。
   - **磁盘文件名**：全小写 `snake_case`，按所属子目录隔离（`scenes/`、`disciples/`、`monsters/`、`icons/`、`ui/`），扩展名统一 `.png`（需透明通道/九宫格）或 `.jpeg`（不透明满幅场景/图标/头像）。
3. **四阶品阶与法宝资产英文语义映射**（数据层 `QualityTier: huang/xuan/di/tian` 与 `TreasureDef.id: treasure_001` 保持不变以兼容存档，资产层统一英文语义名）：
   - **四阶品阶图标（`ui.tier.*`）**：`ui.tier.yellow`（`tier_yellow.png`）、`ui.tier.mystic`（`tier_mystic.png`）、`ui.tier.earth`（`tier_earth.png`）、`ui.tier.heaven`（`tier_heaven.png`）。
   - **20 件法宝图标（`icon.treasure.*` → `icons/treasure_<slug>.jpeg`）**：
     `rough_iron_bracer` (`001`)、`honed_short_blade` (`002`)、`lightstep_boots` (`004`)、`army_breaker_orb` (`006`)、`five_element_stone` (`007`)、`clear_heart_jade` (`013`)、`spirit_gourd` (`015`)、`armor_piercing_needle` (`020`)、`spirit_binding_vine` (`021`)、`pure_water_vase` (`022`)、`kindling_talisman` (`023`)、`mountain_stabilizer_seal` (`024`)、`substitute_straw_doll` (`025`)、`qiankun_pouch` (`028`)、`gengjin_sword_case` (`031`)、`jade_vitality_branch` (`033`)、`lihuo_glazed_lamp` (`037`)、`xuanwu_heavy_shield` (`039`)，外加样本 `refined_gold_ring`、`taixu_bagua_mirror`。

### 5.2 导出规格、体积红线与九宫格切片参数
| 资产类别 | 格式 | 目标分辨率 | 单图体积红线 | 切图/留白要求 |
| :--- | :---: | :---: | :---: | :--- |
| 16:9 满幅场景 / 横幅 / Cut-in 底 | `.jpeg` (82%) | `1600×900`（横幅高 `220–360px`） | `≤ 280 KB` | 不透底、无暗角黑框死边 |
| 弟子 / 怪物透底立绘与建筑 | `.png` (RGBA) | 长边 `≤ 1024px` | `≤ 220 KB` | 外围留 `4%–6%` 安全透明边距，闭合细墨描边 |
| 1:1 图标 / 半身头像 | `.jpeg` / `.png` | `256×256px` | `≤ 35 KB` | 主体占 `65%–75%`，缩至 `32px` 剪影可辨 |
| `ui.panel_frame_9slice` | `.png` | `512×512` | `≤ 80 KB` | `border-image-slice: 66 fill; width: 24px`，最小容器 `96×96` |
| `ui.slot_frame_square` | `.png` | `256×256` | `≤ 40 KB` | `border-image-slice: 34 fill; width: 12px`，最小容器 `44×44` |
| `ui.btn_seal_vermilion` | `.png` | `512×512` / 方印 | `≤ 60 KB` | `border-image-slice: 64 fill; width: 18px`，最小高 `40px` |
| `ui.btn_silk_secondary` | `.png` | `960×195` | `≤ 60 KB` | `border-image-slice: 28 124 28 124 fill; width: 10px 30px`，保留左右云纹 |

---

## 六、交互与动效规范（Interaction & Motion）

### 6.1 四档时长、两曲线与战斗倍速联动
| 类别 | Token | 值 | 适用场景 |
| :--- | :--- | :---: | :--- |
| **瞬时反馈** | `--dur-instant` | `120ms` | 按钮按压、边框/背景微闪、焦点环切换 |
| **快捷微动** | `--dur-fast` | `180ms` | 悬停上浮、Tooltip 显隐、Tab/选中态切换 |
| **标准过渡** | `--dur-normal` | `260ms` | 弹窗弹出/收起、抽屉、进度条缓冲、Toast 提示 |
| **氛围慢染** | `--dur-slow` | `480ms` | 场景切换淡入、迷障动态浸润、道心觉醒背景 |
| **落笔收势曲线** | `--ease-ink-out`（`--ink-ease`） | `cubic-bezier(0.22, 1, 0.36, 1)` | 全站位移动画、弹窗弹出、飘字入场 |
| **呼吸匀变曲线** | `--ease-ink-inout` | `cubic-bezier(0.4, 0, 0.2, 1)` | 进度条填充、朱砂光圈呼吸、淡入淡出 |
| **战斗倍速系数** | `--combat-speed-scale` | `1` / `0.667` / `0.5` | 由 `OverlayManager` 随 `settings.battleSpeed`（`1x / 1.5x / 2x`）实时写入，驱动受击抖动、伤害飘字与 Cut-in 动画时长 |

### 6.2 微交互节奏与无障碍降级
1. **位移克制**：常规按钮与卡片悬停上浮 `≤ 1px`（`-1px`），按下回落 `+1px`；受击抖动水平振幅 `≤ 4px`；宗门大建筑悬停放大 `≤ 1.055`。
2. **Tooltip 与拖拽节奏**：Tooltip 悬停 `150ms` 内出现、移出立即消失，Portal 挂载 `body` 并距视口边缘保持 `8px` 安全间距；拖拽保持三态一致——拾起原卡半透 `0.5`、合法投放区亮起朱砂实框+淡晕、非空闲不可拖卡片保持虚线轮廓与 `default` 光标。
3. **无障碍减弱动效（强制兜底）**：`inkTheme.css` 与 `filters.css` 必须包含 `@media (prefers-reduced-motion: reduce)`，将弹窗缩放、呼吸光圈、受击抖动与长过渡降级为极短透明度变化或静止态。

---

## 七、全局 `z-index` 分层表（严格使用 Token）

严禁在组件或样式中硬编码 `400` / `9999` 等魔法数字：

| 层级 Token | 值 | 覆盖范围 |
| :--- | :---: | :--- |
| `--ink-z-bg` | `0` | 场景全屏底图（`.wxmj-scene-bg`）、`InkCanvasLayer` |
| `--ink-z-hud` | `10` | 常驻顶栏、战斗舞台、底栏 HUD、宗门建筑悬浮名牌 |
| `--ink-z-modal` | `100` | 建筑内景大屏弹窗、弟子面板、宝库抽屉、结算/确认/节点弹窗 |
| `--ink-z-pause` | `200` | `ESC` 暂停设置弹窗（`PauseModal`） |
| `--ink-z-cutin` | `300` | 道心觉醒 Cut-in 全屏演出、全局 Toast 轻提示 |
| `--ink-z-grain` | `400` | `.wxmj-app::before` 全局宣纸微纤维质感叠层（`pointer-events: none`） |
| `--ink-z-tooltip` | `500` | `.ink-tooltip.is-portal` 悬浮宣纸 Tooltip（Portal 挂 `body`） |
| `--ink-z-dev` | `600` | F2 开发态可视化布局编辑器与元素拾取浮层（`.wxmj-dev-editor`） |

---

## 八、全 11 场景视觉与资产接线规范（同步 v5.0）

1. **启动页（`BootScene`）**：素白宣纸留白底 + 居中朱砂篆印「问心」淡墨气韵圆环 + 诗意副题。
2. **加载页（`LoadingScene`）**：居中书卷构图，上方 `--font-display` 场景名（`--type-banner`），中段加宽毛笔进度条（`ui.bar_frame` + `ui.bar_daoheart_brush`），底部素绢「秘境锦囊」提示卡。
3. **主菜单（`TitleScene`）**：左侧满幅展示悬崖古松云海（`scene.title`），右侧偏中留白云气处落版：朱砂角印 + **`ui.title_logo` 横排行草「问心秘境」透明艺术字**（加载失败回退 `--type-hero` 书法文字）+ 渐变墨线 + 3 枚主印/素绢云纹横条按钮。
4. **宗门长卷（`SectScene` + 5 建筑弹窗 + `VaultDrawer` + `DisciplePanel`）**：
   - 保持 5 座透明建筑精灵、多边形轮廓与 F2 坐标系统 100% 兼容；
   - `VaultDrawer` 与 `DisciplePanel` 法宝槽、宝库候选按钮均接入 `--ink-icon-lg` / `--ink-icon-md` / `--ink-icon-sm` 法宝实图；`DisciplePanel` 6 选 4 技能格与 `LibraryPanel` 技能卡接入 30 枚五行技能实图；四阶品阶角标接入 `ui.tier.{yellow,mystic,earth,heaven}`。
5. **出征整备（`ExpeditionPrepScene`）**：
   - 中间大地图接入 **`scene.world_map` 九州山河舆图** + SVG 淡墨虚线航路串联 4 档可点击地标印记 **`ui.world_landmark.{outer,deep,abyss,ancient}`**（未解锁态叠加 **`ui.world_landmark.lock`**）；中下 1–4 号位线性站位栏展示半身头像、姓名与灵根徽标。
6. **战前商店（`ExpeditionShopScene`）**：
   - 背景叠加柔雾 **`scene.expedition_shop`**，顶栏展示实时剩余灵石（带 `icon.item.spirit_stone`）；
   - 左栏宗门库架展示 `--ink-icon-lg`（`44×44`）物品图标与单格上限说明，**点击货架条目直接扣款入囊**；右栏标题为**「行囊」**（支持点击已购格退回 1 份），下方展示按秘境规模的动态随行建言与右下「秘境出征」朱砂大印。
7. **秘境探索（`ExpeditionScene` + 5 节点弹窗）**：
   - `.ink-map` 接入 `scene.expedition_map` 舆图底景，各层节点采用国风单字篆印；`CampModal` 与 `ShopModal` 分别嵌入 `scene.camp` 与 `scene.shop` 16:9 横幅，`ShopModal` 法宝卡接入 `44×44` 法宝实图。
8. **横版战斗（`CombatScene` + `CombatHud`）**：
   - 背景 `scene.combat_outer`（`opacity: 0.9`），舞台左右阵营对峙，脚底叠加 `ui.combat_target_ring`，战场底角提供 `[遁走]` 警示按钮；
   - 底栏左侧为 4 枚带 `32px` 技能实图与 `1–4` 角标的国风招式笺 + 换位/结束回合印，右侧为当前行动者属性与 `20px` 法宝徽标 + **12 格 `BackpackGrid`（`44×44` 主视觉图标槽，丹药高亮可点、其余灰显只读）**。
9. **全局覆盖层（`PauseModal` / `ConfirmDialog` / `SettlementModal` / `ToastBanner`）**：
   - `SettlementModal` 顶部采用单层无字水墨横幅 **`ui.banner.{victory,retreat,wipe}`** 居中叠放状态标题并内置右上角 `28×28` 关闭钮（不重复渲染第二个标题栏），战利品胶囊前置 `20px` 实图；
   - `CombatScene` 点击「遁走」弹出的 `ConfirmDialog` 顶部复用 **`ui.banner.flee`** 横幅。
