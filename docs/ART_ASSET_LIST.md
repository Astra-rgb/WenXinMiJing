# 《问心秘境》全项目美术资源总清单（已有 vs 未有）

> **权威依据**：[WXMJgdd.md](file:///f:/AIGame/WenXinMiJing/docs/WXMJgdd.md) ｜ [WXMJ_ArtStyleGuide.md](file:///f:/AIGame/WenXinMiJing/docs/WXMJ_ArtStyleGuide.md) ｜ [UI_UX_SPEC.md](file:///f:/AIGame/WenXinMiJing/docs/UI_UX_SPEC.md) ｜ [MVP_SPEC.md](file:///f:/AIGame/WenXinMiJing/docs/MVP_SPEC.md)  
> **工程注册表**：[assetRegistry.ts](file:///f:/AIGame/WenXinMiJing/src/data/manifests/assetRegistry.ts) ｜ [弟子提示词](file:///f:/AIGame/WenXinMiJing/docs/prompts/metal_female_cultivator_prompts.md) ｜ [静心观提示词](file:///f:/AIGame/WenXinMiJing/docs/prompts/meditation_hall_prompts.md) ｜ [戒律院提示词](file:///f:/AIGame/WenXinMiJing/docs/prompts/discipline_hall_prompts.md)  
> **盘点范围**：覆盖 `参考图/`（62 个文件）、`public/assets/images/`（201 个文件，含 87 个透明底 PNG 与 114 个 JPEG 底图/套件）以及阶段一（MVP）与阶段二（完整版）全部待产美术资产。

---

## 状态图例与全局进度总览

### 状态定义
- `✅ 合格保留`：符合 **v4.0 分层与抠图规范**（非叠层自带背景不透底，或叠层具备清晰闭合细墨描边、无内部封闭白洞、无外部脏点），已完成入库接入并由自动化单测校验通过。
- `🔄 待按 v4.0 重做`：已有旧图入库跑通，但按 v4.0 规则（非叠层补背景 / 叠层重绘闭合描边无内洞纯主体 / Cut-in 拆离背景与人物前景）需重做替换。
- `🟡 已有原图·待拆切/接入`：`参考图/` 已生成原图但尚未拆切/转透底入库（**当前为 0**）。
- `⬜ P0（MVP 阶段一必需）`：未产出，完成《问心秘境》外围秘境可玩闭环所需的核心美术资源。
- `⬜ P1（完整版阶段二扩展）`：未产出，扩充深处/绝地/太古禁地、全量 52 法宝与终局 Boss 无相天魔所需资源。
- `⚙️ 程序/Shader 复用免出图`：规范明确不单独绘图，由前端滤镜、镜像、位移动画或文字叠层实现。

### 全局统计总表（拆切后独立可用资源口径）

| 模块 | 总需求量 | ✅ 合格保留 | 🔄 待按 v4.0 重做 | ⬜ P0（MVP 必需） | ⬜ P1（阶段二扩展） |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **一、弟子角色资产（5 系 × 10 张）** | **50** | **5** | **45** | 0 | 0 |
| **二、秘境怪物与终局 Boss** | **51** | 0 | **12** | 0 | **39** |
| **三、场景、建筑、地图、事件、封绘与 Cut-in 底图** | **47** | **31** | 0 | **12** | **4** |
| **四、UI 独立原子组件（含三态升阶徽章）** | **20** | **20** | 0 | 0 | 0 |
| **五、技能、法宝、道具与状态图标** | **136** | **68** | 0 | **35** | **33** |
| **六、五行技能与道心水墨 VFX 贴图** | **8** | 0 | 0 | **7** | **1** |
| **合计** | **312** | **124** | **57** | **54** | **77** |

> **磁盘与注册表实测说明**：
> - `参考图/` 共 **62** 个源图文件（含 `宗门主界面(已作废).jpeg` 1 张已替换作废图，以及水/火/土三张 2×5 衍生大图与 1 张四品阶法宝样本图）。
> - `public/assets/images/` 共 **181** 个文件（其中 **87** 个为透明底 `.png`、**94** 个为 `.jpeg` 满幅底图/图标/头像），与注册表 `IMPLEMENTED_ASSET_KEYS` 1:1 零孤儿对齐；20 张旧版/套件 `.jpeg` 已归档至 `material/archive_legacy/`。
> - [assetRegistry.ts](file:///f:/AIGame/WenXinMiJing/src/data/manifests/assetRegistry.ts) 当前共注册 **181** 个 `AssetKey`，**181 项已全部实装（`0` 占位）**：资产 Key 采用英文语义名（四阶 `ui.tier.{yellow,mystic,earth,heaven}`、20 件法宝 `icon.treasure.<english_slug>`），业务 ID（`treasure_001` 等）与 `QualityTier`（huang/xuan/di/tian）保持不变。

---

## 模块一：弟子角色资产（5 系 × 10 张 = 50 张｜5 ✅ / 45 🔄 待按 v4.0 重做）

单名弟子独立出图集固定为 **10 张**（5 核心姿态 + 1:1 头像 + 3 道心纯人物前景 + 阵亡占位）。按 v4.0 规范：
- `portrait`（5 张）：已完成 **1:1 满幅带五行水墨淡彩氛围背景 `.jpeg`（不透底）** ✅；
- `cutin_enlightened / dusty / broken`（15 张）：拆为 **纯人物透明前景**（无背后光环与外部飞墨，叠在模块三 3 张通用 Cut-in 背景图之上）；
- `stand / idle / attack / hit / deaths_door / dead`（30 张）：重做为 **外缘清晰闭合细墨描边、无内部白洞、无剑气/飘烟/飞墨碎点的纯主体透底 PNG**（5 系统一高清）。

| 系别 | 已有图（`public/assets/images/disciples/`） | v4.0 进展与重做要点 | 状态汇总 |
| :--- | :--- | :--- | :---: |
| **金系女修** | `metal_f_portrait.jpeg` ✅；其余 9 张 `.png` 🔄 | 头像已转带背景 `.jpeg`；Cut-in 拆纯前景；全身去开放水痕/飞墨加闭合描边 | **1 ✅ / 9 🔄** |
| **木系女修** | `wood_f_portrait.jpeg` ✅；其余 9 张 `.png` 🔄 | 头像已转带背景 `.jpeg`；收拢碎发消内洞；Cut-in 拆纯前景 | **1 ✅ / 9 🔄** |
| **水系男修** | `water_m_portrait.jpeg` ✅；其余 9 张 `.png` 🔄 | 头像已转带背景 `.jpeg`；Cut-in 拆纯前景；补齐高清无内洞纯主体闭合描边 | **1 ✅ / 9 🔄** |
| **火系女修** | `fire_f_portrait.jpeg` ✅；其余 9 张 `.png` 🔄 | 头像已转带背景 `.jpeg`；Cut-in 拆纯前景；补齐高清无内洞纯主体闭合描边 | **1 ✅ / 9 🔄** |
| **土系男修** | `earth_m_portrait.jpeg` ✅；其余 9 张 `.png` 🔄 | 头像已转带背景 `.jpeg`；Cut-in 拆纯前景；补齐高清无内洞纯主体闭合描边 | **1 ✅ / 9 🔄** |

> **P2 二期可选扩展**：同灵根待选池防撞脸变体（每系补充 2–3 套发型/面相微调或异性版本）。

---

## 模块二：秘境怪物与终局 Boss（共 51 张｜12 🔄 待按 v4.0 重做 / 39 ⬜ P1）

**一档·外围 4 怪（12 张）已有旧图入库，但实测均含火球/爪痕/藤蔓镂空/飞墨碎点，需按 v4.0 重做为「外轮廓闭合焦墨描边、无内部白洞、零外部特效的纯怪物主体」**（火球、挥击爪痕、妖雾拆入独立 VFX 贴图）；所有怪物严格面向左侧。

| 境界档位 | 怪物名称 | 站位/定位 | 已有旧图（待按 v4.0 重做纯主体） | 未有姿态（待产） | 状态汇总 |
| :--- | :--- | :---: | :--- | :--- | :---: |
| **一档·外围** *(P0)* | **腐木傀儡** | 1–2 前排肉盾 | `rotten_wood_puppet_idle/attack/hit.png`（去缠绕枯藤镂空与挥击黑爪痕） | 无 | **3/3 🔄** |
| **一档·外围** *(P0)* | **蚀心妖鸦** | 3–4 后排道心手 | `heart_corrupt_crow_idle/attack/hit.png`（去妖雾飞墨碎点与羽毛白洞） | 无 | **3/3 🔄** |
| **一档·外围** *(P0)* | **赤尾炎狐** | 2–3 持续灼烧 | `crimson_tail_fox_idle/attack/hit.png`（去外部火球、飘烟与碎点） | 无 | **3/3 🔄** |
| **一档·外围** *(P0)* | **碎石魔猿（精英）** | 1 号位位移破坏 | `stone_smash_ape_idle/attack/hit.png`（去飘烟与碎墨点，收紧闭合描边） | 无 | **3/3 🔄** |
| **二档·深处** | **煞气剑奴** | 1–2 高暴击刺客 | — | ⬜ `待机`、`攻击`、`受击`（3 张） | 3⬜ P1 |
| **二档·深处** | **寒渊水鬼** | 2–3 拉人定身 | — | ⬜ `待机`、`攻击`、`受击`（3 张） | 3⬜ P1 |
| **二档·深处** | **幻音魔修** | 3–4 群体道心手 | — | ⬜ `待机`、`攻击`、`受击`（3 张） | 3⬜ P1 |
| **二档·深处** | **炼魂炉妖（精英）** | 2 号位爆发灼烧 | — | ⬜ `待机`、`攻击`、`受击`（3 张） | 3⬜ P1 |
| **三档·绝地** | **劫雷金甲卫** | 1 号位反伤重坦 | — | ⬜ `待机`、`攻击`、`受击`（3 张） | 3⬜ P1 |
| **三档·绝地** | **噬心古树** | 2–3 续航吸道心 | — | ⬜ `待机`、`攻击`、`受击`（3 张） | 3⬜ P1 |
| **三档·绝地** | **焚界火魔** | 3–4 毁灭 AOE | — | ⬜ `待机`、`攻击`、`受击`（3 张） | 3⬜ P1 |
| **三档·绝地** | **太古残魂（精英）** | 1–4 穿梭封技 | — | ⬜ `待机`、`攻击`、`受击`（3 张） | 3⬜ P1 |
| **终局·太古禁地** | **无相天魔（P1/P2/P3 三阶段）** | 2–3 双格 Boss | — | ⬜ 每阶段 `待机`/`攻击`/`受击`（共 9 张） | 9⬜ P1 |
| **终局召唤物** | **煞气分身** & **蚀心魔眼** | 1 号位 / 4 号位 | — | ⬜ 各 3 态（共 6 张） | 6⬜ P1 |

---

## 模块三：场景、建筑、地图、探索事件、封绘与通用演出底图（共 47 项｜31 ✅ / 12 ⬜ P0 / 4 ⬜ P1）

### 3.1 战斗背景、宗门长卷与五大建筑（16 张）

| 资产名称 | 规格与对应页面 | 状态 | 已有路径 / 工程 Registry Key | 优先级 |
| :--- | :--- | :---: | :--- | :---: |
| 一档·外围秘境战斗背景（荒林古道） | `16:9` 满幅 | ✅ | `scenes/combat_outer.jpeg` (`scene.combat_outer`) | P0 |
| 二档·深处秘境战斗背景（寒渊剑冢） | `16:9` 满幅 | ⬜ | `scenes/combat_deep.*` | P1 |
| 三档·绝地秘境战斗背景（劫雷焦土） | `16:9` 满幅 | ⬜ | `scenes/combat_abyss.*` | P1 |
| 终局·太古禁地战斗背景（天魔残殿） | `16:9` 满幅 | ⬜ | `scenes/combat_forbidden.*` | P1 |
| 宗门主界面全景长卷（新版空境） | `16:9` 满幅（[全景宗门大图.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/全景宗门大图.jpeg)） | ✅ | `scenes/sect_main.jpeg` (`scene.sect_main`) | P0 |
| **5 座宗门独立透明建筑精灵**<br>*(静心观/戒律院/藏经阁/炼器坊/弟子前院)* | 悬停高亮叠层用透明 PNG（5 张） | ✅ | `scenes/sect_building_meditation/discipline/library/forge/courtyard.png` (`scene.sect_building.*`) | P0 |
| **5 座建筑弹窗内景图**<br>*(静心观禅室/戒律案台/炉鼎/功法架/招募榜)* | `16:9` 宗门地图区大屏弹窗内景（5 张） | **5 ✅** | `scenes/sect_{meditation,discipline,forge,library,courtyard}_interior.jpeg` (`scene.sect_*_interior`) | P0 |
| 战前准备商店背景（宗门库房素绢风） | `16:9` `ExpeditionShopScene` | ✅ | `scenes/expedition_shop.jpeg` (`scene.expedition_shop`) | P0 |

### 3.2 出征大地图与随机分支古舆图（13 项｜7 ✅ / 6 ⬜ P0）

| 所属系统 | 资产名称 | 状态 | 用途说明 | 优先级 |
| :--- | :--- | :---: | :--- | :---: |
| **出征整备页** | 秘境大地图底图（水墨九州山河舆图） | ✅ | `scenes/world_map.jpeg` (`scene.world_map`)，`16:9` 山河长卷，正式取代旧版 4 入口卡片 | P0 |
| **出征整备页** | 4 档秘境可点击地标印记 + 未解锁枯墨锁印 | **5 ✅** | `ui/world_landmark_{outer,deep,abyss,ancient,lock}.png`（`ui.world_landmark.*`），共 5 枚 | P0 |
| **秘境探索页** | 随机分支节点古舆图底图 | ✅ | `scenes/expedition_map.jpeg` (`scene.expedition_map`) | P0 |
| **秘境探索页** | 5 类节点毛笔单色印记 + 朱砂当前位置印 | ⬜ | 共 6 枚（已访问态程序灰化） | P0 |

### 3.3 探索事件物件（7 张｜2 ✅ / 5 ⬜ P0）

| 资产名称 | 规格与细节 | 状态 | 备注 |
| :--- | :--- | :---: | :--- |
| 秘境宝箱（三态） | `关闭古朴铜木箱`、`开启散出淡玉光`、`伏击妖化裂变伸出枯藤魔爪`（3 张） | ⬜ P0 | `ExpeditionScene` 宝箱弹窗 |
| 营地休整场景图 | 水墨山石古亭与微弱篝火蒲团 | ✅ | `scenes/camp_scene.jpeg` (`scene.camp`) |
| 秘境商店场景与货郎 | 幽雾中挑灯笼的斗笠水墨货郎与木案法宝摊位 | ✅ | `scenes/shop_scene.jpeg` (`scene.shop`) |
| 食物判定事件插图（两态） | `有食物补给` 与 `无食物饥寒`（2 张） | ⬜ P0 | 每 3 新节点食物判定弹窗 |

### 3.4 启动、加载、主菜单与结算封绘（8 张｜6 ✅ / 1 ⬜ P0 / 1 ⬜ P1）

| 资产名称 | 对应页面 / 规格 | 状态 | 优先级 |
| :--- | :--- | :---: | :---: |
| 工作室水墨篆刻印章 | `BootScene` 启动页（1 秒淡入） | ⬜ P0 | P0 |
| 标题主界面水墨悬崖深渊主封绘 | `TitleScene`（`scenes/title_main.jpeg` / `scene.title`） | ✅ | P0 |
| 行草书体《问心秘境》主标题 Logo | `TitleScene` 竖排/居中透明底艺术字 | ✅ | `ui/title_logo.png` (`ui.title_logo`)，P0 |
| 结算印章横幅：`战斗胜利`、`战斗逃跑`、`非战斗撤回宗门`、`全队魔化团灭/失败` | `SettlementModal`（4 张） | **4 ✅** | `ui/banner_{victory,flee,retreat,wipe}.jpeg` (`ui.banner.*`)，P0 |
| 结算印章横幅：`终局击败无相天魔通关` | `SettlementModal`（1 张） | ⬜ P1 | P1 |

### 3.5 道心觉醒 Cut-in 通用演出背景图（3 张｜3 ✅ 新增，满幅不透底）

| 资产名称 | 规格与用途 | 状态 | 目标路径 | 优先级 |
| :--- | :--- | :---: | :--- | :---: |
| 道心「通明」通用背景（光芒万丈与五彩烟霞） | `16:9` 满幅不透底，叠加五系通明纯人物前景 | ✅ | `scenes/cutin_bg_enlightened.jpeg` (`scene.cutin_bg.enlightened`) | P0 |
| 道心「入魔」通用背景（浊墨迷雾与暗绛暗潮） | `16:9` 满幅不透底，叠加五系入魔纯人物前景 | ✅ | `scenes/cutin_bg_dusty.jpeg` (`scene.cutin_bg.dusty`) | P0 |
| 道心「魔化」通用背景（浓黑滴墨与暗紫裂纹） | `16:9` 满幅不透底，叠加五系魔化纯人物前景 | ✅ | `scenes/cutin_bg_broken.jpeg` (`scene.cutin_bg.broken`) | P0 |

---

## 模块四：UI 独立原子组件（20 ✅ / 0 🔄，共 20 项）

| 组件编号 | 独立精灵（`public/assets/images/ui/`） | 数量 | 状态 | Registry Key |
| :---: | :--- | :---: | :---: | :--- |
| **UI-01** | `panel_frame_9slice.png`（九宫格素绢墨框主面板底板） | 1 | ✅ | `ui.panel_frame_9slice` |
| **UI-02** | `slot_frame_square.png`（独立方形双墨槽位框） | 1 | ✅ | `ui.slot_frame_square` |
| **UI-03** | `bar_frame.png` / `bar_hp_brush.png` / `bar_daoheart_brush.png` | 3 | ✅ | `ui.bar_frame` / `ui.bar_hp_brush` / `ui.bar_daoheart_brush` |
| **UI-04** | `ap_bead_filled.png` / `ap_bead_empty.png` | 2 | ✅ | `ui.ap_bead_filled` / `ui.ap_bead_empty` |
| **UI-05** | `btn_seal_vermilion.png`（朱砂红方形篆刻主印章按钮底图） | 1 | ✅ | `ui.btn_seal_vermilion` |
| **UI-06** | `btn_silk_secondary.png`（素绢古风次级横条按钮底板） | 1 | ✅ | `ui.btn_silk_secondary` |
| **UI-07** | `tier_yellow.png` / `tier_mystic.png` / `tier_earth.png` / `tier_heaven.png` | 4 | ✅ | `ui.tier.yellow` / `ui.tier.mystic` / `ui.tier.earth` / `ui.tier.heaven` |
| **UI-08** | `combat_target_ring.png`（战斗脚底动态朱砂选择光圈） | 1 | ✅ | `ui.combat_target_ring` |
| **UI-09** | `trait_lock_seal.png` / `mist_cloud_badge.png` | 2 | ✅ | `ui.trait_lock_seal` / `ui.mist_cloud_badge` |
| **UI-10** | `meditation_cushion.jpeg`（空位蒲团占位图；仅作无弟子时占位，自带禅意背景不透底，未解锁态程序灰化叠锁） | 1 | ✅ | `ui.meditation_cushion` |
| **UI-11** | `upgrade_done.png` / `upgrade_next.png` / `upgrade_locked.png`（五大建筑升阶三态国风玉简图章徽章） | 3 | ✅ | `ui.upgrade_done` / `ui.upgrade_next` / `ui.upgrade_locked` |

---

## 模块五：技能、法宝、行囊道具与状态图标（共 136 项｜68 ✅ / 35 ⬜ P0 / 33 ⬜ P1）

> **v4.0 规范说明**：本模块全部图标（除状态微标按需透底外）均属于无多层覆盖的槽位展示图标，统一采用**自带国画淡彩氛围背景的 `1:1` 满幅方图（不转透底）**。

### 5.1 五行技能图标（30 个｜全 ✅，自带五行意境底景）
- **金系（6 ✅）**：`庚金剑气`、`破甲锥`、`飞剑穿云`、`锋芒毕露`、`突进斩`、`太白诛仙剑`（`icons/skill_metal_1..6.jpeg`，`icon.skill.metal_*`）
- **木系（6 ✅）**：`青藤鞭`、`回春术`、`荆棘缠绕`、`迷魂花粉`、`枯木逢春`、`万木囚笼`（`icons/skill_wood_1..6.jpeg`，`icon.skill.wood_*`）
- **水系（6 ✅）**：`玄冰箭`、`甘霖咒`、`激流涌动`、`潮汐退避`、`沧澜神谕`、`天河倒灌`（`icons/skill_water_1..6.jpeg`，`icon.skill.water_*`）
- **火系（6 ✅）**：`火弹术`、`烈焰横扫`、`火雨流星`、`引火焚身`、`火海蔓延`、`焚天煮海`（`icons/skill_fire_1..6.jpeg`，`icon.skill.fire_*`）
- **土系（6 ✅）**：`崩山拳`、`不动如山`、`厚土护体`、`地裂冲击`、`铜墙铁壁`、`大地镇岳`（`icons/skill_earth_1..6.jpeg`，`icon.skill.earth_*`）

### 5.2 四档法宝图标（52 件：20 ✅ 已带背景重做入库 + 32 ⬜ P1）

| 品阶 | 全部法宝编号与名称（标 `[MVP]` 者为阶段一精选范围） | 数量分布 |
| :--- | :--- | :--- |
| **四档·黄级**<br>*(12 件)* | **✅ 已入库（6 件）**：`#8 精金指环`（`icons/treasure_refined_gold_ring.jpeg`）、`#1 粗铁护腕 [MVP]`（`treasure_rough_iron_bracer`）、`#2 磨砺短刃 [MVP]`（`treasure_honed_short_blade`）、`#4 轻灵靴 [MVP]`（`treasure_lightstep_boots`）、`#6 破军珠 [MVP]`（`treasure_army_breaker_orb`）、`#7 五色石 [MVP]`（`treasure_five_element_stone`），对应 `icon.treasure.<slug>`<br>**⬜ P1（6 件）**：`#3 鹰眼石`、`#5 灵狐尾`、`#9 青木手串`、`#10 寒水玉坠`、`#11 赤铜火令`、`#12 黄土镇石` | 6✅ / 6P1 |
| **三档·玄级**<br>*(12 件)* | **✅ 已入库（7 件）**：`#13 清心玉佩 [MVP]`（`icons/treasure_clear_heart_jade.jpeg`，业务 ID `treasure_013`）、`#15 聚灵葫 [MVP]`（`treasure_spirit_gourd`）、`#20 裂甲针 [MVP]`（`treasure_armor_piercing_needle`）、`#21 缚灵藤 [MVP]`（`treasure_spirit_binding_vine`）、`#22 净水瓶 [MVP]`（`treasure_pure_water_vase`）、`#23 助燃符 [MVP]`（`treasure_kindling_talisman`）、`#24 定岳印 [MVP]`（`treasure_mountain_stabilizer_seal`），对应 `icon.treasure.<slug>`<br>**⬜ P1（5 件）**：`#14 疾风履`、`#16 避毒囊`、`#17 探幽灯`、`#18 辟谷丹囊`、`#19 护心镜` | 7✅ / 5P1 |
| **二档·地级**<br>*(16 件)* | **✅ 已入库（6 件）**：`#31 庚金剑匣 [MVP]`（`icons/treasure_gengjin_sword_case.jpeg`，业务 ID `treasure_031`）、`#25 替死稻草人 [MVP]`（`treasure_substitute_straw_doll`）、`#28 乾坤小袋 [MVP]`（`treasure_qiankun_pouch`）、`#33 翠玉生机枝 [MVP]`（`treasure_jade_vitality_branch`）、`#37 离火琉璃盏 [MVP]`（`treasure_lihuo_glazed_lamp`）、`#39 玄武重盾 [MVP]`（`treasure_xuanwu_heavy_shield`），对应 `icon.treasure.<slug>`<br>**⬜ P1（10 件）**：`#26 燃血剑穗`、`#27 凝神香炉`、`#29 嗜血魔刃`、`#30 镇魂铃`、`#32 破阵金枪`、`#34 迷踪木偶`、`#35 沧溟水珠`、`#36 寒江雪扇`、`#38 焚骨火轮`、`#40 息壤护符` | 6✅ / 10P1 |
| **一档·天级**<br>*(12 件)* | **✅ 已入库（1 件）**：`#41 太虚八卦镜`（`icons/treasure_taixu_bagua_mirror.jpeg`）<br>**⬜ P1（11 件）**：`#42 无极乾坤袋`、`#43 诛仙剑意令`、`#44 太白碎星梭`、`#45 建木神枝`、`#46 万毒妖莲`、`#47 天河定海珠`、`#48 弱水三千卷`、`#49 南明离火印`、`#50 朱雀焚天羽`、`#51 后土载物鼎`、`#52 翻天印` | 1✅ / 0P0 / 11P1 |

### 5.3 非装备行囊道具与货币（11 枚｜全 ✅）
- **核心补给（2 ✅）**：`干粮/食物`（×8，`icons/item_food.jpeg`）、`破障珠`（×3，`icons/item_ward_orb.jpeg`）
- **战斗丹药（3 ✅）**：`回血丹`（白瓷红绳瓶，`icons/item_potion_heal.jpeg`）、`清心丹`（浅玉青葫芦瓶，`icons/item_potion_clarity.jpeg`）、`净厄丹`（月白花青净瓶，`icons/item_potion_purge.jpeg`）
- **宝箱宝物（5 ✅）**：`灵玉碎屑`(80/×4，`icons/item_relic_jade_fragment.jpeg`)、`古宗玉简`(150/×3，`icons/item_relic_ancient_scroll.jpeg`)、`青铜灵鼎`(260/×2，`icons/item_relic_bronze_tripod.jpeg`)、`千年灵芝`(420/×2，`icons/item_relic_millennium_lingzhi.jpeg`)、`太古玄璧`(750/×1，`icons/item_relic_primeval_jade.jpeg`)
- **宗门货币（1 ✅）**：`灵石`（六棱青白晶石，`icons/item_spirit_stone.jpeg`，`icon.item.spirit_stone`）

> 上述 11 枚统一注册为 `icon.item.*`（对应 `ITEM_LIST` 10 项 + `spirit_stone`）。

### 5.4 战斗状态与系统极简小图标（24–32px，共 36 枚｜35 ⬜ P0 + 1 ⬜ P1）
- **战斗 Buff / Debuff（13 ⬜ P0）**：`剑意`、`破甲/减抗`、`生机`、`定身`、`眩晕`、`易伤`、`激昂`、`灼烧`、`护盾`、`嘲讽`、`厚土`、`援护`、`技能封印`
- **五行抗性微标（5 ⬜ P0）**：`金`、`木`、`水`、`火`、`土`
- **道心 4 阶段徽标（4 ⬜ P0）**：`通明`、`澄澈`、`蒙尘·入魔`、`破碎·魔化`
- **迷障 5 档指示（5 ⬜ P0）**：`一档·清朗`、`二档·薄雾`、`三档·浓障`、`四档·蚀心`、`五档·绝域`
- **通明 8 种增益图标（8 ⬜ P0）**：`剑心通明`、`灵台清明`、`道法自然`、`气贯长虹`、`生生不息`、`踏雪无痕`、`玄门护体`、`天人感应`
- **Boss 机制预警（1 ⬜ P1）**：`无相天魔·灭世天劫蓄力预警`

### 5.5 宗门建筑专属动作图标（7 枚｜7 ✅ 已入库）
- **静心观三动作（3 ✅）**：`打坐`（`icons/meditation_sit.jpeg`）、`喝茶`（`icons/meditation_tea.jpeg`）、`问心`（`icons/meditation_inquire.jpeg`）— 已完成带禅意背景满幅方图入库，提示词见 [meditation_hall_prompts.md](file:///f:/AIGame/WenXinMiJing/docs/prompts/meditation_hall_prompts.md)。
- **戒律院二动作（2 ✅）**：`自律`（`icons/discipline_self.jpeg`）、`戒断`（`icons/discipline_abstain.jpeg`）— 已完成带清肃氛围背景满幅方图入库，提示词见 [discipline_hall_prompts.md](file:///f:/AIGame/WenXinMiJing/docs/prompts/discipline_hall_prompts.md)。
- **炼器坊二动作（2 ✅）**：`灵力强化`（`icons/forge_spirit.jpeg`）、`生命强化`（`icons/forge_hp.jpeg`）— 已完成带氛围背景满幅方图入库。

---

## 模块六：五行技能与道心水墨 VFX 贴图（共 8 组｜7 ⬜ P0 + 1 ⬜ P1）

| 类别 | 视觉表现清单 | 状态 | 优先级 |
| :--- | :--- | :---: | :---: |
| **五行技能 VFX（5 组）** | 金系剑气飞白 / 木系藤蔓水滴 / 水系浪涌冰裂 / 火系焦墨朱砂焰 / 土系岩壁篆盾 | ⬜ | P0 |
| **道心演出 VFX（2 组）** | 通明青白气韵与朱砂印虚影 / 破碎浓黑墨滴裂纹与暗绛魔紫侵蚀 | ⬜ | P0 |
| **Boss 全屏 VFX（1 组）** | 无相天魔·灭世天劫焦墨乌云水墨雷霆倾泻 | ⬜ | P1 |

---

## 模块七：程序复用免出图边界

- **程序 / Shader 复用（严禁重绘）**：
  - 弟子 `吃药/服丹`、`施法`、`换位/行走`、`战斗逃跑` 四类取消姿态（服丹复用 `战斗准备` 姿态 + 丹药飘字/淡墨气韵特效）；
  - 魔化（`-200`）转敌方阵营姿态 & Boss P2「心魔镜像」（原战斗姿态 `scaleX(-1)` 水平镜像 + 压暗去饱和 + 暗魔紫破墨边 + 残影）；
  - 战斗异常/防御态（眩晕/定身/灼烧/护盾/嘲讽/援护）叠层；
  - 已访问地图节点（`grayscale(0.7) opacity(0.55)`）；
  - 迷障三至五档边缘浓墨浸润遮罩；
  - 宗门长卷 5 建筑悬停高亮（已通过 `sect_building_*.png` 独立叠层实现）。
  - 静心观、戒律院、炼器坊与藏经阁蒲团槽位：无弟子时显示带禅意背景的空位蒲团占位图 `meditation_cushion`（未解锁态灰化叠锁）；拖入弟子后直接切换为带五行氛围背景的弟子半身像 `disciple.{element}.portrait`（二者互斥替换、互不叠层）。
  - 道心觉醒 Cut-in：3 张通用 `16:9` 背景图（`cutin_bg_enlightened` / `cutin_bg_dusty` / `cutin_bg_broken`）与五系纯人物透明前景叠层组合复用。
- **P2 二期可选（MVP 阶段跳过出图）**：
  - 静心观主、戒律长老、炼器师、藏经阁长老 **4 位宗门功能 NPC**；
  - 宗门五大建筑 **Lv.1–Lv.5 外观升级变体图**；
  - 同灵根待选池 **防撞脸异画/异性发型变体**。
