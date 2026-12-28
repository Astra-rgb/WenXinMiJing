import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import {
  REALM_PERKS,
  canAttemptBreakthrough,
  formatRealmName,
  getBottleneckForLevel,
  getEligibleWashTreasures,
  getTribulationSuccessRate,
} from '../../modules/disciples/RealmSystem';
import { TREASURES, TREASURE_TIER_BY_ID } from '../../data/tables/treasures.table';
import { TIER_LABELS } from '../../core/constants/taxonomy.constants';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import type { BreakthroughMode } from '../../core/types/common.types';

export interface BreakthroughModalProps {
  discipleId: string;
  onClose: () => void;
}

/** 宗门闭关破境三选一：稳定破境 / 洗髓灵根（含宝库法宝选择）/ 问心雷劫（实时成功率） */
export function BreakthroughModal({ discipleId, onClose }: BreakthroughModalProps): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const attemptBreakthrough = useGameStore((state) => state.attemptBreakthrough);
  const [washTreasureId, setWashTreasureId] = useState<string | null>(null);

  const disciple = save?.disciples[discipleId];
  const eligibleWashTreasures = useMemo(
    () => (save && disciple ? getEligibleWashTreasures(save, disciple) : []),
    [save, disciple],
  );

  useEffect(() => {
    if (washTreasureId && !eligibleWashTreasures.includes(washTreasureId)) {
      setWashTreasureId(null);
    }
  }, [eligibleWashTreasures, washTreasureId]);

  if (!save || !disciple) return null;
  const config = getBottleneckForLevel(disciple.level);
  if (!config) return null;

  const chosenTreasureId = washTreasureId ?? eligibleWashTreasures[0] ?? undefined;
  const checkStable = canAttemptBreakthrough(save, discipleId, 'stable');
  const checkWash = canAttemptBreakthrough(save, discipleId, 'wash_root', chosenTreasureId);
  const checkTribulation = canAttemptBreakthrough(save, discipleId, 'tribulation');
  const tribulationRate = getTribulationSuccessRate(disciple);
  const tribulationPct = Math.round(tribulationRate * 100);
  const hasLuck = disciple.tribulationLuck === true;
  const daoClear = disciple.daoHeart >= 0;
  const perkDef = REALM_PERKS[config.perkId];

  const handleAttempt = (mode: BreakthroughMode): void => {
    const before = useGameStore.getState().save;
    attemptBreakthrough(discipleId, mode, mode === 'wash_root' ? chosenTreasureId : undefined);
    const after = useGameStore.getState().save;
    // 仅当结算已落盘（灵石/经验/状态变化）才关闭弹窗；前置校验失败保留弹窗便于改选
    if (after && after !== before) onClose();
  };

  return (
    <div
      className="ink-modal-mask breakthrough-mask"
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="ink-modal breakthrough-modal" onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span className="breakthrough-head-title">
            闭关破境 · {disciple.name}
            <span className="ink-badge">{formatRealmName(disciple.level)}</span>
            <span className="breakthrough-arrow">→</span>
            <span className="ink-badge breakthrough-target">{config.targetRealmName}</span>
          </span>
          <span className="ink-modal-stones">
            灵石 <strong>{save.spiritStones.toLocaleString()}</strong>
          </span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body breakthrough-body">
          <div className="breakthrough-status-line">
            <span>当前道心 <strong>{disciple.daoHeart}</strong>（{daoClear ? '道心≥0' : '道心为负'}）</span>
            <span>渡劫机缘：<strong>{hasLuck ? '有（+20%）' : '无'}</strong></span>
            <span>经验：<strong>{disciple.exp}</strong></span>
          </div>

          <div className="breakthrough-options">
            <section className="breakthrough-card">
              <header className="breakthrough-card-head">
                <span className="breakthrough-card-title">稳定破境</span>
                <span className="breakthrough-cost">{config.stableCost.toLocaleString()} 灵石</span>
              </header>
              <p className="breakthrough-desc">
                循规蹈矩、水到渠成。必定成功晋入<strong>{config.targetRealmName}</strong>，破境后气血道心全满；不附带破境命格。
              </p>
              <div className="breakthrough-foot">
                {!checkStable.ok && <span className="breakthrough-reason">{checkStable.reason}</span>}
                <VermilionSealButton
                  disabled={!checkStable.ok}
                  onClick={() => handleAttempt('stable')}
                >
                  稳定破境
                </VermilionSealButton>
              </div>
            </section>

            <section className="breakthrough-card">
              <header className="breakthrough-card-head">
                <span className="breakthrough-card-title">洗髓灵根</span>
                <span className="breakthrough-cost">{config.washCost.toLocaleString()} 灵石 + 1 件宝库法宝</span>
              </header>
              <p className="breakthrough-desc">
                以法宝品阶重塑灵根（只升不降），必定成功晋入<strong>{config.targetRealmName}</strong>，破境后气血道心全满。
              </p>
              <div className="breakthrough-treasure-list">
                {eligibleWashTreasures.length === 0 && (
                  <span className="breakthrough-reason">宝库中无品阶不低于当前灵根的法宝</span>
                )}
                {eligibleWashTreasures.map((treasureId) => {
                  const treasure = TREASURES[treasureId];
                  const tier = TREASURE_TIER_BY_ID[treasureId];
                  const selected = chosenTreasureId === treasureId;
                  return (
                    <button
                      key={treasureId}
                      type="button"
                      className={`breakthrough-treasure-btn${selected ? ' is-selected' : ''}`}
                      data-wash-treasure={treasureId}
                      onClick={() => setWashTreasureId(treasureId)}
                    >
                      <span className="breakthrough-treasure-tier">{tier ? TIER_LABELS[tier] : '未知'}</span>
                      <span className="breakthrough-treasure-name">{treasure?.name ?? treasureId}</span>
                    </button>
                  );
                })}
              </div>
              <div className="breakthrough-foot">
                {!checkWash.ok && <span className="breakthrough-reason">{checkWash.reason}</span>}
                <VermilionSealButton
                  disabled={!checkWash.ok}
                  onClick={() => handleAttempt('wash_root')}
                >
                  洗髓破境
                </VermilionSealButton>
              </div>
            </section>

            <section className="breakthrough-card is-tribulation">
              <header className="breakthrough-card-head">
                <span className="breakthrough-card-title">问心雷劫</span>
                <span className="breakthrough-cost">{config.tribulationCost.toLocaleString()} 灵石</span>
              </header>
              <p className="breakthrough-desc">
                以天雷淬炼道基。成功晋入<strong>{config.targetRealmName}</strong>并觉醒破境命格「{perkDef.name}」（{perkDef.effectText}）；
                失败绝不致死：道心 -60、调息 1 回合、经验退回 80%，并获负面性格「渡劫余悸」。
              </p>
              <div className="breakthrough-rate">
                <span className="breakthrough-rate-label">实时成功率</span>
                <strong className="breakthrough-rate-value">{tribulationPct}%</strong>
                <span className="breakthrough-rate-formula">
                  基础 65%{hasLuck ? ' + 渡劫机缘 20%' : ''}{daoClear ? ' + 道心≥0 10%' : ''}（上限 95%）
                </span>
              </div>
              <div className="breakthrough-foot">
                {!checkTribulation.ok && <span className="breakthrough-reason">{checkTribulation.reason}</span>}
                <VermilionSealButton
                  disabled={!checkTribulation.ok}
                  onClick={() => handleAttempt('tribulation')}
                >
                  引雷渡劫
                </VermilionSealButton>
              </div>
            </section>
          </div>

          <div className="breakthrough-note">
            闭关破境仅在宗门闲置且秘境未启时可行；渡劫机缘无论成败均会消耗。
          </div>
        </div>
      </div>
    </div>
  );
}
