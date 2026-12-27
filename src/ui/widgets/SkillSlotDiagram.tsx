import type { PositionSlot } from '../../core/types/common.types';
import type { SkillDef } from '../../data/tables/skills.table';
import { formatSkillPositions } from '../../data/skillPresenter';

const ALLY_DISPLAY_ORDER: readonly PositionSlot[] = [4, 3, 2, 1];
const ENEMY_DISPLAY_ORDER: readonly PositionSlot[] = [1, 2, 3, 4];

export interface SkillSlotDiagramProps {
  skill: SkillDef;
  currentPosition?: PositionSlot;
  showText?: boolean;
  compact?: boolean;
  showSideLabels?: boolean;
}

/** 可视化站位图示：左4点为我方施法位（4-3-2-1），右为目标位（敌方1-2-3-4或我方/全体/自身） */
export function SkillSlotDiagram({
  skill,
  currentPosition,
  showText = false,
  compact = false,
  showSideLabels = false,
}: SkillSlotDiagramProps): JSX.Element {
  const slotMismatch = currentPosition !== undefined && !skill.castSlots.includes(currentPosition);

  if (showSideLabels) {
    const castDots = ALLY_DISPLAY_ORDER.map((slot) => {
      const active = skill.castSlots.includes(slot);
      const isCurrent = currentPosition === slot;
      return (
        <span
          key={slot}
          className={`ink-slot-dot${active ? ' is-cast' : ''}${isCurrent ? ' is-current' : ''}`}
          title={`我方 ${slot} 号位${active ? '可施放' : '不可施放'}`}
        />
      );
    });

    const isAllySide = skill.targetKind === 'ally' || skill.targetKind === 'all_allies';
    const isAoe = skill.targetKind === 'all_allies' || skill.targetKind === 'all_enemies' || skill.targetKind === 'enemies_in_slots';
    const isEnemySide = skill.targetKind === 'enemy' || skill.targetKind === 'all_enemies' || skill.targetKind === 'enemies_in_slots';

    return (
      <span className={`ink-slot-diagram has-side-labels${compact ? ' is-compact' : ''}${slotMismatch ? ' is-mismatch' : ''}`}>
        <span className="ink-slot-side is-cast-side">
          <span className="ink-slot-side-label">施</span>
          <span className="ink-slot-dots" aria-label={`施法位 ${skill.castSlots.join('/')}`}>
            {castDots}
          </span>
        </span>

        <span className="ink-slot-arrow" aria-hidden="true">→</span>

        {skill.targetKind === 'self' ? (
          <span className="ink-slot-tag is-ally">自身</span>
        ) : isAllySide ? (
          <span className="ink-slot-side is-target-side">
            <span className="ink-slot-side-label">友</span>
            <span
              className={`ink-slot-dots${isAoe ? ' is-aoe' : ''}`}
              aria-label={`友方目标 ${skill.targetKind === 'all_allies' ? ALLY_DISPLAY_ORDER.join('/') : skill.targetSlots.join('/')}`}
            >
              {ALLY_DISPLAY_ORDER.map((slot) => {
                const active = skill.targetKind === 'all_allies' || skill.targetSlots.includes(slot);
                return (
                  <span
                    key={slot}
                    className={`ink-slot-dot${active ? ' is-target-ally' : ''}`}
                    title={`友方 ${slot} 号位${active ? '（可命中）' : ''}`}
                  />
                );
              })}
            </span>
          </span>
        ) : isEnemySide ? (
          <span className="ink-slot-side is-target-side">
            <span className="ink-slot-side-label">敌</span>
            <span
              className={`ink-slot-dots${isAoe ? ' is-aoe' : ''}`}
              aria-label={`敌方目标 ${skill.targetKind === 'all_enemies' ? ENEMY_DISPLAY_ORDER.join('/') : skill.targetSlots.join('/')}`}
            >
              {ENEMY_DISPLAY_ORDER.map((slot) => {
                const active = skill.targetKind === 'all_enemies' || skill.targetSlots.includes(slot);
                return (
                  <span
                    key={slot}
                    className={`ink-slot-dot${active ? ' is-target-enemy' : ''}`}
                    title={`敌方 ${slot} 号位${active ? '（可命中）' : ''}`}
                  />
                );
              })}
            </span>
          </span>
        ) : null}

        {showText && <span className="ink-slot-diagram-text">{formatSkillPositions(skill)}</span>}
      </span>
    );
  }

  return (
    <span className={`ink-slot-diagram${compact ? ' is-compact' : ''}${slotMismatch ? ' is-mismatch' : ''}`}>
      <span className="ink-slot-dots" aria-label={`施法位 ${skill.castSlots.join('/')}`}>
        {ALLY_DISPLAY_ORDER.map((slot) => {
          const active = skill.castSlots.includes(slot);
          const isCurrent = currentPosition === slot;
          return (
            <span
              key={slot}
              className={`ink-slot-dot${active ? ' is-cast' : ''}${isCurrent ? ' is-current' : ''}`}
              title={`我方 ${slot} 号位${active ? '可施放' : '不可施放'}`}
            />
          );
        })}
      </span>

      <span className="ink-slot-arrow" aria-hidden="true">→</span>

      {skill.targetKind === 'self' ? (
        <span className="ink-slot-tag is-ally">自身</span>
      ) : skill.targetKind === 'all_allies' ? (
        <span className="ink-slot-group">
          <span className="ink-slot-dots is-aoe">
            {ALLY_DISPLAY_ORDER.map((slot) => (
              <span key={slot} className="ink-slot-dot is-target-ally" />
            ))}
          </span>
          {!compact && <span className="ink-slot-tag is-ally">全友</span>}
        </span>
      ) : skill.targetKind === 'all_enemies' ? (
        <span className="ink-slot-group">
          <span className="ink-slot-dots is-aoe">
            {ENEMY_DISPLAY_ORDER.map((slot) => (
              <span key={slot} className="ink-slot-dot is-target-enemy" />
            ))}
          </span>
          {!compact && <span className="ink-slot-tag is-enemy">全敌</span>}
        </span>
      ) : skill.targetKind === 'enemies_in_slots' ? (
        <span className="ink-slot-group">
          <span className="ink-slot-dots is-aoe" aria-label={`敌方群攻目标 ${skill.targetSlots.join('/')}`}>
            {ENEMY_DISPLAY_ORDER.map((slot) => (
              <span
                key={slot}
                className={`ink-slot-dot${skill.targetSlots.includes(slot) ? ' is-target-enemy' : ''}`}
                title={`敌方 ${slot} 号位${skill.targetSlots.includes(slot) ? '（群攻命中）' : ''}`}
              />
            ))}
          </span>
          {!compact && <span className="ink-slot-tag is-enemy">群攻</span>}
        </span>
      ) : skill.targetKind === 'ally' ? (
        <span className="ink-slot-dots" aria-label={`友方目标 ${skill.targetSlots.join('/')}`}>
          {ALLY_DISPLAY_ORDER.map((slot) => (
            <span
              key={slot}
              className={`ink-slot-dot${skill.targetSlots.includes(slot) ? ' is-target-ally' : ''}`}
              title={`友方 ${slot} 号位`}
            />
          ))}
        </span>
      ) : (
        <span className="ink-slot-dots" aria-label={`敌方目标 ${skill.targetSlots.join('/')}`}>
          {ENEMY_DISPLAY_ORDER.map((slot) => (
            <span
              key={slot}
              className={`ink-slot-dot${skill.targetSlots.includes(slot) ? ' is-target-enemy' : ''}`}
              title={`敌方 ${slot} 号位`}
            />
          ))}
        </span>
      )}

      {showText && <span className="ink-slot-diagram-text">{formatSkillPositions(skill)}</span>}
    </span>
  );
}
