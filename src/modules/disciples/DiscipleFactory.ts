import { ELEMENTS } from '../../core/constants/combat.constants';
import {
  ELEMENT_LABELS,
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

const TIERS: QualityTier[] = ['huang', 'xuan', 'di', 'tian'];

export interface CreateDiscipleOptions {
  minSpiritRoot?: number;
}

export function createDisciple(
  element: ElementType,
  rngState: number,
  options: CreateDiscipleOptions = {},
): EngineResult<Disciple> {
  const events: GameEvent[] = [];
  let rng = rngState;

  const tierRoll = weightedPick(rng, TIERS.map((tier) => ({ value: tier, weight: SPIRIT_ROOT_WEIGHTS[tier] })));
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
  const avatarRoll = randomInt(rng, 1, 4);
  rng = avatarRoll.rngState;

  const disciple: Disciple = {
    id: `disciple_${element}_${nameRoll.value}`,
    name: `${ELEMENT_LABELS[element]}修·${String(nameRoll.value).slice(-2)}`,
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
    learnedSkillIds,
    equippedSkillIds: learnedSkillIds.slice(0, 4),
    skillLevels: Object.fromEntries(learnedSkillIds.map((id) => [id, 1])),
    positiveTraits: traitSlots.filter((slot) => TRAIT_LIST.find((trait) => trait.id === slot.id)?.polarity === 'positive'),
    negativeTraits: traitSlots.filter((slot) => TRAIT_LIST.find((trait) => trait.id === slot.id)?.polarity === 'negative'),
    treasureIds: [null, null, null],
    status: 'idle',
    recoveryTurnsLeft: 1,
    daoHeart: 0,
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
