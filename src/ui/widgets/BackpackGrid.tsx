import type { CSSProperties } from 'react';
import type { BackpackSlot } from '../../core/types/common.types';
import { ITEMS } from '../../data/tables/items.table';
import { TREASURES } from '../../data/tables/treasures.table';
import { describeTreasure } from '../../data/treasurePresenter';
import { FOOD_CHECK_INTERVAL, RELIC_VALUES } from '../../core/constants/economy.constants';
import { POTION_AP_COST } from '../../core/constants/combat.constants';
import { getItemAssetKey, getTreasureAssetKey } from '../../data/manifests/assetRegistry';
import { InkAssetImage } from '../primitives/InkAssetImage';
import { Tooltip } from '../primitives/Tooltip';

export interface BackpackGridProps {
  slots: BackpackSlot[];
  maxSlots?: number;
  columns?: number;
  onUsePotion?: (itemId: string) => void;
  onDiscard?: (slotIndex: number) => void;
  potionCooldowns?: Record<string, number>;
  interactive?: boolean;
  activeAp?: number;
  /** 战斗中快捷使用破障珠（不受灵气/调息限制） */
  onUseWardOrb?: () => void;
  /** 当前迷障：用于破障珠悬停提示（迷障已清朗时给出清晰说明） */
  miasma?: number;
  /** 悬停末尾操作提示，默认「点击丢弃」；战前商店传入「点击退回」 */
  discardHint?: string;
}

function slotTooltipMeta(
  slot: BackpackSlot,
  activeAp?: number,
  wardOrbUsable = false,
  miasma?: number,
): { name: string; content: string } {
  const item = ITEMS[slot.itemId];
  if (item) {
    if (slot.kind === 'ward_orb' && wardOrbUsable) {
      const cleared = miasma !== undefined && miasma <= 0;
      return {
        name: item.name,
        content: cleared
          ? '破障珠：当前迷障已清朗，无需使用'
          : '破障珠：点击立即降低迷障 25 点（不消耗灵气）',
      };
    }
    if (item.kind === 'relic' || slot.kind === 'relic') {
      const value = RELIC_VALUES[slot.itemId] ?? item.refundValue ?? 0;
      return { name: item.name, content: `宝物：返程自动折算灵石，估值 ${value} 灵石` };
    }
    const insufficientAp = item.kind === 'potion' && activeAp !== undefined && activeAp < POTION_AP_COST;
    const hint = item.effectDetail
      ?? (item.kind === 'food'
        ? `干粮：每 ${FOOD_CHECK_INTERVAL} 节点消耗，未用完返程按 40% 回收`
        : item.kind === 'ward_orb'
          ? '破障珠：使用可降低迷障 25 点'
          : '丹药：战斗中点击服用，消耗 1 灵气，各自独立 1 调息');
    return {
      name: item.name,
      content: `${hint}；单价 ${item.price} 灵石${insufficientAp ? '；当前灵气不足' : ''}`,
    };
  }
  const treasure = TREASURES[slot.itemId];
  if (treasure) {
    const pres = describeTreasure(treasure);
    return {
      name: `${pres.title} · ${pres.tierLabel}`,
      content: `${pres.summary}（法宝：返程后可于弟子面板装备）`,
    };
  }
  return { name: slot.itemId, content: `宝物估值 ${RELIC_VALUES[slot.itemId] ?? 0} 灵石` };
}

/** 12 格紧贴放大行囊：框体刚好包裹放大后的物品图标，细节与功能于悬停展示 */
export function BackpackGrid({
  slots,
  maxSlots = 12,
  columns = 6,
  onUsePotion,
  onDiscard,
  potionCooldowns,
  interactive,
  activeAp,
  onUseWardOrb,
  miasma,
  discardHint = '点击丢弃',
}: BackpackGridProps): JSX.Element {
  const cells = Array.from({ length: maxSlots }, (_, index) => slots[index] ?? null);
  const gridStyle = { '--bag-cols': columns } as CSSProperties;

  return (
    <div className="ink-grid-12" style={gridStyle}>
      {cells.map((slot, index) => {
        if (!slot) {
          return (
            <span key={`empty-${index}`} className="ink-slot ink-bag-slot empty" aria-label={`空行囊槽 ${index + 1}`} />
          );
        }
        // 破障珠仅受是否可交互约束，绝不受当前灵气（activeAp/lowAp）影响
        const isWardOrb = slot.kind === 'ward_orb' && Boolean(onUseWardOrb);
        const isWardOrbUsable = isWardOrb && Boolean(interactive);
        const { name, content } = slotTooltipMeta(slot, activeAp, isWardOrbUsable, miasma);
        const treasure = TREASURES[slot.itemId];
        const tierClass = treasure ? ` tier-${treasure.tier}` : '';
        const isPotion = slot.kind === 'potion' && Boolean(onUsePotion);
        const cooldown = potionCooldowns?.[slot.itemId] ?? 0;
        const lowAp = activeAp !== undefined && activeAp < POTION_AP_COST;
        const disabled = isWardOrb ? !interactive : isPotion && (cooldown > 0 || !interactive || lowAp);
        const canUse = isPotion && !disabled;
        const canDiscard = Boolean(onDiscard);
        const clickable = canUse || canDiscard || isWardOrbUsable;
        const className = `ink-slot ink-bag-slot${tierClass}${isPotion || isWardOrb ? ' actionable' : canDiscard ? ' actionable' : ' readonly'}${disabled ? ' disabled' : ''} kind-${slot.kind}`;
        const iconKey = getItemAssetKey(slot.itemId) ?? getTreasureAssetKey(slot.itemId);
        const tooltipBody = `${content}${interactive && onDiscard && !isWardOrbUsable && !isPotion ? `；${discardHint}` : ''}`;

        return (
          <Tooltip
            key={`${slot.itemId}-${index}`}
            title={name}
            content={tooltipBody}
            placement="top"
          >
            <button
              type="button"
              className={className}
              disabled={!clickable || disabled}
              aria-label={`${name} ×${slot.quantity}`}
              onClick={() => {
                if (isWardOrbUsable && onUseWardOrb) onUseWardOrb();
                else if (canUse && onUsePotion) onUsePotion(slot.itemId);
                else if (canDiscard && onDiscard) onDiscard(index);
              }}
            >
              <div className="slot-art-wrap">
                {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="slot-icon" />}
                {treasure?.tier === 'di' && <span className="vault-tier-crest is-t3" aria-hidden="true">◆</span>}
                {treasure?.tier === 'tian' && <span className="vault-tier-crest is-t4" aria-hidden="true">✦</span>}
                <span className="slot-qty">×{slot.quantity}</span>
                {isPotion && cooldown > 0 && <span className="bag-slot-cd-veil">{cooldown}</span>}
              </div>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
