import type { ElementType, QualityTier } from '../../core/types/common.types';

export interface TreasureModifiers {
  hpPct?: number;
  atkPct?: number;
  critRate?: number;
  hitRate?: number;
  evasion?: number;
  speedPct?: number;
  resistPct?: number;
  deathDoorResist?: number;
  apBonus?: number;
}

export interface TreasureDef {
  id: string;
  name: string;
  tier: QualityTier;
  element?: ElementType;
  modifiers: TreasureModifiers;
  flags?: readonly string[];
}

export const TREASURE_LIST: readonly TreasureDef[] = [
  { id: 'treasure_001', name: '玄铁护臂', tier: 'huang', modifiers: { hpPct: 0.08 } },
  { id: 'treasure_002', name: '淬锋短剑', tier: 'huang', modifiers: { atkPct: 0.08 } },
  { id: 'treasure_004', name: '青云履', tier: 'huang', modifiers: { speedPct: 0.1 } },
  { id: 'treasure_006', name: '破军珠', tier: 'huang', modifiers: { critRate: 8 } },
  { id: 'treasure_007', name: '五色石', tier: 'huang', modifiers: { resistPct: 0.06 } },
  { id: 'treasure_013', name: '清心玉佩', tier: 'xuan', modifiers: {}, flags: ['post_battle_dao_heart_15'] },
  { id: 'treasure_015', name: '聚灵葫', tier: 'xuan', modifiers: { apBonus: 1 } },
  { id: 'treasure_020', name: '裂甲针', tier: 'xuan', element: 'metal', modifiers: {}, flags: ['metal_pierce_20'] },
  { id: 'treasure_021', name: '缚灵藤', tier: 'xuan', element: 'wood', modifiers: {}, flags: ['control_ap_refund'] },
  { id: 'treasure_022', name: '净水瓶', tier: 'xuan', element: 'water', modifiers: {}, flags: ['heal_cleanse'] },
  { id: 'treasure_023', name: '助燃符', tier: 'xuan', element: 'fire', modifiers: {}, flags: ['burn_double_chance'] },
  { id: 'treasure_024', name: '定岳印', tier: 'xuan', element: 'earth', modifiers: {}, flags: ['taunt_immune_forced_move'] },
  { id: 'treasure_025', name: '替命草人', tier: 'di', modifiers: { evasion: 10 }, flags: ['scarecrow'] },
  { id: 'treasure_028', name: '乾坤小袋', tier: 'di', modifiers: { speedPct: 0.08 }, flags: ['backpack_plus2'] },
  { id: 'treasure_031', name: '庚金剑匣', tier: 'di', element: 'metal', modifiers: { critRate: 12 } },
  { id: 'treasure_033', name: '翠玉生机枝', tier: 'di', element: 'wood', modifiers: { hpPct: 0.12 }, flags: ['regen_duration_plus1'] },
  { id: 'treasure_037', name: '离火琉璃盏', tier: 'di', element: 'fire', modifiers: { hitRate: 12 } },
  { id: 'treasure_039', name: '玄武重盾', tier: 'di', element: 'earth', modifiers: { resistPct: 0.2 }, flags: ['battle_start_shield_20'] },
  { id: 'treasure_041', name: '太虚八卦镜', tier: 'tian', modifiers: { atkPct: 0.16, critRate: 12, resistPct: 0.12, apBonus: 1 } },
];

export const TREASURES: Record<string, TreasureDef> = Object.fromEntries(
  TREASURE_LIST.map((treasure) => [treasure.id, treasure]),
);

export const TREASURE_TIER_BY_ID: Record<string, QualityTier> = Object.fromEntries(
  TREASURE_LIST.map((treasure) => [treasure.id, treasure.tier]),
);

/** 秘境宝肆法宝定价（按品阶），可使用宗门总灵石 + 本趟已获灵石 */
export const TREASURE_SHOP_PRICES: Record<QualityTier, number> = {
  huang: 320,
  xuan: 780,
  di: 1600,
  tian: 3200,
};

const LEGACY_RELIC_PREFIX = 'legacy_relic:';
const LEGACY_ELEMENTS: readonly ElementType[] = ['metal', 'wood', 'water', 'fire', 'earth'];

/** 先贤遗泽五行微幅强化词条（叠加在法宝本体词条之上） */
const LEGACY_RELIC_BONUS: Record<ElementType, TreasureModifiers> = {
  metal: { atkPct: 0.04 },
  wood: { hpPct: 0.05 },
  water: { evasion: 4 },
  fire: { critRate: 4 },
  earth: { resistPct: 0.04 },
};

function parseLegacyRelicId(id: string): { baseId: string; element: ElementType } | null {
  if (!id.startsWith(LEGACY_RELIC_PREFIX)) return null;
  const rest = id.slice(LEGACY_RELIC_PREFIX.length);
  const separator = rest.lastIndexOf(':');
  if (separator <= 0) return null;
  const baseId = rest.slice(0, separator);
  const element = rest.slice(separator + 1) as ElementType;
  if (!LEGACY_ELEMENTS.includes(element)) return null;
  return { baseId, element };
}

export function isLegacyRelicId(id: string): boolean {
  return parseLegacyRelicId(id) !== null;
}

/** 将「先贤遗泽」动态 ID 归一化回基础法宝 ID；普通法宝原样返回 */
export function getBaseTreasureId(id: string): string {
  const parsed = parseLegacyRelicId(id);
  return parsed ? parsed.baseId : id;
}

/** 生成「先贤遗泽」动态 ID；若输入已是遗泽 ID 先归一化，避免前缀套娃 */
export function makeLegacyRelicId(baseId: string, element: ElementType): string {
  return `${LEGACY_RELIC_PREFIX}${getBaseTreasureId(baseId)}:${element}`;
}

export function getTreasureTier(id: string): QualityTier | undefined {
  return TREASURE_TIER_BY_ID[getBaseTreasureId(id)];
}

export function getTreasure(id: string): TreasureDef | undefined {
  const parsed = parseLegacyRelicId(id);
  if (!parsed) return TREASURES[id];
  const base = TREASURES[parsed.baseId];
  if (!base) return undefined;
  const bonus = LEGACY_RELIC_BONUS[parsed.element];
  const modifiers: TreasureModifiers = { ...base.modifiers };
  for (const [key, value] of Object.entries(bonus) as [keyof TreasureModifiers, number][]) {
    modifiers[key] = (modifiers[key] ?? 0) + value;
  }
  return {
    ...base,
    id,
    name: `先贤遗泽·${base.name}`,
    element: base.element ?? parsed.element,
    modifiers,
    ...(base.flags ? { flags: base.flags } : {}),
  };
}

export function getTreasureByName(name: string): TreasureDef | undefined {
  return TREASURE_LIST.find((treasure) => treasure.name === name);
}

export function hasTreasureFlag(discipleTreasureIds: readonly (string | null)[], flag: string): boolean {
  return discipleTreasureIds.some((id) => (id ? (getTreasure(id)?.flags ?? []).includes(flag) : false));
}
