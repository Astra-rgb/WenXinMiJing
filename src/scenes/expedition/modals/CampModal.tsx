import { useGameStore } from '../../../store/useGameStore';
import type { Disciple } from '../../../core/types/common.types';
import type { CampChoice } from '../../../modules/expedition/NodeEventResolver';
import { InkAssetImage } from '../../../ui/primitives/InkAssetImage';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

interface CampOption {
  choice: CampChoice;
  title: string;
  cost: string;
  effects: string[];
}

const CAMP_OPTIONS: readonly CampOption[] = [
  {
    choice: 'heal',
    title: '扎营疗伤',
    cost: '免费',
    effects: ['全队回复 40% 生命', '全队道心 +15'],
  },
  {
    choice: 'purify',
    title: '焚香清障',
    cost: '免费',
    effects: ['迷障 -35', '全队道心 +35'],
  },
  {
    choice: 'feast',
    title: '炊烟砺剑',
    cost: '耗干粮 ×3',
    effects: ['全队回复 45% 生命', '全队道心 +30', '迷障 -15'],
  },
];

/** 山石歇处：三选一策略抉择，每处限休整 1 次；可暂不休整保留歇处待回溯 */
export function CampModal({ onClose }: { onClose: () => void }): JSX.Element {
  const save = useGameStore((state) => state.save);
  const chooseCampOption = useGameStore((state) => state.chooseCampOption);
  const expedition = save?.activeExpedition;
  const foodCount = expedition
    ? expedition.backpack.filter((slot) => slot.itemId === 'food').reduce((sum, slot) => sum + slot.quantity, 0)
    : 0;
  const party: Disciple[] = [];
  for (const id of expedition?.partyOrder ?? []) {
    const disciple = save?.disciples[id];
    if (disciple && disciple.status !== 'dead') party.push(disciple);
  }
  const avgHpPct = party.length > 0
    ? Math.round(party.reduce((sum, disciple) => sum + (disciple.maxHp > 0 ? (disciple.hp / disciple.maxHp) * 100 : 0), 0) / party.length)
    : 0;
  const miasma = expedition?.miasma ?? 0;

  const handleChoose = (choice: CampChoice): void => {
    if (chooseCampOption(choice)) onClose();
  };

  return (
    <div className="ink-modal-mask">
      <div className="ink-modal camp-modal">
        <header className="ink-modal-head">
          <span>山石歇处</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body">
          <div className="ink-modal-banner">
            <InkAssetImage assetKey="scene.camp" fit="cover" hideLabel />
          </div>
          <div className="camp-status-row" data-ui-id="camp.status">
            <span>全队平均气血 <strong>{avgHpPct}%</strong></span>
            <span>迷障 <strong>{miasma}/100</strong></span>
            <span>干粮 <strong>×{foodCount}</strong></span>
          </div>
          <div className="camp-choice-grid">
            {CAMP_OPTIONS.map((option) => {
              const disabled = option.choice === 'feast' && foodCount < 3;
              return (
                <button
                  key={option.choice}
                  type="button"
                  data-camp-choice={option.choice}
                  className={`camp-choice-card${disabled ? ' is-disabled' : ''}`}
                  disabled={disabled}
                  onClick={() => handleChoose(option.choice)}
                  aria-label={`选择策略：${option.title}`}
                >
                  <span className="camp-choice-head">
                    <strong>{option.title}</strong>
                    <span className="camp-choice-cost">{option.cost}</span>
                  </span>
                  <span className="camp-choice-effects">
                    {option.effects.map((effect) => (
                      <span key={effect} className="camp-choice-effect">{effect}</span>
                    ))}
                  </span>
                  {disabled && (
                    <span className="camp-choice-hint">干粮不足（需 3 份，现有 {foodCount}）</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="camp-actions">
            <VermilionSealButton ghost onClick={onClose}>暂不休整</VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
