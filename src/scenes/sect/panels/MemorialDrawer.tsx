import { useState } from 'react';
import type { LegacyWillBonus, MemorialRecord } from '../../../core/types/common.types';
import { ELEMENT_LABELS } from '../../../core/constants/taxonomy.constants';
import { SKILLS } from '../../../data/tables/skills.table';
import { getObsession } from '../../../data/tables/obsessions.table';
import { getTreasure } from '../../../data/tables/treasures.table';
import { REALM_PERKS, formatRealmName } from '../../../modules/disciples/RealmSystem';
import {
  getActiveLegacyWill,
  getLegacyScrollInheritedLevel,
  getLegacyScrollLearnCost,
  getLegacyWillBonus,
} from '../../../modules/sect/MemorialService';
import { useGameStore } from '../../../store/useGameStore';

function formatWillBonus(bonus: LegacyWillBonus): string {
  const parts: string[] = [];
  if (bonus.atkPct) parts.push(`灵力 +${Math.round(bonus.atkPct * 100)}%`);
  if (bonus.critRate) parts.push(`暴击 +${bonus.critRate}%`);
  if (bonus.hpPct) parts.push(`生命 +${Math.round(bonus.hpPct * 100)}%`);
  if (bonus.healPct) parts.push(`治疗 +${Math.round(bonus.healPct * 100)}%`);
  if (bonus.speed) parts.push(`速度 +${bonus.speed}`);
  if (bonus.evasion) parts.push(`闪避 +${bonus.evasion}%`);
  if (bonus.skillDamagePct) parts.push(`技能伤害 +${Math.round(bonus.skillDamagePct * 100)}%`);
  if (bonus.hitRate) parts.push(`命中 +${bonus.hitRate}%`);
  if (bonus.resistPct) parts.push(`全抗 +${Math.round(bonus.resistPct * 100)}%`);
  if (bonus.deathDoorResist) parts.push(`濒死抗性 +${bonus.deathDoorResist}%`);
  return parts.join(' / ');
}

function MemorialCard({ record }: { record: MemorialRecord }): JSX.Element {
  const obsessionName = getObsession(record.obsessionId)?.name ?? record.obsessionId;
  const treasureNames = record.equippedTreasureIds.map((id) => getTreasure(id)?.name ?? id).join('、');
  const perkNames = record.realmPerksAtDeath
    .map((perkId) => REALM_PERKS[perkId as keyof typeof REALM_PERKS]?.name ?? perkId)
    .join('、');
  return (
    <div className="memorial-card" data-ui-id={`memorial.card-${record.id}`}>
      <div className="memorial-card-head">
        <strong>{record.name}</strong>
        <span className={`memorial-element el-${record.element}`}>{ELEMENT_LABELS[record.element]}</span>
        <span>{formatRealmName(record.levelAtDeath)}</span>
        <span className="ink-muted">历战 {record.expeditionsCompleted} 次</span>
      </div>
      <div className="memorial-card-line">
        {record.deathCause}
        {record.deathTurn > 0 ? ` · 第 ${record.deathTurn} 回合` : ''} · 执念「{obsessionName}」
      </div>
      {treasureNames && <div className="memorial-card-line ink-muted">生前法宝：{treasureNames}</div>}
      {perkNames && <div className="memorial-card-line ink-muted">破境命格：{perkNames}</div>}
      {record.highTierRewardSummary && (
        <div className="memorial-card-line memorial-reward">碑文：{record.highTierRewardSummary}</div>
      )}
    </div>
  );
}

/** 英灵碑宣纸侧抽屉：仅含「先贤录」与「宗门薪火」两分区 */
export function MemorialDrawer({ onClose }: { onClose: () => void }): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const equipLegacyWill = useGameStore((state) => state.equipLegacyWill);
  const claimLegacyScroll = useGameStore((state) => state.claimLegacyScroll);
  const claimHighTierRelic = useGameStore((state) => state.claimHighTierRelic);
  const claimHighTierHeir = useGameStore((state) => state.claimHighTierHeir);
  const [selectedSkillByMemorial, setSelectedSkillByMemorial] = useState<Record<string, string>>({});

  if (!save) return null;

  const memorials = save.memorials ?? [];
  const activeWill = getActiveLegacyWill(save);
  const scrollCost = getLegacyScrollLearnCost(save);
  const willRecords = memorials.filter((record) => Boolean(record.legacyWill));
  const scrollRecords = memorials.filter((record) => Boolean(record.legacyScroll));
  const highTierRecords = memorials.filter((record) => record.highTierEligible);

  return (
    <aside className="sect-memorial-overlay" data-ui-id="sect.memorial-drawer" aria-label="英灵碑">
      <div className="sect-memorial-panel">
        <header className="ink-modal-head">
          <span>英灵碑</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="memorial-drawer-body">
          <section className="memorial-section" data-ui-id="memorial.section-ancestors">
            <div className="memorial-section-title">先贤录</div>
            {memorials.length === 0 && <div className="ink-muted">宗门尚无先贤留名</div>}
            <div className="memorial-card-list">
              {memorials.map((record) => (
                <MemorialCard key={record.id} record={record} />
              ))}
            </div>
          </section>

          <section className="memorial-section" data-ui-id="memorial.section-legacy">
            <div className="memorial-section-title">宗门薪火</div>
            {memorials.length === 0 && <div className="ink-muted">待有先贤陨落，薪火方始相传</div>}

            <div className="memorial-subtitle">先贤遗志 · 全宗择一奉行</div>
            {activeWill ? (
              <div className="memorial-active-will">
                <span>
                  当前挂接：<strong>{activeWill.name}</strong>（{ELEMENT_LABELS[activeWill.element]} · {formatRealmName(activeWill.levelAtDeath)} ·{' '}
                  {formatWillBonus(getLegacyWillBonus(activeWill))}）
                </span>
                <button type="button" className="ink-btn" onClick={() => equipLegacyWill(null)}>
                  卸下
                </button>
              </div>
            ) : (
              <div className="ink-muted">尚未挂接遗志印记</div>
            )}
            {willRecords.length > 0 && (
              <div className="memorial-option-row">
                {willRecords.map((record) => {
                  const will = record.legacyWill!;
                  const isActive = activeWill?.id === will.id;
                  return (
                    <button
                      key={will.id}
                      type="button"
                      className={`ink-btn${isActive ? ' active' : ''}`}
                      disabled={isActive}
                      title={formatWillBonus(getLegacyWillBonus(will))}
                      onClick={() => equipLegacyWill(will.id)}
                    >
                      {will.name} · {formatRealmName(will.levelAtDeath)}
                      {isActive ? '（已挂接）' : ''}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="memorial-subtitle">传功玉简 · 五折 {scrollCost} 灵石</div>
            {scrollRecords.length === 0 && <div className="ink-muted">暂无传功玉简</div>}
            {scrollRecords.map((record) => {
              const scroll = record.legacyScroll!;
              if (scroll.claimed) {
                const claimedDisciple = scroll.claimedByDiscipleId ? save.disciples[scroll.claimedByDiscipleId] : undefined;
                const claimedSkill = scroll.claimedSkillId ? SKILLS[scroll.claimedSkillId] : undefined;
                return (
                  <div key={record.id} className="memorial-scroll-card is-claimed">
                    {record.name} 的传功玉简已由 {claimedDisciple?.name ?? '门人'} 承传
                    {claimedSkill ? `「${claimedSkill.name}」` : ''}
                  </div>
                );
              }
              const selectedSkillId =
                selectedSkillByMemorial[record.id] && scroll.skillIds.includes(selectedSkillByMemorial[record.id])
                  ? selectedSkillByMemorial[record.id]
                  : scroll.skillIds[0];
              const selectedSkill = SKILLS[selectedSkillId];
              const inheritLevel = getLegacyScrollInheritedLevel(scroll.skillLevels[selectedSkillId]);
              const candidates = Object.values(save.disciples).filter(
                (disciple) =>
                  disciple.status === 'idle' &&
                  disciple.element === record.element &&
                  !disciple.learnedSkillIds.includes(selectedSkillId) &&
                  disciple.learnedSkillIds.length < 6,
              );
              return (
                <div key={record.id} className="memorial-scroll-card">
                  <div className="memorial-card-line">
                    来自 {record.name}（{ELEMENT_LABELS[record.element]}）的传功玉简
                  </div>
                  <div className="memorial-option-row">
                    {scroll.skillIds.map((skillId) => {
                      const skill = SKILLS[skillId];
                      return (
                        <button
                          key={skillId}
                          type="button"
                          className={`ink-btn${skillId === selectedSkillId ? ' active' : ''}`}
                          onClick={() => setSelectedSkillByMemorial((prev) => ({ ...prev, [record.id]: skillId }))}
                        >
                          {skill?.name ?? skillId}
                        </button>
                      );
                    })}
                  </div>
                  <div className="memorial-hint">
                    受传后直承 {selectedSkill?.name ?? selectedSkillId} Lv.{inheritLevel}，耗 {scrollCost} 灵石
                  </div>
                  {candidates.length === 0 ? (
                    <div className="memorial-hint">宗内暂无可承此技的同脉待命弟子</div>
                  ) : (
                    <div className="memorial-option-row">
                      {candidates.map((disciple) => (
                        <button
                          key={disciple.id}
                          type="button"
                          className="ink-btn"
                          onClick={() => claimLegacyScroll(record.id, disciple.id, selectedSkillId)}
                        >
                          传功予 {disciple.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="memorial-subtitle">高阶传承 · 本命遗物 / 师徒薪火二选一</div>
            {highTierRecords.length === 0 && (
              <div className="ink-muted">
                {memorials.some((record) => record.levelAtDeath >= 5 && !record.highTierEligible)
                  ? '尚无本代历战金丹/元婴先贤可择高阶传承（三百年前古宗先贤唯留碑记）'
                  : '尚无金丹 / 元婴先贤可择高阶传承'}
              </div>
            )}
            {highTierRecords.map((record) => (
              <div key={record.id} className="memorial-high-card">
                <div className="memorial-card-line">
                  {record.name} · {formatRealmName(record.levelAtDeath)} · 历战 {record.expeditionsCompleted} 次
                </div>
                {record.highTierLegacyChoice ? (
                  <div className="memorial-reward">
                    已定{record.highTierLegacyChoice === 'relic' ? '本命遗物' : '师徒薪火'}（既定难改）
                    {record.highTierRewardSummary ? `：${record.highTierRewardSummary}` : ''}
                  </div>
                ) : (
                  <div className="memorial-high-options">
                    <div className="memorial-high-option">
                      <div className="memorial-option-title">本命遗物</div>
                      {record.equippedTreasureIds.length === 0 ? (
                        <div className="memorial-hint">先贤生前未佩戴法宝，无法铭刻本命遗物</div>
                      ) : (
                        <div className="memorial-option-row">
                          {record.equippedTreasureIds.map((treasureId) => (
                            <button
                              key={treasureId}
                              type="button"
                              className="ink-btn"
                              onClick={() => claimHighTierRelic(record.id, treasureId)}
                            >
                              铭刻 {getTreasure(treasureId)?.name ?? treasureId}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="memorial-high-option">
                      <div className="memorial-option-title">师徒薪火</div>
                      {(() => {
                        const heirs = Object.values(save.disciples).filter(
                          (disciple) => disciple.status === 'idle' && disciple.element === record.element,
                        );
                        if (heirs.length === 0) {
                          return <div className="memorial-hint">暂无可承衣钵的同五行空闲在世弟子</div>;
                        }
                        return (
                          <div className="memorial-option-row">
                            {heirs.map((disciple) => (
                              <button
                                key={disciple.id}
                                type="button"
                                className="ink-btn"
                                onClick={() => claimHighTierHeir(record.id, disciple.id)}
                              >
                                传薪予 {disciple.name}
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </section>
        </div>
      </div>
    </aside>
  );
}
