import { useState } from 'react';
import type { DragEvent } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { applyStatuses, computeDiscipleStats } from '../../modules/stats/AttributeAggregator';
import { DAO_HEART_MAX, DAO_HEART_MIN } from '../../core/constants/combat.constants';
import { getDaoHeartPhase } from '../../modules/disciples/DaoHeartSystem';
import { ELEMENT_LABELS, TIER_LABELS } from '../../core/constants/taxonomy.constants';
import { SKILLS, sortSkillIdsByApCost } from '../../data/tables/skills.table';
import type { SkillDef } from '../../data/tables/skills.table';
import { describeSkillEffects, type SkillCasterContext } from '../../data/skillPresenter';
import { describeTreasure } from '../../data/treasurePresenter';
import { SkillSlotDiagram } from '../../ui/widgets/SkillSlotDiagram';
import { getBaseTreasureId, getTreasure, getTreasureTier } from '../../data/tables/treasures.table';
import { getActiveLegacyWill } from '../../modules/sect/MemorialService';
import { canEquipTreasure } from '../../core/utils/validator';
import { getDraggingTreasureId, setDraggingTreasureId } from '../../modules/items/treasureDragState';
import { getDiscipleExpProgress } from '../../modules/sect/SettlementService';
import { BrushProgressBar } from '../../ui/primitives/BrushProgressBar';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { SpiritRootBadge } from '../../ui/primitives/SpiritRootBadge';
import { ElementIcon, StatIcon } from '../../ui/widgets/AttributeIcons';
import { TraitBadge } from '../../ui/widgets/TraitBadge';
import { selectRoster, selectRosterCap, spiritRootTierOf } from '../../store/selectors';
import { REALM_PERKS, formatRealmName, isBreakthroughReady } from '../../modules/disciples/RealmSystem';
import { BreakthroughModal } from './BreakthroughModal';
import { getSkillAssetKey, getTreasureAssetKey } from '../../data/manifests/assetRegistry';
import { formatObsessionTooltip, getObsession, resolveDiscipleObsession } from '../../data/tables/obsessions.table';
import type { AssetKey } from '../../core/types/asset.types';
import type { ElementType, QualityTier } from '../../core/types/common.types';

const ELEMENT_ICON_COLOR: Record<ElementType, string> = {
  metal: '#8a6820',
  wood: '#35663d',
  water: '#2b5b7a',
  fire: '#9e3b32',
  earth: '#6c4f31',
};

function toNonNegInt(value: number): number {
  return Math.max(0, Math.round(value));
}

const DAO_HEART_PHASE_LABELS: Record<ReturnType<typeof getDaoHeartPhase>, string> = {
  enlightened: '通明',
  clear: '澄澈',
  dusty: '蒙尘',
  broken: '破碎',
};

function daoHeartPhaseName(value: number): string {
  return DAO_HEART_PHASE_LABELS[getDaoHeartPhase(value)];
}

function defenseTraitText(id: string): string {
  const treasure = getTreasure(id);
  return treasure ? `${treasure.name}（${TIER_LABELS[treasure.tier]}）` : id;
}

function buildSkillTooltipContent(skill: SkillDef, level: number, caster?: SkillCasterContext): JSX.Element {
  const pres = describeSkillEffects(skill, level, caster);
  return (
    <div className="ink-skill-tooltip-list">
      <div>
        {ELEMENT_LABELS[skill.element]}系 · 灵气 {pres.ap} · {pres.cdText}
      </div>
      <div className="ink-skill-tooltip-pos">
        <SkillSlotDiagram skill={skill} showText />
      </div>
      {pres.fullLines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}

/** 技能图标：优先水墨实图，未命中时回退矢量兜底 */
function SkillIcon({ skill }: { skill: SkillDef }): JSX.Element {
  const iconKey = getSkillAssetKey(skill.id);
  if (iconKey) {
    return <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="skill-icon-img" />;
  }
  return <SkillIconSvg skill={skill} />;
}

/** 技能矢量水墨图标：纯图形标识，无按钮文字 */
function SkillIconSvg({ skill }: { skill: SkillDef }): JSX.Element {
  const stroke = ELEMENT_ICON_COLOR[skill.element];
  const hasShield = skill.effects.includes('shield') || skill.effects.includes('guard') || skill.effects.includes('taunt');
  const hasHeal = skill.effects.includes('heal') || skill.effects.includes('regen') || skill.effects.includes('cleanse');
  const hasControl = skill.effects.includes('stun') || skill.effects.includes('root') || skill.effects.includes('slow');
  const hasBurn = skill.effects.includes('burn') || skill.effects.includes('ignite');
  const hasBuff = skill.effects.includes('crit_up') || skill.effects.includes('ap_gain') || skill.effects.includes('dao_heart');

  return (
    <svg viewBox="0 0 36 36" className="ink-skill-svg" aria-hidden="true">
      <circle cx="18" cy="18" r="15" fill="none" stroke={stroke} strokeOpacity="0.24" strokeWidth="1" strokeDasharray="3 2" />
      {hasShield ? (
        <path
          d="M18 6 L27 10 V18 C27 24 22.5 28.5 18 30 C13.5 28.5 9 24 9 18 V10 Z"
          fill={stroke}
          fillOpacity="0.14"
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : hasHeal ? (
        <>
          <path
            d="M18 7 C22 12 26 16 26 21 A8 8 0 0 1 10 21 C10 16 14 12 18 7 Z"
            fill={stroke}
            fillOpacity="0.16"
            stroke={stroke}
            strokeWidth="1.7"
          />
          <path d="M18 15 V24 M13.5 19.5 H22.5" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : hasControl ? (
        <>
          <circle cx="18" cy="18" r="7.5" fill="none" stroke={stroke} strokeWidth="1.8" />
          <path d="M9 11 Q18 18 27 25 M27 11 Q18 18 9 25" fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : hasBuff ? (
        <>
          <path d="M18 7 L22 15 L29 18 L22 21 L18 29 L14 21 L7 18 L14 15 Z" fill={stroke} fillOpacity="0.16" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="18" cy="18" r="2.2" fill={stroke} />
        </>
      ) : hasBurn ? (
        <path
          d="M19 6 C23 11 26 15 26 20 A8 8 0 0 1 10 20 C10 16 12.5 13 15 10 C15 13 17 14 18 12 C18.5 10 18.5 8 19 6 Z"
          fill={stroke}
          fillOpacity="0.18"
          stroke={stroke}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      ) : skill.element === 'metal' ? (
        <>
          <path d="M9 27 L25 11 L28 8 L25 11 M21 9 L27 15" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 21 L15 25" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : skill.element === 'water' ? (
        <>
          <path d="M8 21 Q13 15 18 21 T28 21" fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M10 14 L26 14 L22 10" fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : skill.element === 'wood' ? (
        <>
          <path d="M10 26 C14 18 20 13 27 9" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M15 20 C13 16 15 13 19 13 C19 17 17 19 15 20 Z" fill={stroke} fillOpacity="0.2" stroke={stroke} strokeWidth="1.4" />
        </>
      ) : (
        <>
          <path d="M8 25 L15 13 L21 20 L25 15 L29 25 Z" fill={stroke} fillOpacity="0.16" stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

const TREASURE_DRAG_MIME = 'application/x-wxmj-treasure';

/** 全场景统一弟子面板：宗门/前院待选/整备/探索/战斗实时只读共用 1120×740 盒 */
export function DisciplePanel({ discipleId, embedded = false, inline = false }: { discipleId: string; embedded?: boolean; inline?: boolean }): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const combat = useGameStore((state) => state.combat);
  const roster = useGameStore(selectRoster);
  const cap = useGameStore(selectRosterCap);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const equipTreasure = useGameStore((state) => state.equipTreasure);
  const changeEquippedSkills = useGameStore((state) => state.changeEquippedSkills);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const dismissDisciple = useGameStore((state) => state.dismissDisciple);
  const recruit = useGameStore((state) => state.recruit);
  const vaultOpen = useGameStore((state) => state.vaultOpen);
  const setVaultOpen = useGameStore((state) => state.setVaultOpen);
  const pushToast = useGameStore((state) => state.pushToast);
  const advanceTutorial = useGameStore((state) => state.advanceTutorial);
  const [editingSlot, setEditingSlot] = useState<0 | 1 | 2 | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<0 | 1 | 2 | null>(null);
  const [breakthroughOpen, setBreakthroughOpen] = useState(false);

  const isRecruitCandidate = !save?.disciples[discipleId];
  const disciple = save?.disciples[discipleId] ?? save?.recruitPool.find((candidate) => candidate.id === discipleId);
  if (!save || !disciple) return null;

  /** 关闭弟子详情时若正处于引导「查看弟子」步骤，自动推进至出征提示 */
  const handleClose = (): void => {
    if (save.tutorial?.active && save.tutorial.step === 'sect_inspect_disciple') {
      advanceTutorial('sect_inspect_disciple');
    }
    openDisciplePanel(null);
  };

  const unit = combat?.units.find(
    (candidate) => candidate.sourceId === discipleId && (candidate.faction === 'player' || candidate.originalFaction === 'player'),
  );
  const inCombat = Boolean(unit);
  const locked = Boolean(save.activeExpedition) || isRecruitCandidate || inCombat;
  const activeLegacyWill = getActiveLegacyWill(save);
  const stats = inCombat && unit
    ? applyStatuses(combat!.stats[unit.unitId] ?? computeDiscipleStats(disciple, { activeLegacyWill }), unit.statuses)
    : computeDiscipleStats(disciple, { activeLegacyWill });
  const currentHp = inCombat && unit ? unit.hp : disciple.hp;
  const currentDaoHeart = inCombat && unit ? unit.daoHeart : disciple.daoHeart;
  const tier = spiritRootTierOf(disciple);
  const standKey = `disciple.${disciple.element}.stand` as AssetKey;
  const expProg = getDiscipleExpProgress(disciple.level, disciple.exp);
  const daoVal = toNonNegInt(currentDaoHeart - DAO_HEART_MIN);
  const daoMax = DAO_HEART_MAX - DAO_HEART_MIN;
  const realmName = formatRealmName(disciple.level);
  const obsessionId = resolveDiscipleObsession(disciple);
  const obsession = getObsession(obsessionId);
  const obsessionTip = formatObsessionTooltip(obsessionId);
  const breakthroughReady = !isRecruitCandidate && !inCombat && disciple.status !== 'dead' && isBreakthroughReady(disciple);
  const canBreakthroughInSect = breakthroughReady && disciple.status === 'idle' && !save.activeExpedition;
  const realmPerks = disciple.realmPerks ?? [];
  const mentorRecord = disciple.mentorRecordId
    ? save.memorials?.find((record) => record.id === disciple.mentorRecordId)
    : undefined;

  const toggleSkill = (skillId: string): void => {
    if (locked) return;
    const equipped = disciple.equippedSkillIds;
    const next = sortSkillIdsByApCost(
      equipped.includes(skillId) ? equipped.filter((id) => id !== skillId) : [...equipped, skillId],
      disciple.skillLevels,
    );
    if (next.length < 1) return;
    if (next.length > 4) return;
    changeEquippedSkills(discipleId, next);
  };

  const handleDropTreasure = (event: DragEvent<HTMLDivElement>, slotIndex: 0 | 1 | 2): void => {
    event.preventDefault();
    setDragOverSlot(null);
    const draggedId =
      event.dataTransfer.getData(TREASURE_DRAG_MIME) ||
      event.dataTransfer.getData('text/plain') ||
      getDraggingTreasureId();
    setDraggingTreasureId(null);
    if (locked) {
      pushToast('秘境进行中，无法更换法宝', 'warn');
      return;
    }
    if (!draggedId || !getTreasure(draggedId)) return;
    const checkSlots = disciple.treasureIds.map((id, idx) => (idx === slotIndex ? null : id));
    if (checkSlots.some((id) => id !== null && getBaseTreasureId(id) === getBaseTreasureId(draggedId))) {
      pushToast('同一弟子不可装备同名法宝', 'warn');
      return;
    }
    const tierLookup: Record<string, QualityTier> = {};
    for (const id of [...checkSlots, draggedId]) {
      if (!id) continue;
      const tier = getTreasureTier(id);
      if (tier) tierLookup[id] = tier;
    }
    const check = canEquipTreasure(checkSlots, draggedId, getTreasureTier(draggedId), tierLookup);
    if (!check.ok) {
      pushToast(check.reason ?? '无法装备该法宝', 'warn');
      return;
    }
    equipTreasure(discipleId, slotIndex, draggedId);
  };

  const candidates = save.inventoryTreasureIds.filter((id, index, list) => list.indexOf(id) === index);
  const sortedEquippedSkillIds = sortSkillIdsByApCost(disciple.equippedSkillIds, disciple.skillLevels);
  const standbySkillIds = sortSkillIdsByApCost(
    disciple.learnedSkillIds.filter((id) => !disciple.equippedSkillIds.includes(id)),
    disciple.skillLevels,
  );

  const outerMaskClass = embedded ? 'sect-map-modal-mask is-disciple' : 'ink-modal-mask';
  const modalBoxClass = inline
    ? 'sect-map-modal is-disciple is-inline'
    : embedded ? 'sect-map-modal is-disciple' : 'ink-modal is-disciple-modal';
  const modalBodyClass = embedded || inline
    ? 'ink-modal-body sect-map-modal-body ink-disciple-panel'
    : 'ink-modal-body ink-disciple-panel';

  const panel = (
      <div className={modalBoxClass} onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span className="ink-row" style={{ gap: 12 }}>
            <strong>{disciple.name}</strong>
            <span className="ink-badge">{realmName}</span>
            <Tooltip
              placement="bottom"
              title={obsessionTip.title}
              content={(
                <div className="ink-obsession-tooltip">
                  {obsessionTip.content.split('\n').map((line) => <div key={line}>{line}</div>)}
                </div>
              )}
            >
              <span className="ink-badge obsession-badge">执念 · {obsession.name}</span>
            </Tooltip>
            <SpiritRootBadge element={disciple.element} tier={tier} size="md" />
            {isRecruitCandidate && <span className="ink-badge">前院待选</span>}
            {inCombat && <span className="ink-badge danger">临阵中</span>}
            {!isRecruitCandidate && !inCombat && save.activeExpedition && <span className="ink-badge danger">秘境中</span>}
            {breakthroughReady && (
              <span className="ink-badge breakthrough-ready-badge">可破境 · 待闭关</span>
            )}
            {disciple.tribulationLuck === true && (
              <span className="ink-badge tribulation-luck-badge">渡劫机缘</span>
            )}
          </span>
          <button type="button" className="ink-close" onClick={handleClose} aria-label="关闭">
            ×
          </button>
        </header>

        <div className={modalBodyClass}>
          <div className="ink-col ink-disciple-left">
            <div className={`ink-portrait el-${disciple.element}`}>
              <InkAssetImage assetKey={standKey} transparent hideLabel />
            </div>
            {canBreakthroughInSect && (
              <VermilionSealButton onClick={() => setBreakthroughOpen(true)}>
                闭关破境 · {realmName}
              </VermilionSealButton>
            )}
            {isRecruitCandidate ? (
              <VermilionSealButton
                ghost
                disabled={roster.length >= cap}
                onClick={() => {
                  recruit(discipleId);
                  openDisciplePanel(null);
                }}
              >
                {roster.length >= cap ? '内门已满' : '收入内门'}
              </VermilionSealButton>
            ) : !inCombat ? (
              <VermilionSealButton
                ghost
                onClick={() =>
                  requestConfirm({
                    title: '外门置业',
                    body: `确定将该弟子（${disciple.name}）移出内门？已装备法宝将自动退回宗门宝库；若在出征编队中会同步移出。`,
                    confirmLabel: '确认移出',
                    cancelLabel: '再想想',
                    onConfirm: () => dismissDisciple(discipleId),
                  })
                }
              >
                外门置业
              </VermilionSealButton>
            ) : null}
            <div className="ink-muted">
              状态：{isRecruitCandidate
                ? '前院待选'
                : inCombat && unit
                  ? `临阵中（生命 ${Math.max(0, unit.hp)}/${unit.maxHp} · 道心 ${unit.daoHeart}${unit.shield > 0 ? ` · 盾 ${unit.shield}` : ''}）`
                  : disciple.status === 'idle' ? '待命' : disciple.status === 'meditating' ? '静心疗养中' : disciple.status === 'disciplining' ? '戒律院受戒中' : '已阵亡'}
            </div>
          </div>

          <div className="ink-col ink-disciple-mid">
            <div className="ink-section-title">基础属性</div>
            <div className="ink-stat-grid">
              <div className="ink-stat-cell">
                <span className="ink-stat-label"><StatIcon kind="hp" /><span>生命</span></span>
                <strong>{toNonNegInt(currentHp)} / {toNonNegInt(stats.maxHp)}</strong>
              </div>
              <div className="ink-stat-cell">
                <span className="ink-stat-label"><StatIcon kind="atk" /><span>灵力</span></span>
                <strong>{toNonNegInt(stats.atk)}</strong>
              </div>
              <div className="ink-stat-cell">
                <span className="ink-stat-label"><StatIcon kind="crit" /><span>暴击</span></span>
                <strong>{toNonNegInt(stats.critRate)}%</strong>
              </div>
              <div className="ink-stat-cell">
                <span className="ink-stat-label"><StatIcon kind="hit" /><span>命中</span></span>
                <strong>{toNonNegInt(stats.hitRate)}%</strong>
              </div>
              <div className="ink-stat-cell">
                <span className="ink-stat-label"><StatIcon kind="evasion" /><span>闪避</span></span>
                <strong>{toNonNegInt(stats.evasion)}%</strong>
              </div>
              <div className="ink-stat-cell">
                <span className="ink-stat-label"><StatIcon kind="speed" /><span>速度</span></span>
                <strong>{toNonNegInt(stats.speed)}</strong>
              </div>
              <div className="ink-stat-cell">
                <span className="ink-stat-label"><StatIcon kind="deathDoorResist" /><span>濒死抗性</span></span>
                <strong>{toNonNegInt(stats.deathDoorResist)}%</strong>
              </div>
            </div>

            <div className="ink-divider" />
            <div className="ink-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="ink-section-title" style={{ margin: 0 }}>随身法宝（三器）</div>
              {embedded && !locked && (
                <button
                  type="button"
                  className={`ink-btn is-sm${vaultOpen ? ' active' : ''}`}
                  onClick={() => setVaultOpen(!vaultOpen)}
                >
                  {vaultOpen ? '收起宝库' : '打开宝库'}
                </button>
              )}
            </div>
            <div className="ink-row" style={{ gap: 10, alignItems: 'center' }}>
              {([0, 1, 2] as const).map((slotIndex) => {
                const treasureId = disciple.treasureIds[slotIndex];
                const treasure = treasureId ? getTreasure(treasureId) : undefined;
                const treasureTier = treasure?.tier ?? 'huang';
                const pres = treasure ? describeTreasure(treasure) : null;
                const iconKey = treasureId ? getTreasureAssetKey(getBaseTreasureId(treasureId)) : null;
                const isDragOver = dragOverSlot === slotIndex;
                const slotTooltipContent = pres ? (
                  <div className="ink-skill-tooltip-list">
                    {pres.lines.map((line) => (
                      <div key={line}>{line}</div>
                    ))}
                  </div>
                ) : locked ? (
                  '秘境中锁定'
                ) : (
                  '空法宝槽'
                );

                return (
                  <Tooltip
                    key={slotIndex}
                    placement="top"
                    title={pres ? `${pres.title} · ${pres.tierLabel}` : `法宝槽 ${slotIndex + 1}`}
                    content={slotTooltipContent}
                  >
                    <div
                      className={`ink-treasure-slot${treasureId ? ` has-item tier-${treasureTier}` : ' is-empty'}${isDragOver ? ' is-drag-over' : ''}${locked ? ' is-locked' : ''}`}
                      data-ui-id={`disciple.treasure-slot-${slotIndex}`}
                      onDragOver={(event) => {
                        if (locked) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                        if (dragOverSlot !== slotIndex) setDragOverSlot(slotIndex);
                      }}
                      onDragLeave={() => {
                        if (dragOverSlot === slotIndex) setDragOverSlot(null);
                      }}
                      onDrop={(event) => handleDropTreasure(event, slotIndex)}
                    >
                      <button
                        type="button"
                        className="ink-treasure-slot-btn"
                        aria-label={pres ? `${pres.title} 槽 ${slotIndex + 1}` : `空法宝槽 ${slotIndex + 1}`}
                        onClick={() => {
                          if (locked) {
                            pushToast('秘境进行中，无法更换法宝', 'warn');
                            return;
                          }
                          if (embedded) {
                            if (!vaultOpen) setVaultOpen(true);
                          } else {
                            setEditingSlot(editingSlot === slotIndex ? null : slotIndex);
                          }
                        }}
                      >
                        {treasureId && iconKey ? (
                          <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="ink-treasure-slot-img" />
                        ) : (
                          <span className="ink-treasure-slot-empty">槽 {slotIndex + 1}</span>
                        )}
                      </button>
                      {treasureId && treasureTier === 'di' && (
                        <span className="vault-tier-crest is-t3" aria-hidden="true">◆</span>
                      )}
                      {treasureId && treasureTier === 'tian' && (
                        <span className="vault-tier-crest is-t4" aria-hidden="true">✦</span>
                      )}
                      {treasureId && !locked && (
                        <button
                          type="button"
                          className="ink-treasure-unequip"
                          aria-label={`卸下${pres?.title ?? '法宝'}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            equipTreasure(discipleId, slotIndex, null);
                          }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </Tooltip>
                );
              })}
            </div>

            {!embedded && editingSlot !== null && !locked && (
              <div className="ink-panel" style={{ padding: 8 }}>
                <div className="ink-row wrap" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="ink-btn"
                    onClick={() => {
                      equipTreasure(discipleId, editingSlot, null);
                      setEditingSlot(null);
                    }}
                  >
                    卸下
                  </button>
                  {candidates.map((treasureId) => {
                    const treasure = getTreasure(treasureId);
                    const checkSlots = disciple.treasureIds.map((id, idx) => (idx === editingSlot ? null : id));
                    const tierLookup: Record<string, QualityTier> = {};
                    for (const id of [...checkSlots, treasureId]) {
                      if (!id) continue;
                      const tier = getTreasureTier(id);
                      if (tier) tierLookup[id] = tier;
                    }
                    const baseConflict = checkSlots.some(
                      (id) => id !== null && getBaseTreasureId(id) === getBaseTreasureId(treasureId),
                    );
                    const check = baseConflict
                      ? { ok: false as const, reason: '同一弟子不可装备同名法宝' }
                      : canEquipTreasure(checkSlots, treasureId, getTreasureTier(treasureId), tierLookup);
                    const iconKey = getTreasureAssetKey(getBaseTreasureId(treasureId));
                    const pres = treasure ? describeTreasure(treasure) : null;
                    return (
                      <Tooltip
                        key={treasureId}
                        title={pres ? `${pres.title} · ${pres.tierLabel}` : defenseTraitText(treasureId)}
                        content={
                          <div className="ink-skill-tooltip-list">
                            {pres?.lines.map((line) => <div key={line}>{line}</div>)}
                            {!check.ok && <div className="ink-skill-tooltip-warn">{check.reason ?? '不可装备'}</div>}
                          </div>
                        }
                      >
                        <button
                          type="button"
                          className={`vault-icon-btn tier-${treasure?.tier ?? 'huang'}`}
                          disabled={!check.ok}
                          aria-label={pres?.title ?? treasureId}
                          onClick={() => {
                            equipTreasure(discipleId, editingSlot, treasureId);
                            setEditingSlot(null);
                          }}
                        >
                          {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="vault-icon-img" />}
                        </button>
                      </Tooltip>
                    );
                  })}
                  {candidates.length === 0 && <span className="ink-muted">宝库中暂无可装备法宝</span>}
                </div>
              </div>
            )}

            <div className="ink-disciple-bars">
              <div className="ink-col tight">
                <div className="ink-bar-head">
                  <span>修为</span>
                  <strong>{expProg.isMax ? '满级' : `${toNonNegInt(expProg.current)} / ${Math.max(1, toNonNegInt(expProg.max))}`}</strong>
                </div>
                <BrushProgressBar
                  value={expProg.isMax ? expProg.max : toNonNegInt(expProg.current)}
                  max={Math.max(1, toNonNegInt(expProg.max))}
                  tone="exp"
                  height={14}
                />
              </div>

              <div className="ink-col tight">
                <div className="ink-bar-head">
                  <span>道心（{daoHeartPhaseName(currentDaoHeart)}）</span>
                  <strong>
                    {currentDaoHeart > 0 ? `+${currentDaoHeart}` : currentDaoHeart}（{DAO_HEART_MIN} ~ +{DAO_HEART_MAX}）
                  </strong>
                </div>
                <BrushProgressBar
                  value={daoVal}
                  max={daoMax}
                  tone="daoheart"
                  centerMark
                  height={14}
                />
              </div>
            </div>

            <div className="ink-divider" />
            <div className="ink-section-title">五行抗性</div>
            <div className="ink-row wrap" style={{ gap: 8 }}>
              {(Object.keys(ELEMENT_LABELS) as ElementType[]).map((element) => (
                <span key={element} className={`ink-badge ink-resist-badge el-${element}`}>
                  <ElementIcon element={element} size={16} />
                  <span>{ELEMENT_LABELS[element]} {toNonNegInt(stats.resistances[element])}%</span>
                </span>
              ))}
            </div>
          </div>

          <div className="ink-col ink-disciple-right">
            <div className="ink-section-title">出战灵技（{disciple.equippedSkillIds.length}/4）</div>
            <div className="ink-skill-icon-grid">
              {[0, 1, 2, 3].map((index) => {
                const skillId = sortedEquippedSkillIds[index];
                if (!skillId) return <span key={index} className="ink-slot empty ink-skill-icon-empty">空</span>;
                const skill = SKILLS[skillId];
                if (!skill) return null;
                const lv = toNonNegInt(disciple.skillLevels[skillId] ?? 1);
                const casterCtx: SkillCasterContext = { atk: stats.atk, skillMultiplier: stats.skillMultiplier };
                return (
                  <Tooltip
                    key={skillId}
                    placement="left"
                    title={`${skill.name} · Lv.${lv}`}
                    content={buildSkillTooltipContent(skill, lv, casterCtx)}
                  >
                    <button
                      type="button"
                      className={`ink-skill-icon-btn equipped el-${skill.element}`}
                      disabled={locked}
                      aria-label={`${skill.name} Lv.${lv}`}
                      onClick={() => toggleSkill(skillId)}
                    >
                      <SkillIcon skill={skill} />
                    </button>
                  </Tooltip>
                );
              })}
            </div>
            <div className="ink-section-title" style={{ marginTop: 8 }}>所习余技</div>
            <div className="ink-skill-icon-pool">
              {standbySkillIds
                .map((skillId) => {
                  const skill = SKILLS[skillId];
                  if (!skill) return null;
                  const lv = toNonNegInt(disciple.skillLevels[skillId] ?? 1);
                  const casterCtx: SkillCasterContext = { atk: stats.atk, skillMultiplier: stats.skillMultiplier };
                  return (
                    <Tooltip
                      key={skillId}
                      placement="left"
                      title={`${skill.name} · Lv.${lv}`}
                      content={buildSkillTooltipContent(skill, lv, casterCtx)}
                    >
                      <button
                        type="button"
                        className={`ink-skill-icon-btn standby el-${skill.element}`}
                        disabled={locked || disciple.equippedSkillIds.length >= 4}
                        aria-label={`${skill.name} Lv.${lv}`}
                        onClick={() => toggleSkill(skillId)}
                      >
                        <SkillIcon skill={skill} />
                      </button>
                    </Tooltip>
                  );
                })}
              {disciple.learnedSkillIds.length === disciple.equippedSkillIds.length && (
                <span className="ink-muted">已学技能已全部出战</span>
              )}
            </div>

            <div className="ink-divider" />
            <div className="ink-section-title">性格（正 {disciple.positiveTraits.length} / 负 {disciple.negativeTraits.length}）</div>
            <div className="ink-col tight">
              <div className="ink-row wrap" style={{ gap: 6 }}>
                <span className="ink-muted">正：</span>
                {disciple.positiveTraits.length === 0 && <span className="ink-muted">无</span>}
                {disciple.positiveTraits.map((slot) => (
                  <TraitBadge key={slot.id} traitId={slot.id} locked={slot.locked} />
                ))}
              </div>
              <div className="ink-row wrap" style={{ gap: 6 }}>
                <span className="ink-muted">负：</span>
                {disciple.negativeTraits.length === 0 && <span className="ink-muted">无</span>}
                {disciple.negativeTraits.map((slot) => (
                  <TraitBadge key={slot.id} traitId={slot.id} locked={slot.locked} />
                ))}
              </div>
            </div>

            <div className="ink-divider" />
            {realmPerks.length > 0 && (
              <>
                <div className="ink-section-title">破境命格</div>
                <div className="disciple-realm-perks">
                  {realmPerks.map((perkId) => {
                    const perk = REALM_PERKS[perkId];
                    if (!perk) return null;
                    return (
                      <div key={perkId} className="disciple-realm-perk">
                        <strong>{perk.name}</strong>
                        <span>{perk.effectText}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {mentorRecord && (
              <>
                <div className="ink-section-title">宗门遗志与师徒衣钵</div>
                <div className="disciple-legacy-info">
                  {activeLegacyWill && (
                    <div>
                      当前生效遗志：<strong>{activeLegacyWill.name}</strong>
                      <span className="ink-muted">
                        （{ELEMENT_LABELS[activeLegacyWill.element]} · {formatRealmName(activeLegacyWill.levelAtDeath)} · 来自 {activeLegacyWill.discipleName}）
                      </span>
                    </div>
                  )}
                  <div>
                    师徒衣钵来源：<strong>{mentorRecord.name}</strong>
                    <span className="ink-muted">
                      （{formatRealmName(mentorRecord.levelAtDeath)} · {mentorRecord.highTierRewardSummary ?? '传承薪火'}）
                    </span>
                  </div>
                </div>
              </>
            )}
            {realmPerks.length === 0 && !mentorRecord && activeLegacyWill && (
              <>
                <div className="ink-section-title">宗门遗志</div>
                <div className="disciple-legacy-info">
                  <div>
                    当前生效遗志：<strong>{activeLegacyWill.name}</strong>
                    <span className="ink-muted">
                      （{ELEMENT_LABELS[activeLegacyWill.element]} · {formatRealmName(activeLegacyWill.levelAtDeath)} · 来自 {activeLegacyWill.discipleName}）
                    </span>
                  </div>
                </div>
              </>
            )}
            {realmPerks.length === 0 && !mentorRecord && !activeLegacyWill && (
              <>
                <div className="ink-section-title">破境命格与宗门衣钵</div>
                <div className="ink-muted">尚未觉醒破境命格，暂无宗门遗志或师徒衣钵</div>
              </>
            )}
          </div>
        </div>
    </div>
  );

  const breakthroughModal = breakthroughOpen ? (
    <BreakthroughModal discipleId={discipleId} onClose={() => setBreakthroughOpen(false)} />
  ) : null;

  if (inline) return <>{panel}{breakthroughModal}</>;
  return (
    <div className={outerMaskClass} onClick={handleClose}>
      {panel}
      {breakthroughModal}
    </div>
  );
}
