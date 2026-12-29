import type { Disciple, ElementType, ObsessionId } from '../../core/types/common.types';
import { weightedPick } from '../../core/utils/rng';

export interface ObsessionDef {
  id: ObsessionId;
  name: string;
  tagline: string;
  dustyBiasTitle: string;
  dustyBiasDesc: string;
  projectionPassiveTitle: string;
  projectionPassiveDesc: string;
}

export const OBSESSION_LIST: readonly ObsessionDef[] = [
  {
    id: 'greed',
    name: '贪婪',
    tagline: '逐宝忘身',
    dustyBiasTitle: '贪念暗起',
    dustyBiasDesc: '蒙尘时古匣必选深探，法宝掉率 +10%，迷障额外 +6，且必定触发伏击战。',
    projectionPassiveTitle: '噬灵贪相',
    projectionPassiveDesc: '每次出手窃取敌方 1 点灵气，本击灵力 +15%。',
  },
  {
    id: 'fear_death',
    name: '畏死',
    tagline: '惜命惊弦',
    dustyBiasTitle: '惊弓惜命',
    dustyBiasDesc: '回合结束时若生命低于 50%，后撤 1 格并获 15% 最大生命护盾，同队道心 -5。',
    projectionPassiveTitle: '惊魂护身',
    projectionPassiveDesc: '每回合开始获得 15% 最大生命护盾，受击时有概率后撤。',
  },
  {
    id: 'envy',
    name: '嫉妒',
    tagline: '妒贤伐能',
    dustyBiasTitle: '妒火攻心',
    dustyBiasDesc: '自身灵力 +12%，自身回合开始时令道心最高的存活队友道心 -8。',
    projectionPassiveTitle: '妒影夺心',
    projectionPassiveDesc: '优先锁定道心最高的弟子，命中后额外扣 15 道心。',
  },
  {
    id: 'bloodlust',
    name: '杀念',
    tagline: '嗜战成狂',
    dustyBiasTitle: '杀性难遏',
    dustyBiasDesc: '回合结束自动对生命最低的敌方追加 0.9× 灵力重击，自身道心 -15。',
    projectionPassiveTitle: '狂杀之相',
    projectionPassiveDesc: '攻击附带易伤且更易暴击，自身承受伤害 +15%。',
  },
  {
    id: 'dao_seeking',
    name: '求道',
    tagline: '执理入魔',
    dustyBiasTitle: '执理偏锋',
    dustyBiasDesc: '施放耗 2 点及以上灵气的技能伤害 +15%，但自身无法获得护盾。',
    projectionPassiveTitle: '绝尘道躯',
    projectionPassiveDesc: '免疫控制，全五行抗性 -20%；偶数回合施放蓄力群攻「绝尘道威」。',
  },
  {
    id: 'love_trial',
    name: '情劫',
    tagline: '牵挂难断',
    dustyBiasTitle: '情丝缠心',
    dustyBiasDesc: '存活队友受伤时自身回复 1 点灵气（每回合限 1 次），自身道心 -10。',
    projectionPassiveTitle: '情劫牵丝',
    projectionPassiveDesc: '受击时将 25% 伤害转嫁给一名随机存活的我方弟子。',
  },
];

export const OBSESSIONS: Record<ObsessionId, ObsessionDef> = Object.fromEntries(
  OBSESSION_LIST.map((entry) => [entry.id, entry]),
) as Record<ObsessionId, ObsessionDef>;

const VALID_OBSESSION_IDS: readonly ObsessionId[] = OBSESSION_LIST.map((entry) => entry.id);

export function getObsession(id: ObsessionId | undefined): ObsessionDef {
  if (id && OBSESSIONS[id]) return OBSESSIONS[id];
  return OBSESSIONS.greed;
}

/** 旧存档补齐：非法或缺失时按弟子 ID FNV-1a 哈希确定性映射到 6 大执念之一 */
export function resolveDiscipleObsession(disciple: Pick<Disciple, 'id' | 'obsessionId'>): ObsessionId {
  if (disciple.obsessionId && VALID_OBSESSION_IDS.includes(disciple.obsessionId)) return disciple.obsessionId;
  let hash = 0x811c9dc5;
  for (let index = 0; index < disciple.id.length; index += 1) {
    hash ^= disciple.id.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return OBSESSION_LIST[hash % OBSESSION_LIST.length].id;
}

const ELEMENT_OBSESSION_WEIGHTS: Record<ElementType, Record<ObsessionId, number>> = {
  metal: { greed: 15, fear_death: 10, envy: 20, bloodlust: 30, dao_seeking: 20, love_trial: 5 },
  wood: { greed: 10, fear_death: 15, envy: 15, bloodlust: 5, dao_seeking: 30, love_trial: 25 },
  water: { greed: 10, fear_death: 15, envy: 25, bloodlust: 5, dao_seeking: 20, love_trial: 25 },
  fire: { greed: 20, fear_death: 5, envy: 15, bloodlust: 35, dao_seeking: 15, love_trial: 10 },
  earth: { greed: 25, fear_death: 30, envy: 10, bloodlust: 5, dao_seeking: 20, love_trial: 10 },
};

/** 建角抽取主执念：按五行灵根倾向加权，确定性消耗 RNG */
export function rollDiscipleObsession(
  element: ElementType,
  rngState: number,
): { obsessionId: ObsessionId; rngState: number } {
  const weights = ELEMENT_OBSESSION_WEIGHTS[element] ?? ELEMENT_OBSESSION_WEIGHTS.metal;
  const picked = weightedPick(
    rngState,
    OBSESSION_LIST.map((entry) => ({ value: entry.id, weight: weights[entry.id] })),
  );
  return { obsessionId: picked.value ?? 'greed', rngState: picked.rngState };
}

export function formatObsessionTooltip(id: ObsessionId): { title: string; content: string } {
  const def = getObsession(id);
  return {
    title: `执念 · ${def.name}（${def.tagline}）`,
    content: `蒙尘偏执 · ${def.dustyBiasTitle}：${def.dustyBiasDesc}\n心魔化身 · ${def.projectionPassiveTitle}：${def.projectionPassiveDesc}`,
  };
}
