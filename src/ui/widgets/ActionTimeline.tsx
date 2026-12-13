import type { CombatUnit } from '../../core/types/common.types';

export interface ActionTimelineProps {
  units: CombatUnit[];
  turnOrder: string[];
  activeUnitId: string | null;
  nameOf: (unitId: string) => string;
}

/** 速度行动轴：当前行动者以朱砂下划线标记 */
export function ActionTimeline({ units, turnOrder, activeUnitId, nameOf }: ActionTimelineProps): JSX.Element {
  const byId = new Map(units.map((unit) => [unit.unitId, unit]));
  return (
    <div className="ink-row" style={{ gap: 4, flexWrap: 'wrap' }}>
      {turnOrder.map((unitId) => {
        const unit = byId.get(unitId);
        if (!unit) return null;
        const active = unitId === activeUnitId;
        return (
          <span
            key={unitId}
            className={`ink-badge${active ? ' danger' : ''}`}
            style={{
              opacity: unit.hp > 0 || unit.isAtDeathsDoor ? 1 : 0.4,
              borderBottom: active ? '2px solid #9e3b32' : undefined,
            }}
            title={`${nameOf(unitId)} · ${unit.faction === 'player' ? '我方' : '敌方'}`}
          >
            {nameOf(unitId)}
          </span>
        );
      })}
    </div>
  );
}
