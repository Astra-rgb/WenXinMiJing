import { useGameStore } from '../../store/useGameStore';
import { ITEMS } from '../../data/tables/items.table';
import { TREASURES } from '../../data/tables/treasures.table';
import { XuanPanel } from '../../ui/primitives/XuanPanel';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';

const OUTCOME_TEXT: Record<'victory' | 'retreat' | 'wipe', { title: string; note: string }> = {
  victory: { title: '凯旋返程', note: '通关计入解锁进度，全队按结果翻牌获得性格。' },
  retreat: { title: '主动撤回', note: '未用完补给按 40% 回收，本趟不计通关。' },
  wipe: { title: '全队覆没', note: '弟子阵亡法宝遗失，推进 1 轮并刷新前院。' },
};

/** 返程三联结算：灵石/宝物变现 + 40% 补给回收、经验升级、性格翻牌 */
export function SettlementModal(): JSX.Element | null {
  const settlement = useGameStore((state) => state.settlement);
  const closeSettlement = useGameStore((state) => state.closeSettlement);
  const setScene = useGameStore((state) => state.setScene);
  if (!settlement) return null;

  const info = OUTCOME_TEXT[settlement.outcome];
  return (
    <div className="ink-modal-mask">
      <div className="ink-modal">
        <header className="ink-modal-head">
          <span>返程结算 · {info.title}</span>
          <button type="button" className="ink-close" onClick={closeSettlement} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body ink-col">
          <XuanPanel title="三联结算">
            <div className="ink-kv">
              <span>灵石净增</span>
              <strong style={{ color: settlement.gained >= 0 ? '#43603f' : '#8f3229' }}>
                {settlement.gained >= 0 ? '+' : ''}
                {settlement.gained.toLocaleString()}（现有 {settlement.spiritStones.toLocaleString()}）
              </strong>
              <span>回收</span>
              <strong>消耗品按原价 40%、宝物按估值 100% 变现</strong>
              <span>轮次</span>
              <strong>推进至第 {settlement.turnCount} 轮</strong>
            </div>
          </XuanPanel>

          <XuanPanel title={`战利品（${settlement.loot.length}）`}>
            <div className="ink-row wrap" style={{ gap: 6 }}>
              {settlement.loot.map((itemId, index) => (
                <span key={`${itemId}-${index}`} className="ink-trait">
                  {ITEMS[itemId]?.name ?? TREASURES[itemId]?.name ?? itemId}
                </span>
              ))}
              {settlement.loot.length === 0 && <span className="ink-muted">本趟未带回宝物</span>}
            </div>
            <div className="ink-muted" style={{ marginTop: 8 }}>{info.note}</div>
          </XuanPanel>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <VermilionSealButton
              onClick={() => {
                closeSettlement();
                setScene('sect');
              }}
            >
              返回宗门
            </VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
