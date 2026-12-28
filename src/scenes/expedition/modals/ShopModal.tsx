import { useGameStore } from '../../../store/useGameStore';
import { TREASURE_LIST, TREASURE_SHOP_PRICES, type TreasureDef } from '../../../data/tables/treasures.table';
import { describeTreasure } from '../../../data/treasurePresenter';
import { TIER_LABELS } from '../../../core/constants/taxonomy.constants';
import { getTreasureAssetKey } from '../../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../../ui/primitives/InkAssetImage';
import { Tooltip } from '../../../ui/primitives/Tooltip';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';
import { TREASURE_TIER_WEIGHTS_BY_EXPEDITION } from '../../../modules/items/LootGenerator';
import { randomPick, weightedPick } from '../../../core/utils/rng';
import type { ExpeditionTier, QualityTier } from '../../../core/types/common.types';

function hashShopSeed(rngSeed: number, nodeId: string, tier: ExpeditionTier): number {
  const text = `${Math.floor(rngSeed) >>> 0}:${nodeId}:${tier}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) || 1;
}

/** 秘境宝肆确定性陈列：按 (rngSeed, nodeId, tier) 抽取最多 limit 件不重复法宝（同节点重开不刷新） */
export function getDungeonShopStock(
  rngSeed: number,
  nodeId: string,
  tier: ExpeditionTier,
  limit = 4,
): TreasureDef[] {
  const count = Math.max(0, Math.floor(limit));
  if (count === 0) return [];
  const weights = TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier]?.normal
    ?? TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer.normal;
  let rng = hashShopSeed(rngSeed, nodeId, tier);
  const remaining = TREASURE_LIST.slice();
  const picked: TreasureDef[] = [];
  const maxDraws = Math.min(count, remaining.length);
  while (picked.length < maxDraws) {
    const tierOptions = (Object.entries(weights) as [QualityTier, number][])
      .filter(([quality, weight]) => weight > 0 && remaining.some((treasure) => treasure.tier === quality))
      .map(([quality, weight]) => ({ value: quality, weight }));
    if (tierOptions.length > 0) {
      const tierPick = weightedPick(rng, tierOptions);
      rng = tierPick.rngState;
      const pool = remaining.filter((treasure) => treasure.tier === tierPick.value);
      const pick = randomPick(rng, pool);
      rng = pick.rngState;
      if (!pick.value) break;
      picked.push(pick.value);
      remaining.splice(remaining.indexOf(pick.value), 1);
    } else {
      // 加权品阶池耗尽时兜底全池抽取
      const pick = randomPick(rng, remaining);
      rng = pick.rngState;
      if (!pick.value) break;
      picked.push(pick.value);
      remaining.splice(remaining.indexOf(pick.value), 1);
    }
  }
  return picked;
}

/** 秘境宝肆（严格对齐 UI_VISUAL_SYSTEM v2.0 与四档品阶规范）：最多 4 件法宝纯图标陈列阵 + 中文效果悬停 */
export function ShopModal({ onClose }: { onClose: () => void }): JSX.Element {
  const save = useGameStore((state) => state.save);
  const buyTreasure = useGameStore((state) => state.buyTreasure);
  const expedition = save?.activeExpedition;
  const sectStones = save?.spiritStones ?? 0;
  const earnedStones = expedition?.earnedSpiritStones ?? 0;
  const budget = sectStones + earnedStones;
  const stock = expedition
    ? getDungeonShopStock(save?.rngSeed ?? 1, expedition.currentNodeId, expedition.tier, 4)
    : [];
  const purchased = expedition?.purchasedShopItems?.[expedition.currentNodeId] ?? [];

  return (
    <div className="ink-modal-mask" onClick={onClose}>
      <div className="ink-modal shop-modal" onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span>秘境宝肆</span>
          <span className="ink-row">
            <Tooltip
              title="可用灵石明细"
              content={`宗门结余 ${sectStones.toLocaleString()} + 本趟已获 ${earnedStones.toLocaleString()}`}
            >
              <span className="ink-modal-stones">
                可用灵石 <strong>{budget.toLocaleString()}</strong>
              </span>
            </Tooltip>
            <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
              ×
            </button>
          </span>
        </header>
        <div className="ink-modal-body ink-col shop-modal-body">
          <div className="ink-modal-banner">
            <InkAssetImage assetKey="scene.shop" fit="cover" hideLabel />
          </div>
          <div className="expedition-shop-grid">
            {stock.map((treasure) => {
              const price = TREASURE_SHOP_PRICES[treasure.tier];
              const sold = purchased.includes(treasure.id);
              const affordable = budget >= price;
              const disabled = sold || !affordable;
              const iconKey = getTreasureAssetKey(treasure.id);
              const pres = describeTreasure(treasure);
              const tipBody = (
                <div className="ink-skill-tooltip-list">
                  {pres.lines.map((line) => (
                    <div key={line}>{line}</div>
                  ))}
                  <div className={sold || !affordable ? 'ink-skill-tooltip-warn' : 'ink-muted'}>
                    {sold ? '本处已售罄 · 不可重复购入' : affordable ? `点击购入 · ${price} 灵石` : `灵石不足（需 ${price}）`}
                  </div>
                </div>
              );

              return (
                <Tooltip
                  key={treasure.id}
                  placement="top"
                  title={`${pres.title} · ${pres.tierLabel}`}
                  content={tipBody}
                >
                  <button
                    type="button"
                    className={`expedition-shop-tile tier-${treasure.tier}${sold ? ' is-sold' : ''}`}
                    disabled={disabled}
                    onClick={() => buyTreasure(treasure.id)}
                  >
                    <span className="expedition-shop-icon-frame">
                      {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="expedition-shop-img" />}
                      {treasure.tier === 'di' && <span className="vault-tier-crest is-t3" aria-hidden="true">◆</span>}
                      {treasure.tier === 'tian' && <span className="vault-tier-crest is-t4" aria-hidden="true">✦</span>}
                    </span>
                    <span className="expedition-shop-meta">
                      <span className="expedition-shop-name">{treasure.name}</span>
                      <span className="expedition-shop-price">
                        {sold ? '已售罄' : `${TIER_LABELS[treasure.tier]} · ${price} 灵石`}
                      </span>
                    </span>
                  </button>
                </Tooltip>
              );
            })}
          </div>
          <div className="shop-modal-foot">
            <VermilionSealButton style={{ marginLeft: 'auto' }} onClick={onClose}>辞别宝肆</VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
