import { useState } from 'react';
import { useGameStore } from '../../../store/useGameStore';
import { selectDisciplineCap, selectRoster } from '../../../store/selectors';
import {
  BUILDINGS,
  DISCIPLINE_COURTYARDS,
  DISCIPLINE_LOCK_COSTS,
  DISCIPLINE_REMOVE_COSTS,
} from '../../../data/tables/buildings.table';
import { getTrait } from '../../../data/tables/traits.table';
import { TraitBadge, describeTrait } from '../../../ui/widgets/TraitBadge';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

/** 戒律院：按 GDD 7.1 阶梯费用消除/固化性格，三/四阶双刃负面性格醒目标注 */
export function DisciplinePanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const cap = useGameStore(selectDisciplineCap);
  const assignDiscipline = useGameStore((state) => state.assignDiscipline);
  const upgradeBuilding = useGameStore((state) => state.upgradeBuilding);
  const [selectedId, setSelectedId] = useState<string | null>(roster[0]?.id ?? null);

  if (!save) return <div className="ink-muted">无存档</div>;
  const level = save.buildings.discipline;
  const discount = BUILDINGS.discipline.discountByLevel[level - 1];
  const busyCount = roster.filter((disciple) => disciple.status === 'disciplining').length;
  const upgradeCost = level >= 5 ? null : Math.round(BUILDINGS.discipline.upgradeCosts[level - 1] * (1 - BUILDINGS.discipline.discountByLevel[level - 1]));
  const disciple = selectedId ? save.disciples[selectedId] : undefined;

  const costOf = (tier: number, action: 'remove' | 'lock'): number => {
    const base = (action === 'remove' ? DISCIPLINE_REMOVE_COSTS : DISCIPLINE_LOCK_COSTS)[tier - 1];
    return Math.round(base * (1 - discount));
  };

  return (
    <div className="ink-col">
      <div className="ink-row" style={{ justifyContent: 'space-between' }}>
        <span className="ink-muted">
          院落 {busyCount} / {cap}（{DISCIPLINE_COURTYARDS.join(' → ')}） · 当前消除费用 -{Math.round(discount * 100)}%
        </span>
        <VermilionSealButton ghost disabled={upgradeCost === null || save.spiritStones < upgradeCost} onClick={() => upgradeBuilding('discipline')}>
          {upgradeCost === null ? '戒律院已满级' : `扩建戒律院 · ${upgradeCost} 灵石`}
        </VermilionSealButton>
      </div>

      <div className="ink-row wrap" style={{ gap: 8 }}>
        {roster.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            className={`ink-btn${selectedId === candidate.id ? ' active' : ''}`}
            onClick={() => setSelectedId(candidate.id)}
          >
            {candidate.name}
          </button>
        ))}
      </div>

      <div className="ink-divider" />
      {!disciple && <div className="ink-muted">请选择弟子</div>}
      {disciple && (
        <div className="ink-col tight">
          <div className="ink-row" style={{ justifyContent: 'space-between' }}>
            <span className="ink-strong">{disciple.name}</span>
            <span className="ink-muted">状态：{disciple.status === 'idle' ? '闲置' : disciple.status === 'disciplining' ? '受戒中' : '不可办理'}</span>
          </div>
          {(['positive', 'negative'] as const).map((kind) => {
            const slots = kind === 'positive' ? disciple.positiveTraits : disciple.negativeTraits;
            return (
              <div key={kind} className="ink-col tight">
                <div className="ink-muted">{kind === 'positive' ? '正面性格' : '负面性格'}</div>
                <div className="ink-row wrap" style={{ gap: 10 }}>
                  {slots.length === 0 && <span className="ink-muted">无</span>}
                  {slots.map((slot) => {
                    const trait = getTrait(slot.id);
                    if (!trait) return null;
                    const doubleEdged = trait.polarity === 'negative' && trait.tier >= 3 && (trait.flags ?? []).length > 0;
                    return (
                      <div
                        key={slot.id}
                        className="ink-col tight"
                        style={{
                          padding: 8,
                          border: doubleEdged ? '1px solid #b98a3a' : '1px solid #c9c2b4',
                          borderRadius: 3,
                          minWidth: 190,
                          background: doubleEdged ? 'rgba(185, 138, 58, 0.08)' : undefined,
                        }}
                      >
                        <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                          <TraitBadge traitId={slot.id} locked={slot.locked} />
                          <span className="ink-small">{trait.tier} 阶</span>
                        </div>
                        <div className="ink-small" style={{ color: '#8a8478' }}>{describeTrait(trait).join('；')}</div>
                        {doubleEdged && <div className="ink-small" style={{ color: '#8f3229' }}>双刃负面：附带正面收益，消除前请权衡</div>}
                        <div className="ink-row" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="ink-btn"
                            disabled={disciple.status !== 'idle' || slot.locked || busyCount >= cap}
                            onClick={() => assignDiscipline(disciple.id, 'remove', kind, slot.id)}
                          >
                            消除 · {costOf(trait.tier, 'remove')}
                          </button>
                          <button
                            type="button"
                            className="ink-btn"
                            disabled={disciple.status !== 'idle' || slot.locked || busyCount >= cap}
                            onClick={() => assignDiscipline(disciple.id, 'lock', kind, slot.id)}
                          >
                            固化 · {costOf(trait.tier, 'lock')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div className="ink-muted">固化后该性格不会被返程翻牌覆盖；消除与固化均在点击后立即生效，并占用一席院落至次轮结算。</div>
        </div>
      )}
    </div>
  );
}
