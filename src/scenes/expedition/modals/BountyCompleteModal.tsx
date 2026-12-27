import { useGameStore } from '../../../store/useGameStore';
import { getObjectiveBonusStones, OBJECTIVE_EXP_BONUS_RATIO } from '../../../core/constants/economy.constants';
import { TREASURES } from '../../../data/tables/treasures.table';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';
import type { SelectableObjectiveType } from '../../../core/types/common.types';

const BOUNTY_NAMES: Record<SelectableObjectiveType, string> = {
  battle_hardened: '以战养战 · 发育向',
  slay_miniboss: '斩首强敌 · 装备向',
  slay_elite: '诛灭终敌 · 全通暴富向',
};

/** 悬赏达成二选一：立即无损返宗 vs 继续探险（后续撤回同样免惩罚） */
export function BountyCompleteModal(): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const retreatToSect = useGameStore((state) => state.retreatToSect);
  const dismissBountyPrompt = useGameStore((state) => state.dismissBountyPrompt);
  const expedition = save?.activeExpedition;
  if (!expedition) return null;
  const objectiveType = expedition.objectiveType;
  const stones = getObjectiveBonusStones(expedition.tier, objectiveType);
  const expBonusPct = Math.round(OBJECTIVE_EXP_BONUS_RATIO * 100);
  const rewardTreasure = expedition.objectiveRewardTreasureId ? TREASURES[expedition.objectiveRewardTreasureId] : undefined;

  return (
    <div className="ink-modal-mask">
      <div className="ink-modal narrow">
        <header className="ink-modal-head">
          <span>悬赏达成</span>
        </header>
        <div className="ink-modal-body">
          <div className="ink-kv">
            <span>悬赏</span>
            <strong>{BOUNTY_NAMES[objectiveType as SelectableObjectiveType] ?? objectiveType}</strong>
            <span>悬赏灵石</span>
            <strong>+{stones.toLocaleString()}</strong>
            {objectiveType === 'battle_hardened' && (
              <>
                <span>经验加成</span>
                <strong>+{expBonusPct}%</strong>
              </>
            )}
            {objectiveType === 'slay_miniboss' && (
              <>
                <span>悬赏法宝</span>
                <strong>{rewardTreasure?.name ?? expedition.objectiveRewardTreasureId ?? '本档普通池法宝 ×1'}</strong>
              </>
            )}
          </div>
          <div className="ink-muted" style={{ marginTop: 8 }}>
            悬赏已达成：无论立即返宗还是继续探险，撤回均不扣道心、保留 100% 经验与悬赏奖励（放弃终点 Boss 通关奖励）。
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <VermilionSealButton ghost onClick={dismissBountyPrompt}>
              继续探险（后续撤回免惩罚）
            </VermilionSealButton>
            <VermilionSealButton onClick={retreatToSect}>
              立即返宗（无惩罚）
            </VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
