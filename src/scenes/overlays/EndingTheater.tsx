import { useEffect, useState } from 'react';
import { ENDING_THEATER_LINES } from '../../data/tables/quests.table';
import { formatRealmName } from '../../modules/disciples/RealmSystem';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { useGameStore } from '../../store/useGameStore';

/** 终局合笔落款全屏剧场：逐句显现四句落款 + 四项轻量纪要，首次通关太古禁地后自动播放一次 */
export function EndingTheater(): JSX.Element | null {
  const open = useGameStore((state) => state.endingTheaterOpen);
  const setEndingTheaterOpen = useGameStore((state) => state.setEndingTheaterOpen);
  const save = useGameStore((state) => state.save);
  const [revealedAll, setRevealedAll] = useState(false);

  useEffect(() => {
    if (!open) {
      setRevealedAll(false);
      return;
    }
    try {
      if (typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setRevealedAll(true);
      }
    } catch {
      // 环境不支持 matchMedia 时保持逐句呈现
    }
  }, [open]);

  if (!open || !save) return null;

  const living = Object.values(save.disciples).filter((disciple) => disciple.status !== 'dead');
  const memorialCount = save.memorials?.length ?? 0;
  const runs = save.completedRunsByTier;
  const clearTotal = (runs.outer ?? 0) + (runs.deep ?? 0) + (runs.abyss ?? 0) + (runs.ancient ?? 0);
  const topParty = living
    .slice()
    .sort((a, b) => (b.atk * 2 + b.maxHp) - (a.atk * 2 + a.maxHp))
    .slice(0, 4)
    .map((disciple) => `${disciple.name}（${formatRealmName(disciple.level)}）`)
    .join('、');

  return (
    <div
      className={`ending-theater-mask${revealedAll ? ' is-revealed' : ''}`}
      data-ui-id="overlay.ending-theater"
      role="dialog"
      aria-modal="true"
      aria-label="终局合笔落款"
      onClick={() => setRevealedAll(true)}
    >
      <div className="ending-theater-scroll">
        <div className="ending-theater-seal" aria-hidden="true">问心</div>
        <div className="ending-theater-lines">
          {ENDING_THEATER_LINES.map((line, index) => (
            <p
              key={line}
              className="ending-theater-line"
              style={{ ['--ending-line-index' as string]: `${index}` }}
            >
              {line}
            </p>
          ))}
        </div>

        <div className="ending-theater-meta">
          <div className="ending-theater-meta-item">
            <span>历经轮次</span>
            <strong>{save.turnCount}</strong>
          </div>
          <div className="ending-theater-meta-item">
            <span>在世 / 入碑弟子</span>
            <strong>{living.length} / {memorialCount}</strong>
          </div>
          <div className="ending-theater-meta-item">
            <span>四重画境通关总计</span>
            <strong>{clearTotal}</strong>
          </div>
          <div className="ending-theater-meta-item ending-theater-meta-wide">
            <span>在世最高战力</span>
            <strong>{topParty || '暂无在世弟子'}</strong>
          </div>
        </div>

        {!revealedAll && <div className="ending-theater-hint">点击卷面，令落款尽显</div>}

        <div className="ending-theater-actions" onClick={(event) => event.stopPropagation()}>
          <VermilionSealButton onClick={() => setEndingTheaterOpen(false)}>
            合笔落印 · 续行画境
          </VermilionSealButton>
        </div>
      </div>
    </div>
  );
}
