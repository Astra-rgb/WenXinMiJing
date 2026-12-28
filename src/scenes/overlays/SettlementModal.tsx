import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../services/AudioManager';
import type { SettlementTraitGain } from '../../modules/sect/SettlementService';
import type { SettlementSummary } from '../../store/slices/combat.slice';
import { ITEMS } from '../../data/tables/items.table';
import { TREASURES } from '../../data/tables/treasures.table';
import { getTrait } from '../../data/tables/traits.table';
import { getDaoHeartPhase } from '../../modules/disciples/DaoHeartSystem';
import { formatRealmName } from '../../modules/disciples/RealmSystem';
import { ELEMENT_LABELS } from '../../core/constants/taxonomy.constants';
import type { AssetKey } from '../../core/types/asset.types';
import { getItemAssetKey, getTreasureAssetKey } from '../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { TraitBadge, describeTrait } from '../../ui/widgets/TraitBadge';

const OUTCOME_TEXT: Record<'victory' | 'retreat' | 'wipe', string> = {
  victory: '凯旋返程',
  retreat: '主动撤回',
  wipe: '全队覆没',
};

const TRAIT_TIER_TEXT: readonly string[] = ['', '一阶', '二阶', '三阶', '四阶'];

const THEATER_AUTO_ADVANCE_MS = 2600;

const DAO_HEART_PHASE_LABELS: Record<'enlightened' | 'clear' | 'dusty' | 'broken', string> = {
  enlightened: '通明',
  clear: '澄澈',
  dusty: '蒙尘',
  broken: '破碎',
};

const TIER_RANK_LABELS: Record<'huang' | 'xuan' | 'di' | 'tian', string> = {
  huang: '黄阶',
  xuan: '玄阶',
  di: '地阶',
  tian: '天阶',
};

export function daoHeartPhaseOf(value: number): { key: 'enlightened' | 'clear' | 'dusty' | 'broken'; label: string } {
  const key = getDaoHeartPhase(value);
  return { key, label: DAO_HEART_PHASE_LABELS[key] };
}

/** 逐个角色性格特写剧场：自动推进，支持手动下一位与跳过演出 */
function TraitTheater({
  gains,
  onSkip,
  onNext,
}: {
  gains: SettlementTraitGain[];
  onSkip: () => void;
  onNext: () => void;
}): JSX.Element {
  const [gainIndex, setGainIndex] = useState(0);
  const timerRef = useRef<number | null>(null);

  const clearTimer = (): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    if (gainIndex < gains.length) audioManager.play('trait_reveal');
  }, [gainIndex, gains.length]);

  useEffect(() => {
    if (gainIndex >= gains.length) return undefined;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (gainIndex + 1 >= gains.length) onSkip();
      else setGainIndex(gainIndex + 1);
    }, THEATER_AUTO_ADVANCE_MS);
    return () => clearTimer();
  }, [gainIndex, gains.length, onSkip]);

  useEffect(() => clearTimer, []);

  const handleNext = (): void => {
    clearTimer();
    if (gainIndex + 1 >= gains.length) {
      onSkip();
      return;
    }
    setGainIndex(gainIndex + 1);
    onNext();
  };

  const gain = gains[Math.min(gainIndex, gains.length - 1)];
  if (!gain) return <></>;
  const phaseInfo = daoHeartPhaseOf(gain.daoHeart);

  return (
    <div className="ink-modal-mask">
      <div className="ink-modal trait-reveal-modal">
        <header className="trait-reveal-top">
          <div className="trait-reveal-top-title">心性顿悟</div>
          <div className="trait-reveal-progress" aria-label={`第 ${gainIndex + 1} / ${gains.length} 位弟子`}>
            {gains.map((item, index) => (
              <span
                key={item.discipleId}
                className={`trait-reveal-progress-dot${index === gainIndex ? ' is-active' : ''}${index < gainIndex ? ' is-done' : ''}`}
              />
            ))}
          </div>
          <button type="button" className="ink-btn" onClick={onSkip}>
            跳过演出
          </button>
        </header>

        <div key={gain.discipleId} className="trait-reveal-stage">
          <div className={`trait-reveal-portrait-pane is-${phaseInfo.key}`}>
            <div className="trait-reveal-aura" aria-hidden="true" />
            <div className="trait-reveal-portrait">
              <InkAssetImage assetKey={`disciple.${gain.element}.idle` as AssetKey} fit="contain" transparent hideLabel />
            </div>
            <div className="trait-reveal-identity">
              <span className="trait-reveal-name">{gain.discipleName}</span>
              <span className="trait-reveal-meta">
                {ELEMENT_LABELS[gain.element]}灵根 · 道心 {gain.daoHeart}（{phaseInfo.label}）
              </span>
            </div>
          </div>

          <div className="trait-reveal-traits-pane">
            <div className="trait-reveal-traits-title">本趟习得 {gain.traits.length} 条性格</div>
            <div className="trait-reveal-cards">
              {gain.traits.map((item, cardIndex) => {
                const trait = getTrait(item.traitId);
                const replaced = item.replacedTraitId ? getTrait(item.replacedTraitId) : undefined;
                const lines = trait ? describeTrait(trait) : ['未知性格'];
                return (
                  <div
                    key={`${item.traitId}-${cardIndex}`}
                    className={`trait-reveal-card is-${item.polarity}`}
                    style={{ animationDelay: `${140 + cardIndex * 260}ms` }}
                  >
                    <div className="trait-reveal-card-head">
                      <span className={`trait-reveal-card-polarity is-${item.polarity}`}>
                        {item.polarity === 'positive' ? '正面性格' : '负面性格'}
                      </span>
                      <span className="trait-reveal-card-tier">{trait ? TRAIT_TIER_TEXT[trait.tier] : ''}</span>
                    </div>
                    <div className="trait-reveal-card-name">{trait?.name ?? item.traitId}</div>
                    <ul className="trait-reveal-card-lines">
                      {lines.map((line, lineIndex) => (
                        <li key={lineIndex}>{line}</li>
                      ))}
                    </ul>
                    {item.replacedTraitId && (
                      <div className="trait-reveal-card-replaced">
                        替换旧性格：{replaced?.name ?? item.replacedTraitId}
                      </div>
                    )}
                    <span className="trait-reveal-card-seal" aria-hidden="true">
                      {item.polarity === 'positive' ? '悟' : '染'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="trait-reveal-footer">
          <span className="trait-reveal-step">
            {gainIndex + 1} / {gains.length}
          </span>
          <VermilionSealButton onClick={handleNext}>下一位</VermilionSealButton>
        </footer>
      </div>
    </div>
  );
}

function SettlementStage({ settlement }: { settlement: SettlementSummary }): JSX.Element {
  const closeSettlement = useGameStore((state) => state.closeSettlement);
  const setScene = useGameStore((state) => state.setScene);
  const gains = settlement.traitGains.filter((gain) => gain.traits.length > 0);
  const fallenMemorials = settlement.fallenMemorials ?? [];
  const hasTheater = gains.length > 0;
  const [phase, setPhase] = useState<'theater' | 'summary'>(hasTheater ? 'theater' : 'summary');

  if (phase === 'theater' && hasTheater) {
    return (
      <TraitTheater
        gains={gains}
        onSkip={() => setPhase('summary')}
        onNext={() => undefined}
      />
    );
  }

  const info = OUTCOME_TEXT[settlement.outcome];
  const bannerKey = `ui.banner.${settlement.outcome}` as const;
  const treasureLoot = settlement.loot.filter((itemId) => Boolean(TREASURES[itemId]));
  const relicLoot = settlement.loot.filter((itemId) => !TREASURES[itemId]);
  const bonusStones = settlement.objectiveBonusStones ?? 0;
  const clearRewardStones = settlement.outcome === 'victory' ? settlement.clearRewardStones : undefined;
  const clearRewardTreasureId = settlement.outcome === 'victory' ? settlement.clearRewardTreasureId : undefined;
  const objectiveRewardTreasureId = settlement.objectiveRewardTreasureId;
  const objectiveExpBonusPct = settlement.objectiveExpBonusPct;
  return (
    <div className="ink-modal-mask">
      <div className="ink-modal">
        <div className="settlement-banner">
          <InkAssetImage assetKey={bannerKey} fit="cover" transparent hideLabel />
          <div className="settlement-banner-title">
            <span className="settlement-banner-main">{info}</span>
          </div>
          <button type="button" className="ink-close settlement-banner-close" onClick={closeSettlement} aria-label="关闭">
            ×
          </button>
        </div>
        <div className="ink-modal-body ink-col">
          <section className="ink-modal-section">
            <div className="ink-modal-section-head">
              <h3 className="ink-modal-section-title">归宗录功</h3>
            </div>
            <div className="ink-kv">
              {clearRewardStones !== undefined && (
                <>
                  <span>通关灵石</span>
                  <strong className="settlement-clear-stones">+{clearRewardStones.toLocaleString()} 灵石</strong>
                </>
              )}
              <span>灵石奖励</span>
              <strong
                className="settlement-hero-delta"
                style={{ color: settlement.gained >= 0 ? 'var(--state-success)' : 'var(--state-danger)' }}
              >
                {settlement.gained >= 0 ? '+' : ''}
                {settlement.gained.toLocaleString()}（现有 {settlement.spiritStones.toLocaleString()}
                {bonusStones > 0 ? `，含悬赏 +${bonusStones}` : ''}）
              </strong>
              {objectiveExpBonusPct !== undefined && (
                <>
                  <span>悬赏经验</span>
                  <strong>+{objectiveExpBonusPct}% 悬赏经验</strong>
                </>
              )}
              {settlement.penaltyFreeRetreat && (
                <>
                  <span>返宗</span>
                  <strong>悬赏已达成 · 无损返宗（不扣道心，经验 100%）</strong>
                </>
              )}
              <span>轮次</span>
              <strong>推进至第 {settlement.turnCount} 轮</strong>
            </div>
          </section>

          {fallenMemorials.length > 0 && (
            <section className="ink-modal-section settlement-fallen-section">
              <div className="ink-modal-section-head">
                <h3 className="ink-modal-section-title">本趟陨落先贤（{fallenMemorials.length}）</h3>
              </div>
              <div className="settlement-fallen-list">
                {fallenMemorials.map((record) => (
                  <div key={record.discipleId} className="settlement-fallen-row">
                    <span className="ink-strong">{record.name}</span>
                    <span className="ink-small">
                      {ELEMENT_LABELS[record.element]} · {formatRealmName(record.levelAtDeath)}
                    </span>
                    {record.hasLegacyScroll && <span className="settlement-fallen-tag">传功玉简</span>}
                    {record.legacyWillName && (
                      <span className="settlement-fallen-tag is-will">遗志 · {record.legacyWillName}</span>
                    )}
                    {record.highTierEligible && <span className="settlement-fallen-tag is-high">高阶传承待择</span>}
                  </div>
                ))}
              </div>
              <div className="settlement-fallen-hint">可前往宗门英灵碑查看先贤录与传承</div>
            </section>
          )}

          <section className="ink-modal-section">
            <div className="ink-modal-section-head">
              <h3 className="ink-modal-section-title">获得法宝（{treasureLoot.length}）</h3>
            </div>
            <div className="ink-row wrap" style={{ gap: 6 }}>
              {treasureLoot.map((itemId, index) => {
                const treasure = TREASURES[itemId];
                const iconKey = getTreasureAssetKey(itemId);
                const isClearReward = Boolean(clearRewardTreasureId) && itemId === clearRewardTreasureId
                  && treasureLoot.indexOf(itemId) === index;
                const isObjectiveReward = !isClearReward && Boolean(objectiveRewardTreasureId)
                  && itemId === objectiveRewardTreasureId && treasureLoot.indexOf(itemId) === index;
                return (
                  <span
                    key={`${itemId}-${index}`}
                    className={`ink-trait loot-chip${isClearReward ? ' is-clear-reward' : ''}${isObjectiveReward ? ' is-objective-reward' : ''}`}
                  >
                    {iconKey && <InkAssetImage assetKey={iconKey} fit="contain" transparent hideLabel size="sm" className="loot-icon" />}
                    {treasure?.name ?? itemId}
                    {treasure && (
                      <span className={`settlement-treasure-tier tier-${treasure.tier}`}>
                        {TIER_RANK_LABELS[treasure.tier]}
                      </span>
                    )}
                    {isClearReward && <span className="settlement-clear-tag">通关奖励</span>}
                    {isObjectiveReward && <span className="settlement-clear-tag">悬赏奖励</span>}
                  </span>
                );
              })}
              {treasureLoot.length === 0 && <span className="ink-muted">本趟未获法宝</span>}
            </div>
          </section>

          <section className="ink-modal-section">
            <div className="ink-modal-section-head">
              <h3 className="ink-modal-section-title">古物折石（{relicLoot.length}）</h3>
            </div>
            <div className="ink-row wrap" style={{ gap: 6 }}>
              {relicLoot.map((itemId, index) => {
                const iconKey = getItemAssetKey(itemId);
                const item = ITEMS[itemId];
                const value = item?.refundValue;
                return (
                  <span key={`${itemId}-${index}`} className="ink-trait loot-chip">
                    {iconKey && <InkAssetImage assetKey={iconKey} fit="contain" transparent hideLabel size="sm" className="loot-icon" />}
                    {item?.name ?? TREASURES[itemId]?.name ?? itemId}
                    {value !== undefined && <span className="ink-muted">折算 {value} 灵石</span>}
                  </span>
                );
              })}
              {relicLoot.length === 0 && <span className="ink-muted">无</span>}
            </div>
          </section>

          <section className="ink-modal-section">
            <div className="ink-modal-section-head">
              <h3 className="ink-modal-section-title">本趟心性印记</h3>
              {hasTheater && (
                <button type="button" className="ink-btn" onClick={() => setPhase('theater')}>
                  重播性格特写
                </button>
              )}
            </div>
            {gains.length === 0 ? (
              <span className="ink-muted">本趟无性格变动</span>
            ) : (
              <div className="settlement-trait-list">
                {gains.map((gain) => (
                  <div key={gain.discipleId} className="settlement-trait-gain-row">
                    <div className="settlement-trait-gain-head">
                      <span className="ink-strong">{gain.discipleName}</span>
                      <span className="ink-small">
                        {ELEMENT_LABELS[gain.element]} · 道心 {gain.daoHeart}
                      </span>
                    </div>
                    <div className="ink-row wrap" style={{ gap: 6 }}>
                      {gain.traits.map((item, index) => {
                        const replaced = item.replacedTraitId ? getTrait(item.replacedTraitId) : undefined;
                        return (
                          <span key={`${item.traitId}-${index}`} className="settlement-trait-gain-chip">
                            <TraitBadge traitId={item.traitId} />
                            {item.replacedTraitId && (
                              <span className="ink-muted">替换 {replaced?.name ?? item.replacedTraitId}</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <footer className="settlement-modal-footer">
          <VermilionSealButton
            onClick={() => {
              closeSettlement();
              setScene('sect');
            }}
          >
            返回宗门
          </VermilionSealButton>
        </footer>
      </div>
    </div>
  );
}

/** 返程结算：Phase 1 逐角色性格特写剧场，Phase 2 归宗录功总览 */
export function SettlementModal(): JSX.Element | null {
  const settlement = useGameStore((state) => state.settlement);
  if (!settlement) return null;
  return <SettlementStage key={`${settlement.outcome}-${settlement.turnCount}`} settlement={settlement} />;
}
