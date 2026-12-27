import type { AssetKey } from '../../core/types/asset.types';
import type { CombatUnit } from '../../core/types/common.types';
import { resolveAsset } from '../../data/manifests/assetRegistry';

export interface ActionTimelineProps {
  units: CombatUnit[];
  turnOrder: string[];
  activeUnitId: string | null;
  nameOf: (unitId: string) => string;
  positionBadge?: boolean;
  avatarOf?: (unitId: string) => AssetKey | null;
}

/** 速度行动轴：区分敌我阵营、本大回合已动/待动，当前行动者以朱砂落印标记 */
export function ActionTimeline({ units, turnOrder, activeUnitId, nameOf, positionBadge, avatarOf }: ActionTimelineProps): JSX.Element {
  const byId = new Map(units.map((unit) => [unit.unitId, unit]));
  const activeIndex = activeUnitId ? turnOrder.indexOf(activeUnitId) : -1;
  return (
    <div className="ink-timeline-track">
      {turnOrder.map((unitId, idx) => {
        const unit = byId.get(unitId);
        if (!unit) return null;
        const active = unitId === activeUnitId;
        const dead = unit.hp <= 0 && !unit.isAtDeathsDoor;
        const acted = !dead && !active && activeIndex >= 0 && idx < activeIndex;
        const isEnemy = unit.faction === 'enemy';
        const avatarKey = avatarOf?.(unitId);
        const avatarSrc = avatarKey ? resolveAsset(avatarKey).src : null;
        return (
          <span
            key={unitId}
            className={`ink-timeline-chip${isEnemy ? ' is-enemy' : ' is-player'}${active ? ' is-active' : ''}${acted ? ' is-acted' : ''}${dead ? ' is-dead' : ''}`}
            title={`${nameOf(unitId)} · ${isEnemy ? '敌方' : '我方'}${acted ? '（本回合已行动）' : ''}`}
          >
            {active && <span className="ink-timeline-dot" aria-hidden="true" />}
            {avatarSrc && <img className="ink-timeline-avatar" src={avatarSrc} alt="" draggable={false} />}
            <span>{positionBadge ? `[${unit.position}] ${nameOf(unitId)}` : nameOf(unitId)}</span>
          </span>
        );
      })}
    </div>
  );
}
