import { ELEMENTS } from '../../core/constants/combat.constants';
import {
  SPIRIT_ROOT_RANGES,
  SPIRIT_ROOT_WEIGHTS,
  TRAIT_TIER_WEIGHTS_RECRUIT,
} from '../../core/constants/taxonomy.constants';
import type { Disciple, ElementType, EngineResult, GameEvent, QualityTier } from '../../core/types/common.types';
import { randomChance, randomInt, randomPick, weightedPick } from '../../core/utils/rng';
import { SKILL_LIST, getBasicSkillId } from '../../data/tables/skills.table';
import { TRAIT_LIST, type TraitDef } from '../../data/tables/traits.table';
import { calculateSpiritRoot } from '../stats/SpiritRootCalculator';
import { computeDiscipleStats } from '../stats/AttributeAggregator';
import { rollDiscipleObsession } from '../../data/tables/obsessions.table';

const TIERS: QualityTier[] = ['huang', 'xuan', 'di', 'tian'];

/** 修仙姓氏池：经典克制，与五行无关 */
const CULTIVATOR_SURNAMES: readonly string[] = [
  '沈', '陆', '苏', '林', '顾', '谢', '云', '温', '萧', '叶', '楚', '裴', '江', '白', '慕', '秦',
];

/** 五行意象双字名池：每系 12 个雅名 */
const CULTIVATOR_GIVEN_NAMES: Record<ElementType, readonly string[]> = {
  metal: ['清霜', '玄策', '鸣金', '锐锋', '素刃', '霜华', '秋水', '玉衡', '长庚', '断岳', '铮鸣', '寒锋'],
  wood: ['青崖', '苍梧', '栖梧', '扶疏', '松风', '竹影', '青蘅', '长荣', '春深', '木樨', '云栖', '疏桐'],
  water: ['沧澜', '听澜', '清漪', '溯洄', '寒江', '碧落', '雪汀', '沐尘', '涵秋', '泛舟', '涟漪', '澄波'],
  fire: ['赤霞', '丹枫', '照野', '燎原', '炎煌', '灼华', '流朱', '炽羽', '烟岚', '红绡', '星灿', '焚霜'],
  earth: ['镇岳', '厚德', '承安', '坤元', '磐石', '安澜', '嵩起', '岑岚', '岩溪', '陇云', '敦厚', '泰和'],
};

/** 确定性生成三字修仙姓名（姓 + 按五行意象取的双字名），严禁使用 Math.random */
export function generateCultivatorName(
  element: ElementType,
  rngState: number,
): { name: string; rngState: number } {
  const givenPool = CULTIVATOR_GIVEN_NAMES[element] ?? CULTIVATOR_GIVEN_NAMES.metal;
  const surnameRoll = randomPick(rngState, CULTIVATOR_SURNAMES);
  const givenRoll = randomPick(surnameRoll.rngState, givenPool);
  const surname = surnameRoll.value ?? CULTIVATOR_SURNAMES[0];
  const given = givenRoll.value ?? givenPool[0];
  return { name: `${surname}${given}`, rngState: givenRoll.rngState };
}

export interface CreateDiscipleOptions {
  minSpiritRoot?: number;
  tierWeights?: Record<QualityTier, number>;
}

export function createDisciple(
  element: ElementType,
  rngState: number,
  options: CreateDiscipleOptions = {},
): EngineResult<Disciple> {
  const events: GameEvent[] = [];
  let rng = rngState;

  const weights = options.tierWeights ?? SPIRIT_ROOT_WEIGHTS;
  const tierRoll = weightedPick(rng, TIERS.map((tier) => ({ value: tier, weight: weights[tier] })));
  rng = tierRoll.rngState;
  const tier = tierRoll.value ?? 'huang';
  const range = SPIRIT_ROOT_RANGES[tier];
  const min = Math.max(range.min, options.minSpiritRoot ?? range.min);
  const valueRoll = randomInt(rng, Math.min(min, range.max), range.max);
  rng = valueRoll.rngState;
  const spiritRootValue = valueRoll.value;

  const elementSkills = SKILL_LIST.filter((skill) => skill.element === element);
  const basicSkill = getBasicSkillId(element);
  const skillRoll = randomPick(rng, elementSkills.filter((skill) => skill.id !== basicSkill));
  rng = skillRoll.rngState;
  const learnedSkillIds = [basicSkill];
  for (let index = 0; index < 3; index += 1) {
    const pool = elementSkills.filter((skill) => !learnedSkillIds.includes(skill.id));
    const picked = randomPick(rng, pool);
    rng = picked.rngState;
    if (picked.value) learnedSkillIds.push(picked.value.id);
  }

  const traitSlots: { id: string; locked: boolean }[] = [];
  for (const polarity of ['positive', 'negative'] as const) {
    const roll = randomChance(rng, 0.5);
    rng = roll.rngState;
    if (!roll.value) continue;
    const tierPick = weightedPick(
      rng,
      [1, 2].map((tierIndex) => ({ value: tierIndex, weight: TRAIT_TIER_WEIGHTS_RECRUIT[tierIndex - 1] })),
    );
    rng = tierPick.rngState;
    const candidates = TRAIT_LIST.filter(
      (trait): trait is TraitDef => trait.polarity === polarity && trait.tier === tierPick.value,
    );
    const picked = randomPick(rng, candidates);
    rng = picked.rngState;
    if (picked.value) traitSlots.push({ id: picked.value.id, locked: false });
  }

  const nameRoll = randomInt(rng, 1000, 9999);
  rng = nameRoll.rngState;
  const cultivatorName = generateCultivatorName(element, rng);
  rng = cultivatorName.rngState;
  const avatarRoll = randomInt(rng, 1, 4);
  rng = avatarRoll.rngState;
  // 执念抽取使用派生种子，不推进主 RNG 流，保证旧存档与既有随机序列完全兼容
  const obsessionRoll = rollDiscipleObsession(element, (rng ^ 0x9e3779b9) >>> 0);

  const disciple: Disciple = {
    id: `disciple_${element}_${nameRoll.value}`,
    name: cultivatorName.name,
    avatarVariant: avatarRoll.value,
    element,
    spiritRootValue,
    level: 1,
    exp: 0,
    maxHp: 100,
    hp: 100,
    atk: 20,
    critRate: 8,
    hitRate: 92,
    evasion: 8,
    speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65,
    forgeTier: 0,
    spiritForgeTier: 0,
    hpForgeTier: 0,
    learnedSkillIds,
    equippedSkillIds: learnedSkillIds.slice(0, 4),
    skillLevels: Object.fromEntries(learnedSkillIds.map((id) => [id, 1])),
    positiveTraits: traitSlots.filter((slot) => TRAIT_LIST.find((trait) => trait.id === slot.id)?.polarity === 'positive'),
    negativeTraits: traitSlots.filter((slot) => TRAIT_LIST.find((trait) => trait.id === slot.id)?.polarity === 'negative'),
    treasureIds: [null, null, null],
    status: 'idle',
    recoveryTurnsLeft: 1,
    daoHeart: 0,
    obsessionId: obsessionRoll.obsessionId,
  };

  const stats = computeDiscipleStats(disciple);
  disciple.maxHp = stats.maxHp;
  disciple.hp = stats.maxHp;
  disciple.atk = stats.atk;
  disciple.critRate = stats.critRate;
  disciple.hitRate = stats.hitRate;
  disciple.evasion = stats.evasion;
  disciple.speed = stats.speed;
  disciple.resistances = stats.resistances;
  disciple.deathDoorResist = stats.deathDoorResist;

  events.push({
    type: 'SPIRIT_ROOT_ROLLED',
    unitId: disciple.id,
    label: calculateSpiritRoot(spiritRootValue).tier,
    data: { element: ELEMENTS.includes(element) ? element : element },
  });

  return { nextState: disciple, events, rngState: rng };
}
