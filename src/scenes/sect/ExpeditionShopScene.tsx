import { useGameStore } from '../../store/useGameStore';
import { prepSupplyCost, previewBackpack, supplyShelf, TIER_NAMES } from '../../store/selectors';
import { BACKPACK_BASE_SLOTS } from '../../core/constants/economy.constants';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { BackpackGrid } from '../../ui/widgets/BackpackGrid';
import { SCENE_IDS } from '../../core/constants/scene.constants';

/** 战前准备商店：左侧补给货架，右侧 12 格实时占格预览，允许 0 补给出征 */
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
      <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
        <VermilionSealButton onClick={() => setScene(SCENE_IDS.title)}>返回主菜单</VermilionSealButton>
      </div>
    );
  }

  const remaining = save.spiritStones - totalCost;
  const full = preview.length >= BACKPACK_BASE_SLOTS;

  return (
    <div className="wxmj-scene">
      <div className="wxmj-scene-body">
        <div className="ink-topbar">
          <VermilionSealButton ghost onClick={() => setScene(SCENE_IDS.expeditionPrep)}>
            返回整备
          </VermilionSealButton>
          <span className="ink-topbar-spacer" />
          <span className="ink-stat">
            宗门灵石 <strong>{save.spiritStones.toLocaleString()}</strong>
          </span>
          <span className="ink-stat">
            扣减后 <strong style={{ color: remaining < 0 ? '#8f3229' : undefined }}>{remaining.toLocaleString()}</strong>
          </span>
        </div>

        <div className="ink-row" style={{ alignItems: 'flex-start', gap: 14 }}>
          <div className="ink-grow">
            <div className="ink-panel">
              <header className="ink-panel-head">
                <span>补给货架</span>
                <span className="ink-panel-sub">明码标价 · 单格堆叠</span>
              </header>
              <div className="ink-panel-body ink-col">
                {shelf.map((item) => (
                  <div key={item.itemId} className="ink-row" style={{ justifyContent: 'space-between', gap: 12 }}>
                    <div className="ink-col tight">
                      <span className="ink-strong">
                        {item.name} · {item.price} 灵石
                      </span>
                      <span className="ink-small" style={{ color: '#8a8478' }}>
                        每格上限 {item.stack}
                        {item.itemId === 'food' ? '（小型秘境刚好够用）' : item.itemId === 'ward_orb' ? '（可维持浓障）' : '（丹药独立占格）'}
                      </span>
                    </div>
                    <div className="ink-row" style={{ gap: 6 }}>
                      <button type="button" className="ink-btn" disabled={item.quantity <= 0} onClick={() => setSupplyQty(item.itemId, item.quantity - 1)}>
                        −
                      </button>
                      <span className="ink-strong" style={{ width: 28, textAlign: 'center' }}>{item.quantity}</span>
                      <button
                        type="button"
                        className="ink-btn"
                        disabled={full || remaining < item.price}
                        onClick={() => setSupplyQty(item.itemId, item.quantity + 1)}
                      >
                        ＋
                      </button>
                    </div>
                  </div>
                ))}
                <div className="ink-divider" />
                <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                  <span className="ink-muted">总计花费</span>
                  <span className="ink-strong">{totalCost} 灵石</span>
                </div>
              </div>
            </div>
          </div>

          <div className="ink-grow">
            <div className="ink-panel">
              <header className="ink-panel-head">
                <span>行囊实时预览（{preview.length} / {BACKPACK_BASE_SLOTS} 格）</span>
                <span className="ink-panel-sub">不同丹药单独占格</span>
              </header>
              <div className="ink-panel-body ink-col">
                <BackpackGrid slots={preview} maxSlots={BACKPACK_BASE_SLOTS} />
                <div className="ink-muted">提示：食物 ×8 占 1 格、破障珠 ×3 占 1 格；支持 0 补给空手出征。</div>
                <div className="ink-muted">编队 {prep.partyIds.length} 人 · 秘境：{TIER_NAMES[prep.tier]}</div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <VermilionSealButton disabled={remaining < 0} onClick={() => launchExpedition()}>
                    秘境出征
                  </VermilionSealButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
