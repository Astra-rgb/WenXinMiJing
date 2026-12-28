import type { DragEvent, KeyboardEvent } from 'react';
import { useGameStore } from '../../../store/useGameStore';
import { getBaseTreasureId, getTreasure, getTreasureTier } from '../../../data/tables/treasures.table';
import type { QualityTier } from '../../../core/types/common.types';
import { describeTreasure } from '../../../data/treasurePresenter';
import { canEquipTreasure } from '../../../core/utils/validator';
import { setDraggingTreasureId } from '../../../modules/items/treasureDragState';
import { TIER_LABELS } from '../../../core/constants/taxonomy.constants';
import { getTreasureAssetKey } from '../../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../../ui/primitives/InkAssetImage';
import { Tooltip } from '../../../ui/primitives/Tooltip';

const TREASURE_DRAG_MIME = 'application/x-wxmj-treasure';

/** 宗门宝库抽屉：纯图标阵列 + 悬停中文效果说明；点击或拖入弟子面板法宝槽均可直接装备 */
export function VaultDrawer({ onClose, embedded = false, inline = false }: { onClose: () => void; embedded?: boolean; inline?: boolean }): JSX.Element {
  const save = useGameStore((state) => state.save);
  const selectedDiscipleId = useGameStore((state) => state.selectedDiscipleId);
  const equipTreasure = useGameStore((state) => state.equipTreasure);
  const pushToast = useGameStore((state) => state.pushToast);
  const inventory = save?.inventoryTreasureIds ?? [];

  const grouped = inventory.reduce<Record<string, Map<string, number>>>((acc, id) => {
    const tier = getTreasureTier(id) ?? 'huang';
    acc[tier] = acc[tier] ?? new Map<string, number>();
    acc[tier].set(id, (acc[tier].get(id) ?? 0) + 1);
    return acc;
  }, {});

  const handleDragStart = (event: DragEvent<HTMLDivElement>, treasureId: string): void => {
    setDraggingTreasureId(treasureId);
    event.dataTransfer.setData(TREASURE_DRAG_MIME, treasureId);
    event.dataTransfer.setData('text/plain', treasureId);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = (): void => {
    setDraggingTreasureId(null);
  };

  const handleClickTreasure = (treasureId: string): void => {
    if (!save || !selectedDiscipleId) return;
    if (save.activeExpedition) {
      pushToast('秘境进行中，无法更换法宝', 'warn');
      return;
    }
    const disciple = save.disciples[selectedDiscipleId];
    if (!disciple) return;
    const emptyIdx = disciple.treasureIds.indexOf(null);
    const targetSlot = (emptyIdx >= 0 ? emptyIdx : 0) as 0 | 1 | 2;
    const checkSlots = disciple.treasureIds.map((id, idx) => (idx === targetSlot ? null : id));
    if (checkSlots.some((id) => id !== null && getBaseTreasureId(id) === getBaseTreasureId(treasureId))) {
      pushToast('同一弟子不可装备同名法宝', 'warn');
      return;
    }
    const tierLookup: Record<string, QualityTier> = {};
    for (const id of [...checkSlots, treasureId]) {
      if (!id) continue;
      const tier = getTreasureTier(id);
      if (tier) tierLookup[id] = tier;
    }
    const check = canEquipTreasure(checkSlots, treasureId, getTreasureTier(treasureId), tierLookup);
    if (!check.ok) {
      pushToast(check.reason ?? '无法装备该法宝', 'warn');
      return;
    }
    equipTreasure(selectedDiscipleId, targetSlot, treasureId);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>, treasureId: string): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleClickTreasure(treasureId);
    }
  };

  const innerContent = (
    <>
      <header className="ink-modal-head">
        <span>宗门宝库（{inventory.length}）</span>
        <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </header>
      <div className="ink-modal-body ink-col vault-drawer-body">
        {(['tian', 'di', 'xuan', 'huang'] as const).map((tier) => {
          const countMap = grouped[tier];
          if (!countMap || countMap.size === 0) return null;
          const entries = Array.from(countMap.entries());
          const totalInTier = entries.reduce((sum, [, count]) => sum + count, 0);
          return (
            <div key={tier} className="ink-col tight">
              <div className="ink-section-title">{TIER_LABELS[tier]}（{totalInTier}）</div>
              <div className="vault-icon-grid">
                {entries.map(([id, count]) => {
                  const treasure = getTreasure(id);
                  const iconKey = getTreasureAssetKey(getBaseTreasureId(id));
                  const pres = treasure ? describeTreasure(treasure) : null;
                  const tooltipContent = (
                    <div className="ink-skill-tooltip-list">
                      {pres ? (
                        pres.lines.map((line) => <div key={line}>{line}</div>)
                      ) : (
                        <div>宗门法宝</div>
                      )}
                    </div>
                  );
                  return (
                    <Tooltip
                      key={id}
                      placement="left"
                      title={pres ? `${pres.title} · ${pres.tierLabel}` : id}
                      content={tooltipContent}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        className={`vault-icon-btn tier-${tier}`}
                        data-ui-id={`vault.item-${id}`}
                        draggable={Boolean(selectedDiscipleId)}
                        onDragStart={(event) => handleDragStart(event, id)}
                        onDragEnd={handleDragEnd}
                        onClick={() => handleClickTreasure(id)}
                        onKeyDown={(event) => handleKeyDown(event, id)}
                        aria-label={pres?.title ?? id}
                      >
                        {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="vault-icon-img" />}
                        {tier === 'di' && <span className="vault-tier-crest is-t3" aria-hidden="true">◆</span>}
                        {tier === 'tian' && <span className="vault-tier-crest is-t4" aria-hidden="true">✦</span>}
                        {count > 1 && <span className="vault-icon-count">×{count}</span>}
                      </div>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          );
        })}
        {inventory.length === 0 && <div className="ink-muted">暂无库存法宝</div>}
      </div>
    </>
  );

  if (inline) {
    return (
      <aside className="sect-vault-panel is-inline" data-ui-id="sect.vault-drawer" aria-label="宗门宝库">
        {innerContent}
      </aside>
    );
  }

  if (embedded) {
    return (
      <aside className="sect-vault-overlay" data-ui-id="sect.vault-drawer" aria-label="宗门宝库">
        <div className="sect-vault-panel">{innerContent}</div>
      </aside>
    );
  }

  return (
    <div className="ink-modal-mask" onClick={onClose}>
      <div className="ink-modal narrow" onClick={(event) => event.stopPropagation()}>
        {innerContent}
      </div>
    </div>
  );
}
