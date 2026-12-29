import { useGameStore } from '../../../store/useGameStore';
import { XuanPanel } from '../../../ui/primitives/XuanPanel';
import { hasDustyGreedyDisciple, type ChestChoice } from '../../../modules/expedition/NodeEventResolver';

export interface ChestModalProps {
  onClose: () => void;
}

interface ChestOptionMeta {
  choice: ChestChoice;
  title: string;
  risk: string;
  effects: string[];
  disabled?: boolean;
}

const CHEST_OPTIONS: readonly ChestOptionMeta[] = [
  {
    choice: 'safe',
    title: '稳妥启匣',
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

const GREEDY_DUSTY_HINT = '贪念暗起：必选深探 · 法宝 +10% · 迷障 +6';

/** 宝箱二选一：稳妥启匣（安全/普通池） vs 深探秘匣（高风险高回报/精英池）；蒙尘贪婪弟子在队时强制深探 */
export function ChestModal({ onClose }: ChestModalProps): JSX.Element {
  const chooseChestOption = useGameStore((state) => state.chooseChestOption);
  const save = useGameStore((state) => state.save);
  const expedition = save?.activeExpedition;
  const dustyGreedy = Boolean(save && expedition && hasDustyGreedyDisciple(expedition, save.disciples));
  const options: ChestOptionMeta[] = CHEST_OPTIONS.map((option) => {
    if (!dustyGreedy) return option;
    if (option.choice === 'safe') {
      return { ...option, risk: '贪念阻断', disabled: true };
    }
    return {
      ...option,
      risk: '必定伏击',
      effects: [...option.effects, GREEDY_DUSTY_HINT],
    };
  });
  const handleChoose = (option: ChestOptionMeta): void => {
    if (option.disabled) return;
    if (chooseChestOption(option.choice)) onClose();
  };
  return (
    <div className="ink-modal-mask">
      <div className="ink-modal narrow">
        <header className="ink-modal-head">
          <span>开启古匣</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body">
          <XuanPanel title="选择开启方式">
            <div className="camp-choice-grid">
              {options.map((option) => (
                <button
                  key={option.choice}
                  type="button"
                  data-chest-choice={option.choice}
                  className="camp-choice-card"
                  disabled={option.disabled}
                  onClick={() => handleChoose(option)}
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
