import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { activeUnit, monsterNameOf } from '../../store/selectors';
import type { AssetKey, MonsterIdKey } from '../../core/types/asset.types';
import type { CombatUnit, StatusInstance } from '../../core/types/common.types';
import { preloadAssetsInBackground } from '../../services/AssetLoader';
import { isMobileMemoryConstrained } from '../../ui/layout/viewportScale';
import { DAO_HEART_MAX, DAO_HEART_MIN } from '../../core/constants/combat.constants';
import { ELEMENT_LABELS } from '../../core/constants/taxonomy.constants';
import { applyStatuses } from '../../modules/stats/AttributeAggregator';
import { forecastSkillAgainstTarget } from '../../modules/combat/CombatForecast';
import { getDaoHeartPhase } from '../../modules/disciples/DaoHeartSystem';
import { ENLIGHTENMENTS } from '../../data/tables/enlightenment.table';
import { getObsession } from '../../data/tables/obsessions.table';
import { previewEnemyIntent, type EnemyIntentPreview } from '../../modules/enemies/EnemyAI';
import { BrushProgressBar } from '../../ui/primitives/BrushProgressBar';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { StatusIcon, formatStatusTooltip } from '../../ui/primitives/StatusIcon';
import { MiasmaOverlay } from '../../vfx/MiasmaOverlay';
import { getMiasmaTier } from '../../modules/expedition/MiasmaSystem';
import { CombatEffectLayer, InkVfxFilterDefs } from '../../vfx/CombatEffectLayer';
import { ActionClashOverlay } from '../../vfx/ActionClashOverlay';
import { PixiInkVfxCanvas } from '../../vfx/PixiInkVfxCanvas';
import { vfxDirector, type FloatTone, type TransientPose } from '../../vfx/VfxDirector';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { CombatBottomBar, CombatTopBar } from './CombatHud';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { DisciplePanel } from '../sect/DisciplePanel';

const FLOAT_TONE_CLASS: Record<FloatTone, string> = {
  damage: 'damage',
  heal: 'heal',
  dao: 'dao',
  crit: 'crit',
  shield: 'shield',
  info: 'info',
};

const INTENT_LABEL: Record<EnemyIntentPreview['kind'], string> = {
  attack: '攻',
  defend: '守',
  debuff: '扰',
  retreat: '退',
  stunned: '晕',
};

const KNOWN_MONSTER_IDS: readonly MonsterIdKey[] = [
  'rotten_wood_puppet',
  'heart_corrupt_crow',
  'crimson_tail_fox',
  'stone_smash_ape',
];
const KNOWN_MONSTER_ID_SET = new Set<string>(KNOWN_MONSTER_IDS);

function artKeyOf(unit: CombatUnit, pose?: TransientPose): AssetKey {
  if (unit.originalFaction === 'player' || unit.isHeartDemonProjection) {
    if (unit.hp <= 0 && !unit.isAtDeathsDoor) return `disciple.${unit.element}.dead` as AssetKey;
    if (unit.isAtDeathsDoor) return `disciple.${unit.element}.deaths_door` as AssetKey;
    if (pose === 'attack') return `disciple.${unit.element}.attack` as AssetKey;
    if (pose === 'hit') return `disciple.${unit.element}.hit` as AssetKey;
    return `disciple.${unit.element}.idle` as AssetKey;
  }
  const monster = unit.sourceId.replace(/^monster_/, '');
  if (pose === 'attack') return `monster.${monster}.attack` as AssetKey;
  if (pose === 'hit') return `monster.${monster}.hit` as AssetKey;
  return `monster.${monster}.idle` as AssetKey;
}

function alive(unit: CombatUnit): boolean {
  return unit.hp > 0 || unit.isAtDeathsDoor;
}

interface DaoPhaseChip {
  kind: 'enlightened' | 'dusty' | 'broken';
  label: string;
  title: string;
  content: string;
}

function daoPhaseChipOf(unit: CombatUnit): DaoPhaseChip | null {
  if (unit.originalFaction !== 'player') return null;
  const phase = getDaoHeartPhase(unit.daoHeart);
  if (phase === 'clear') return null;
  if (phase === 'enlightened') {
    const enlightenment = unit.lockedEnlightenmentId ? ENLIGHTENMENTS[unit.lockedEnlightenmentId] : undefined;
    return {
      kind: 'enlightened',
      label: '通明',
      title: enlightenment ? `道心通明 · ${enlightenment.name}` : '道心通明 · 增益',
      content: enlightenment ? enlightenment.effect : '道心处于通明区间（≥ +100）',
    };
  }
  if (phase === 'dusty') {
    const obsession = getObsession(unit.obsessionId);
    return {
      kind: 'dusty',
      label: '蒙尘',
      title: `道心蒙尘 · 执念偏执（${obsession.name}）`,
      content: `${obsession.dustyBiasTitle}：${obsession.dustyBiasDesc}`,
    };
  }
  return {
    kind: 'broken',
    label: '破碎',
    title: '道心破碎 · 心魔化身',
    content: '道心跌破 -200 时将在敌方空位具象【心魔化身】；击杀化身可令本体回复 +50 道心、+2 灵气',
  };
}

/** 1-2-3-4 横版战斗：我方清墨朝右、敌方浊墨朝左，四周迷障暗角浸润 */
export function CombatScene(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const combat = useGameStore((state) => state.combat);
  const swapMode = useGameStore((state) => state.swapMode);
  const selectedSkillId = useGameStore((state) => state.selectedSkillId);
  const hoveredSkillId = useGameStore((state) => state.hoveredSkillId);
  const castSkill = useGameStore((state) => state.castSkill);
  const swapWith = useGameStore((state) => state.swapWith);
  const usePotion = useGameStore((state) => state.usePotion);
  const useWardOrbInCombat = useGameStore((state) => state.useWardOrbInCombat);
  const legalTargetsFor = useGameStore((state) => state.legalTargetsFor);
  const setScene = useGameStore((state) => state.setScene);
  const resolving = useGameStore((state) => state.resolving);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const selectedDiscipleId = useGameStore((state) => state.selectedDiscipleId);
  const battleSpeed = useGameStore((state) => state.settings.battleSpeed);
  const vfx = useSyncExternalStore(vfxDirector.subscribe, vfxDirector.getSnapshot, vfxDirector.getSnapshot);
  const [pendingPotion, setPendingPotion] = useState<string | null>(null);
  const [hoveredTargetId, setHoveredTargetId] = useState<string | null>(null);
  const [hoveredIntentUnitId, setHoveredIntentUnitId] = useState<string | null>(null);
  const [pixiVfxReady, setPixiVfxReady] = useState(false);
  const stagePanelRef = useRef<HTMLDivElement | null>(null);
  const unitBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const prevSlotsRef = useRef<Map<string, { left: number; faction: string; position: number }>>(new Map());
  const activeSwapAnimsRef = useRef<Map<string, Animation>>(new Map());
  const [displayedVitals, setDisplayedVitals] = useState<
    Record<string, { hp: number; maxHp: number; shield: number; daoHeart: number; isAtDeathsDoor: boolean }>
  >({});
  const [drainGhosts, setDrainGhosts] = useState<
    Record<string, { hpRatio: number; daoBarVal: number; hpDropping: boolean; daoDropping: boolean }>
  >({});
  const prevClashRef = useRef<typeof vfx.clash>(null);
  const drainTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const active = useGameStore(activeUnit);

  const combatPreloadSig = combat
    ? combat.units
        .map((unit) => `${unit.unitId}:${unit.originalFaction}:${unit.element}:${unit.sourceId}`)
        .sort()
        .join('|')
    : '';

  // 非移动端战斗挂载补热：按本场实际参战单位按需预热动作图，卸载即取消
  useEffect(() => {
    if (!combat || !combatPreloadSig) return;
    if (isMobileMemoryConstrained()) return;
    if (import.meta.env.MODE === 'test') return;
    const keys: AssetKey[] = [];
    const seen = new Set<string>();
    const add = (key: AssetKey): void => {
      if (seen.has(key)) return;
      seen.add(key);
      keys.push(key);
    };
    const elements = new Set(
      combat.units.filter((unit) => unit.originalFaction === 'player').map((unit) => unit.element),
    );
    for (const element of elements) {
      for (const pose of ['idle', 'attack', 'hit', 'deaths_door', 'dead'] as const) {
        add(`disciple.${element}.${pose}` as AssetKey);
      }
    }
    const monsterIds = new Set<MonsterIdKey>();
    for (const unit of combat.units) {
      if (unit.originalFaction !== 'enemy') continue;
      const raw = unit.sourceId.replace(/^monster_/, '');
      if (KNOWN_MONSTER_ID_SET.has(raw)) monsterIds.add(raw as MonsterIdKey);
    }
    for (const monsterId of monsterIds) {
      for (const pose of ['idle', 'attack', 'hit'] as const) {
        add(`monster.${monsterId}.${pose}` as AssetKey);
      }
    }
    if (keys.length === 0) return;
    const handle = preloadAssetsInBackground(keys, { concurrency: 3, timeoutMs: 5000 });
    return () => handle.cancel();
  }, [combatPreloadSig]);

  useEffect(() => {
    return () => {
      for (const t of drainTimersRef.current) clearTimeout(t);
      drainTimersRef.current = [];
    };
  }, []);

  const vitalsSig = combat
    ? combat.units
        .map((u) => `${u.unitId}:${u.hp}:${u.maxHp}:${u.shield}:${u.daoHeart}:${u.isAtDeathsDoor ? 1 : 0}`)
        .join('|')
    : '';

  useEffect(() => {
    if (!combat) {
      setDisplayedVitals({});
      setDrainGhosts({});
      prevClashRef.current = null;
      return;
    }

    const wasClashing = prevClashRef.current !== null;
    const isClashing = vfx.clash !== null;
    prevClashRef.current = vfx.clash;

    // 交锋演出期间冻结血条与道心条，保持受击前数值，只补全首次挂载单位
    if (isClashing) {
      setDisplayedVitals((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const u of combat.units) {
          if (!next[u.unitId]) {
            next[u.unitId] = {
              hp: u.hp,
              maxHp: u.maxHp,
              shield: u.shield,
              daoHeart: u.daoHeart,
              isAtDeathsDoor: u.isAtDeathsDoor,
            };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      return;
    }

    const applyVitalSync = () => {
      setDisplayedVitals((prev) => {
        const next: typeof prev = {};
        const newGhosts: typeof drainGhosts = {};
        const dropIds: string[] = [];

        for (const u of combat.units) {
          const old = prev[u.unitId];
          const daoMin = DAO_HEART_MIN;
          const daoMax = DAO_HEART_MAX;
          const clampDao = (val: number) => Math.max(0, Math.min(daoMax - daoMin, Math.round(val - daoMin)));

          if (old && (u.hp < old.hp || u.daoHeart < old.daoHeart)) {
            const oldHpRatio = old.maxHp > 0 ? Math.max(0, old.hp) / old.maxHp : 0;
            const newHpRatio = u.maxHp > 0 ? Math.max(0, u.hp) / u.maxHp : 0;
            const oldDaoVal = clampDao(old.daoHeart);
            const newDaoVal = clampDao(u.daoHeart);
            newGhosts[u.unitId] = {
              hpRatio: oldHpRatio,
              daoBarVal: oldDaoVal,
              hpDropping: u.hp < old.hp,
              daoDropping: u.daoHeart < old.daoHeart,
            };
            dropIds.push(u.unitId);
            void newHpRatio;
            void newDaoVal;
          }

          next[u.unitId] = {
            hp: u.hp,
            maxHp: u.maxHp,
            shield: u.shield,
            daoHeart: u.daoHeart,
            isAtDeathsDoor: u.isAtDeathsDoor,
          };
        }

        if (dropIds.length > 0) {
          setDrainGhosts((gPrev) => ({ ...gPrev, ...newGhosts }));
          const collapseTimer = setTimeout(() => {
            setDrainGhosts((gPrev) => {
              const updated = { ...gPrev };
              for (const id of dropIds) {
                const live = combat.units.find((u) => u.unitId === id);
                if (!live || !updated[id]) continue;
                updated[id] = {
                  ...updated[id],
                  hpRatio: live.maxHp > 0 ? Math.max(0, live.hp) / live.maxHp : 0,
                  daoBarVal: Math.max(0, Math.min(DAO_HEART_MAX - DAO_HEART_MIN, Math.round(live.daoHeart - DAO_HEART_MIN))),
                };
              }
              return updated;
            });
          }, 150);

          const clearTimer = setTimeout(() => {
            setDrainGhosts((gPrev) => {
              const updated = { ...gPrev };
              for (const id of dropIds) delete updated[id];
              return updated;
            });
          }, 780);

          drainTimersRef.current.push(collapseTimer, clearTimer);
        }

        return next;
      });
    };

    if (wasClashing) {
      // 特效演出刚结束回到正常战斗画面：停顿 80ms 再触发掉血/掉道心顺滑扣减动画
      const settleTimer = setTimeout(applyVitalSync, 80);
      drainTimersRef.current.push(settleTimer);
      return;
    }

    // 首次挂载立即同步；其余非交锋状态变化延迟 40ms，避免微任务排队 vfx.clash 前抢跑扣血
    if (Object.keys(displayedVitals).length === 0) {
      applyVitalSync();
      return;
    }
    const deferTimer = setTimeout(applyVitalSync, 40);
    return () => clearTimeout(deferTimer);
  }, [vitalsSig, vfx.clash, combat?.units.length]);

  const layoutSig = combat
    ? combat.units
        .map((u) => `${u.unitId}:${u.faction}:${u.position}:${alive(u) ? 1 : 0}`)
        .sort()
        .join('|')
    : '';

  useLayoutEffect(() => {
    if (!combat) {
      prevSlotsRef.current.clear();
      for (const anim of activeSwapAnimsRef.current.values()) anim.cancel();
      activeSwapAnimsRef.current.clear();
      return;
    }

    const nextSlots = new Map<string, { left: number; faction: string; position: number }>();
    const durationMs = Math.round(320 / Math.max(0.5, battleSpeed));

    for (const unit of combat.units) {
      const el = unitBtnRefs.current.get(unit.unitId);
      if (!el) continue;
      const nextLeft = el.offsetLeft;
      nextSlots.set(unit.unitId, { left: nextLeft, faction: unit.faction, position: unit.position });

      const prev = prevSlotsRef.current.get(unit.unitId);
      if (!prev || prev.faction !== unit.faction || Math.abs(prev.left - nextLeft) <= 4) continue;

      const existingAnim = activeSwapAnimsRef.current.get(unit.unitId);
      if (existingAnim) existingAnim.cancel();

      const dx = prev.left - nextLeft;
      const isMover = unit.unitId === combat.activeUnitId;
      const arcY = isMover ? -10 : 3;
      const swapClass = isMover ? 'is-swapping-front' : 'is-swapping-back';

      el.classList.remove('is-swapping-front', 'is-swapping-back');
      el.classList.add(swapClass);

      if (typeof el.animate === 'function') {
        const anim = el.animate(
          [
            { transform: `translate3d(${dx}px, 0px, 0)` },
            { transform: `translate3d(${dx * 0.42}px, ${arcY}px, 0)`, offset: 0.48 },
            { transform: 'translate3d(0px, 0px, 0)' },
          ],
          {
            duration: durationMs,
            easing: 'cubic-bezier(0.22, 0.86, 0.32, 1)',
          },
        );
        activeSwapAnimsRef.current.set(unit.unitId, anim);
        const cleanup = () => {
          el.classList.remove(swapClass);
          if (activeSwapAnimsRef.current.get(unit.unitId) === anim) {
            activeSwapAnimsRef.current.delete(unit.unitId);
          }
        };
        anim.onfinish = cleanup;
        anim.oncancel = cleanup;
      } else {
        el.classList.remove(swapClass);
      }
    }

    prevSlotsRef.current = nextSlots;
  }, [layoutSig, battleSpeed]);

  useEffect(() => {
    setPendingPotion(null);
  }, [combat, combat?.activeUnitId, combat?.round, selectedSkillId, swapMode]);

  useEffect(() => {
    setHoveredTargetId(null);
  }, [selectedSkillId, swapMode, pendingPotion, resolving]);

  useEffect(() => {
    const handler = (event: Event): void => {
      if (pendingPotion === null) return;
      setPendingPotion(null);
      event.preventDefault();
    };
    window.addEventListener('wxmj:combat-escape', handler);
    return () => window.removeEventListener('wxmj:combat-escape', handler);
  }, [pendingPotion]);

  if (!save || !combat) {
    return (
      <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
        <VermilionSealButton onClick={() => setScene(SCENE_IDS.expeditionMap)}>返回舆图</VermilionSealButton>
      </div>
    );
  }

  // 阵营按当前 faction 分组：被魔化的弟子 faction 已转 enemy，必须落到右侧敌方侧
  const players = combat.units.filter((unit) => unit.faction === 'player').sort((a, b) => b.position - a.position);
  const enemies = combat.units
    .filter((unit) => unit.faction === 'enemy')
    .sort((a, b) => a.position - b.position)
    .filter((unit) => alive(unit) || unit.originalFaction === 'player');
  const displayActiveUnitId = vfx.clash ? vfx.clash.attackerId : combat.activeUnitId;
  const clashParticipantIds = vfx.clash
    ? new Set<string>([
        ...(vfx.clash.kind === 'attack' ? [vfx.clash.attackerId] : []),
        ...(vfx.clash.targets?.map((t) => t.unitId) ?? []),
        ...(vfx.clash.targetId ? [vfx.clash.targetId] : []),
      ])
    : null;
  const previewSkillId = selectedSkillId ?? hoveredSkillId;
  const skillTargetIds = !resolving && previewSkillId
    ? legalTargetsFor(previewSkillId).map((unit) => unit.unitId)
    : [];
  const nameOf = (unit: CombatUnit): string => {
    if (unit.isHeartDemonProjection) return `【心魔·${getObsession(unit.obsessionId).name}】`;
    if (unit.displayNameOverride) return unit.displayNameOverride;
    if (unit.faction === 'enemy' && unit.originalFaction === 'enemy') return monsterNameOf(unit.sourceId);
    return save.disciples[unit.sourceId]?.name ?? '无名弟子';
  };
  const opponents = combat.units.filter((unit) => unit.faction === 'player');
  const livingPlayers = opponents.filter((unit) => alive(unit));
  const isPlayerTurn = Boolean(active && active.faction === 'player');
  const hasDeathsDoorCrisis = livingPlayers.some((unit) => unit.isAtDeathsDoor);
  const wardOrbCount = (combat.backpack ?? [])
    .filter((slot) => slot.itemId === 'ward_orb')
    .reduce((sum, slot) => sum + slot.quantity, 0);

  const threatenedPlayerIds = new Set<string>();
  if (hoveredIntentUnitId && !resolving) {
    const threatUnit = combat.units.find((u) => u.unitId === hoveredIntentUnitId && u.faction === 'enemy' && alive(u));
    if (threatUnit) {
      const tStats = applyStatuses(combat.stats[threatUnit.unitId] ?? {
        maxHp: threatUnit.maxHp, atk: 0, critRate: 0, hitRate: 0, evasion: 0, speed: 0,
        resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
        deathDoorResist: threatUnit.deathDoorResist, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 0,
      }, threatUnit.statuses);
      const threatIndex = combat.turnOrder.indexOf(threatUnit.unitId);
      const threatActed = threatUnit.unitId !== combat.activeUnitId && threatIndex >= 0 && threatIndex < combat.turnIndex;
      const tIntent = previewEnemyIntent(
        threatUnit,
        opponents,
        tStats,
        combat.skillLevelsByUnit?.[threatUnit.unitId],
        threatActed ? combat.round + 1 : combat.round,
      );
      if (tIntent?.targetsPlayers) {
        const slots = tIntent.targetSlots ?? [];
        const matched = slots.length > 0
          ? livingPlayers.filter((p) => slots.includes(p.position))
          : livingPlayers;
        const pool = matched.length > 0 ? matched : livingPlayers;
        const taunters = pool.filter((p) => p.statuses.some((s) => s.kind === 'taunt'));
        for (const p of taunters.length > 0 ? taunters : pool) threatenedPlayerIds.add(p.unitId);
      }
    }
  }

  const swapTargets = swapMode && active
    ? combat.units
        .filter((unit) => unit.faction === 'player' && unit.unitId !== active.unitId && alive(unit) && Math.abs(unit.position - active.position) === 1)
        .map((unit) => unit.unitId)
    : [];

  const potionTargets = pendingPotion
    ? combat.units.filter((unit) => unit.faction === 'player' && alive(unit)).map((unit) => unit.unitId)
    : [];

  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  const onUnitClick = (unit: CombatUnit): void => {
    if (resolving) return;
    if (pendingPotion && potionTargets.includes(unit.unitId)) {
      usePotion(pendingPotion, unit.unitId);
      setPendingPotion(null);
      return;
    }
    if (swapMode && swapTargets.includes(unit.unitId)) {
      swapWith(unit.unitId);
      return;
    }
    if (selectedSkillId && skillTargetIds.includes(unit.unitId)) {
      if (isCoarsePointer && hoveredTargetId !== unit.unitId) {
        setHoveredTargetId(unit.unitId);
        return;
      }
      setHoveredTargetId(null);
      castSkill(selectedSkillId, unit.unitId);
      return;
    }
    if (!pendingPotion && !swapMode && !selectedSkillId && unit.originalFaction === 'player') {
      openDisciplePanel(unit.sourceId);
    }
  };

  const renderUnit = (unit: CombatUnit) => {
    const isLegal = !resolving && (skillTargetIds.includes(unit.unitId) || swapTargets.includes(unit.unitId) || potionTargets.includes(unit.unitId));
    const canInspect = !resolving && !pendingPotion && !swapMode && !selectedSkillId && unit.originalFaction === 'player';
    const isActive = unit.unitId === displayActiveUnitId;
    const isProjection = unit.isHeartDemonProjection === true;
    const berserk = unit.faction === 'enemy' && unit.originalFaction === 'player';
    const isEnemyMonster = unit.faction === 'enemy' && unit.originalFaction === 'enemy';
    const shown = displayedVitals[unit.unitId] ?? {
      hp: unit.hp,
      maxHp: unit.maxHp,
      shield: unit.shield,
      daoHeart: unit.daoHeart,
      isAtDeathsDoor: unit.isAtDeathsDoor,
    };
    const ghost = drainGhosts[unit.unitId];
    const hpRatio = shown.maxHp > 0 ? Math.max(0, shown.hp) / shown.maxHp : 0;
    const ghostHpRatio = ghost ? Math.max(hpRatio, ghost.hpRatio) : hpRatio;
    const isDead = unit.hp <= 0 && !unit.isAtDeathsDoor;
    const pose = vfx.unitPoses[unit.unitId];
    const clashRoleClass = clashParticipantIds
      ? (clashParticipantIds.has(unit.unitId) ? ' is-clash-participant' : ' is-clash-bystander')
      : '';
    const unitFloats = vfx.floats.filter((item) => item.unitId === unit.unitId);
    const liveStats = applyStatuses(combat.stats[unit.unitId] ?? {
      maxHp: unit.maxHp, atk: 0, critRate: 0, hitRate: 0, evasion: 0, speed: 0,
      resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
      deathDoorResist: unit.deathDoorResist, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 0,
    }, unit.statuses);
    // 本回合已行动完毕的敌方：在 turnOrder 中已越过当前行动者（或不在剩余队列）→ 意图柔化并标注「下轮」
    const turnOrderIndex = unit.faction === 'enemy' ? combat.turnOrder.indexOf(unit.unitId) : -1;
    const hasActedThisRound = unit.faction === 'enemy'
      && unit.unitId !== combat.activeUnitId
      && turnOrderIndex >= 0
      && turnOrderIndex < combat.turnIndex;
    const intent = unit.faction === 'enemy' && alive(unit)
      ? previewEnemyIntent(
        unit,
        opponents,
        liveStats,
        combat.skillLevelsByUnit?.[unit.unitId],
        hasActedThisRound ? combat.round + 1 : combat.round,
      )
      : null;
    const daoPhaseChip = daoPhaseChipOf(unit);
    const maxVisibleStatuses = (unit.statuses.length > 6 ? 5 : 6) - (daoPhaseChip ? 1 : 0);
    const shownStatuses = unit.statuses.slice(0, Math.max(0, maxVisibleStatuses));
    const extraStatuses = Math.max(0, unit.statuses.length - maxVisibleStatuses);
    const hiddenStatuses = unit.statuses.slice(maxVisibleStatuses);
    const isBossEnraged = !unit.isPrologueShadow && unit.statuses.some((status) => status.id.startsWith('boss_enrage:'));

    const daoBarMax = DAO_HEART_MAX - DAO_HEART_MIN;
    const daoBarVal = Math.max(0, Math.min(daoBarMax, Math.round(shown.daoHeart - DAO_HEART_MIN)));
    const isForecastTarget = !resolving && Boolean(active) && Boolean(previewSkillId) && hoveredTargetId === unit.unitId && skillTargetIds.includes(unit.unitId);
    const forecast = isForecastTarget && active && previewSkillId
      ? forecastSkillAgainstTarget(combat, active, unit, previewSkillId)
      : null;
    const isThreatened = threatenedPlayerIds.has(unit.unitId);
    const unitBark = !clashParticipantIds?.has(unit.unitId)
      ? vfx.barks.find((b) => b.unitId === unit.unitId)
      : undefined;

    const plate = (
      <span className="ink-unit-plate">
        <span className="ink-unit-name">
          {unit.position} · {nameOf(unit)}
          {isBossEnraged && <span className="ink-boss-phase-badge">狂猿怒相</span>}
        </span>
        <span className={`ink-hpbar is-combat-bar${unit.faction === 'enemy' ? ' enemy' : ''}${shown.isAtDeathsDoor ? ' is-deaths-door' : ''}${ghost?.hpDropping ? ' is-draining' : ''}`}>
          {ghost && ghostHpRatio > hpRatio && (
            <span className="ink-hpbar-ghost" style={{ width: `${ghostHpRatio * 100}%` }} aria-hidden="true" />
          )}
          <span className="ink-hpbar-fill" style={{ width: `${hpRatio * 100}%` }} />
          <span className="ink-unit-bar-text">
            {shown.isAtDeathsDoor ? `濒死 0/${shown.maxHp}` : `${Math.max(0, shown.hp)}/${shown.maxHp}`}
            {shown.shield > 0 ? ` · 盾${shown.shield}` : ''}
          </span>
        </span>
        {unit.originalFaction === 'player' && (
          <span
            className="ink-unit-daobar"
            title={shown.daoHeart > 0 ? `道心 +${shown.daoHeart}` : `道心 ${shown.daoHeart}`}
          >
            <BrushProgressBar
              value={daoBarVal}
              max={daoBarMax}
              ghostValue={ghost?.daoBarVal}
              draining={Boolean(ghost?.daoDropping)}
              tone="daoheart"
              centerMark
              height={17}
            />
            <span className="ink-unit-bar-text is-daoheart">
              {shown.daoHeart > 0 ? `+${shown.daoHeart}` : `${shown.daoHeart}`}
            </span>
          </span>
        )}
      </span>
    );

    return (
      <button
        key={unit.unitId}
        ref={(el) => {
          if (el) unitBtnRefs.current.set(unit.unitId, el);
          else unitBtnRefs.current.delete(unit.unitId);
        }}
        data-stage-unit-id={unit.unitId}
        type="button"
        className={`ink-unit ${unit.originalFaction === 'player' ? 'is-disciple-unit' : isProjection ? 'is-monster-unit is-heart-demon-projection' : 'is-monster-unit'}${unit.isPrologueShadow ? ' is-prologue-shadow' : ''}${berserk ? ' is-berserk-unit' : ''}${isLegal ? ' legal-target' : ''}${isActive ? ' active-unit' : ''}${isThreatened ? ' is-intent-threatened' : ''}${isDead ? ' is-dead' : ''}${unit.isAtDeathsDoor ? ' is-deaths-door' : ''}${pose ? ` pose-${pose}` : ''}${!pose && !isDead && !unit.isAtDeathsDoor ? ' is-idle-alive' : ''}${clashRoleClass}`}
        onClick={() => onUnitClick(unit)}
        onMouseEnter={() => setHoveredTargetId(unit.unitId)}
        onMouseLeave={() => setHoveredTargetId((prev) => (prev === unit.unitId ? null : prev))}
        style={{ cursor: isLegal || canInspect ? 'pointer' : 'default', ['--breathe-delay' as string]: `${(unit.position - 1) * 0.35}s` }}
      >
        <span className="ink-unit-art">
          {intent ? (
            <span
              className={`ink-intent-pill is-${intent.kind}${hasActedThisRound ? ' is-acted' : ''}`}
              title={hasActedThisRound ? `${intent.summary}（本回合已行动完毕，下轮再动）` : intent.summary}
              onMouseEnter={() => setHoveredIntentUnitId(unit.unitId)}
              onMouseLeave={() => setHoveredIntentUnitId((prev) => (prev === unit.unitId ? null : prev))}
              onClick={(event) => {
                if (selectedSkillId || pendingPotion || swapMode) return;
                event.stopPropagation();
                setHoveredIntentUnitId((prev) => (prev === unit.unitId ? null : unit.unitId));
              }}
            >
              {hasActedThisRound && <span className="ink-intent-next">下轮</span>}
              <span className="ink-intent-tag">{INTENT_LABEL[intent.kind]}</span>
              <span>{intent.skillName}</span>
              {intent.estimatedDamage !== undefined && <span className="ink-intent-dmg">约{intent.estimatedDamage}伤</span>}
              {intent.estimatedDaoDamage !== undefined && (
                <span className="ink-intent-dao">
                  {intent.daoDamageOnCritOnly ? `暴击道心-${intent.estimatedDaoDamage}` : `道心-${intent.estimatedDaoDamage}`}
                </span>
              )}
            </span>
          ) : (isEnemyMonster || berserk) && alive(unit) ? (
            <span
              className={`ink-intent-pill is-idle${hasActedThisRound ? ' is-acted' : ''}`}
              title={hasActedThisRound ? '本回合已行动完毕，下轮待机' : '当前站位无可施放技能或均在调息'}
            >
              {hasActedThisRound && <span className="ink-intent-next">下轮</span>}
              <span className="ink-intent-tag">待</span>
              <span>待机</span>
            </span>
          ) : null}
          {isThreatened && <span className="ink-unit-threat-tag">受威胁</span>}
          {isActive && !isThreatened && <span className="ink-unit-active-tag">当前行动</span>}
          {unitBark && (
            <span className={`ink-unit-bark is-${unitBark.tone}`} aria-hidden="true">
              {unitBark.text}
            </span>
          )}
          {forecast && (
            <span className="ink-combat-forecast" aria-hidden="true">
              {forecast.kind === 'attack' ? (
                <>
                  <span className="ink-forecast-row">
                    <span>命中 {forecast.hitRate}%</span>
                    <span>暴击 {forecast.critRate}%</span>
                  </span>
                  <span className="ink-forecast-dmg">
                    {forecast.normalDamage && forecast.normalDamage > 0
                      ? `伤 ${forecast.normalDamage}（暴 ${forecast.critDamage}）`
                      : '纯控制/削弱'}
                    {forecast.lethal && <em className="ink-forecast-lethal">斩杀</em>}
                  </span>
                  {forecast.resistNote && <span className="ink-forecast-note">{forecast.resistNote}</span>}
                </>
              ) : (
                <span className="ink-forecast-dmg is-support">
                  {forecast.healAmount ? `回血 +${forecast.healAmount}` : forecast.shieldAmount ? `护盾 +${forecast.shieldAmount}` : '增益/援护'}
                </span>
              )}
              {forecast.tags.length > 0 && (
                <span className="ink-forecast-tags">
                  {forecast.tags.map((tag) => (
                    <span key={tag} className="ink-forecast-tag">{tag}</span>
                  ))}
                </span>
              )}
              {isCoarsePointer && selectedSkillId && (
                <span className="ink-forecast-confirm">再点一次施放</span>
              )}
            </span>
          )}
          {isActive && !vfx.clash && <span className="ink-unit-active-seal" aria-hidden="true" />}
          <InkAssetImage
            assetKey={artKeyOf(unit, pose)}
            className={isProjection ? 'ink-heart-demon-projection' : berserk ? 'ink-berserk-enemy' : 'ink-desaturate'}
            transparent
            hideLabel
          />
          {!pixiVfxReady && (
            <CombatEffectLayer effects={vfx.unitEffects.filter((item) => item.unitId === unit.unitId)} />
          )}
          {unitFloats.length > 0 && (
            <span className="ink-unit-floats" aria-hidden="true">
              {unitFloats.map((item) => (
                <span
                  key={item.id}
                  className={`ink-float ${FLOAT_TONE_CLASS[item.tone]}`}
                  style={{ ['--stack-index' as string]: item.stackIndex }}
                >
                  {item.text}
                </span>
              ))}
            </span>
          )}
        </span>
        {(isLegal || berserk) && (
          <span className="ink-target-ring">
            <InkAssetImage assetKey="ui.combat_target_ring" transparent hideLabel />
          </span>
        )}
        {isEnemyMonster ? (
          <Tooltip
            placement="top"
            title={`${unit.position} · ${nameOf(unit)}`}
            content={
              <div className="ink-enemy-intel">
                <div>生命 {Math.max(0, unit.hp)}/{unit.maxHp}{unit.shield > 0 ? ` · 盾 ${unit.shield}` : ''}</div>
                <div>灵力 {Math.round(liveStats.atk)} · 速度 {Math.round(liveStats.speed)} · 闪避 {Math.round(liveStats.evasion)}% · 暴击 {Math.round(liveStats.critRate)}%</div>
                <div>命中 {Math.round(liveStats.hitRate)}%</div>
                <div>
                  五行抗性 {(Object.keys(ELEMENT_LABELS) as (keyof typeof ELEMENT_LABELS)[])
                    .map((element) => `${ELEMENT_LABELS[element]}${liveStats.resistances[element]}`)
                    .join(' / ')}
                </div>
                {intent && <div>下次意图：{intent.summary}</div>}
              </div>
            }
          >
            {plate}
          </Tooltip>
        ) : plate}
        {(daoPhaseChip || unit.statuses.length > 0) && (
          <span className="ink-unit-statuses">
            {daoPhaseChip && (
              <Tooltip placement="top" title={daoPhaseChip.title} content={daoPhaseChip.content}>
                <span className={`ink-status-chip is-dao-phase is-dao-${daoPhaseChip.kind}`}>{daoPhaseChip.label}</span>
              </Tooltip>
            )}
            {shownStatuses.map((status) => {
              const tip = formatStatusTooltip(status);
              const isBuff = status.kind === 'regen' || status.kind === 'stun_resist' || status.kind === 'resist_up'
                || status.kind === 'atk_up' || status.kind === 'hit_up' || status.kind === 'crit_up'
                || status.kind === 'evasion_up' || status.kind === 'taunt' || status.kind === 'guard'
                || status.kind === 'pierce' || status.kind === 'shield_thorns' || status.kind === 'next_damage_up';
              return (
                <Tooltip key={status.id} placement="top" title={tip.title} content={tip.detail}>
                  <span className={`ink-status-chip${isBuff ? ' is-buff' : ' is-debuff'}`}>
                    <StatusIcon kind={status.kind} size={13} />
                    <span className="ink-status-turns">{status.remainingTurns}</span>
                  </span>
                </Tooltip>
              );
            })}
            {extraStatuses > 0 && (
              <Tooltip
                placement="top"
                title={`其余 ${extraStatuses} 项状态`}
                content={
                  <div className="ink-enemy-intel">
                    {hiddenStatuses.map((status) => {
                      const tip = formatStatusTooltip(status);
                      return <div key={status.id}>{tip.title}：{tip.detail}</div>;
                    })}
                  </div>
                }
              >
                <span className="ink-status-chip is-more">+{extraStatuses}</span>
              </Tooltip>
            )}
          </span>
        )}
      </button>
    );
  };

  const miasmaTier = getMiasmaTier(combat.miasma);

  return (
    <div className="wxmj-scene">
      <div className="wxmj-scene-body" style={{ position: 'relative' }}>
        <CombatTopBar />

        <div
          ref={stagePanelRef}
          className={`ink-panel ink-stage-panel${vfx.stageShake ? ` shake-${vfx.stageShake}` : ''}${vfx.clash ? ' is-clash-zoom' : ''}${hasDeathsDoorCrisis ? ' has-deaths-door-crisis' : ''}`}
          data-miasma-tier={miasmaTier.id}
          style={{ position: 'relative' }}
        >
          {!pixiVfxReady && <InkVfxFilterDefs />}
          <div className="combat-stage-bg" aria-hidden="true">
            <InkAssetImage assetKey="scene.combat_outer" fit="cover" transparent hideLabel />
          </div>
          <MiasmaOverlay miasma={combat.miasma} variant="combat" />
          <div className="combat-stage-miasma-pill">
            <Tooltip
              title={`迷障 ${combat.miasma}/100 · ${combat.miasma === 0 ? '清朗' : miasmaTier.label}`}
              content={combat.miasma === 0 ? '0/100（清朗）· 无额外迷障压制' : miasmaTier.effectText}
            >
              <span className={`ink-badge miasma${combat.miasma >= 46 ? ' danger' : ''}`}>
                {resolveAsset('ui.mist_cloud_badge').src && (
                  <img src={resolveAsset('ui.mist_cloud_badge').src!} alt="" className="ink-mist-icon" draggable={false} />
                )}
                <span>迷障 {combat.miasma}/100 · {combat.miasma === 0 ? '清朗' : miasmaTier.label}</span>
              </span>
            </Tooltip>
            <div style={{ width: 88 }}>
              <BrushProgressBar value={combat.miasma} max={100} tone="miasma" height={7} />
            </div>
            {wardOrbCount > 0 && (
              <button
                type="button"
                className="ink-btn is-sm combat-miasma-orb-btn"
                disabled={resolving || !isPlayerTurn || combat.miasma <= 0}
                onClick={() => useWardOrbInCombat()}
                title="使用破障珠：迷障 -25（不消耗灵气）"
              >
                破障珠(-25) ×{wardOrbCount}
              </button>
            )}
          </div>
          <div className="ink-panel-body">
            <div className="ink-stage">
              <div className="ink-stage-side">{players.map(renderUnit)}</div>
              <div className="ink-stage-side">{enemies.map(renderUnit)}</div>
            </div>
          </div>
          <ActionClashOverlay clash={vfx.clash} usePixiVfx={pixiVfxReady} />
          <PixiInkVfxCanvas
            stageRef={stagePanelRef}
            clash={vfx.clash}
            unitEffects={vfx.unitEffects}
            battleSpeed={battleSpeed}
            onReadyChange={setPixiVfxReady}
          />
        </div>

        <CombatBottomBar pendingPotion={pendingPotion} onSelectPotion={setPendingPotion} />
      </div>
      {selectedDiscipleId && <DisciplePanel discipleId={selectedDiscipleId} />}
    </div>
  );
}
