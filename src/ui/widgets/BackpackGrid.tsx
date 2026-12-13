import type { BackpackSlot } from '../../core/types/common.types';
import { ITEMS } from '../../data/tables/items.table';
import { TREASURES } from '../../data/tables/treasures.table';
import { RELIC_VALUES } from '../../core/constants/economy.constants';
import { Tooltip } from '../primitives/Tooltip';

export interface BackpackGridProps {
  slots: BackpackSlot[];
  maxSlots?: number;
  columns?: number;
  onUsePotion?: (itemId: string) => void;
  onDiscard?: (slotIndex: number) => void;
  potionCooldowns?: Record<string, number>;
  interactive?: boolean;
}

function slotLabel(slot: BackpackSlot): { name: string; hint: string } {
  const item = ITEMS[slot.itemId];
  if (item) {
    const hint = item.kind === 'food'
      ? '干粮：每 4 节点消耗，未用完返程按 40% 回收'
      : item.kind === 'ward_orb'
        ? '破障珠：迷障 -25'
        : '丹药：战斗中点击服用，各自独立 1 CD';
    return { name: item.name, hint };
  }
  const treasure = TREASURES[slot.itemId];
  if (treasure) return { name: treasure.name, hint: '法宝：返程后可装备' };
  return { name: slot.itemId, hint: `宝物估值 ${RELIC_VALUES[slot.itemId] ?? 0} 灵石` };
}

/** 12 格行囊：战斗中丹药高亮可点，其余灰显只读 */
export function BackpackGrid({
  slots,
  maxSlots = 12,
  columns = 6,
  onUsePotion,
  onDiscard,
  potionCooldowns,
  interactive,
}: BackpackGridProps): JSX.Element {
  const cells = Array.from({ length: maxSlots }, (_, index) => slots[index] ?? null);
  return (
    <div className="ink-grid-12" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
      {cells.map((slot, index) => {
        if (!slot) {
          return (
            <span key={`empty-${index}`} className="ink-slot empty">
              空
            </span>
          );
        }
        const { name, hint } = slotLabel(slot);
        const item = ITEMS[slot.itemId];
        const isPotion = slot.kind === 'potion' && Boolean(onUsePotion);
        const cooldown = potionCooldowns?.[slot.itemId] ?? 0;
        const disabled = isPotion && cooldown > 0;
        const canUse = isPotion && !disabled;
        const canDiscard = Boolean(onDiscard);
        const clickable = canUse || canDiscard;
        const className = `ink-slot${isPotion ? ' actionable' : ' readonly'}${disabled ? ' disabled' : ''}`;
        const body = (
          <>
            <span className="slot-name">{name}</span>
            <span className="slot-qty">×{slot.quantity}</span>
            {isPotion && cooldown > 0 && <span className="slot-name">CD {cooldown}</span>}
          </>
        );
        return (
          <Tooltip
            key={`${slot.itemId}-${index}`}
            title={name}
            content={`${hint}${item ? `；单价 ${item.price} 灵石` : ''}${interactive && onDiscard ? '；点击丢弃' : ''}`}
            placement="top"
          >
            <button
              type="button"
              className={className}
              disabled={!clickable}
              onClick={() => {
                if (canUse && onUsePotion) onUsePotion(slot.itemId);
                else if (canDiscard && onDiscard) onDiscard(index);
              }}
              style={{ height: 52, cursor: clickable ? 'pointer' : 'default' }}
            >
              {body}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
