import { useSyncExternalStore } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { activeUnit, monsterNameOf } from '../../store/selectors';
import { SKILLS, isAoeSkill, sortSkillIdsByApCost } from '../../data/tables/skills.table';
import { evaluateSkillAvailability } from '../../modules/combat/SkillAvailability';
import { describeSkillEffects, formatLiveCooldown } from '../../data/skillPresenter';
import { describeTreasure } from '../../data/treasurePresenter';
import { SkillSlotDiagram } from '../../ui/widgets/SkillSlotDiagram';
import { getSkillAssetKey, getTreasureAssetKey } from '../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { SWAP_AP_COST } from '../../core/constants/combat.constants';
import { ENLIGHTENMENTS } from '../../data/tables/enlightenment.table';
import { getObsession } from '../../data/tables/obsessions.table';
import { getDaoHeartPhase, isEnlightenmentActive } from '../../modules/disciples/DaoHeartSystem';
import { resolveMaxSlots } from '../../modules/items/BackpackManager';
import { ActionTimeline } from '../../ui/widgets/ActionTimeline';
import { ApOrbs } from '../../ui/widgets/ApOrbs';
import { BackpackGrid } from '../../ui/widgets/BackpackGrid';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { TREASURES } from '../../data/tables/treasures.table';
import { TIER_LABELS, ELEMENT_LABELS } from '../../core/constants/taxonomy.constants';
import { ElementIcon, StatIcon } from '../../ui/widgets/AttributeIcons';
import { applyStatuses } from '../../modules/stats/AttributeAggregator';
import { vfxDirector } from '../../vfx/VfxDirector';
import { BgmControl } from '../../ui/widgets/BgmControl';
import type { AssetKey } from '../../core/types/asset.types';
import type { CombatUnit, ElementType } from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';

/** 兼容既有单测与外部导入路径：技能无目标原因统一由 SkillAvailability 裁决 */
export { getNoTargetReason } from '../../modules/combat/SkillAvailability';

const SPEED_CYCLE: readonly (1 | 1.5 | 2)[] = [1, 1.5, 2];

function nameOfUnit(unit: CombatUnit, rosterNames: Record<string, string>): string {
  if (unit.isHeartDemonProjection) return `【心魔·${getObsession(unit.obsessionId).name}】`;
  if (unit.displayNameOverride) return unit.displayNameOverride;
  if (unit.faction === 'enemy' && unit.originalFaction === 'enemy') return monsterNameOf(unit.sourceId);
  return rosterNames[unit.sourceId] ?? '无名弟子';
}

function rosterNamesOf(save: GameSave): Record<string, string> {
  return Object.fromEntries(Object.values(save.disciples).map((disciple) => [disciple.id, disciple.name]));
}

interface DaoPhaseBadge {
  phase: 'enlightened' | 'dusty' | 'broken';
  label: string;
  title: string;
  content: string;
}

function daoPhaseBadgeOf(unit: CombatUnit): DaoPhaseBadge | null {
  if (unit.originalFaction !== 'player') return null;
  const phase = getDaoHeartPhase(unit.daoHeart);
  if (phase === 'clear') return null;
  if (phase === 'enlightened') {
    const enlightenment = unit.lockedEnlightenmentId ? ENLIGHTENMENTS[unit.lockedEnlightenmentId] : undefined;
    return {
      phase,
      label: '通明',
      title: enlightenment ? `道心通明 · ${enlightenment.name}` : '道心通明 · 增益',
      content: enlightenment ? enlightenment.effect : '道心处于通明区间（≥ +100）',
    };
  }
  if (phase === 'dusty') {
    const obsession = getObsession(unit.obsessionId);
    return {
      phase,
      label: '蒙尘',
      title: `道心蒙尘 · 执念偏执（${obsession.name}）`,
      content: `${obsession.dustyBiasTitle}：${obsession.dustyBiasDesc}`,
    };
  }
  return {
    phase,
    label: '破碎',
    title: '道心破碎 · 心魔化身',
    content: '道心跌破 -200 时将在敌方空位具象【心魔化身】；击杀化身可令本体回复 +50 道心、+2 灵气',
  };
}

/** 顶栏：回合 / 行动轴 / 迷障悬停 / 倍速 / 遁走 / 斗法录 */
export function CombatTopBar(): JSX.Element | null {
  const combat = useGameStore((state) => state.combat);
  const save = useGameStore((state) => state.save);
  const settings = useGameStore((state) => state.settings);
  const updateSettings = useGameStore((state) => state.updateSettings);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const fleeBattle = useGameStore((state) => state.fleeBattle);
  const logOpen = useGameStore((state) => state.logOpen);
  const setLogOpen = useGameStore((state) => state.setLogOpen);
  const vfx = useSyncExternalStore(vfxDirector.subscribe, vfxDirector.getSnapshot, vfxDirector.getSnapshot);

  if (!combat || !save) return null;

  const rosterNames = rosterNamesOf(save);
  const avatarOf = (unitId: string): AssetKey | null => {
    const unit = combat.units.find((candidate) => candidate.unitId === unitId);
    if (!unit) return null;
    if (unit.isHeartDemonProjection) return `disciple.${unit.element}.portrait` as AssetKey;
    if (unit.originalFaction === 'player') return `disciple.${unit.element}.portrait` as AssetKey;
    return `monster.${unit.sourceId.replace(/^monster_/, '')}.idle` as AssetKey;
  };
  const cycleSpeed = (): void => {
    const index = SPEED_CYCLE.indexOf(settings.battleSpeed);
    updateSettings({ battleSpeed: SPEED_CYCLE[(index + 1) % SPEED_CYCLE.length] });
  };

  return (
    <div className="ink-topbar combat-topbar" style={{ position: 'relative', zIndex: 20 }}>
      <span className="ink-topbar-title">第 {combat.round} 回合</span>
      <ActionTimeline
        units={combat.units}
        turnOrder={combat.turnOrder}
        activeUnitId={vfx.clash ? vfx.clash.attackerId : combat.activeUnitId}
        positionBadge
        avatarOf={avatarOf}
        nameOf={(unitId) => {
          const unit = combat.units.find((candidate) => candidate.unitId === unitId);
          if (!unit) return '无名弟子';
          return nameOfUnit(unit, rosterNames);
        }}
      />
      <span className="ink-topbar-spacer" />
      <button type="button" className="ink-btn combat-speed-btn" onClick={cycleSpeed} title="按 1x / 1.5x / 2x 循环切换战斗倍速">
        倍速 {settings.battleSpeed}x
      </button>
      <BgmControl buttonClassName="ink-btn" popoverPlacement="bottom" />
      <button type="button" className="ink-btn" onClick={() => setLogOpen(!logOpen)}>
        {logOpen ? '收起战录' : '斗法录'}
      </button>
      <button
        type="button"
        className="ink-btn"
        onClick={() =>
          requestConfirm({
            title: '借雾遁走',
            body: '遁走将全队道心 -40，并返回舆图（本次战斗奖励放弃）。',
            confirmLabel: '决意遁走',
            cancelLabel: '继续战斗',
            bannerKey: 'ui.banner.flee',
            onConfirm: fleeBattle,
          })
        }
      >
        遁走
      </button>

      {logOpen && (
        <div
          className="ink-panel"
          style={{ position: 'absolute', top: '100%', right: 0, width: 420, marginTop: 6, zIndex: 30, boxShadow: '0 10px 26px rgba(24, 20, 14, 0.22)' }}
        >
          <div className="ink-panel-body ink-col ink-small" style={{ gap: 2, maxHeight: 190, overflow: 'auto' }}>
            {vfx.log.slice(-18).map((line, index) => (
              <div key={`${line}-${index}`} className="ink-muted">
                {line}
              </div>
            ))}
            {vfx.log.length === 0 && <span className="ink-muted">暂无战斗记录</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export interface CombatBottomBarProps {
  pendingPotion: string | null;
  onSelectPotion: (itemId: string | null) => void;
}

/** 紧凑均衡三栏底栏：左实时状态 / 中灵技主台 / 右 4×3 大格行囊 */
export function CombatBottomBar({ pendingPotion, onSelectPotion }: CombatBottomBarProps): JSX.Element | null {
  const combat = useGameStore((state) => state.combat);
  const save = useGameStore((state) => state.save);
  const selectedSkillId = useGameStore((state) => state.selectedSkillId);
  const swapMode = useGameStore((state) => state.swapMode);
  const selectSkill = useGameStore((state) => state.selectSkill);
  const toggleSwapMode = useGameStore((state) => state.toggleSwapMode);
  const endTurn = useGameStore((state) => state.endTurn);
  const useWardOrbInCombat = useGameStore((state) => state.useWardOrbInCombat);
  const castSkill = useGameStore((state) => state.castSkill);
  const pushToast = useGameStore((state) => state.pushToast);
  const resolving = useGameStore((state) => state.resolving);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const hoveredSkillId = useGameStore((state) => state.hoveredSkillId);
  const setHoveredSkill = useGameStore((state) => state.setHoveredSkill);

  const active = useGameStore(activeUnit);
  if (!combat || !save || !active) return null;

  const isPlayerTurn = active.faction === 'player';
  const daoPhaseBadge = daoPhaseBadgeOf(active);
  const rosterNames = rosterNamesOf(save);
  const skillIds = sortSkillIdsByApCost(
    Object.keys(active.skillCooldowns).filter((id) => SKILLS[id]),
    combat.skillLevelsByUnit?.[active.unitId] ?? save.disciples[active.sourceId]?.skillLevels,
  ).slice(0, 4);
  const freeSwap = isEnlightenmentActive(active)
    && (ENLIGHTENMENTS[active.lockedEnlightenmentId ?? '']?.flags ?? []).includes('free_swap');
  const extraSwapCost = combat.stats[active.unitId]?.traitFlags?.includes('swap_extra_ap') ? 1 : 0;
  const swapCost = freeSwap ? 0 : SWAP_AP_COST + extraSwapCost;
  const swapBlocked = active.ap < swapCost || active.statuses.some((status) => status.kind === 'root');
  const pendingSkillId = hoveredSkillId || selectedSkillId;
  const pendingAp = pendingSkillId && SKILLS[pendingSkillId]
    ? describeSkillEffects(SKILLS[pendingSkillId], save.disciples[active.sourceId]?.skillLevels[pendingSkillId] ?? 1).ap
    : 0;

  const disciple = save.disciples[active.sourceId];
  const equipment = disciple?.treasureIds.filter((id): id is string => id !== null) ?? [];
  const maxSlots = resolveMaxSlots(
    save.activeExpedition
      ? save.activeExpedition.partyOrder.map((id) => save.disciples[id]?.treasureIds ?? [])
      : Object.values(save.disciples).map((member) => member.treasureIds),
  );
  const liveStats = applyStatuses(combat.stats[active.unitId] ?? {
    maxHp: active.maxHp, atk: 0, critRate: 0, hitRate: 0, evasion: 0, speed: 0,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: active.deathDoorResist, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 0,
  }, active.statuses);

  const handleSkill = (skillId: string): void => {
    if (resolving) return;
    const skill = SKILLS[skillId];
    if (!skill) return;
    const level = disciple?.skillLevels[skillId] ?? 1;
    const avail = evaluateSkillAvailability(combat, active.unitId, skillId, { skillLevel: level });
    if (!avail.usable) {
      if (avail.blockReason === 'no_legal_target') pushToast(avail.reasonText, 'warn');
      return;
    }
    if (isAoeSkill(skill) || skill.targetKind === 'self') {
      castSkill(skillId, undefined);
      return;
    }
    const legal = avail.legalTargets;
    const needsChoice = skill.targetKind === 'enemy' || skill.targetKind === 'ally';
    if (needsChoice && legal.length > 1) {
      selectSkill(selectedSkillId === skillId ? null : skillId);
      return;
    }
    castSkill(skillId, legal[0].unitId);
  };

  return (
    <div className="combat-bottom-dock">
      <div className="ink-panel combat-stats-col combat-dock-secondary">
        <header className="ink-panel-head">
          <span className="combat-stats-head-name">{disciple?.name ?? nameOfUnit(active, rosterNames)}</span>
          <span className="ink-panel-sub ink-row" style={{ gap: 6 }}>
            {daoPhaseBadge && (
              <Tooltip placement="top" title={daoPhaseBadge.title} content={daoPhaseBadge.content}>
                <span className={`combat-dao-phase-badge is-dao-${daoPhaseBadge.phase}`}>{daoPhaseBadge.label}</span>
              </Tooltip>
            )}
            <span style={{ whiteSpace: 'nowrap' }}>{active.position}号位·{ELEMENT_LABELS[active.element]}</span>
            {disciple && (
              <button
                type="button"
                className="combat-inspect-btn"
                onClick={() => openDisciplePanel(active.sourceId)}
              >
                详情
              </button>
            )}
          </span>
        </header>
        <div className="ink-panel-body ink-col" style={{ gap: 4 }}>
          <div className="combat-stats-grid">
            <span className="combat-stat-cell"><em className="combat-stat-label"><StatIcon kind="atk" size={14} /><span>灵力</span></em><strong>{Math.round(liveStats.atk)}</strong></span>
            <span className="combat-stat-cell"><em className="combat-stat-label"><StatIcon kind="speed" size={14} /><span>速度</span></em><strong>{Math.round(liveStats.speed)}</strong></span>
            <span className="combat-stat-cell"><em className="combat-stat-label"><StatIcon kind="crit" size={14} /><span>暴击</span></em><strong>{Math.round(liveStats.critRate)}%</strong></span>
            <span className="combat-stat-cell"><em className="combat-stat-label"><StatIcon kind="hit" size={14} /><span>命中</span></em><strong>{Math.round(liveStats.hitRate)}%</strong></span>
            <span className="combat-stat-cell"><em className="combat-stat-label"><StatIcon kind="evasion" size={14} /><span>闪避</span></em><strong>{Math.round(liveStats.evasion)}%</strong></span>
            <span className="combat-stat-cell"><em className="combat-stat-label"><StatIcon kind="deathDoorResist" size={14} /><span>濒死抗性</span></em><strong>{active.deathDoorResist}%</strong></span>
          </div>
          <div className="combat-resist-grid" aria-label="五行抗性">
            {(Object.keys(ELEMENT_LABELS) as ElementType[]).map((element) => (
              <span key={element} className={`combat-resist-item el-${element}`}>
                <span className="combat-resist-el">
                  <ElementIcon element={element} size={13} />
                  <span>{ELEMENT_LABELS[element]}</span>
                </span>
                <strong>{Math.round(liveStats.resistances[element])}%</strong>
              </span>
            ))}
          </div>
          <div className="combat-equip-row">
            <span className="ink-muted">法宝（{equipment.length}/3）</span>
            <div className="ink-row wrap" style={{ gap: 4 }}>
              {equipment.map((id) => {
                const iconKey = getTreasureAssetKey(id);
                const treasure = TREASURES[id];
                const pres = treasure ? describeTreasure(treasure) : null;
                return (
                  <Tooltip
                    key={id}
                    title={pres ? `${pres.title} · ${pres.tierLabel}` : id}
                    content={pres ? pres.summary : `${TIER_LABELS[treasure?.tier ?? 'huang']} · 装备中`}
                  >
                    <span className="ink-trait equipment-chip">
                      {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel size="sm" className="equipment-icon" />}
                      {treasure?.name ?? id}
                    </span>
                  </Tooltip>
                );
              })}
              {equipment.length === 0 && <span className="ink-muted">无</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="ink-panel combat-skill-col combat-dock-primary">
        <header className="ink-panel-head">
          <span>灵技施放</span>
          <span className="ink-panel-sub">
            <ApOrbs ap={active.ap} maxAp={active.maxAp} pending={pendingAp} />
          </span>
        </header>
        <div className="ink-panel-body ink-col" style={{ gap: 4 }}>
          <div className="ink-skill-row is-tactical-grid">
            {skillIds.map((skillId, index) => {
              const skill = SKILLS[skillId];
              const level = disciple?.skillLevels[skillId] ?? 1;
              const presentation = describeSkillEffects(skill, level, { atk: liveStats.atk, skillMultiplier: liveStats.skillMultiplier });
              const avail = evaluateSkillAvailability(combat, active.unitId, skillId, { skillLevel: level });
              const cooldown = avail.cooldown;
              const slotOk = avail.slotOk;
              const apOk = avail.apOk;
              const hasTarget = avail.hasTarget;
              const disabled = resolving || !isPlayerTurn || !avail.usable;
              const liveCdText = formatLiveCooldown(cooldown, false);
              const iconKey = getSkillAssetKey(skillId);
              const reason = avail.blockReason === 'not_active_turn' || avail.blockReason === 'unknown_skill'
                ? ''
                : avail.reasonText;

              const tooltipContent = (
                <div className="ink-skill-tooltip-list">
                  <div>
                    {ELEMENT_LABELS[skill.element]}系 · 灵气 {presentation.ap} · {presentation.cdText}
                  </div>
                  <div className="ink-skill-tooltip-pos">
                    <SkillSlotDiagram skill={skill} currentPosition={active.position} showText />
                  </div>
                  {presentation.fullLines.map((line) => (
                    <div key={line}>{line}</div>
                  ))}
                  {liveCdText && <div className="ink-skill-tooltip-warn">{liveCdText}</div>}
                  {!slotOk && <div className="ink-skill-tooltip-warn">当前站位 {active.position} 号位不可施放</div>}
                  {slotOk && cooldown === 0 && !apOk && <div className="ink-skill-tooltip-warn">灵气不足（需 {presentation.ap}）</div>}
                  {slotOk && cooldown === 0 && apOk && !hasTarget && (
                    <div className="ink-skill-tooltip-warn">{avail.reasonText}</div>
                  )}
                </div>
              );

              return (
                <Tooltip
                  key={skillId}
                  placement="top"
                  title={`${index + 1}. ${skill.name} · Lv.${level}`}
                  content={tooltipContent}
                >
                  <button
                    type="button"
                    className={`ink-skill-card-btn${selectedSkillId === skillId ? ' selected' : ''}${cooldown > 0 ? ' is-cooling' : ''}${!slotOk ? ' is-slot-mismatch' : ''}${!hasTarget ? ' is-no-target' : ''}`}
                    disabled={disabled}
                    aria-label={`${index + 1}. ${skill.name} Lv.${level}`}
                    onMouseEnter={() => {
                      if (!disabled) setHoveredSkill(skillId);
                    }}
                    onMouseLeave={() => setHoveredSkill(null)}
                    onClick={() => handleSkill(skillId)}
                  >
                    <span className="ink-skill-card-head">
                      <span className="ink-skill-card-name">{skill.name}</span>
                      <span className="ink-skill-ap-badge">{presentation.ap} 灵气</span>
                    </span>
                    <span className="ink-skill-card-icon">
                      {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="skill-icon-img" />}
                      <span className="combat-skill-hotkey">{index + 1}</span>
                      {cooldown > 0 && <span className="combat-skill-cd-veil">{cooldown}</span>}
                    </span>
                    <span className="ink-skill-card-positions">
                      <SkillSlotDiagram skill={skill} currentPosition={active.position} compact showSideLabels />
                    </span>
                    {reason && <span className="ink-skill-card-reason">{reason}</span>}
                  </button>
                </Tooltip>
              );
            })}
          </div>
          <div className="combat-action-row">
            <button
              type="button"
              className={`ink-btn${swapMode ? ' active' : ''}`}
              disabled={resolving || !isPlayerTurn || swapBlocked}
              onClick={toggleSwapMode}
              title={swapBlocked ? '灵气不足或被定身' : '点击后选择相邻队友'}
            >
              换位 ({swapCost}灵气 · W)
            </button>
            <button type="button" className="ink-btn active" disabled={resolving || !isPlayerTurn} onClick={endTurn}>
              结束回合 (Space)
            </button>
            {resolving && <span className="ink-badge danger">{isPlayerTurn ? '招式演出中…' : '敌方行动中…'}</span>}
            {selectedSkillId && <span className="ink-badge danger">请择阵中目标施法</span>}
            {swapMode && <span className="ink-badge danger">请择朱砂圈同门换位</span>}
            {pendingPotion && <span className="ink-badge danger">请择同门服丹</span>}
          </div>
        </div>
      </div>

      <div className="combat-backpack-col">
        <div className="ink-panel ink-bag-panel combat-dock-secondary">
          <header className="ink-panel-head">
            <span>行囊（{(combat.backpack ?? []).length} / {maxSlots}）</span>
          </header>
          <div className="ink-panel-body ink-bag-panel-body">
            <BackpackGrid
              slots={combat.backpack ?? []}
              maxSlots={maxSlots}
              columns={4}
              interactive={!resolving && isPlayerTurn}
              activeAp={active.ap}
              miasma={combat.miasma}
              potionCooldowns={active.potionCooldowns}
              onUseWardOrb={useWardOrbInCombat}
              onUsePotion={(itemId) => {
                if (resolving) return;
                onSelectPotion(pendingPotion === itemId ? null : itemId);
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
