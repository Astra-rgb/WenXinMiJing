import { useGameStore } from '../../../store/useGameStore';
import { XuanPanel } from '../../../ui/primitives/XuanPanel';
import type { ChestChoice } from '../../../modules/expedition/NodeEventResolver';

export interface ChestModalProps {
  onClose: () => void;
}

interface ChestOptionMeta {
  choice: ChestChoice;
  title: string;
  risk: string;
  effects: string[];
}

const CHEST_OPTIONS: readonly ChestOptionMeta[] = [
  {
    choice: 'safe',
    title: '稳妥启箱',
    risk: '无风险',
    effects: ['灵石 50–80', '必得 1 件普通宝物', '15% 概率附带法宝', '0 伏击 · 0 迷障 · 0 道心'],
  },
  {
    choice: 'deep',
    title: '深探秘匣',
    risk: '40% 伏击',
    effects: ['灵石 100–160', '必得 1 件精英宝物', '55%+ 迷障加成 精英法宝率', '迷障 +12 · 道心 -10'],
  },
];

/** 宝箱二选一：稳妥启箱（安全/普通池） vs 深探秘匣（高风险高回报/精英池） */
export function ChestModal({ onClose }: ChestModalProps): JSX.Element {
  const chooseChestOption = useGameStore((state) => state.chooseChestOption);
  const handleChoose = (choice: ChestChoice): void => {
    if (chooseChestOption(choice)) onClose();
  };
  return (
    <div className="ink-modal-mask">
      <div className="ink-modal narrow">
        <header className="ink-modal-head">
          <span>开启宝箱</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body">
          <XuanPanel title="选择开启方式">
            <div className="camp-choice-grid">
              {CHEST_OPTIONS.map((option) => (
                <button
                  key={option.choice}
                  type="button"
                  data-chest-choice={option.choice}
                  className="camp-choice-card"
                  onClick={() => handleChoose(option.choice)}
                  aria-label={`选择开启方式：${option.title}`}
                >
                  <span className="camp-choice-head">
                    <strong>{option.title}</strong>
                    <span className="camp-choice-cost">{option.risk}</span>
                  </span>
                  <span className="camp-choice-effects">
                    {option.effects.map((effect) => (
                      <span key={effect} className="camp-choice-effect">{effect}</span>
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </XuanPanel>
        </div>
      </div>
    </div>
  );
}
