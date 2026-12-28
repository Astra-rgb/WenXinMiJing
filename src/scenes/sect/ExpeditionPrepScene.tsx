import { useEffect, useState, type DragEvent } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { resolvePartySlots } from '../../store/slices/expedition.slice';
import { isTutorialPreUnlock } from '../../modules/tutorial/TutorialSystem';
import {
  TIER_LEVEL_TEXT,
  TIER_NAMES,
  prepPartyLegal,
  selectRoster,
  selectRosterCap,
  tierUnlocked,
  unlockConditionText,
} from '../../store/selectors';
import {
  getObjectiveBonusStones,
  OBJECTIVE_EXP_BONUS_RATIO,
  SELECTABLE_OBJECTIVE_TYPES,
} from '../../core/constants/economy.constants';
import { TREASURES } from '../../data/tables/treasures.table';
import { describeTreasure } from '../../data/treasurePresenter';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { canEnterTier, getExpeditionProfile } from '../../modules/sect/SectManager';
import { getMiasmaTier } from '../../modules/expedition/MiasmaSystem';
import { formatRealmName } from '../../modules/disciples/RealmSystem';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { InkCanvasLayer } from '../../vfx/InkCanvasLayer';
import { SpiritRootBadge } from '../../ui/primitives/SpiritRootBadge';
import { DiscipleCard } from '../../ui/widgets/DiscipleCard';
import { DisciplePanel } from './DisciplePanel';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { getTreasureAssetKey, resolveAsset } from '../../data/manifests/assetRegistry';
import { spiritRootTierOf } from '../../store/selectors';
import type { AssetKey } from '../../core/types/asset.types';
import type { ExpeditionTier, QualityTier, SelectableObjectiveType } from '../../core/types/common.types';

const CLEAR_TREASURE_RANK_LABELS: Record<QualityTier, string> = {
  huang: '黄阶',
  xuan: '玄阶',
  di: '地阶',
  tian: '天阶',
};

const BOUNTY_META: Record<SelectableObjectiveType, { name: string; condition: string }> = {
  battle_hardened: {
    name: '以战养战',
    condition: '击溃 ≥ 4 场非终局战斗',
  },
  slay_miniboss: {
    name: '斩首强敌',
    condition: '击杀 ≥ 1 处中段强敌',
  },
  slay_elite: {
    name: '诛灭终敌',
    condition: '走完 9 层并击败镇境大妖',
  },
};

function bountyRewardText(tier: ExpeditionTier, objectiveType: SelectableObjectiveType): string {
  const stones = getObjectiveBonusStones(tier, objectiveType);
  if (objectiveType === 'battle_hardened') {
    return `悬赏灵石 +${stones} · 全队结算经验 +${Math.round(OBJECTIVE_EXP_BONUS_RATIO * 100)}%`;
  }
  return `纯灵石 +${stones}`;
}

const MAP_POSITIONS: { tier: ExpeditionTier; left: string; top: string }[] = [
  { tier: 'outer', left: '16%', top: '66%' },
  { tier: 'deep', left: '40%', top: '34%' },
  { tier: 'abyss', left: '63%', top: '62%' },
  { tier: 'ancient', left: '84%', top: '28%' },
];

/** 从左到右展示 4 号位 → 3 号位 → 2 号位 → 1 号位（slotIndex 0..3 与 CombatEngine 1..4 号位对齐） */
const DISPLAY_SLOTS: readonly (0 | 1 | 2 | 3)[] = [3, 2, 1, 0];

/** 出征整备：大地图选本 + 左栏详情 + 1–4 号位 + 右栏内门名单 + 居中「战前准备」 */
export function ExpeditionPrepScene(): JSX.Element {
  const store = useGameStore();
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const cap = useGameStore(selectRosterCap);
  const prep = useGameStore((state) => state.prep);
  const setPrepTier = useGameStore((state) => state.setPrepTier);
  const togglePrepParty = useGameStore((state) => state.togglePrepParty);
  const swapPrepParty = useGameStore((state) => state.swapPrepParty);
  const assignPrepSlot = useGameStore((state) => state.assignPrepSlot);
  const setPrepObjective = useGameStore((state) => state.setPrepObjective);
  const enterShop = useGameStore((state) => state.enterShop);
  const setScene = useGameStore((state) => state.setScene);
  const selectedDiscipleId = useGameStore((state) => state.selectedDiscipleId);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const legal = useGameStore(prepPartyLegal);
  const advanceTutorial = useGameStore((state) => state.advanceTutorial);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);

  const tutorialRun = isTutorialPreUnlock(save);
  const profile = save
    ? getExpeditionProfile(save, tutorialRun ? 'outer' : prep.tier, { isTutorial: tutorialRun })
    : null;
  const profileTier = profile?.tier ?? null;
  const profileDefaultObjective = profile?.defaultObjective ?? null;

  // 教学期锁定外围「序章 · 问心试炼」与默认悬赏「诛灭终敌」，避免残留高阶档位/悬赏状态
  useEffect(() => {
    if (!tutorialRun || !profileTier || !profileDefaultObjective) return;
    if (prep.tier !== profileTier) setPrepTier(profileTier);
    if (prep.objectiveType !== profileDefaultObjective) setPrepObjective(profileDefaultObjective);
  }, [tutorialRun, profileTier, profileDefaultObjective, prep.tier, prep.objectiveType, setPrepTier, setPrepObjective]);

  if (!save || !profile) {
    return (
      <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
        <VermilionSealButton onClick={() => setScene(SCENE_IDS.title)}>退回卷首</VermilionSealButton>
      </div>
    );
  }

  const tier: ExpeditionTier = profile.tier;
  const tierLocked = !tierUnlocked(store, tier);
  const tierUnlockText = unlockConditionText(store, tier);
  const effectiveObjective: SelectableObjectiveType = profile.selectableObjectives.includes(prep.objectiveType)
    ? prep.objectiveType
    : profile.defaultObjective;
  const miasma = profile.initialMiasma;
  const miasmaTier = getMiasmaTier(miasma);
  const clearStones = profile.clearRewardStones;
  const clearTreasure = TREASURES[profile.clearRewardTreasureId];
  const clearTreasureDesc = clearTreasure ? describeTreasure(clearTreasure) : null;
  const clearTreasureIconKey = getTreasureAssetKey(profile.clearRewardTreasureId);
  const minibossTreasureId = profile.minibossRewardTreasureId;
  const minibossTreasure = minibossTreasureId ? TREASURES[minibossTreasureId] : undefined;
  const minibossTreasureDesc = minibossTreasure ? describeTreasure(minibossTreasure) : null;
  const partySlots = resolvePartySlots(prep);
  const alivePartyCount = prep.partyIds.filter((id) => {
    const member = save.disciples[id];
    return Boolean(member) && member.status !== 'dead';
  }).length;
  const mapBgSrc = resolveAsset('scene.world_map').src;

  const handleSlotDragStart = (event: DragEvent, slotIndex: number): void => {
    event.dataTransfer.setData('application/x-wxmj-prep-slot', String(slotIndex));
    event.dataTransfer.setData('text/plain', String(slotIndex));
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleRosterDragStart = (event: DragEvent, discipleId: string): void => {
    event.dataTransfer.setData('application/x-wxmj-prep-disciple', discipleId);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleSlotDrop = (event: DragEvent, targetSlot: number): void => {
    event.preventDefault();
    setDragOverSlot(null);
    const discipleId = event.dataTransfer.getData('application/x-wxmj-prep-disciple');
    if (discipleId) {
      assignPrepSlot(discipleId, targetSlot);
      return;
    }
    const rawFrom = event.dataTransfer.getData('application/x-wxmj-prep-slot') || event.dataTransfer.getData('text/plain');
    if (!rawFrom) return;
    const from = Number(rawFrom);
    if (!Number.isNaN(from)) swapPrepParty(from, targetSlot);
  };

  return (
    <div className="wxmj-scene">
      {mapBgSrc && (
        <div className="wxmj-scene-bg is-art-soft">
          <InkAssetImage assetKey="scene.world_map" fit="cover" transparent hideLabel />
        </div>
      )}
      <InkCanvasLayer opacity={0.28} />
      <div className="wxmj-scene-body is-full-viewport">
        <div className="ink-topbar">
          <VermilionSealButton ghost onClick={() => setScene(SCENE_IDS.sect)}>
            返回宗门
          </VermilionSealButton>
          <span className="ink-topbar-spacer" />
          <span className="ink-stat">
            灵石 <strong>{save.spiritStones.toLocaleString()}</strong>
          </span>
        </div>

        <div className="ink-row prep-main-row">
          <div className="prep-detail-col">
            <div className="ink-panel prep-detail-panel" style={{ height: '100%' }}>
              <header className="ink-panel-head">秘境详情</header>
              <div className="ink-panel-body ink-col tight">
                <div className="ink-strong prep-tier-title">{profile.displayTitle}</div>
                <div className="ink-kv">
                  <span>适用</span>
                  <strong>{TIER_LEVEL_TEXT[tier]}</strong>
                  <span>初始迷障</span>
                  <strong>
                    {miasma}/100 · {miasmaTier.label}
                  </strong>
                  <span>任务</span>
                  <strong>{profile.taskSummary}</strong>
                  <span>通关灵石</span>
                  <strong className="prep-clear-stones">
                    {clearStones.toLocaleString()} 灵石
                    <span className="prep-clear-bonus">（{BOUNTY_META[effectiveObjective].name}悬赏另 +{getObjectiveBonusStones(tier, effectiveObjective)}）</span>
                  </strong>
                  <span>通关法宝</span>
                  <strong className="prep-clear-treasure">
                    <Tooltip
                      title={clearTreasure ? `${clearTreasureDesc?.tierLabel ?? ''} · ${clearTreasure.name}` : profile.clearRewardTreasureId}
                      content={clearTreasureDesc ? clearTreasureDesc.summary : '法宝词条详情'}
                    >
                      <span className="prep-clear-treasure-chip">
                        {clearTreasureIconKey && (
                          <InkAssetImage assetKey={clearTreasureIconKey} fit="contain" transparent hideLabel size="sm" className="loot-icon" />
                        )}
                        <span className="prep-clear-treasure-name">{clearTreasure?.name ?? profile.clearRewardTreasureId}</span>
                        {clearTreasure && (
                          <span className={`settlement-treasure-tier tier-${clearTreasure.tier}`}>
                            {CLEAR_TREASURE_RANK_LABELS[clearTreasure.tier]}
                          </span>
                        )}
                      </span>
                    </Tooltip>
                  </strong>
                  <span>解锁</span>
                  <strong>{tierLocked ? tierUnlockText : '已解锁'}</strong>
                </div>
                <div className="ink-divider" />
                <div className="prep-bounty-list">
                  <div className="ink-small">{profile.bountySectionTitle}</div>
                  {SELECTABLE_OBJECTIVE_TYPES.map((objectiveType) => {
                    const meta = BOUNTY_META[objectiveType];
                    const active = effectiveObjective === objectiveType;
                    const tutorialLocked = !profile.selectableObjectives.includes(objectiveType);
                    return (
                      <button
                        key={objectiveType}
                        type="button"
                        className={`prep-bounty-item${active ? ' is-active' : ''}${tutorialLocked ? ' is-tutorial-locked' : ''}`}
                        disabled={tutorialLocked}
                        title={tutorialLocked ? '正式秘境开放' : undefined}
                        onClick={() => {
                          if (tutorialLocked) return;
                          setPrepObjective(objectiveType);
                        }}
                        aria-pressed={active}
                      >
                        <span className="prep-bounty-head">
                          <strong>{meta.name}</strong>
                          {tutorialLocked && <span className="prep-bounty-lock-tag">正式秘境开放</span>}
                        </span>
                        <span className="prep-bounty-condition">{meta.condition}</span>
                        {objectiveType === 'slay_miniboss' ? (
                          <span className="prep-bounty-reward">
                            悬赏灵石 +{getObjectiveBonusStones(tier, objectiveType)} · 法宝「
                            <Tooltip
                              title={
                                minibossTreasure
                                  ? `${minibossTreasureDesc?.tierLabel ?? ''} · ${minibossTreasure.name}`
                                  : minibossTreasureId ?? ''
                              }
                              content={minibossTreasureDesc ? minibossTreasureDesc.summary : '法宝词条详情'}
                            >
                              <span className="prep-bounty-treasure">
                                {minibossTreasure
                                  ? `${minibossTreasure.name}·${CLEAR_TREASURE_RANK_LABELS[minibossTreasure.tier]}`
                                  : minibossTreasureId ?? '待定'}
                              </span>
                            </Tooltip>
                            」
                          </span>
                        ) : (
                          <span className="prep-bounty-reward">{bountyRewardText(tier, objectiveType)}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="ink-muted">
                  编队 {alivePartyCount}/4{!tierLocked && !legal && alivePartyCount > 0 ? ' · 等级不合规' : ''}
                </div>
              </div>
            </div>
          </div>

          <div className="ink-grow ink-col prep-center-col">
            <div
              className="prep-map-box"
              style={{
                backgroundImage: mapBgSrc ? `url(${mapBgSrc})` : undefined,
              }}
            >
              <div className="prep-map-veil" />
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
              >
                <path
                  d="M 18 60 Q 30 42 44 33 T 70 52 T 86 24"
                  fill="none"
                  stroke="rgba(68, 61, 51, 0.36)"
                  strokeWidth="0.65"
                  strokeDasharray="2 1.6"
                />
              </svg>
              {MAP_POSITIONS.filter((position) => !tutorialRun || position.tier === 'outer').map((position) => {
                const unlocked = tierUnlocked(store, position.tier);
                const active = position.tier === tier;
                const isTutorialLandmark = tutorialRun && position.tier === 'outer';
                return (
                  <button
                    key={position.tier}
                    type="button"
                    className={`prep-landmark${active ? ' is-active' : ''}${!unlocked ? ' is-locked' : ''}`}
                    style={{
                      left: position.left,
                      top: position.top,
                    }}
                    title={unlocked ? TIER_LEVEL_TEXT[position.tier] : unlockConditionText(store, position.tier)}
                    onClick={() => setPrepTier(position.tier)}
                  >
                    <span className={`prep-landmark-orb${active ? ' is-active' : ''}`}>
                      <InkAssetImage assetKey={`ui.world_landmark.${position.tier}` as AssetKey} fit="contain" transparent hideLabel size="xl" className="landmark-icon" />
                      {!unlocked && (
                        <InkAssetImage assetKey="ui.world_landmark.lock" fit="contain" transparent hideLabel size="sm" className="landmark-lock" />
                      )}
                    </span>
                    <span className="prep-landmark-label">
                      <span className="prep-landmark-name">{isTutorialLandmark ? profile.displayTitle : TIER_NAMES[position.tier]}</span>
                      <span className="prep-landmark-lv">
                        {unlocked ? TIER_LEVEL_TEXT[position.tier] : unlockConditionText(store, position.tier)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="ink-panel prep-party-panel">
              <header className="ink-panel-head">
                <span>出战站位（左后排 4–3 · 右前排 2–1）</span>
              </header>
              <div className="ink-panel-body">
                <div className="ink-party-row prep-party-grid">
                  {DISPLAY_SLOTS.map((slotIndex) => {
                    const discipleId = partySlots[slotIndex];
                    const rawDisciple = discipleId ? save.disciples[discipleId] : undefined;
                    const disciple = rawDisciple && rawDisciple.status !== 'dead' ? rawDisciple : undefined;
                    const illegal = disciple ? !canEnterTier(save, tier, [disciple.id]) : false;
                    const isDragOver = dragOverSlot === slotIndex;
                    return (
                      <div
                        key={slotIndex}
                        className={`ink-slot-card prep-slot-card${disciple ? ' filled' : ' is-empty'}${illegal ? ' illegal' : ''}${isDragOver ? ' is-drag-over' : ''}`}
                        draggable={Boolean(disciple)}
                        onDragStart={(event) => disciple && handleSlotDragStart(event, slotIndex)}
                        onDragOver={(event) => {
                          event.preventDefault();
                          if (dragOverSlot !== slotIndex) setDragOverSlot(slotIndex);
                        }}
                        onDragLeave={() => {
                          if (dragOverSlot === slotIndex) setDragOverSlot(null);
                        }}
                        onDrop={(event) => handleSlotDrop(event, slotIndex)}
                        onClick={() => disciple && openDisciplePanel(disciple.id)}
                      >
                        <div className="prep-slot-index">{slotIndex + 1} 号位 · {slotIndex < 2 ? '前排' : '后排'}</div>
                        {disciple ? (
                          <>
                            <div className="ink-slot-thumb is-prep">
                              <InkAssetImage assetKey={`disciple.${disciple.element}.portrait` as AssetKey} fit="cover" size="xl" hideLabel />
                            </div>
                            <div className="prep-slot-name">{disciple.name}</div>
                            <div className="ink-row" style={{ gap: 6, justifyContent: 'center' }}>
                              <SpiritRootBadge element={disciple.element} tier={spiritRootTierOf(disciple)} />
                              <span className="prep-slot-lv">{formatRealmName(disciple.level)}</span>
                            </div>
                            <div className="prep-slot-foot">
                              {illegal && <span className="prep-slot-illegal">等级不合规</span>}
                              <div className="slot-reorder-row">
                                <button
                                  type="button"
                                  className="slot-reorder-btn"
                                  disabled={slotIndex >= 3}
                                  aria-label="左移站位"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    if (slotIndex < 3) swapPrepParty(slotIndex, slotIndex + 1);
                                  }}
                                >
                                  ←
                                </button>
                                <button
                                  type="button"
                                  className="ink-btn is-sm"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    togglePrepParty(disciple.id);
                                  }}
                                >
                                  移出
                                </button>
                                <button
                                  type="button"
                                  className="slot-reorder-btn"
                                  disabled={slotIndex <= 0}
                                  aria-label="右移站位"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    if (slotIndex > 0) swapPrepParty(slotIndex, slotIndex - 1);
                                  }}
                                >
                                  →
                                </button>
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="ink-slot-thumb is-prep is-empty" role="img" aria-label={`${slotIndex + 1} 号位空席`}>
                              <span aria-hidden="true">+</span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="ink-roster prep-roster">
            <div className="ink-panel prep-roster-panel">
              <header className="ink-panel-head">
                <span>内门弟子 ({roster.length}/{cap})</span>
              </header>
              <div className="ink-panel-body prep-roster-body">
                <div className="ink-roster-list">
                  {roster.map((disciple) => {
                    const illegal = !canEnterTier(save, tier, [disciple.id]);
                    const selected = prep.partyIds.includes(disciple.id);
                    const canDrag = !illegal && disciple.status === 'idle';
                    const unavailable = illegal || disciple.status !== 'idle';
                    return (
                      <div
                        key={disciple.id}
                        className={`prep-roster-item${unavailable ? ' is-unavailable' : ''}`}
                        draggable={canDrag}
                        onDragStart={(event) => canDrag && handleRosterDragStart(event, disciple.id)}
                      >
                        <DiscipleCard
                          disciple={disciple}
                          illegal={illegal}
                          active={selected}
                          onClick={() => {
                            if (!illegal && disciple.status === 'idle') togglePrepParty(disciple.id);
                            else openDisciplePanel(disciple.id);
                          }}
                        />
                        {selected && (
                          <div className="prep-roster-overlay">
                            <span className="prep-roster-selected-tag">已上阵</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="prep-footer-bar">
          {tierLocked && (
            <span className="prep-lock-banner" role="status">
              尚未解锁：{tierUnlockText}
            </span>
          )}
          <VermilionSealButton
            className="prep-cta-btn"
            disabled={!legal}
            title={tierLocked ? tierUnlockText : undefined}
            onClick={() => {
              if (save.tutorial?.step === 'prep_bounty_and_slots') advanceTutorial('prep_bounty_and_slots');
              enterShop();
            }}
          >
            战前准备
          </VermilionSealButton>
        </div>
      </div>

      {selectedDiscipleId && <DisciplePanel discipleId={selectedDiscipleId} />}
    </div>
  );
}
