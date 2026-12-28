import {
  INITIAL_MIN_XUAN_SPIRIT_ROOT,
  RELIC_VALUES,
  RELIC_WEIGHTS,
} from '../../core/constants/economy.constants';
import { DAO_HEART_MAX, DAO_HEART_MIN, ELEMENTS, SKILL_MAX_LEVEL } from '../../core/constants/combat.constants';
import type {
  BackpackSlot,
  Disciple,
  ExpeditionState,
  GameEvent,
  ExpeditionTier,
  QualityTier,
} from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { clamp } from '../../core/utils/math';
import { randomChance, randomPick, weightedPick } from '../../core/utils/rng';
import { ITEMS } from '../../data/tables/items.table';
import { SKILLS } from '../../data/tables/skills.table';
import {
  TREASURE_LIST,
  TREASURE_TIER_BY_ID,
  getTreasure,
  type TreasureDef,
} from '../../data/tables/treasures.table';
import { TRAIT_LIST, type TraitDef, type TraitPolarity } from '../../data/tables/traits.table';
import {
  AUCTION_BLINDBOX_PRICES,
  AUCTION_BLINDBOX_WEIGHTS,
  EVENT_DEFS,
  EVENT_LIST,
  PAWN_RELIC_RATE,
  SACRIFICE_MIN_TREASURE_TIER,
  TIER_EVENT_STONE_MUL,
  type ExpeditionEventId,
} from '../../data/tables/events.table';
import { createDisciple } from '../disciples/DiscipleFactory';
import { applyDiscipleExperience } from '../disciples/RealmSystem';
import { syncDisciplePanel } from '../stats/AttributeAggregator';
import { TREASURE_TIER_WEIGHTS_BY_EXPEDITION } from '../items/LootGenerator';
import { countItem, removeItemFromBackpack } from '../items/BackpackManager';

export interface EvaluatedEventOption {
  id: string;
  label: string;
  costSummary: string;
  rewardSummary: string;
  enabled: boolean;
  disabledReason?: string;
}

export interface EventResolutionResult {
  ok: boolean;
  reason?: string;
  nextSave: GameSave;
  summaryText: string;
  triggeredEncounter: 'none' | 'normal' | 'miniboss' | 'heart_demon_trial';
  pendingLoot?: {
    title: string;
    spiritStones: number;
    items: Array<{ key: string; itemId: string; kind: 'relic' | 'treasure'; quantity: number }>;
  };
  events: GameEvent[];
  rngState: number;
}

const QUALITY_ORDER: readonly QualityTier[] = ['huang', 'xuan', 'di', 'tian'];
const QUALITY_LABEL: Record<QualityTier, string> = {
  huang: '黄级',
  xuan: '玄级',
  di: '地级',
  tian: '天级',
};

function qualityRank(tier: QualityTier): number {
  return QUALITY_ORDER.indexOf(tier);
}

function itemDisplayName(itemId: string): string {
  return ITEMS[itemId]?.name ?? getTreasure(itemId)?.name ?? itemId;
}

function treasureDisplayName(treasureId: string): string {
  return getTreasure(treasureId)?.name ?? treasureId;
}

function treasureTierLabel(treasureId: string): string {
  const tier = TREASURE_TIER_BY_ID[treasureId];
  return tier ? QUALITY_LABEL[tier] : '未知品阶';
}

function cloneSave(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    disciples: Object.fromEntries(
      Object.entries(save.disciples).map(([id, disciple]) => [
        id,
        {
          ...disciple,
          positiveTraits: disciple.positiveTraits.map((slot) => ({ ...slot })),
          negativeTraits: disciple.negativeTraits.map((slot) => ({ ...slot })),
          treasureIds: disciple.treasureIds.slice(),
          learnedSkillIds: disciple.learnedSkillIds.slice(),
          equippedSkillIds: disciple.equippedSkillIds.slice(),
          skillLevels: { ...disciple.skillLevels },
        },
      ]),
    ),
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
    activeExpedition: save.activeExpedition
      ? {
          ...save.activeExpedition,
          nodes: Object.fromEntries(
            Object.entries(save.activeExpedition.nodes).map(([id, node]) => [id, { ...node, nextIds: node.nextIds.slice() }]),
          ),
          partyOrder: save.activeExpedition.partyOrder.slice(),
          backpack: save.activeExpedition.backpack.map((slot) => ({ ...slot })),
          droppedTreasureIds: save.activeExpedition.droppedTreasureIds.slice(),
          seenEventIds: save.activeExpedition.seenEventIds?.slice(),
          ...(save.activeExpedition.rescuedDisciples
            ? {
                rescuedDisciples: save.activeExpedition.rescuedDisciples.map((rescued) => ({
                  ...rescued,
                  positiveTraits: rescued.positiveTraits.map((slot) => ({ ...slot })),
                  negativeTraits: rescued.negativeTraits.map((slot) => ({ ...slot })),
                  treasureIds: rescued.treasureIds.slice(),
                  learnedSkillIds: rescued.learnedSkillIds.slice(),
                  equippedSkillIds: rescued.equippedSkillIds.slice(),
                  skillLevels: { ...rescued.skillLevels },
                  ...(rescued.realmPerks ? { realmPerks: rescued.realmPerks.slice() } : {}),
                })),
              }
            : {}),
          pendingEventReward: save.activeExpedition.pendingEventReward
            ? { ...save.activeExpedition.pendingEventReward }
            : save.activeExpedition.pendingEventReward,
          ...(save.activeExpedition.purchasedShopItems
            ? {
                purchasedShopItems: Object.fromEntries(
                  Object.entries(save.activeExpedition.purchasedShopItems).map(([nodeId, ids]) => [nodeId, ids.slice()]),
                ),
              }
            : {}),
        }
      : null,
  };
}

function livingParty(save: GameSave, expedition: ExpeditionState): Disciple[] {
  return expedition.partyOrder
    .map((id) => save.disciples[id])
    .filter((disciple): disciple is Disciple => Boolean(disciple) && disciple.status !== 'dead');
}

function shiftDaoHeart(disciples: readonly Disciple[], delta: number): void {
  for (const disciple of disciples) {
    disciple.daoHeart = Math.round(clamp(disciple.daoHeart + delta, DAO_HEART_MIN, DAO_HEART_MAX));
  }
}

function damageCurrentHp(disciples: readonly Disciple[], ratio: number): void {
  for (const disciple of disciples) {
    const loss = Math.round(disciple.hp * ratio);
    disciple.hp = Math.max(1, disciple.hp - loss);
  }
}

function damageMaxHp(disciples: readonly Disciple[], ratio: number): void {
  for (const disciple of disciples) {
    const loss = Math.round(disciple.maxHp * ratio);
    disciple.hp = Math.max(1, disciple.hp - loss);
  }
}

function healMaxHp(disciples: readonly Disciple[], ratio: number): void {
  for (const disciple of disciples) {
    disciple.hp = Math.min(disciple.maxHp, disciple.hp + Math.round(disciple.maxHp * ratio));
  }
}

function grantEventExperience(disciple: Disciple, amount: number): void {
  applyDiscipleExperience(disciple, amount);
  Object.assign(disciple, syncDisciplePanel(disciple));
}

function splitExperience(disciples: readonly Disciple[], total: number): number {
  if (disciples.length === 0) return 0;
  const per = Math.round(total / disciples.length);
  for (const disciple of disciples) grantEventExperience(disciple, per);
  return per;
}

function grantTraitFromPool(
  disciple: Disciple,
  polarity: TraitPolarity,
  pool: readonly TraitDef[],
  rngState: number,
): { rngState: number; traitId: string | null; replacedTraitId?: string } {
  const slots = polarity === 'positive' ? disciple.positiveTraits : disciple.negativeTraits;
  const held = new Set(slots.map((slot) => slot.id));
  const candidates = pool.filter((trait) => !held.has(trait.id));
  if (candidates.length === 0) return { rngState, traitId: null };
  const picked = randomPick(rngState, candidates);
  let rng = picked.rngState;
  const trait = picked.value;
  if (!trait) return { rngState: rng, traitId: null };
  if (slots.length >= 5) {
    const replaceable = slots.findIndex((slot) => !slot.locked);
    if (replaceable < 0) return { rngState: rng, traitId: null };
    const replacedTraitId = slots[replaceable].id;
    slots[replaceable] = { id: trait.id, locked: false };
    return { rngState: rng, traitId: trait.id, replacedTraitId };
  }
  slots.push({ id: trait.id, locked: false });
  return { rngState: rng, traitId: trait.id };
}

function pickRelic(rngState: number): { value: string | null; rngState: number } {
  const picked = weightedPick(
    rngState,
    Object.entries(RELIC_WEIGHTS).map(([value, weight]) => ({ value, weight })),
  );
  return { value: picked.value ?? null, rngState: picked.rngState };
}

function pickTreasureByWeights(
  rngState: number,
  tierWeights: Record<QualityTier, number>,
): { value: string | null; rngState: number } {
  const tierPick = weightedPick(
    rngState,
    (Object.entries(tierWeights) as [QualityTier, number][])
      .filter(([, weight]) => weight > 0)
      .map(([tier, weight]) => ({ value: tier, weight })),
  );
  let rng = tierPick.rngState;
  const tier = tierPick.value;
  if (!tier) return { value: null, rngState: rng };
  const pool = TREASURE_LIST.filter((treasure) => treasure.tier === tier);
  if (pool.length === 0) return { value: null, rngState: rng };
  const picked = randomPick(rng, pool);
  rng = picked.rngState;
  return { value: picked.value?.id ?? null, rngState: rng };
}

function isDefensiveTreasure(treasure: TreasureDef): boolean {
  const flags = treasure.flags ?? [];
  return treasure.modifiers.hpPct !== undefined
    || treasure.modifiers.resistPct !== undefined
    || flags.includes('scarecrow')
    || flags.includes('battle_start_shield_20')
    || flags.includes('taunt_immune_forced_move')
    || flags.includes('heal_cleanse');
}

function pickDefensiveTreasure(
  rngState: number,
  tier: ExpeditionTier,
): { value: string | null; rngState: number } {
  const weights = (TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier] ?? TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer).normal;
  const tierPick = weightedPick(
    rngState,
    (Object.entries(weights) as [QualityTier, number][])
      .filter(([, weight]) => weight > 0)
      .map(([quality, weight]) => ({ value: quality, weight })),
  );
  let rng = tierPick.rngState;
  const quality = tierPick.value;
  if (!quality) return { value: null, rngState: rng };
  const pool = TREASURE_LIST.filter((treasure) => treasure.tier === quality);
  const defensive = pool.filter(isDefensiveTreasure);
  const picked = randomPick(rng, defensive.length > 0 ? defensive : pool);
  rng = picked.rngState;
  return { value: picked.value?.id ?? null, rngState: rng };
}

function findBestRelicSlot(backpack: readonly BackpackSlot[]): BackpackSlot | undefined {
  let best: BackpackSlot | undefined;
  let bestValue = -1;
  for (const slot of backpack) {
    if (slot.kind !== 'relic' || slot.quantity <= 0) continue;
    const value = RELIC_VALUES[slot.itemId] ?? 0;
    if (value > bestValue) {
      best = slot;
      bestValue = value;
    }
  }
  return best;
}

function findEligibleTreasureSlot(
  backpack: readonly BackpackSlot[],
  minTier: QualityTier,
): BackpackSlot | undefined {
  const minRank = qualityRank(minTier);
  let best: BackpackSlot | undefined;
  let bestRank = Number.POSITIVE_INFINITY;
  for (const slot of backpack) {
    if (slot.kind !== 'treasure' || slot.quantity <= 0) continue;
    const tier = TREASURE_TIER_BY_ID[slot.itemId];
    if (!tier) continue;
    const rank = qualityRank(tier);
    if (rank < minRank) continue;
    if (rank < bestRank) {
      best = slot;
      bestRank = rank;
    }
  }
  return best;
}

export function pickExpeditionEvent(
  seenEventIds: readonly string[],
  rngState: number,
): { eventId: ExpeditionEventId; rngState: number } {
  const allIds = EVENT_LIST.map((event) => event.id);
  const unseen = allIds.filter((id) => !seenEventIds.includes(id));
  const pool = unseen.length > 0 ? unseen : allIds;
  const picked = randomPick(rngState, pool);
  return { eventId: (picked.value ?? allIds[0]) as ExpeditionEventId, rngState: picked.rngState };
}

export function evaluateEventOptions(
  save: GameSave,
  eventId: ExpeditionEventId,
): EvaluatedEventOption[] {
  const def = EVENT_DEFS[eventId];
  if (!def) return [];
  const expedition = save.activeExpedition;
  const tier = expedition?.tier ?? 'outer';
  const backpack = expedition?.backpack ?? [];
  const earned = expedition?.earnedSpiritStones ?? 0;
  const budget = save.spiritStones + earned;
  const mul = TIER_EVENT_STONE_MUL[tier];
  const aliveParty = expedition
    ? livingParty(save, expedition)
    : Object.values(save.disciples).filter((disciple) => disciple.status !== 'dead');

  return def.options.map((option) => {
    let costSummary = option.costSummary;
    let rewardSummary = option.rewardSummary;
    let enabled = true;
    let disabledReason: string | undefined;

    switch (`${eventId}:${option.id}`) {
      case 'evt_wandering_rescue:rescue': {
        const food = countItem(backpack, 'food');
        const heal = countItem(backpack, 'potion_heal');
        if (food >= 2) costSummary = `耗干粮 ×2（现有 ${food} 份）`;
        else if (heal >= 1) costSummary = `耗回春丹 ×1（现有 ${heal} 颗）`;
        else {
          enabled = false;
          disabledReason = '干粮与回春丹均不足';
        }
        break;
      }
      case 'evt_spirit_beast:feed': {
        const enlightened = aliveParty.find((disciple) => disciple.daoHeart >= 100);
        const food = countItem(backpack, 'food');
        if (enlightened) costSummary = `扣通明弟子 ${enlightened.name} 道心 -15`;
        else if (food >= 3) costSummary = `耗干粮 ×3（现有 ${food} 份）`;
        else {
          enabled = false;
          disabledReason = '无通明弟子且干粮不足 3 份';
        }
        break;
      }
      case 'evt_spirit_beast:detour': {
        const food = countItem(backpack, 'food');
        costSummary = food >= 1 ? `耗干粮 ×1（现有 ${food} 份）` : '无干粮 · 全队迷障 +8';
        break;
      }
      case 'evt_sect_betrayal:purify': {
        const clarity = countItem(backpack, 'potion_clarity');
        if (clarity < 1) {
          enabled = false;
          disabledReason = '清心丹不足（需 1 颗）';
        } else {
          costSummary = `耗清心丹 ×1（现有 ${clarity} 颗）且全队道心 -15`;
        }
        break;
      }
      case 'evt_sect_betrayal:bribe': {
        const price = Math.round(120 * mul);
        costSummary = budget >= price
          ? `支付 ${price} 灵石（现有 ${budget}）`
          : `灵石不足（需 ${price}，现有 ${budget}）→ 改为迷障 +18 强行突围`;
        break;
      }
      case 'evt_shadow_auction:blindbox': {
        const price = AUCTION_BLINDBOX_PRICES[tier];
        if (budget < price) {
          enabled = false;
          disabledReason = `灵石不足（需 ${price}，现有 ${budget}）`;
        }
        costSummary = `支付 ${price} 灵石（现有 ${budget}）· 迷障 +10`;
        break;
      }
      case 'evt_shadow_auction:pawn': {
        const best = findBestRelicSlot(backpack);
        if (!best) {
          enabled = false;
          disabledReason = '行囊中没有可典当的宝物';
        } else {
          const value = RELIC_VALUES[best.itemId] ?? 0;
          const payout = Math.round(value * PAWN_RELIC_RATE);
          costSummary = `交出 ${itemDisplayName(best.itemId)}（估值 ${value} → ${payout} 灵石）`;
          rewardSummary = `立即获得灵石 +${payout} 并腾出 1 格`;
        }
        break;
      }
      case 'evt_tribulation_omen:channel': {
        const orbs = countItem(backpack, 'ward_orb');
        if (orbs < 1) {
          enabled = false;
          disabledReason = '破障珠不足（需 1 颗）';
        } else {
          costSummary = `耗破障珠 ×1（现有 ${orbs} 颗）`;
        }
        break;
      }
      case 'evt_sacrifice_altar:offer_treasure': {
        const minTier = SACRIFICE_MIN_TREASURE_TIER[tier];
        const eligible = findEligibleTreasureSlot(backpack, minTier);
        if (!eligible) {
          enabled = false;
          disabledReason = `行囊中无${QUALITY_LABEL[minTier]}及以上法宝`;
        } else {
          costSummary = `献祭 ${treasureDisplayName(eligible.itemId)}（${treasureTierLabel(eligible.itemId)}，本档要求 ${QUALITY_LABEL[minTier]}+）`;
        }
        break;
      }
      default:
        break;
    }
    return {
      id: option.id,
      label: option.label,
      costSummary,
      rewardSummary,
      enabled,
      ...(disabledReason ? { disabledReason } : {}),
    };
  });
}

export function resolveExpeditionEventChoice(
  save: GameSave,
  eventId: ExpeditionEventId,
  optionId: string,
  rngState: number,
): EventResolutionResult {
  const fail = (reason: string): EventResolutionResult => ({
    ok: false,
    reason,
    nextSave: save,
    summaryText: '',
    triggeredEncounter: 'none',
    events: [],
    rngState,
  });

  const def = EVENT_DEFS[eventId];
  if (!def) return fail('未知奇遇事件');
  if (!save.activeExpedition) return fail('当前不在秘境中');
  const evaluated = evaluateEventOptions(save, eventId);
  const option = evaluated.find((candidate) => candidate.id === optionId);
  if (!option) return fail('未知奇遇抉择');
  if (!option.enabled) return fail(option.disabledReason ?? '当前无法选择该选项');

  const nextSave = cloneSave(save);
  const expedition = nextSave.activeExpedition!;
  let rng = rngState >>> 0;
  const tier = expedition.tier;
  const mul = TIER_EVENT_STONE_MUL[tier];
  const miasmaBefore = expedition.miasma;
  const events: GameEvent[] = [];
  let summaryText = '';
  let triggeredEncounter: EventResolutionResult['triggeredEncounter'] = 'none';
  const lootItems: NonNullable<EventResolutionResult['pendingLoot']>['items'] = [];
  const addLoot = (itemId: string, kind: 'relic' | 'treasure'): void => {
    lootItems.push({
      key: `${kind}:${lootItems.length}:${itemId}`,
      itemId,
      kind,
      quantity: 1,
    });
  };
  const adjustMiasma = (delta: number): void => {
    expedition.miasma = Math.round(clamp(expedition.miasma + delta, 0, 100));
  };
  const deductStones = (amount: number): number => {
    let remaining = Math.max(0, Math.round(amount));
    const fromEarned = Math.min(expedition.earnedSpiritStones, remaining);
    expedition.earnedSpiritStones -= fromEarned;
    remaining -= fromEarned;
    if (remaining > 0) nextSave.spiritStones -= remaining;
    return amount;
  };
  const party = (): Disciple[] => livingParty(nextSave, expedition);

  switch (`${eventId}:${optionId}`) {
    case 'evt_wandering_rescue:rescue': {
      const food = countItem(expedition.backpack, 'food');
      let consumedText = '干粮 ×2';
      if (food >= 2) {
        expedition.backpack = removeItemFromBackpack(expedition.backpack, 'food', 2).backpack;
      } else {
        expedition.backpack = removeItemFromBackpack(expedition.backpack, 'potion_heal', 1).backpack;
        consumedText = '回春丹 ×1';
      }
      const relicPick = pickRelic(rng);
      rng = relicPick.rngState;
      if (relicPick.value) addLoot(relicPick.value, 'relic');
      const elementPick = randomPick(rng, ELEMENTS);
      rng = elementPick.rngState;
      const element = elementPick.value ?? ELEMENTS[0];
      const created = createDisciple(element, rng, { minSpiritRoot: INITIAL_MIN_XUAN_SPIRIT_ROOT });
      rng = created.rngState;
      // 获救散修暂存于本趟秘境，返宗非团灭结算后置顶加入前院招新池（避免中途回满/断线时丢失）
      expedition.rescuedDisciples = [...(expedition.rescuedDisciples ?? []), created.nextState];
      summaryText = `分粮相救：耗${consumedText}，获 ${relicPick.value ? itemDisplayName(relicPick.value) : '普通宝物'}，散修 ${created.nextState.name} 随队同行，返宗后加入前院`;
      break;
    }
    case 'evt_wandering_rescue:plunder': {
      shiftDaoHeart(party(), -25);
      adjustMiasma(8);
      const stones = Math.round(120 * mul);
      expedition.earnedSpiritStones += stones;
      summaryText = `趁危劫掠：全队道心 -25、迷障 +8，夺得灵石 +${stones}`;
      break;
    }
    case 'evt_wandering_rescue:leave': {
      shiftDaoHeart(party(), -10);
      summaryText = '袖手疾走：全队道心 -10';
      break;
    }
    case 'evt_heart_demon_illusion:confront': {
      triggeredEncounter = 'heart_demon_trial';
      expedition.pendingEventReward = {
        eventId,
        daoHeartDelta: 40,
        miasmaDelta: -15,
      };
      summaryText = '直面本心：触发心魔幻境·全员心魔战，胜利后全队道心 +40、迷障 -15';
      break;
    }
    case 'evt_heart_demon_illusion:suppress': {
      const alive = party();
      let lowest: Disciple | undefined;
      for (const disciple of alive) {
        if (!lowest || disciple.daoHeart < lowest.daoHeart) lowest = disciple;
      }
      if (lowest) {
        lowest.daoHeart = Math.round(clamp(lowest.daoHeart - 20, DAO_HEART_MIN, DAO_HEART_MAX));
        lowest.hp = Math.max(1, lowest.hp - Math.round(lowest.hp * 0.1));
      }
      adjustMiasma(-20);
      summaryText = `强压心念：${lowest?.name ?? '道心最低者'} 道心 -20 且扣 10% 现血，全队迷障 -20`;
      break;
    }
    case 'evt_heart_demon_illusion:break_out': {
      adjustMiasma(12);
      summaryText = '破阵硬闯：全队迷障 +12';
      break;
    }
    case 'evt_spirit_beast:feed': {
      const alive = party();
      const enlightened = alive.find((disciple) => disciple.daoHeart >= 100);
      if (enlightened) {
        enlightened.daoHeart = Math.round(clamp(enlightened.daoHeart - 15, DAO_HEART_MIN, DAO_HEART_MAX));
      } else {
        expedition.backpack = removeItemFromBackpack(expedition.backpack, 'food', 3).backpack;
      }
      const picked = pickDefensiveTreasure(rng, tier);
      rng = picked.rngState;
      if (picked.value) addLoot(picked.value, 'treasure');
      healMaxHp(alive, 0.25);
      summaryText = `以食通灵：${enlightened ? `${enlightened.name} 道心 -15` : '耗干粮 ×3'}，获法宝 ${picked.value ? treasureDisplayName(picked.value) : '待定'}，全队回血 25%`;
      break;
    }
    case 'evt_spirit_beast:subdue': {
      adjustMiasma(10);
      triggeredEncounter = 'normal';
      expedition.pendingEventReward = {
        eventId,
        spiritStones: Math.round(140 * mul),
        grantEliteRelic: true,
      };
      summaryText = '强行降服：全队迷障 +10，触发普通战斗，胜利得灵石与精英宝物';
      break;
    }
    case 'evt_spirit_beast:detour': {
      if (countItem(expedition.backpack, 'food') >= 1) {
        expedition.backpack = removeItemFromBackpack(expedition.backpack, 'food', 1).backpack;
        summaryText = '绕行避兽：耗干粮 ×1，安然脱离';
      } else {
        adjustMiasma(8);
        summaryText = '绕行避兽：无干粮，全队迷障 +8';
      }
      break;
    }
    case 'evt_sect_betrayal:purify': {
      expedition.backpack = removeItemFromBackpack(expedition.backpack, 'potion_clarity', 1).backpack;
      shiftDaoHeart(party(), -15);
      const alive = party();
      const targetPick = randomPick(rng, alive);
      rng = targetPick.rngState;
      let traitText = '';
      if (targetPick.value) {
        const granted = grantTraitFromPool(
          targetPick.value,
          'positive',
          TRAIT_LIST.filter((trait) => trait.polarity === 'positive'),
          rng,
        );
        rng = granted.rngState;
        if (granted.traitId) {
          Object.assign(targetPick.value, syncDisciplePanel(targetPick.value));
          const traitName = TRAIT_LIST.find((trait) => trait.id === granted.traitId)?.name ?? granted.traitId;
          traitText = `，${targetPick.value.name} 获正面性格「${traitName}」`;
        }
      }
      const relicPick = pickRelic(rng);
      rng = relicPick.rngState;
      if (relicPick.value) addLoot(relicPick.value, 'relic');
      summaryText = `清心渡化：耗清心丹 ×1、全队道心 -15${traitText}，获 ${relicPick.value ? itemDisplayName(relicPick.value) : '普通宝物'}`;
      break;
    }
    case 'evt_sect_betrayal:purge': {
      triggeredEncounter = 'miniboss';
      expedition.pendingEventReward = {
        eventId,
        spiritStones: Math.round(180 * mul),
        daoHeartDelta: 15,
        grantEliteRelic: true,
      };
      summaryText = '清理门户：触发强敌级战斗，胜利得灵石、精英宝物与全队道心 +15';
      break;
    }
    case 'evt_sect_betrayal:bribe': {
      const price = Math.round(120 * mul);
      const budget = nextSave.spiritStones + expedition.earnedSpiritStones;
      if (budget >= price) {
        deductStones(price);
        summaryText = `破财买路：支付 ${price} 灵石，免战通行`;
      } else {
        adjustMiasma(18);
        summaryText = `破财买路：灵石不足（需 ${price}），改为全队迷障 +18 强行突围`;
      }
      break;
    }
    case 'evt_shadow_auction:blindbox': {
      const price = AUCTION_BLINDBOX_PRICES[tier];
      deductStones(price);
      adjustMiasma(10);
      const weights = AUCTION_BLINDBOX_WEIGHTS[tier];
      const qualityPick = weightedPick(
        rng,
        (Object.entries(weights) as [QualityTier, number][])
          .filter(([, weight]) => weight > 0)
          .map(([quality, weight]) => ({ value: quality, weight })),
      );
      rng = qualityPick.rngState;
      let treasureId: string | null = null;
      if (qualityPick.value) {
        const pool = TREASURE_LIST.filter((treasure) => treasure.tier === qualityPick.value);
        const picked = randomPick(rng, pool);
        rng = picked.rngState;
        treasureId = picked.value?.id ?? null;
      }
      if (treasureId) addLoot(treasureId, 'treasure');
      summaryText = `盲拍蒙尘古匣：耗 ${price} 灵石、迷障 +10，开出${treasureId ? `${treasureTierLabel(treasureId)}法宝「${treasureDisplayName(treasureId)}」` : '空匣'}`;
      break;
    }
    case 'evt_shadow_auction:pawn': {
      const best = findBestRelicSlot(expedition.backpack);
      if (!best) return fail('行囊中没有可典当的宝物');
      const value = RELIC_VALUES[best.itemId] ?? 0;
      const payout = Math.round(value * PAWN_RELIC_RATE);
      const nextBackpack: BackpackSlot[] = [];
      let removed = false;
      for (const slot of expedition.backpack) {
        if (!removed && slot === best) {
          removed = true;
          if (slot.quantity > 1) nextBackpack.push({ ...slot, quantity: slot.quantity - 1 });
          continue;
        }
        nextBackpack.push(slot);
      }
      expedition.backpack = nextBackpack;
      expedition.earnedSpiritStones += payout;
      summaryText = `低价典当：交出 ${itemDisplayName(best.itemId)}，得灵石 +${payout}`;
      break;
    }
    case 'evt_shadow_auction:leave': {
      adjustMiasma(8);
      summaryText = '速离鬼市：全队迷障 +8';
      break;
    }
    case 'evt_forbidden_art:comprehend': {
      const alive = party();
      const targetPick = randomPick(rng, alive);
      rng = targetPick.rngState;
      const target = targetPick.value;
      let effectText = '';
      if (target) {
        target.daoHeart = Math.round(clamp(target.daoHeart - 40, DAO_HEART_MIN, DAO_HEART_MAX));
        const negativePool = TRAIT_LIST.filter(
          (trait) => trait.polarity === 'negative' && (trait.tier === 2 || trait.tier === 3),
        );
        const granted = grantTraitFromPool(target, 'negative', negativePool, rng);
        rng = granted.rngState;
        Object.assign(target, syncDisciplePanel(target));
        const traitName = granted.traitId
          ? TRAIT_LIST.find((trait) => trait.id === granted.traitId)?.name ?? granted.traitId
          : null;
        const upgradable = target.equippedSkillIds.filter((skillId) => (target.skillLevels[skillId] ?? 1) < SKILL_MAX_LEVEL);
        if (upgradable.length > 0) {
          const skillPick = randomPick(rng, upgradable);
          rng = skillPick.rngState;
          const skillId = skillPick.value!;
          target.skillLevels[skillId] = Math.min(SKILL_MAX_LEVEL, (target.skillLevels[skillId] ?? 1) + 1);
          effectText = `${target.name} 道心 -40${traitName ? `、获负面性格「${traitName}」` : ''}，技能「${SKILLS[skillId]?.name ?? skillId}」升至 Lv.${target.skillLevels[skillId]}`;
        } else {
          const bonus = Math.round(180 * mul);
          grantEventExperience(target, bonus);
          effectText = `${target.name} 道心 -40${traitName ? `、获负面性格「${traitName}」` : ''}，出战技能均已满级改得经验 +${bonus}`;
        }
      }
      summaryText = `强悟禁碑：${effectText || '无人可承禁术'}`;
      break;
    }
    case 'evt_forbidden_art:rubbing': {
      const alive = party();
      damageCurrentHp(alive, 0.15);
      adjustMiasma(10);
      const total = Math.round(120 * mul);
      const per = splitExperience(alive, total);
      summaryText = `拓印残篇：全队扣 15% 现血、迷障 +10，全队各得经验 +${per}`;
      break;
    }
    case 'evt_forbidden_art:seal': {
      adjustMiasma(8);
      summaryText = '封碑撤离：全队迷障 +8';
      break;
    }
    case 'evt_tribulation_omen:temper': {
      const alive = party();
      for (const disciple of alive) {
        disciple.hp = Math.max(1, disciple.hp - Math.round(disciple.hp * 0.25));
        disciple.daoHeart = Math.round(clamp(disciple.daoHeart - 10, DAO_HEART_MIN, DAO_HEART_MAX));
        disciple.tribulationLuck = true;
      }
      const total = Math.round(80 * mul);
      const per = splitExperience(alive, total);
      summaryText = `借雷洗髓：全队扣 25% 现血、道心 -10，获渡劫机缘，全队各得经验 +${per}`;
      break;
    }
    case 'evt_tribulation_omen:channel': {
      expedition.backpack = removeItemFromBackpack(expedition.backpack, 'ward_orb', 1).backpack;
      adjustMiasma(-30);
      const stones = Math.round(110 * mul);
      expedition.earnedSpiritStones += stones;
      summaryText = `破障引雷：耗破障珠 ×1，迷障 -30，得灵石 +${stones}`;
      break;
    }
    case 'evt_tribulation_omen:shelter': {
      const alive = party();
      damageCurrentHp(alive, 0.10);
      adjustMiasma(6);
      summaryText = '贴壁避雷：全队扣 10% 现血、迷障 +6';
      break;
    }
    case 'evt_sacrifice_altar:offer_treasure': {
      const minTier = SACRIFICE_MIN_TREASURE_TIER[tier];
      const eligible = findEligibleTreasureSlot(expedition.backpack, minTier);
      if (!eligible) return fail(`行囊中无${QUALITY_LABEL[minTier]}及以上法宝`);
      expedition.backpack = expedition.backpack.filter((slot) => slot !== eligible);
      adjustMiasma(-40);
      shiftDaoHeart(party(), 35);
      summaryText = `献宝镇魂：献祭 ${treasureDisplayName(eligible.itemId)}（${treasureTierLabel(eligible.itemId)}），迷障 -40、全队道心 +35`;
      break;
    }
    case 'evt_sacrifice_altar:blood_pact': {
      const alive = party();
      damageMaxHp(alive, 0.35);
      shiftDaoHeart(alive, -20);
      adjustMiasma(15);
      const weights = (TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier] ?? TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer).normal;
      const picked = pickTreasureByWeights(rng, weights);
      rng = picked.rngState;
      if (picked.value) addLoot(picked.value, 'treasure');
      summaryText = `重血换器：全队扣 35% 最大生命、道心 -20、迷障 +15，必得法宝「${picked.value ? treasureDisplayName(picked.value) : '待定'}」`;
      break;
    }
    case 'evt_sacrifice_altar:smash': {
      adjustMiasma(12);
      const roll = randomChance(rng, 0.30);
      rng = roll.rngState;
      if (roll.value) {
        triggeredEncounter = 'normal';
        summaryText = '踏碎石坛：全队迷障 +12，触发普通伏击战';
      } else {
        summaryText = '踏碎石坛：全队迷障 +12，未触发伏击';
      }
      break;
    }
    default:
      return fail('未知奇遇抉择');
  }

  const currentNode = expedition.nodes[expedition.currentNodeId];
  if (currentNode) currentNode.cleared = true;
  expedition.activeEventId = null;
  nextSave.rngSeed = rng >>> 0;
  if (expedition.miasma !== miasmaBefore) {
    events.push({ type: 'MIASMA_CHANGED', value: expedition.miasma });
  }

  const pendingLoot = lootItems.length > 0
    ? {
        title: `奇遇 · ${def.title} · 所得`,
        spiritStones: 0,
        items: lootItems,
      }
    : undefined;

  return {
    ok: true,
    nextSave,
    summaryText,
    triggeredEncounter,
    ...(pendingLoot ? { pendingLoot } : {}),
    events,
    rngState: nextSave.rngSeed,
  };
}
