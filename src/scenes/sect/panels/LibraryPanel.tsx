import { useState } from 'react';
import { useGameStore } from '../../../store/useGameStore';
import { selectRoster } from '../../../store/selectors';
import { BUILDINGS, SKILL_LEARN_COST, SKILL_UPGRADE_COSTS } from '../../../data/tables/buildings.table';
import { SKILL_LIST, SKILLS, getSkillAtLevel } from '../../../data/tables/skills.table';
import { SKILL_MAX_LEVEL } from '../../../core/constants/combat.constants';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

function effectSummary(skillId: string, level: number): string {
  const skill = SKILLS[skillId];
  const effective = getSkillAtLevel(skill, level);
  const parts = [`倍率 ×${effective.power.toFixed(2)}`];
  if (skill.controlChance) parts.push(`控制 ${Math.round(effective.controlChance * 100)}%`);
  parts.push(`AP ${effective.ap} · CD ${effective.cd}`);
  if (skill.healRatio) parts.push(`治疗 ${Math.round(skill.healRatio * 100)}%`);
  if (skill.shieldRatio) parts.push(`护盾 ${Math.round(skill.shieldRatio * 100)}%`);
  return parts.join(' · ');
}

/** 藏经阁：学习本系技能或升级已学技能，逐级对比完整效果变化（不写死 AP/CD 不变） */
export function LibraryPanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const learnSkill = useGameStore((state) => state.learnSkill);
  const upgradeSkill = useGameStore((state) => state.upgradeSkill);
  const upgradeBuilding = useGameStore((state) => state.upgradeBuilding);
  const [selectedId, setSelectedId] = useState<string | null>(roster[0]?.id ?? null);

  if (!save) return <div className="ink-muted">无存档</div>;
  const disciple = selectedId ? save.disciples[selectedId] : undefined;
  const level = save.buildings.library;
  const discount = BUILDINGS.library.discountByLevel[level - 1];
  const learnCost = Math.round(SKILL_LEARN_COST * (1 - discount * 0.5));
  const upgradeCost = level >= 5 ? null : Math.round(BUILDINGS.library.upgradeCosts[level - 1] * (1 - BUILDINGS.library.discountByLevel[level - 1]));

  return (
    <div className="ink-col">
      <div className="ink-row" style={{ justifyContent: 'space-between' }}>
        <span className="ink-muted">学习 {learnCost} 灵石 · 升级 {SKILL_UPGRADE_COSTS.join(' / ')} · 减免 {Math.round(discount * 100)}%</span>
        <VermilionSealButton ghost disabled={upgradeCost === null || save.spiritStones < upgradeCost} onClick={() => upgradeBuilding('library')}>
          {upgradeCost === null ? '藏经阁已满级' : `扩建藏经阁 · ${upgradeCost} 灵石`}
        </VermilionSealButton>
      </div>

      <div className="ink-row wrap" style={{ gap: 8 }}>
        {roster.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            className={`ink-btn${selectedId === candidate.id ? ' active' : ''}`}
            onClick={() => setSelectedId(candidate.id)}
          >
            {candidate.name} · {candidate.learnedSkillIds.length}/6
          </button>
        ))}
      </div>

      <div className="ink-divider" />
      {!disciple && <div className="ink-muted">请选择弟子</div>}
      {disciple && (
        <div className="ink-col">
          <div className="ink-section-title">已学技能（可升至 Lv.{SKILL_MAX_LEVEL}）</div>
          <div className="ink-row wrap" style={{ gap: 10 }}>
            {disciple.learnedSkillIds.map((skillId) => {
              const currentLevel = disciple.skillLevels[skillId] ?? 1;
              const nextLevel = Math.min(SKILL_MAX_LEVEL, currentLevel + 1);
              const cost = SKILL_UPGRADE_COSTS[Math.min(currentLevel - 1, SKILL_UPGRADE_COSTS.length - 1)];
              const finalCost = Math.round(cost * (1 - discount));
              return (
                <div key={skillId} className="ink-col tight" style={{ width: 260, padding: 8, border: '1px solid #c9c2b4', borderRadius: 3 }}>
                  <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                    <span className="ink-strong">{SKILLS[skillId].name}</span>
                    <span className="ink-badge">Lv.{currentLevel}</span>
                  </div>
                  <div className="ink-small">当前：{effectSummary(skillId, currentLevel)}</div>
                  {currentLevel < SKILL_MAX_LEVEL ? (
                    <>
                      <div className="ink-small" style={{ color: '#8f3229' }}>升级后：{effectSummary(skillId, nextLevel)}</div>
                      <button
                        type="button"
                        className="ink-btn"
                        disabled={save.spiritStones < finalCost || disciple.status !== 'idle'}
                        onClick={() => upgradeSkill(disciple.id, skillId)}
                      >
                        升级 · {finalCost} 灵石
                      </button>
                    </>
                  ) : (
                    <div className="ink-small" style={{ color: '#8a8478' }}>已达最高等级</div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="ink-divider" />
          <div className="ink-section-title">未学本系技能</div>
          <div className="ink-row wrap" style={{ gap: 8 }}>
            {SKILL_LIST.filter((skill) => skill.element === disciple.element && !disciple.learnedSkillIds.includes(skill.id)).map((skill) => (
              <button
                key={skill.id}
                type="button"
                className="ink-btn"
                disabled={disciple.learnedSkillIds.length >= 6 || save.spiritStones < learnCost || disciple.status !== 'idle'}
                onClick={() => learnSkill(disciple.id, skill.id)}
              >
                {skill.name} · {effectSummary(skill.id, 1)}
              </button>
            ))}
            {SKILL_LIST.filter((skill) => skill.element === disciple.element && !disciple.learnedSkillIds.includes(skill.id)).length === 0 && (
              <span className="ink-muted">本系技能已全部掌握</span>
            )}
          </div>
          <div className="ink-muted">升级同时可能优化 AP 消耗或 CD（如太白诛仙剑 Lv.5 额外 CD -1），请对照“升级后”一行确认。</div>
        </div>
      )}
    </div>
  );
}
