import { useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { computeDiscipleStats } from '../../modules/stats/AttributeAggregator';
import { ELEMENT_LABELS, TIER_LABELS } from '../../core/constants/taxonomy.constants';
import { getSkillAtLevel, SKILLS } from '../../data/tables/skills.table';
import { TREASURES, TREASURE_TIER_BY_ID } from '../../data/tables/treasures.table';
import { canEquipTreasure } from '../../core/utils/validator';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { TierBadge } from '../../ui/primitives/TierBadge';
import { TraitBadge } from '../../ui/widgets/TraitBadge';
import { spiritRootLabelOf, spiritRootTierOf } from '../../store/selectors';
import type { AssetKey } from '../../core/types/asset.types';
import type { ElementType } from '../../core/types/common.types';

function defenseTraitText(id: string): string {
  return TREASURES[id] ? `${TREASURES[id].name}（${TIER_LABELS[TREASURES[id].tier]}）` : id;
}

/** 独立弟子面板：宗门名册与出征整备共用 */
export function DisciplePanel({ discipleId }: { discipleId: string }): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const equipTreasure = useGameStore((state) => state.equipTreasure);
  const changeEquippedSkills = useGameStore((state) => state.changeEquippedSkills);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const dismissDisciple = useGameStore((state) => state.dismissDisciple);
  const [editingSlot, setEditingSlot] = useState<0 | 1 | 2 | null>(null);

  const disciple = save?.disciples[discipleId];
  if (!save || !disciple) return null;

  const stats = computeDiscipleStats(disciple);
  const locked = Boolean(save.activeExpedition);
  const tier = spiritRootTierOf(disciple);
  const standKey = `disciple.${disciple.element}.stand` as AssetKey;

  const toggleSkill = (skillId: string): void => {
    if (locked) return;
    const equipped = disciple.equippedSkillIds;
    const next = equipped.includes(skillId) ? equipped.filter((id) => id !== skillId) : [...equipped, skillId];
    if (next.length < 1) return;
    if (next.length > 4) return;
    changeEquippedSkills(discipleId, next);
  };

  const candidates = save.inventoryTreasureIds.filter((id, index, list) => list.indexOf(id) === index);

  return (
    <div className="ink-modal-mask" onClick={() => openDisciplePanel(null)}>
      <div className="ink-modal" onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span className="ink-row" style={{ gap: 12 }}>
            <strong>{disciple.name}</strong>
            <span className="ink-badge">Lv.{disciple.level}</span>
            <TierBadge tier={tier} label={`灵根 ${spiritRootLabelOf(disciple)}`} size="md" />
            {locked && <span className="ink-badge danger">秘境中锁定换装与切技</span>}
          </span>
          <button type="button" className="ink-close" onClick={() => openDisciplePanel(null)} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="ink-modal-body ink-disciple-panel">
          <div className="ink-col">
            <div className="ink-portrait">
              <InkAssetImage assetKey={standKey} hideLabel />
            </div>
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
            <div className="ink-muted">
              状态：{disciple.status === 'idle' ? '闲置' : disciple.status === 'meditating' ? '静心疗养中' : disciple.status === 'disciplining' ? '戒律院受戒中' : '已阵亡'}
            </div>
          </div>

          <div className="ink-col">
            <div className="ink-section-title">基础属性</div>
            <div className="ink-kv">
              <span>生命</span>
              <strong>{disciple.hp} / {stats.maxHp}</strong>
              <span>攻击</span>
              <strong>{stats.atk}</strong>
              <span>暴击 / 命中</span>
              <strong>{stats.critRate}% / {stats.hitRate}%</strong>
              <span>闪避 / 速度</span>
              <strong>{stats.evasion}% / {stats.speed}</strong>
              <span>道心</span>
              <strong>
                {disciple.daoHeart > 0 ? `+${disciple.daoHeart}` : disciple.daoHeart}
                {disciple.daoHeart >= 100 ? '（通明）' : disciple.daoHeart <= -200 ? '（魔化）' : disciple.daoHeart <= -100 ? '（入魔）' : '（澄澈）'}
              </strong>
              <span>濒死抗性</span>
              <strong>{stats.deathDoorResist}%</strong>
            </div>

            <div className="ink-divider" />
            <div className="ink-section-title">五行抗性</div>
            <div className="ink-row wrap" style={{ gap: 8 }}>
              {(Object.keys(ELEMENT_LABELS) as ElementType[]).map((element) => (
                <span key={element} className="ink-badge">
                  {ELEMENT_LABELS[element]} {stats.resistances[element]}
                </span>
              ))}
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
          </div>

          <div className="ink-col">
            <div className="ink-section-title">已装备法宝（3 槽）</div>
            <div className="ink-row" style={{ gap: 8 }}>
              {([0, 1, 2] as const).map((slotIndex) => {
                const treasureId = disciple.treasureIds[slotIndex];
                return (
                  <button
                    key={slotIndex}
                    type="button"
                    className={`ink-slot${treasureId ? ' actionable' : ' empty'}`}
                    style={{ width: 78, height: 62 }}
                    disabled={locked}
                    onClick={() => setEditingSlot(editingSlot === slotIndex ? null : slotIndex)}
                  >
                    {treasureId ? (
                      <>
                        <span className="slot-name">{TREASURES[treasureId]?.name ?? treasureId}</span>
                        <span className="slot-name">{TIER_LABELS[TREASURE_TIER_BY_ID[treasureId]]}</span>
                      </>
                    ) : (
                      <span>槽 {slotIndex + 1}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {editingSlot !== null && !locked && (
              <div className="ink-panel" style={{ padding: 8 }}>
                <div className="ink-muted" style={{ marginBottom: 6 }}>
                  点击切换宗门宝库法宝（同名不可重复、最多 1 件天级）
                </div>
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
                    const tierOf = TREASURE_TIER_BY_ID[treasureId];
                    const check = canEquipTreasure(disciple.treasureIds, treasureId, tierOf, TREASURE_TIER_BY_ID);
                    return (
                      <Tooltip key={treasureId} title={defenseTraitText(treasureId)} content={check.ok ? '可装备' : check.reason ?? '不可装备'}>
                        <button
                          type="button"
                          className="ink-btn"
                          disabled={!check.ok}
                          style={!check.ok ? { borderColor: '#b64a3f', color: '#8f3229' } : undefined}
                          onClick={() => {
                            equipTreasure(discipleId, editingSlot, treasureId);
                            setEditingSlot(null);
                          }}
                        >
                          {TREASURES[treasureId]?.name ?? treasureId}
                        </button>
                      </Tooltip>
                    );
                  })}
                  {candidates.length === 0 && <span className="ink-muted">宝库中暂无可装备法宝</span>}
                </div>
              </div>
            )}

            <div className="ink-divider" />
            <div className="ink-section-title">技能配置（6 选 4）</div>
            <div className="ink-muted" style={{ marginBottom: 6 }}>
              出战 {disciple.equippedSkillIds.length} / 4 · 点击已学技能切换
            </div>
            <div className="ink-skill-row">
              {[0, 1, 2, 3].map((index) => {
                const skillId = disciple.equippedSkillIds[index];
                if (!skillId) return <span key={index} className="ink-slot empty">空</span>;
                const skill = SKILLS[skillId];
                const effective = getSkillAtLevel(skill, disciple.skillLevels[skillId] ?? 1);
                return (
                  <button key={skillId} type="button" className="ink-skill-btn" disabled={locked} onClick={() => toggleSkill(skillId)}>
                    <span>{skill.name}</span>
                    <span className="ink-skill-meta">
                      AP {effective.ap} · CD {effective.cd} · Lv.{disciple.skillLevels[skillId] ?? 1}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="ink-row wrap" style={{ gap: 6, marginTop: 8 }}>
              {disciple.learnedSkillIds
                .filter((id) => !disciple.equippedSkillIds.includes(id))
                .map((skillId) => {
                  const skill = SKILLS[skillId];
                  return (
                    <button
                      key={skillId}
                      type="button"
                      className="ink-btn"
                      disabled={locked || disciple.equippedSkillIds.length >= 4}
                      onClick={() => toggleSkill(skillId)}
                    >
                      {skill?.name ?? skillId}
                    </button>
                  );
                })}
              {disciple.learnedSkillIds.length === disciple.equippedSkillIds.length && (
                <span className="ink-muted">已学技能已全部出战</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
