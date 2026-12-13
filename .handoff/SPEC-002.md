# SPEC-002 《问心秘境》全量水墨 UI 交互、状态服务层与闭环接入

## 1. 目标（可验收）
将 `参考图/` 中最新补充的 7 张 UI 美术素材复制映射至 `public/assets/images/ui/` 并注册进 `ASSET_REGISTRY`（合计 24 张实装图 + 全缺省程序水墨占位）；补齐 UI 所需的少量纯 TS 引擎动作函数；完整实现五层架构的 Layer 3（`src/services/`、`src/store/`）与 Layer 4（`src/vfx/`、`src/ui/`、`src/scenes/`），跑通 `Boot → Loading → Title → Sect（5 建筑 + 独立弟子面板）→ ExpeditionPrep（大地图选本编队）→ ExpeditionShop（战前商店 12 格预览）→ ExpeditionMap（迷雾探索 + 悬停迷障 + 4 类事件）→ Combat（1-2-3-4 横版战斗 + 点队友换位 + 下方属性装备 + 右下 12 格背包服丹）→ Settlement` 完整可玩闭环，且 `typecheck`、`test`、`build` 三项全绿。

---

## 2. 涉及文件与位置指针

### 2.1 设计与现有模块指针（只读规范 + 待扩展函数位置）
- 设计文档：`docs/UI_UX_SPEC.md:1-254`（**全部页面布局与交互硬规范**）、`docs/MVP_SPEC.md:167-513`、`docs/WXMJ_ArtStyleGuide.md:175-218`、`docs/WXMJgdd.md`。
- 已有资产与模块指针：
  - `src/core/types/asset.types.ts:15-49`（`AssetKey` 与 `AssetEntry`）
  - `src/data/manifests/assetRegistry.ts:23-91`（现有 17 张参考图与占位条目）
  - `src/modules/sect/BuildingService.ts:1-84`（已有升级/炼器/学技/升技）
  - `src/modules/sect/SectManager.ts:1-105`（已有开局/收入内门/外门置业/准入校验）
  - `src/modules/expedition/NodeEventResolver.ts:47-170`（已有走图与事件触发）
  - `src/modules/combat/CombatEngine.ts:26-179`（已有 `createCombatState`、`dispatchCombatAction`、`stepEnemyTurn`）
  - `src/ui/primitives/InkAssetImage.tsx`（已有统一图片与程序占位组件）

### 2.2 新增 7 张 UI 参考图复制映射（保留 `参考图/` 原件不动，复制到 `public/assets/images/ui/`）
- `参考图/四阶古风品阶底徽.jpeg` → `public/assets/images/ui/tier_badges_4.jpeg`（Key: `ui.tier_badges_4`）
- `参考图/性格「固化金印」& 顶栏「迷障云纹」圆底徽章.jpeg` → `public/assets/images/ui/seal_and_miasma_badges.jpeg`（Key: `ui.seal_and_miasma_badges`）
- `参考图/战斗脚底动态朱砂水墨选择光圈.jpeg` → `public/assets/images/ui/combat_target_ring.jpeg`（Key: `ui.combat_target_ring`）
- `参考图/朱砂红方形篆刻主印章.jpeg` → `public/assets/images/ui/vermilion_seal_btn.jpeg`（Key: `ui.vermilion_seal_btn`）
- `参考图/毛笔笔刷进度条套件.jpeg` → `public/assets/images/ui/brush_bars_kit.jpeg`（Key: `ui.brush_bars_kit`）
- `参考图/水墨 AP 灵气圆珠.jpeg` → `public/assets/images/ui/ap_orbs_kit.jpeg`（Key: `ui.ap_orbs_kit`）
- `参考图/素绢古风次级横条按钮底板.jpeg` → `public/assets/images/ui/secondary_btn_bar.jpeg`（Key: `ui.secondary_btn_bar`）

### 2.3 修改文件清单
- `src/core/types/asset.types.ts:15-39`（补充上述 7 个 `ui.*` Key）
- `src/data/manifests/assetRegistry.ts:23-82`、`src/data/manifests/boot.manifest.ts`、`src/data/manifests/sect.manifest.ts`、`src/data/manifests/outer.manifest.ts`（登记 7 张新图并纳入各场景预加载清单）
- `src/modules/sect/BuildingService.ts:84`（追加 `assignMeditation`、`assignDiscipline`、`setEquippedSkills`、`dismissOrCureTrait` 或整合于 `assignDiscipline`）
- `src/modules/sect/SectManager.ts:105`（追加 `startExpedition` 与 `buyShopSupplies` 辅助）
- `src/modules/expedition/NodeEventResolver.ts:170`（追加 `buyDungeonTreasure`、`discardBackpackSlot`、`swapExpeditionParty`、`syncCombatOutcomeToExpedition`）
- `src/modules/combat/CombatEngine.ts:115-178`（支持传入 `initialBackpack?: BackpackSlot[]` 注入 `state.backpack`）
- `src/App.tsx`、`index.html`（接入 `SceneManager`、全局 `OverlayManager`、`ToastBanner`、`FloatingTextLayer` 及键盘快捷键）
- `tests/engine/assets.test.ts:17-55`（更新实装图片数量断言为 `24` 张）
- **清理根目录临时文件**：删除 `vite.config.ts.timestamp-*.mjs` 与 `vitest.config.ts.timestamp-*.mjs`（若存在）

### 2.4 新建文件清单
- **Layer 3 平台服务与全局状态**：
  - `src/services/AssetLoader.ts`、`src/services/AudioManager.ts`、`src/services/SaveService.ts`
  - `src/store/useGameStore.ts`、`src/store/selectors.ts`、`src/store/slices/{app,sect,expedition,combat}.slice.ts`
- **Layer 4 水墨表现与通用 UI**：
  - `src/vfx/{VfxDirector.ts,InkCanvasLayer.tsx,MiasmaOverlay.tsx,CutInPlayer.tsx,filters.css}`
  - `src/ui/theme/inkTheme.css`
  - `src/ui/primitives/{XuanPanel,VermilionSealButton,BrushProgressBar,Tooltip}.tsx`
  - `src/ui/feedback/{FloatingTextLayer,ToastBanner}.tsx`
  - `src/ui/widgets/{DiscipleCard,TraitBadge,ApOrbs,ActionTimeline,BackpackGrid}.tsx`
- **Layer 4 场景分层与覆盖层**：
  - `src/scenes/SceneManager.tsx`
  - `src/scenes/boot/BootScene.tsx`、`src/scenes/loading/LoadingScene.tsx`、`src/scenes/title/TitleScene.tsx`
  - `src/scenes/sect/{SectScene,DisciplePanel,ExpeditionPrepScene,ExpeditionShopScene}.tsx`
  - `src/scenes/sect/panels/{CourtyardPanel,MeditationPanel,DisciplinePanel,ForgePanel,LibraryPanel,VaultDrawer}.tsx`
  - `src/scenes/expedition/ExpeditionScene.tsx`
  - `src/scenes/expedition/modals/{ChestModal,CampModal,ShopModal,FoodCheckModal,BackpackFullModal}.tsx`
  - `src/scenes/combat/{CombatScene,CombatHud}.tsx`
  - `src/scenes/overlays/{OverlayManager,PauseModal,SettlementModal,ConfirmDialog}.tsx`
- **闭环测试**：
  - `tests/engine/storeFlow.test.ts`

---

## 3. 接口契约 / 数据结构 / UI 硬性规范

### 3.1 补齐纯 TS 引擎函数签名（严禁依赖 React/DOM）
```typescript
// src/modules/sect/BuildingService.ts
export function assignMeditation(save: GameSave, discipleId: string): BuildingResult; // 校验静心观蒲团上限(3/4/5/6/8)与折扣费(300基价)，标记 status='meditating', recoveryTurnsLeft=1
export function assignDiscipline(save: GameSave, discipleId: string, action: 'remove' | 'lock', traitKind: 'positive' | 'negative', traitId: string): BuildingResult; // 校验戒律院院落上限(2/3/4/5/6)与GDD 7.1阶梯费用及折扣，执行消除或固化，标记 status='disciplining'
export function setEquippedSkills(save: GameSave, discipleId: string, equippedSkillIds: string[]): { nextSave: GameSave; ok: boolean; reason?: string }; // 必须 1..4 个且均在 learnedSkillIds 内

// src/modules/sect/SectManager.ts
export function startExpedition(
  save: GameSave,
  tier: ExpeditionTier,
  partyIds: string[],
  supplies: { itemId: string; quantity: number }[],
): { nextSave: GameSave; ok: boolean; reason?: string }; // 校验 canEnterTier、扣除补给灵石、校验背包<=12(+乾坤小袋+2)、生成12节点外围图、初始迷障 initialMiasmaForTier(tier)

// src/modules/expedition/NodeEventResolver.ts
export function swapExpeditionParty(exp: ExpeditionState, idxA: number, idxB: number): ExpeditionState; // 非战斗中调整 1-4 号位顺序
export function buyDungeonTreasure(save: GameSave, treasureId: string): { nextSave: GameSave; ok: boolean; reason?: string }; // 可使用宗门总灵石+本趟灵石购买，放入背包或提示满格
export function discardBackpackSlot(exp: ExpeditionState, slotIndex: number): ExpeditionState;
export function syncCombatOutcomeToExpedition(save: GameSave, combat: CombatState): GameSave; // 同步弟子 HP/道心/阵亡状态、拾回法宝、更新背包消耗、累计经验、若击败碎石魔猿则更新精英节点 cleared 与 objectiveCompleted
```

### 3.2 服务层与全局 Store 契约
- **`SaveService.ts`**：唯一持久化键名 `wxmj_save_v1`；提供 `loadSave(): GameSave | null`、`writeSave(save: GameSave): void`、`clearSave(): void`、`hasSave(): boolean`。**严禁实现文件导入或 JSON 导出功能**。
- **`useGameStore.ts`**：Zustand 组合 4 个 Slice（`app`、`sect`、`expedition`、`combat`）；所有状态变更调用纯函数引擎并在宗门/探索关键节点自动调用 `SaveService.writeSave`；战斗或结算事件通过 `EventBus.emit` 驱动 `AudioManager`、`VfxDirector`、`ToastBanner`、`FloatingTextLayer`。

### 3.3 全部页面硬性 UX 规范（逐条对齐 `docs/UI_UX_SPEC.md`）
1. **启动/加载/主菜单（`BootScene` / `LoadingScene` / `TitleScene`）**：
   - `BootScene` 自动检测本地存档与资产清单；`LoadingScene` 使用 `ui.brush_bars_kit` 风格进度条预加载目标场景 `manifest`；
   - `TitleScene` **仅 3 个主按钮**：`继续问心`（无存档置灰）、`新开宗门`（有存档弹 `ConfirmDialog`）、`设置`；**禁止出现存档导入/导出按钮**。
2. **宗门长卷（`SectScene`）与独立弟子面板（`DisciplePanel`）**：
   - 顶栏仅保留 **`[灵石]`、`[宝库]`（不显示件数）、`[设置]`**；**禁止显示 `[第 X 轮]`**、**禁止在顶栏显示 `[内门: 6/8]`**；
   - 右侧名册标题显示 **`内门弟子名册 (已招/上限)`**；**取消名册底部 `[查看详情/换装]` 按钮**；
   - **灵根前端隐藏具体数值 `R`**，一律调用 `formatSpiritRootLabel(element, spiritRootValue)` 仅展示 `金·玄级` 等品阶与 `ui.tier_badges_4` 视觉样式；
   - 点击任意弟子直接打开 `DisciplePanel`：显示姓名、等级、2:3 站立立绘（`<InkAssetImage />`）、灵根等级、正/负性格（固化性格叠加 `ui.seal_and_miasma_badges` 金印质感）、完整属性（含五行抗性/道心）、3 法宝槽、技能配置；支持在面板内**直接切换装备、切换 `6 选 4` 技能，以及「外门置业」解雇（二次确认并提示自动卸下归还法宝）**；
   - 5 大建筑弹窗中，**藏经阁**升级面板同时展示当前级与下一级完整效果变化（倍率、控制概率及可能优化的 AP/CD），不写死“AP 与 CD 不变”。
3. **两段式出征（`ExpeditionPrepScene` → `ExpeditionShopScene`）**：
   - `ExpeditionPrepScene`：左上角朱砂大印（`ui.vermilion_seal_btn` 视觉）**「返回宗门」**；中间上方**秘境大地图**分散展示四档秘境（点击选中，深处/绝地/太古禁地未解锁显示墨雾锁印）；左栏显示选中秘境的**适用等级、初始迷障档位、任务目标、预期奖励与解锁进度**；中间下方 **1–4 号位线性站位栏**（可换序，**点击上阵弟子直接打开 `DisciplePanel`**）；右栏展示内门弟子列表；右下角朱砂大印**「战前准备」**进入商店页；
   - `ExpeditionShopScene`：左栏补给货架（干粮 20/破障珠 45/回血丹 40/清心丹 45/净厄丹 35），右栏 **12 格背包实时占格预览**（食物 `×8`、破障珠 `×3`、3 种丹药独立占格 `×3`），允许 0 补给空手出征；右下角朱砂大印**「秘境出征」**触发 Loading 进入探索。
4. **秘境探索（`ExpeditionScene`）**：
   - 顶栏单行显示任务目标、**迷障进度条 + 档位徽章（如 `12/100 [一档·清朗]`）**、使用破障珠按钮、撤回宗门与设置；
   - **迷障效用采用悬停展示**：鼠标悬停在顶栏迷障数值/徽章上时弹出宣纸 `Tooltip` 显示当前生效词条（含一档·清朗增益：`命中 +5%、暴击率 +5%、道心扣减 -10%`）及下一档阈值提示；
   - 局部战争迷雾舆图仅显已访节点（CSS 灰化）及相邻未解锁节点（悬停预判迷障 `+12` 后新档位与距下次食物判定步数）；底部左侧支持非战斗拖拽调整 1–4 站位，右侧展示 12 格行囊（支持丢弃或满格弹出 `BackpackFullModal` 取舍）。
5. **横版回合战斗（`CombatScene` & `CombatHud`）**：
   - 顶栏：大回合数、速度行动轴（`ActionTimeline`）、迷障徽章（同样**悬停显示当前效果**）与战斗日志开关；
   - 舞台：我方清墨朝右、敌方浊墨朝左，四周叠放随迷障动态浸润的 `MiasmaOverlay`；
   - 底栏操作区（左/中上）：**4 个技能按钮 +「换位 (1AP)」按钮 +「结束回合」按钮集中排布在一起**（**「结束回合」按钮取消 `(保留 X 点 AP)` 文字**）；
   - **点选队友换位**：点击「换位」按钮（定身或 AP<1 时禁用）进入换位模式，舞台上**可换位的相邻队友脚下亮起朱砂水墨光圈**（接入 `ui.combat_target_ring`），直接点击该队友完成互换站位；
   - **技能区下方**：常驻展示**当前行动弟子的完整属性面板与 3 件装备法宝**（悬停看词条）；
   - **底栏右下侧**：常驻展示 **12 格行囊背包**，战斗中可直接点击背包内的 **回血丹 / 清心丹 / 净厄丹** 选定友方目标服用（各自独立 `1 CD` 倒计时），其余非丹药格呈灰显只读态；
   - **视觉资源替换与白底融合**：所有图片严格通过 `<InkAssetImage assetKey={...} />` 加载；对于白底 JPEG 素材在浅素绢/浅雾场景中的叠放，统一在 `filters.css` 提供 `.ink-multiply`（`mix-blend-mode: multiply`）或圆角裁切样式，确保画面融入感且后续替换 PNG 无需改组件结构。
6. **全局覆盖层（`overlays/`）**：
   - `PauseModal`（`ESC` 呼出）：音量、战斗倍速（1x/1.5x/2x）、Cut-in 精简开关、返回主菜单（**无存档导出**）；
   - `SettlementModal`：战利品与返程三联结算；`ConfirmDialog`：拦截外门置业、逃跑、撤回宗门、丢弃高价值宝物/法宝、新开宗门覆盖存档。

---

## 4. 边界条件与禁止修改范围
- **禁止修改**：`docs/` 下任何文档；`参考图/` 下任何原文件（只允许复制）；`src/core/` 与 `src/modules/` 严禁 `import react`、`react-dom` 或直接访问 `window` / `document` / `localStorage`。
- **禁止擅自加依赖**：沿用 `SPEC-001` 白名单（`react`、`react-dom`、`zustand`、`typescript`、`vite`、`vitest`），不安装 Three.js / PixiJS / Tailwind / 第三方组件库。
- **边界防护**：
  - 所有组件禁止硬编码 `/assets/images/...` 路径，必须通过 `ASSET_REGISTRY` 与 `AssetKey` 读取；
  - 魔化（`-200`）单位水平镜像移至敌方阵营并叠加 `.ink-berserk-enemy` 暗魔紫滤镜（`scaleX(-1)` + 暗紫光晕），不重绘独立贴图；
  - 敌方回合与失控回合期间锁定玩家指令输入，按演出时间轴步进并自动解锁；
  - 所有前端展示禁止出现数字灵根 `R`、禁止出现 `凡/灵/宝/仙` 或 `下/中/上/天` 旧词、禁止出现存档导入导出入口。

---

## 5. 验收命令与通过标准
```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

**通过标准**：
1. `npm.cmd run typecheck`（`tsc --noEmit`）退出码 `0`；
2. `npm.cmd test`（`vitest run`）退出码 `0`，既有 29 项测试全过，且 `assets.test.ts` 验证全部 **24 张**参考图在 `public/assets/images/` 真实存在、`storeFlow.test.ts` 验证完整闭环（开局 → 收入内门 → 静心观/戒律院/藏经阁/换装/外门置业 → `startExpedition` 编队购买 → 走图/开箱/破障珠 → 战斗多动/换位/独立丹药 CD → 结算回收 40% 推进轮次 → `SaveService` 序列化校验）；
3. `npm.cmd run build`（`vite build`）退出码 `0`，产物正常生成；
4. 代码检索验证：组件层无硬编码 `/assets/images/`、无 `导入|导出` 存档按钮、无灵根原始数值渲染、无 `保留.*AP` 按钮文案。

---

## 6. 回执输出
完成后将结果写入 `.handoff/RESULT-002.json`，字段固定为：
`task` / `status` (`done|partial|blocked`) / `changed_files` / `tests` (`cmd,passed,failed,summary`) / `deviations` / `blockers`。
