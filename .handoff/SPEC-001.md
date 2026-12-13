# SPEC-001 《问心秘境》工程脚手架、可替换资产注册表与纯 TS 核心引擎

## 1. 目标（可验收）
搭建《问心秘境》React + TypeScript + Vite + Vitest 五层单向依赖工程骨架；将 `参考图/` 现有 17 张美术素材完整复制映射至 `public/assets/images/`，建立强类型可热替换的 `ASSET_REGISTRY` 与统一 `<InkAssetImage>` 程序水墨占位兜底组件；完整实现 Layer 0（`src/core/`）、Layer 1（`src/data/` 阶段一配置表）与 Layer 2（`src/modules/` 纯 TS 确定性规则引擎），使全套 Vitest 单元测试、`tsc --noEmit` 与 `vite build` 全部通过（全量交互场景 UI 将在后续 `SPEC-002` 中接入）。

---

## 2. 涉及文件与位置指针

### 2.1 设计文档权威指针（只读参考，严禁修改）
- `docs/WXMJgdd.md:1-380`：核心玩法、30 个五行技能（`CD ≥ 1`）、道心与 8 通明 Buff、迷障与 12 格背包、性格与法宝库、宗门 5 建筑费用表。
- `docs/MVP_SPEC.md:1-513`：阶段一精选清单（`1.2`）、完整零魔法数字数值表（`2.1–2.8`）、五层目录规划（`3.1–3.3`）、TS 数据契约与 11 步结算管线（`4.1–4.3`）、单测矩阵（`6`）。
- `docs/UI_UX_SPEC.md:1-254`：前端隐藏灵根数值 `R` 仅显品阶、迷障悬停显效、独立弟子面板与战斗交互语义。
- `docs/WXMJ_ArtStyleGuide.md:1-275`：新国风水墨色板、4 阶性格降饱和配色与程序复用滤镜规范。

### 2.2 现有美术资源复制映射（保留 `参考图/` 原件不动，复制到 `public/assets/images/`）
- `参考图/宗门主界面.jpeg` → `public/assets/images/scenes/sect_main.jpeg`
- `参考图/荒林古道.jpeg` → `public/assets/images/scenes/combat_outer.jpeg`
- `参考图/腐木傀儡.jpeg` → `public/assets/images/monsters/rotten_wood_puppet_idle.jpeg`
- `参考图/九宫格素绢双墨框主面板底板.jpeg` → `public/assets/images/ui/panel_frame_9slice.jpeg`
- `参考图/独立方形双墨槽位框.jpeg` → `public/assets/images/ui/slot_frame_square.jpeg`
- `参考图/四品阶法宝合集样本.jpeg` → `public/assets/images/anchors/treasure_4tier_sample.jpeg`
- `参考图/金女修站立立绘.jpeg` → `public/assets/images/disciples/metal_f_stand.jpeg`
- `参考图/金女修半身.jpeg` → `public/assets/images/disciples/metal_f_portrait.jpeg`
- `参考图/金女修战斗准备.jpeg` → `public/assets/images/disciples/metal_f_idle.jpeg`
- `参考图/金女修攻击.jpeg` → `public/assets/images/disciples/metal_f_attack.jpeg`
- `参考图/金女修受击.jpeg` → `public/assets/images/disciples/metal_f_hit.jpeg`
- `参考图/金女修吃药.jpeg` → `public/assets/images/disciples/metal_f_potion.jpeg`
- `参考图/金女修濒死拄剑.jpeg` → `public/assets/images/disciples/metal_f_deaths_door.jpeg`
- `参考图/金女修阵亡.jpeg` → `public/assets/images/disciples/metal_f_dead.jpeg`
- `参考图/金女修道心通明.jpeg` → `public/assets/images/disciples/metal_f_cutin_enlightened.jpeg`
- `参考图/金女修入魔.jpeg` → `public/assets/images/disciples/metal_f_cutin_dusty.jpeg`
- `参考图/金女修魔化.jpeg` → `public/assets/images/disciples/metal_f_cutin_broken.jpeg`

### 2.3 新建工程文件清单
- **工程配置与最小启动页**：
  - 新建 `package.json`、`tsconfig.json`、`vite.config.ts`、`vitest.config.ts`、`index.html`
  - 新建 `src/main.tsx`、`src/App.tsx`（最小资产+引擎健康检查启动页：展示已注册 17 张参考图与程序化水墨 SVG 占位块，供后续 `SPEC-002` 接管场景路由）
- **Layer 0 基础设施（`src/core/`，零 React/DOM 依赖）**：
  - 新建 `src/core/constants/{combat,economy,taxonomy,scene}.constants.ts`
  - 新建 `src/core/events/{EventBus,GameEvents}.ts`
  - 新建 `src/core/base/{BaseEntity,BaseEffect,BaseSystem,BaseSceneController}.ts`
  - 新建 `src/core/utils/{rng,math,collection,validator}.ts`
  - 新建 `src/core/types/{common,save,asset}.types.ts`
- **Layer 1 静态配置与可替换资产层（`src/data/`）**：
  - 新建 `src/data/tables/{skills,traits,treasures,enlightenment,items,monsters,buildings}.table.ts`
  - 新建 `src/data/levels/outer.level.ts`
  - 新建 `src/data/manifests/{assetRegistry,boot.manifest,sect.manifest,outer.manifest}.ts`
- **Layer 2 核心业务引擎（`src/modules/`，零 React/DOM 依赖）**：
  - 新建 `src/modules/stats/{SpiritRootCalculator,AttributeAggregator,CombatFormulas}.ts`
  - 新建 `src/modules/disciples/{DiscipleEntity,DiscipleFactory,DaoHeartSystem}.ts`
  - 新建 `src/modules/enemies/{EnemyEntity,EnemyAI,EncounterBuilder}.ts`
  - 新建 `src/modules/items/{BackpackManager,LootGenerator,EquipmentService}.ts`
  - 新建 `src/modules/combat/{CombatEngine,TurnTimeline,PositionSystem,SkillExecutor}.ts`
  - 新建 `src/modules/expedition/{MapGenerator,MiasmaSystem,NodeEventResolver}.ts`
  - 新建 `src/modules/sect/{SectManager,BuildingService,SettlementService}.ts`
- **最小资产渲染兜底组件（`src/ui/primitives/`）**：
  - 新建 `src/ui/primitives/InkAssetImage.tsx`（统一读取 `ASSET_REGISTRY`，有图用 `<img>`，缺失或 `onError` 自动降级渲染程序化水墨 SVG 占位）
- **自动化测试（`tests/engine/`）**：
  - 新建 `tests/engine/{formulas,combat,daoheart,expedition,sect,assets}.test.ts`

---

## 3. 接口契约 / 数据结构 / 函数签名

### 3.1 可替换美术资产契约（`src/core/types/asset.types.ts` & `src/data/manifests/assetRegistry.ts`）
```typescript
export type AssetFallbackKind =
  | 'disciple_pose'
  | 'monster_pose'
  | 'scene_bg'
  | 'ui_frame'
  | 'icon_skill'
  | 'icon_item'
  | 'icon_treasure';

export interface AssetEntry {
  key: AssetKey;
  src: string | null; // 已有图填 '/assets/images/...'，未制作填 null；后期换图只改此处一行
  aspectRatio: '1:1' | '2:3' | '16:9';
  facing: 'right' | 'left' | 'none';
  fallbackKind: AssetFallbackKind;
  fallbackLabel: string;
  fallbackElement?: ElementType;
  fallbackTier?: QualityTier;
}

export function resolveAsset(key: AssetKey): AssetEntry;
```
- **AssetKey 覆盖范围**：
  1. 已实装的 17 张参考图：`scene.sect_main`、`scene.combat_outer`、`monster.rotten_wood_puppet.idle`、`ui.panel_frame_9slice`、`ui.slot_frame_square`、`anchor.treasure_4tier_sample`、`disciple.metal.stand|portrait|idle|attack|hit|potion|deaths_door|dead|cutin_enlightened|cutin_dusty|cutin_broken`；
  2. 尚未出图但阶段一需代码占位的 Key（`src: null`）：其余四系弟子（`wood|water|fire|earth`）默认 `stand`/`idle`/`portrait`、其余 3 种外围怪（`heart_corrupt_crow`、`crimson_tail_fox`、`stone_smash_ape`）默认 `idle`、核心图标/探索插画占位（`scene.title`、`scene.expedition_map`、`scene.camp`、`scene.shop`）。

### 3.2 核心业务数据结构（严格对齐 `docs/MVP_SPEC.md:346-436`）
- `ElementType = 'metal' | 'wood' | 'water' | 'fire' | 'earth'`
- `QualityTier = 'huang' | 'xuan' | 'di' | 'tian'`（黄/玄/地/天统一分级，禁止出现 `low/mid/high/heaven` 或 `凡/灵/宝/仙`）
- `DaoHeartPhase = 'broken' | 'dusty' | 'clear' | 'enlightened'`
- `PositionSlot = 1 | 2 | 3 | 4`
- `Disciple`、`CombatUnit`（含 `skillCooldowns` 与独立 `potionCooldowns`）、`BackpackSlot`（按 `itemId` 独立占格）、`ExpeditionState`、`GameSave`（`schemaVersion: 1`）字段名与类型必须与 `docs/MVP_SPEC.md:352-436` 完全一致。

### 3.3 核心模块导出纯函数签名（确定性 `RngState` 输入输出）
```typescript
export interface EngineResult<T> {
  nextState: T;
  events: GameEvent[];
  rngState: number;
}

// 1. 数值与灵根（stats/）
export function calculateSpiritRoot(value: number): {
  tier: QualityTier;        // 1..35 huang, 36..65 xuan, 66..88 di, 89..100 tian
  attrBonusPct: number;     // round(40 * r^1.25)
  skillMultiplier: number;  // 0.85 + 0.70 * r^1.25
};
export function formatSpiritRootLabel(element: ElementType, value: number): string; // 严禁包含数字 value，仅返回如 '金·玄级'
export function computeDiscipleStats(disciple: Disciple, context?: { position?: PositionSlot; hpRatio?: number }): ComputedStats;

// 2. 弟子生成与道心（disciples/）
export function createDisciple(element: ElementType, rngState: number, options?: { minSpiritRoot?: number }): EngineResult<Disciple>;
export function applyDaoHeartChange(unit: CombatUnit, delta: number, allies: CombatUnit[], rngState: number): {
  updatedUnit: CombatUnit;
  updatedAllies: CombatUnit[];
  events: GameEvent[];
  rngState: number;
  allWipedByCorruption: boolean;
};

// 3. 战斗引擎（combat/）
export function createCombatState(party: Disciple[], partyOrder: string[], encounterKind: 'normal' | 'elite', miasma: number, rngState: number): EngineResult<CombatState>;
export type CombatAction =
  | { type: 'USE_SKILL'; unitId: string; skillId: string; targetUnitId?: string }
  | { type: 'USE_POTION'; unitId: string; itemId: string; targetUnitId: string }
  | { type: 'SWAP_POSITION'; unitId: string; targetUnitId: string } // 必须为相邻友方，消耗 1 AP
  | { type: 'END_TURN'; unitId: string }
  | { type: 'FLEE'; unitId: string };
export function dispatchCombatAction(state: CombatState, action: CombatAction, rngState: number): EngineResult<CombatState>;
export function stepEnemyTurn(state: CombatState, rngState: number): EngineResult<CombatState>;

// 4. 探索与背包（expedition/ & items/）
export function generateOuterMap(rngState: number): EngineResult<Record<string, MapNode>>;
export function moveToMapNode(exp: ExpeditionState, disciples: Record<string, Disciple>, targetNodeId: string, rngState: number): EngineResult<{ expedition: ExpeditionState; disciples: Record<string, Disciple>; triggeredEncounter: 'none' | 'normal' | 'elite' | 'ambush' }>;
export function useWardOrb(exp: ExpeditionState): { nextState: ExpeditionState; ok: boolean }; // 迷障 -25，下限 0
export function addItemToBackpack(backpack: BackpackSlot[], maxSlots: number, itemId: string, quantity: number): { backpack: BackpackSlot[]; overflow: number };

// 5. 宗门养成与结算（sect/）
export function createInitialSave(rngSeed?: number): GameSave;
export function recruitDisciple(save: GameSave, candidateId: string): { nextSave: GameSave; ok: boolean; reason?: string }; // 收入内门
export function dismissDisciple(save: GameSave, discipleId: string): { nextSave: GameSave; returnedTreasures: string[] }; // 外门置业
export function equipTreasure(save: GameSave, discipleId: string, slotIndex: 0 | 1 | 2, treasureId: string | null): { nextSave: GameSave; ok: boolean; reason?: string };
export function settleExpedition(save: GameSave, outcome: 'victory' | 'retreat' | 'wipe'): EngineResult<GameSave>;
```

---

## 4. 边界条件与禁止修改范围

### 4.1 必须严格遵守的规则边界
1. **冷却规则**：所有 30 个五行技能 `CD ≥ 1`（释放后当回合不可再用，轮到该单位下一大回合开始减 1）；3 种丹药均耗 `1 AP`、固定 `1 CD`，且 `potionCooldowns` 按 `itemId` 各自独立结算。
2. **背包与宝箱**：初始 `12` 格（乾坤小袋 `+2`）；单格堆叠：食物 `×8`、破障珠 `×3`、每种丹药各自占格 `×3`、5 种宝箱宝物各自按 `itemId` 独立占格并按表堆叠（`4/3/2/2/1`）、法宝 `×1`。
3. **迷障**：外围初始迷障 `0`，每首次解锁新节点 `+12`（上限 `100`）；**一档·清朗（`0–20`）** 生效我方命中 `+5%`、暴击率 `+5%`、受到道心扣减 `-10%`。
4. **编队与怪物**：外围普通与精英战斗均**固定生成 4 只怪物**（填满敌 1–4）；`Lv.3+` 弟子禁止进入外围秘境。
5. **濒死与魔化**：按 `docs/MVP_SPEC.md:470-489` 11 步严格顺序执行；濒死基础抗性 `65%` 上限 `85%`，失败后再检【替死稻草人】；魔化（`-200`）敌我不分，敌灭转阵营被队友击空直接解除魔化并回 `10%` 血置 `-100`（不判濒死）；通明（`+100`）本趟锁定不重抽；蒙尘/破碎单场连锁各限 1 次。
6. **性格与法宝**：初始收入内门仅抽一阶（`65%`）/ 二阶（`35%`）性格，返程觉醒按 `48% / 30% / 16% / 6%`；同弟子不可装同名法宝且最多装 **1 件天级法宝**；外门置业自动卸下并归还法宝至 `inventoryTreasureIds`；藏经阁允许高阶技能升级在配置表中配置 AP 减免（最低 `1 AP`）或 CD 缩减（最低 `1 CD`）。
7. **灵根展示隐蔽**：`formatSpiritRootLabel` 等任何面向玩家展示的格式化函数严禁包含具体数字 `R`。

### 4.2 禁止修改与依赖红线
- **禁止修改**：`docs/` 目录下任何文件；`参考图/` 目录下任何原文件（只允许复制至 `public/assets/images/`）；`.handoff/` 除回执文件外的其余文件。
- **禁止跨层引用**：`src/core/` 与 `src/modules/` 严禁 `import react`、`react-dom` 或引用 `window`、`document`、`localStorage`。
- **依赖白名单**：仅允许运行依赖 `react`、`react-dom`、`zustand` 与开发依赖 `typescript`、`vite`、`@vitejs/plugin-react`、`vitest`、`@types/react`、`@types/react-dom`、`@vitest/coverage-v8`（可选）。禁止擅自安装 Three.js、PixiJS、Tailwind 或重型组件库。

---

## 5. 验收命令与通过标准

在仓库根目录执行（Windows PowerShell 5.1 若禁用 `npm.ps1` 则改用 `npm.cmd`）：
```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

**通过标准**：
1. `npm.cmd run typecheck`（`tsc --noEmit`）退出码 `0`，零类型错误；
2. `npm.cmd test`（`vitest run`）退出码 `0`，`tests/engine/` 下 6 个测试套件 100% 通过，完整覆盖 `docs/MVP_SPEC.md:506-513` 全部 6 大测试矩阵以及 `assets.test.ts`（校验 17 张参考图目标文件存在且每个 `AssetKey` 有有效兜底元信息）；
3. `npm.cmd run build`（`vite build`）退出码 `0`，成功输出 `dist/` 构建产物。

---

## 6. 回执输出
完成后将结果写入 `.handoff/RESULT-001.json`，字段固定为：
`task` / `status` (`done|partial|blocked`) / `changed_files` / `tests` (`cmd,passed,failed,summary`) / `deviations` / `blockers`。
