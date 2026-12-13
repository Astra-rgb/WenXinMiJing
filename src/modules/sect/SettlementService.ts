import { REFUND_RATE } from '../../core/constants/economy.constants';
import { TRAIT_TIER_WEIGHTS_RETURN } from '../../core/constants/taxonomy.constants';
import type { Disciple, EngineResult, GameEvent } from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { clamp } from '../../core/utils/math';
import { randomPick, weightedPick } from '../../core/utils/rng';
import { ITEMS } from '../../data/tables/items.table';
import { TRAIT_LIST, type TraitPolarity } from '../../data/tables/traits.table';
import { createDisciple } from '../disciples/DiscipleFactory';

export const EXP_THRESHOLDS = [100, 260, 500, 850, 1350] as const;

export function getDiscipleExpProgress(level: number, exp: number): { current: number; max: number; isMax: boolean } {
  if (level >= 6) {
    const cap = EXP_THRESHOLDS[EXP_THRESHOLDS.length - 1];
    return { current: cap, max: cap, isMax: true };
  }
  const prev = level <= 1 ? 0 : EXP_THRESHOLDS[level - 2];
  const next = EXP_THRESHOLDS[level - 1];
  return {
    current: Math.max(0, Math.min(next - prev, exp - prev)),
    max: Math.max(1, next - prev),
    isMax: false,
  };
}

function cloneSave(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    disciples: Object.fromEntries(
      Object.entries(save.disciples).map(([id, disciple]) => [id, { ...disciple, positiveTraits: disciple.positiveTraits.slice(), negativeTraits: disciple.negativeTraits.slice(), treasureIds: disciple.treasureIds.slice() }]),
    ),
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
  };
}

function grantExperience(disciple: Disciple, exp: number): void {
  disciple.exp += exp;
  while (disciple.level < 6 && disciple.exp >= EXP_THRESHOLDS[disciple.level - 1]) {
    disciple.level += 1;
    disciple.maxHp = Math.round(disciple.maxHp * 1.1);
    disciple.hp = disciple.maxHp;
    disciple.atk = Math.round(disciple.atk * 1.1 * 100) / 100;
    disciple.speed += 1;
    disciple.hitRate += 1;
    disciple.critRate += 1;
  }
}

function grantTrait(disciple: Disciple, polarity: TraitPolarity, rngState: number): number {
  const tierPick = weightedPick(
    rngState,
    [1, 2, 3, 4].map((tier) => ({ value: tier, weight: TRAIT_TIER_WEIGHTS_RETURN[tier - 1] })),
  );
  rngState = tierPick.rngState;
  const pool = TRAIT_LIST.filter((trait) => trait.polarity === polarity && trait.tier === tierPick.value);
  const picked = randomPick(rngState, pool);
  rngState = picked.rngState;
  if (!picked.value) return rngState;
  const slots = polarity === 'positive' ? disciple.positiveTraits : disciple.negativeTraits;
  if (slots.length >= 5) {
    const replaceable = slots.findIndex((slot) => !slot.locked);
    if (replaceable < 0) return rngState;
    slots[replaceable] = { id: picked.value.id, locked: false };
  } else if (!slots.some((slot) => slot.id === picked.value!.id)) {
    slots.push({ id: picked.value.id, locked: false });
  }
  return rngState;
}

export function settleExpedition(save: GameSave, outcome: 'victory' | 'retreat' | 'wipe'): EngineResult<GameSave> {
  const events: GameEvent[] = [];
  const nextSave = cloneSave(save);
  let rng = save.rngSeed >>> 0;
  const expedition = save.activeExpedition;

  if (expedition) {
    const nodes = Object.values(expedition.nodes);
    const battlesCleared = nodes.filter((node) => node.type === 'battle' && node.cleared).length;
    const eliteCleared = nodes.filter((node) => node.type === 'elite' && node.cleared).length;
    const rawExp = battlesCleared * 40 + eliteCleared * 65;
    const exp = outcome === 'victory' ? rawExp : Math.round(rawExp * 0.4);
    const party = expedition.partyOrder.map((id) => nextSave.disciples[id]).filter((disciple): disciple is Disciple => Boolean(disciple) && disciple.status !== 'dead' && disciple.level < 6);
    if (party.length > 0) {
      const perDisciple = Math.floor(exp / party.length);
      for (const disciple of party) grantExperience(disciple, perDisciple);
    }

    let refunded = 0;
    for (const slot of expedition.backpack) {
      const item = ITEMS[slot.itemId];
      if (!item) continue;
      refunded += slot.kind === 'relic'
        ? item.refundValue * slot.quantity
        : Math.round(item.price * REFUND_RATE) * slot.quantity;
    }
    nextSave.spiritStones += refunded + expedition.earnedSpiritStones;
    nextSave.completedRunsByTier[expedition.tier] += outcome === 'victory' ? 1 : 0;
    events.push({ type: 'SETTLEMENT', value: refunded + expedition.earnedSpiritStones, data: { outcome } });
  }

  for (const disciple of Object.values(nextSave.disciples)) {
    const inParty = expedition ? expedition.partyOrder.includes(disciple.id) : false;
    // GDD 7.4：非战斗撤回宗门，参战小队道心 -50，且最低只扣至蒙尘（-100）
    if (outcome === 'retreat' && inParty && disciple.status !== 'dead') {
      disciple.daoHeart = Math.max(-100, disciple.daoHeart - 50);
    }
    if (disciple.status === 'meditating') {
      const recovery = [50, 70, 95, 125, 160][nextSave.buildings.meditation - 1];
      disciple.daoHeart = Math.min(0, disciple.daoHeart + recovery);
      disciple.status = 'idle';
    }
    if (disciple.status === 'disciplining') {
      // 性格的消除/固化已在 assignDiscipline 中按目标执行，结算阶段只结束受戒状态
      disciple.status = 'idle';
    }
    disciple.recoveryTurnsLeft = Math.max(0, disciple.recoveryTurnsLeft - 1);

    if (outcome === 'victory') {
      if (disciple.daoHeart <= -100) rng = grantTrait(disciple, 'negative', rng);
      else if (disciple.daoHeart >= 100) rng = grantTrait(disciple, 'positive', rng);
      else {
        rng = grantTrait(disciple, 'positive', rng);
        rng = grantTrait(disciple, 'negative', rng);
      }
    }
  }

  nextSave.turnCount += 1;
  nextSave.activeExpedition = null;
  nextSave.recruitPool = [];
  for (let index = 0; index < 3; index += 1) {
    const created = createDisciple('metal', rng);
    rng = created.rngState;
    nextSave.recruitPool.push(created.nextState);
  }
  nextSave.rngSeed = rng >>> 0;
  return { nextState: nextSave, events, rngState: rng };
}

export function totalDaoHeartOfParty(save: GameSave, ids: string[]): number {
  return ids.reduce((sum, id) => sum + clamp(save.disciples[id]?.daoHeart ?? 0, -200, 200), 0);
}
