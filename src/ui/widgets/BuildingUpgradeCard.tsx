import { Tooltip } from '../primitives/Tooltip';
import { UpgradeStepIcon } from './UpgradeStepIcon';

const STEP_NUMERALS = ['一', '二', '三', '四'] as const;

export interface BuildingUpgradeCardProps {
  dataUiId: string;
  name: string;
  statText: string;
  level: number;
  stepLabels: readonly [string, string, string, string];
  nextCost: number | null;
  spiritStones: number;
  onUpgrade: () => void;
}

/** 建筑左栏通用 4 级升阶卡：沿用静心观三态图章徽章 + 悬停 Tooltip（未解锁不剧透效果） */
export function BuildingUpgradeCard({
  dataUiId,
  name,
  statText,
  level,
  stepLabels,
  nextCost,
  spiritStones,
  onUpgrade,
}: BuildingUpgradeCardProps): JSX.Element {
  return (
    <div className="building-upgrade-row" data-ui-id={dataUiId}>
      <div className="building-upgrade-head">
        <span className="building-upgrade-name">{name}</span>
        <span className="building-upgrade-stat">{statText}</span>
      </div>
      <ol className="building-step-track-4">
        {stepLabels.map((label, index) => {
          const done = index < level;
          if (index === level && nextCost !== null) {
            const short = spiritStones < nextCost;
            return (
              <li key={index} className={`building-step is-next${short ? ' is-short' : ''}`}>
                <Tooltip
                  title={`第${STEP_NUMERALS[index]}阶 · 待升级`}
                  content={
                    <>
                      <div>效果：{label}</div>
                      <div className={short ? 'ink-step-tip-short' : 'ink-step-tip-cost'}>
                        消耗：{nextCost} 灵石{short ? '（灵石不足）' : ' · 点击升阶'}
                      </div>
                    </>
                  }
                >
                  <button
                    type="button"
                    className="building-step-btn"
                    disabled={short}
                    onClick={onUpgrade}
                    aria-label={`第${STEP_NUMERALS[index]}阶，待升级，${label}，消耗 ${nextCost} 灵石`}
                  >
                    <UpgradeStepIcon state="next" />
                  </button>
                </Tooltip>
              </li>
            );
          }
          if (done) {
            return (
              <li key={index} className="building-step is-done">
                <Tooltip
                  title={`第${STEP_NUMERALS[index]}阶 · 已升级`}
                  content={<div>已生效：{label}</div>}
                >
                  <span
                    className="building-step-node"
                    tabIndex={0}
                    aria-label={`第${STEP_NUMERALS[index]}阶，已升级，${label}`}
                  >
                    <UpgradeStepIcon state="done" />
                  </span>
                </Tooltip>
              </li>
            );
          }
          return (
            <li key={index} className="building-step is-locked">
              <Tooltip
                title={`第${STEP_NUMERALS[index]}阶 · 未解锁`}
                content={<div>前阶修成后方可解锁查看</div>}
              >
                <span
                  className="building-step-node"
                  tabIndex={0}
                  aria-label={`第${STEP_NUMERALS[index]}阶，未解锁`}
                >
                  <UpgradeStepIcon state="locked" />
                </span>
              </Tooltip>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
