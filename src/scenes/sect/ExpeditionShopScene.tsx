import { useGameStore } from '../../store/useGameStore';
import { prepSupplyCost, previewBackpack, supplyShelf } from '../../store/selectors';
import { resolveMaxSlots } from '../../modules/items/BackpackManager';
import type { ExpeditionTier } from '../../core/types/common.types';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { InkCanvasLayer } from '../../vfx/InkCanvasLayer';
import { BackpackGrid } from '../../ui/widgets/BackpackGrid';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { getItemAssetKey } from '../../data/manifests/assetRegistry';
import { ITEMS } from '../../data/tables/items.table';
import { isTutorialPreUnlock } from '../../modules/tutorial/TutorialSystem';

const TIER_BADGES: Record<ExpeditionTier, string> = {
  outer: '外围 · 20 节点',
  deep: '深处 · 20 节点',
  abyss: '渊隙 · 20 节点',
  ancient: '古域 · 20 节点',
};

const CARRY_ADVICE: Record<ExpeditionTier, string> = {
  outer: '干粮 8 份 · 破障珠 3 颗',
  deep: '干粮 12 份 · 破障珠 5–6 颗',
  abyss: '干粮 16 份 · 破障珠 6–9 颗',
  ancient: '干粮 16 份 · 破障珠 6–9 颗',
};

/** 各档位携带建议基线（一键补齐的目标量） */
const RECOMMENDED_SUPPLY_BASELINE: Record<ExpeditionTier, { food: number; ward_orb: number }> = {
  outer: { food: 8, ward_orb: 3 },
  deep: { food: 12, ward_orb: 5 },
  abyss: { food: 16, ward_orb: 6 },
  ancient: { food: 16, ward_orb: 6 },
};

const SUPPLY_FILL_ORDER: readonly ('food' | 'ward_orb')[] = ['food', 'ward_orb'];

function occupiedSlots(supplies: Record<string, number>): number {
  let slots = 0;
  for (const [itemId, quantity] of Object.entries(supplies)) {
    if (quantity <= 0) continue;
    const stack = ITEMS[itemId]?.stackLimit ?? 1;
    slots += Math.ceil(quantity / stack);
  }
  return slots;
}

/**
 * 计算按档位建议补齐后的行囊清单：只向上补足、不削减已超额购买的物资；
 * 先补干粮再补破障珠，每补 1 份都校验剩余灵石与行囊格数上限。
 */
export function computeRecommendedSupplies(
  tier: ExpeditionTier,
  currentSupplies: Record<string, number>,
  spiritStones: number,
  maxSlots: number,
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [itemId, quantity] of Object.entries(currentSupplies)) {
    const safe = Math.max(0, Math.floor(quantity));
    if (safe > 0) next[itemId] = safe;
  }
  const baseline = RECOMMENDED_SUPPLY_BASELINE[tier];
  let budget = Math.max(0, spiritStones);
  let usedSlots = occupiedSlots(next);
  for (const itemId of SUPPLY_FILL_ORDER) {
    const target = baseline[itemId];
    const price = ITEMS[itemId].price;
    const stack = ITEMS[itemId].stackLimit;
    while ((next[itemId] ?? 0) < target) {
      const qty = next[itemId] ?? 0;
      const extraSlot = qty % stack === 0 ? 1 : 0;
      if (budget < price || usedSlots + extraSlot > maxSlots) break;
      budget -= price;
      usedSlots += extraSlot;
      next[itemId] = qty + 1;
    }
  }
  return next;
}

/** 战前准备商店（严格对齐 UI_VISUAL_SYSTEM v2.0）：宣纸留白长卷 + 宋明货架卡阵 + 紧贴放大行囊 */
export function ExpeditionShopScene(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const prep = useGameStore((state) => state.prep);
  const shelf = useGameStore(supplyShelf);
  const totalCost = useGameStore(prepSupplyCost);
  const preview = useGameStore(previewBackpack);
  const setSupplyQty = useGameStore((state) => state.setSupplyQty);
  const launchExpedition = useGameStore((state) => state.launchExpedition);
  const setScene = useGameStore((state) => state.setScene);

  if (!save) {
    return (
      <div className="wxmj-scene wxmj-scene-empty">
        <VermilionSealButton onClick={() => setScene(SCENE_IDS.title)}>返回主菜单</VermilionSealButton>
      </div>
    );
  }

  const remaining = save.spiritStones - totalCost;
  const maxSlots = resolveMaxSlots(
    save.activeExpedition
      ? save.activeExpedition.partyOrder.map((id) => save.disciples[id]?.treasureIds ?? [])
      : Object.values(save.disciples).filter((member) => member.status !== 'dead').slice(0, 4).map((member) => member.treasureIds),
  );
  const full = preview.length >= maxSlots;
  const tutorialRun = isTutorialPreUnlock(save);

  const fillRecommendedSupplies = (): void => {
    const nextSupplies = computeRecommendedSupplies(prep.tier, prep.supplies, remaining, maxSlots);
    for (const [itemId, quantity] of Object.entries(nextSupplies)) {
      if ((prep.supplies[itemId] ?? 0) !== quantity) setSupplyQty(itemId, quantity);
    }
  };

  return (
    <div className="wxmj-scene">
      <div className="wxmj-scene-bg is-art-soft">
        <InkAssetImage assetKey="scene.expedition_shop" fit="cover" transparent hideLabel />
      </div>
      <InkCanvasLayer opacity={0.24} />
      <div className="wxmj-scene-body is-full-viewport">
        <div className="ink-topbar">
          <VermilionSealButton ghost onClick={() => setScene(SCENE_IDS.expeditionPrep)}>
            返回整备
          </VermilionSealButton>
          <span className="ink-topbar-title">战前补给</span>
          <span className="ink-badge">{tutorialRun ? '序章 · 问心试炼（4 节点）' : TIER_BADGES[prep.tier]}</span>
          <span className="ink-topbar-spacer" />
          <span className="ink-stat">
            <InkAssetImage assetKey="icon.item.spirit_stone" fit="contain" transparent hideLabel size="sm" className="stone-icon-sm" />
            <span>宗门灵石</span>
            <strong>{remaining.toLocaleString()}</strong>
            {totalCost > 0 && <span className="shop-cost-delta">（-{totalCost.toLocaleString()}）</span>}
          </span>
        </div>

        <div className="shop-stage">
          <section className="ink-panel shop-shelf-panel" aria-label="补给货架">
            <header className="ink-panel-head">
              <span>补给货架</span>
            </header>
            <div className="ink-panel-body shop-shelf-body">
              <div className="shop-shelf-grid">
                {shelf.map((item) => {
                  const iconKey = getItemAssetKey(item.itemId);
                  const hasPartialStack = preview.some((slot) => slot.itemId === item.itemId && slot.quantity < item.stack);
                  const canBuy = remaining >= item.price && (!full || hasPartialStack);
                  const itemDef = ITEMS[item.itemId];
                  const detailTip = `${itemDef?.effectDetail ?? '秘境实用物资'}；每格堆叠上限 ${item.stack} 份，单价 ${item.price} 灵石`;

                  return (
                    <div key={item.itemId} className={`shop-item-card${!canBuy ? ' is-unaffordable' : ''}${item.quantity > 0 ? ' has-qty' : ''}`}>
                      <Tooltip title={item.name} content={detailTip} placement="top">
                        <button
                          type="button"
                          className="shop-item-buy-area"
                          disabled={!canBuy}
                          onClick={() => setSupplyQty(item.itemId, item.quantity + 1)}
                        >
                          <div className="shop-item-art">
                            {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="shop-item-img" />}
                            {item.quantity > 0 && <span className="shop-item-qty">×{item.quantity}</span>}
                          </div>
                          <div className="shop-item-info">
                            <span className="shop-item-name">{item.name}</span>
                            {itemDef?.effectBrief && (
                              <span className="shop-item-brief">{itemDef.effectBrief}</span>
                            )}
                          </div>
                          <div className="shop-item-price-tag">
                            <span className="shop-price-num">{item.price}</span>
                            <span className="shop-price-unit">灵石</span>
                          </div>
                        </button>
                      </Tooltip>
                      {item.quantity > 0 && (
                        <button
                          type="button"
                          className="shop-item-minus"
                          aria-label={`减少 1 份${item.name}`}
                          onClick={() => setSupplyQty(item.itemId, Math.max(0, item.quantity - 1))}
                        >
                          −
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <aside className="ink-panel ink-bag-panel shop-pack-panel" aria-label="出征行囊">
            <header className="ink-panel-head">
              <span>出征行囊（{preview.length}/{maxSlots}）</span>
            </header>
            <div className="ink-panel-body ink-bag-panel-body shop-pack-body">
              <BackpackGrid
                slots={preview}
                maxSlots={maxSlots}
                interactive
                discardHint="点击退回"
                onDiscard={(slotIndex) => {
                  const slot = preview[slotIndex];
                  if (!slot) return;
                  const cur = shelf.find((entry) => entry.itemId === slot.itemId)?.quantity ?? 0;
                  setSupplyQty(slot.itemId, Math.max(0, cur - 1));
                }}
              />
              <div className="shop-advice-bar">
                <span className="shop-advice-label">携带建议</span>
                <span className="shop-advice-text">{CARRY_ADVICE[prep.tier]}</span>
                <button type="button" className="shop-advice-btn" onClick={fillRecommendedSupplies}>
                  按建议补齐
                </button>
              </div>
              <div className="shop-pack-footer">
                <span className="shop-total-spend">
                  本次消耗 <strong>{totalCost.toLocaleString()}</strong> 灵石
                </span>
                <VermilionSealButton disabled={remaining < 0} onClick={() => launchExpedition()}>
                  秘境出征
                </VermilionSealButton>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
