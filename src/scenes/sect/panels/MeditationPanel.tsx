import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DragEvent } from 'react';
import { useGameStore } from '../../../store/useGameStore';
import { selectRoster } from '../../../store/selectors';
import type { Disciple, MeditationActivityId } from '../../../core/types/common.types';
import {
  MEDITATION_ACTIVITIES,
  MEDITATION_ACTIVITY_ORDER,
  MEDITATION_UPGRADE_STEPS,
  getMeditationCost,
  getMeditationNextUpgradeCost,
  getMeditationRecovery,
  getMeditationUnlockedCushions,
  type MeditationActivityDef,
  type MeditationUpgradeStepKind,
} from '../../../data/tables/buildings.table';
import { resolveAsset } from '../../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../../ui/primitives/InkAssetImage';
import { Tooltip } from '../../../ui/primitives/Tooltip';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';
import { UpgradeStepIcon } from '../../../ui/widgets/UpgradeStepIcon';

const DRAG_MIME = 'application/x-wxmj-disciple';
const STEP_NUMERALS = ['一', '二', '三', '四', '五', '六'] as const;

function cushionKey(activity: MeditationActivityId, slotIndex: number): string {
  return `${activity}:${slotIndex}`;
}

function stepLabel(kind: MeditationUpgradeStepKind, def: MeditationActivityDef): string {
  if (kind === 'recovery') return `恢复 +${def.recoveryStep}`;
  if (kind === 'discount') return `花费 -${Math.round(def.discountStep * 100)}%`;
  return '蒲团 +1';
}

/** 蒲团占用解析：带槽位者按槽位，旧存档无槽位者按顺序顺延占位 */
function resolveOccupants(roster: readonly Disciple[], activity: MeditationActivityId): (Disciple | null)[] {
  const slots: (Disciple | null)[] = [null, null, null];
  const legacy: Disciple[] = [];
  for (const disciple of roster) {
    if (disciple.status !== 'meditating') continue;
    if ((disciple.meditationActivity ?? 'sit') !== activity) continue;
    const index = disciple.meditationSlotIndex;
    if (typeof index === 'number' && index >= 0 && index <= 2 && !slots[index]) slots[index] = disciple;
    else legacy.push(disciple);
  }
  for (const disciple of legacy) {
    const free = slots.findIndex((slot) => slot === null);
    if (free < 0) break;
    slots[free] = disciple;
  }
  return slots;
}

/** 静心观大屏：左栏三动作六级独立升阶，右栏三行动作图标与蒲团拖入确认 */
export function MeditationPanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const assignMeditation = useGameStore((state) => state.assignMeditation);
  const upgradeMeditationActivity = useGameStore((state) => state.upgradeMeditationActivity);
  const pushToast = useGameStore((state) => state.pushToast);

  const [pending, setPending] = useState<Record<string, string>>({});
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [picker, setPicker] = useState<{
    key: string;
    activity: MeditationActivityId;
    slotIndex: number;
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    if (!picker) return undefined;
    const handlePointerDown = (event: MouseEvent): void => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.cushion-quick-picker')) return;
      if (target?.closest('.meditation-cushion')) return;
      setPicker(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [picker]);

  if (!save) return <div className="ink-muted">无存档</div>;

  const stones = save.spiritStones;
  const interiorSrc = resolveAsset('scene.sect_meditation_interior').src;
  const pendingIds = new Set(Object.values(pending));
  const idleDisciples = roster.filter((disciple) => disciple.status === 'idle' && !pendingIds.has(disciple.id));

  const handleCushionClick = (
    activity: MeditationActivityId,
    slotIndex: number,
    locked: boolean,
    occupied: boolean,
    anchor?: HTMLElement,
  ): void => {
    if (locked || occupied) return;
    const key = cushionKey(activity, slotIndex);
    if (picker?.key === key) {
      setPicker(null);
      return;
    }
    if (idleDisciples.length === 0) {
      pushToast('宗内暂无待命弟子', 'warn');
      return;
    }
    const rect = anchor?.getBoundingClientRect();
    setPicker({
      key,
      activity,
      slotIndex,
      left: rect ? rect.left + rect.width / 2 : (typeof window !== 'undefined' ? window.innerWidth / 2 : 0),
      top: rect ? rect.bottom + 6 : 200,
    });
  };

  const chooseForPending = (activity: MeditationActivityId, slotIndex: number, discipleId: string): void => {
    setPending((prev) => {
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(prev)) {
        if (value !== discipleId) next[key] = value;
      }
      next[cushionKey(activity, slotIndex)] = discipleId;
      return next;
    });
  };

  const handleDrop = (
    event: DragEvent<HTMLDivElement>,
    activity: MeditationActivityId,
    slotIndex: number,
    blocked: boolean,
  ): void => {
    event.preventDefault();
    setDragOverKey(null);
    const discipleId =
      event.dataTransfer.getData(DRAG_MIME) || event.dataTransfer.getData('text/plain');
    if (!discipleId) return;
    const disciple = save.disciples[discipleId];
    if (!disciple) return;
    if (disciple.status !== 'idle') {
      pushToast('仅空闲弟子可入蒲团', 'warn');
      return;
    }
    if (blocked) {
      pushToast('该蒲团尚未解锁或已有弟子', 'warn');
      return;
    }
    setPending((prev) => {
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(prev)) {
        if (value !== discipleId) next[key] = value;
      }
      next[cushionKey(activity, slotIndex)] = discipleId;
      return next;
    });
  };

  const confirmPending = (activity: MeditationActivityId, slotIndex: number, discipleId: string): void => {
    assignMeditation(discipleId, activity, slotIndex as 0 | 1 | 2);
    const adopted = useGameStore.getState().save;
    if (adopted?.disciples[discipleId]?.status === 'meditating') {
      setPending((prev) => {
        const next = { ...prev };
        delete next[cushionKey(activity, slotIndex)];
        return next;
      });
    }
  };

  const cancelPending = (activity: MeditationActivityId, slotIndex: number): void => {
    setPending((prev) => {
      const next = { ...prev };
      delete next[cushionKey(activity, slotIndex)];
      return next;
    });
  };

  return (
    <div className="meditation-hall">
      {interiorSrc && (
        <div
          className="meditation-hall-bg"
          style={{ backgroundImage: `url(${interiorSrc})` }}
          aria-hidden="true"
        />
      )}
      <div className="meditation-hall-shade" aria-hidden="true" />

      <section className="meditation-upgrade-col">
        <div className="meditation-upgrade-rows">
          {MEDITATION_ACTIVITY_ORDER.map((activity) => {
            const def = MEDITATION_ACTIVITIES[activity];
            const level = save.meditationUpgrades?.[activity] ?? 0;
            const recovery = getMeditationRecovery(activity, level);
            const cost = getMeditationCost(activity, level);
            const nextCost = getMeditationNextUpgradeCost(activity, level);
            return (
              <div className="meditation-upgrade-row" key={activity} data-ui-id={`meditation.upgrade-${activity}`}>
                <div className="meditation-upgrade-head">
                  <span className="meditation-upgrade-name">{def.name}</span>
                  <span className="meditation-upgrade-stat">恢复 {recovery} · 花费 {cost}</span>
                </div>
                <ol className="meditation-step-track">
                  {MEDITATION_UPGRADE_STEPS.map((kind, index) => {
                    const done = index < level;
                    const label = stepLabel(kind, def);
                    if (index === level && nextCost !== null) {
                      const short = stones < nextCost;
                      return (
                        <li key={index} className={`meditation-step is-next${short ? ' is-short' : ''}`}>
                          <Tooltip
                            title={`第${STEP_NUMERALS[index]}阶 · 待修`}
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
                              className="meditation-step-btn"
                              disabled={short}
                              onClick={() => upgradeMeditationActivity(activity)}
                              aria-label={`第${STEP_NUMERALS[index]}阶，待修，${label}，消耗 ${nextCost} 灵石`}
                            >
                              <UpgradeStepIcon state="next" />
                            </button>
                          </Tooltip>
                        </li>
                      );
                    }
                    if (done) {
                      return (
                        <li key={index} className="meditation-step is-done">
                          <Tooltip
                            title={`第${STEP_NUMERALS[index]}阶 · 已修成`}
                            content={<div>已生效：{label}</div>}
                          >
                            <span
                              className="meditation-step-node"
                              tabIndex={0}
                              aria-label={`第${STEP_NUMERALS[index]}阶，已修成，${label}`}
                            >
                              <UpgradeStepIcon state="done" />
                            </span>
                          </Tooltip>
                        </li>
                      );
                    }
                    return (
                      <li key={index} className="meditation-step is-locked">
                        <Tooltip
                          title={`第${STEP_NUMERALS[index]}阶 · 未解锁`}
                          content={<div>前阶修成后方可解锁查看</div>}
                        >
                          <span
                            className="meditation-step-node"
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
          })}
        </div>
      </section>

      <section className="meditation-cushion-col">
        <div className="meditation-cushion-rows">
          {MEDITATION_ACTIVITY_ORDER.map((activity) => {
            const def = MEDITATION_ACTIVITIES[activity];
            const level = save.meditationUpgrades?.[activity] ?? 0;
            const unlocked = getMeditationUnlockedCushions(level);
            const recovery = getMeditationRecovery(activity, level);
            const cost = getMeditationCost(activity, level);
            const occupants = resolveOccupants(roster, activity);
            return (
              <div className="meditation-cushion-row" key={activity}>
                <div className="meditation-activity">
                  <div className="meditation-cushion-meta">
                    <span className="meditation-meta-title">{def.name}</span>
                    <span className="meditation-meta-pill is-recovery">道心 +{recovery}</span>
                  </div>
                  <div className="meditation-cushion-art meditation-activity-art">
                    <InkAssetImage assetKey={def.iconKey} className="meditation-cushion-base" fit="cover" hideLabel />
                  </div>
                </div>
                <div className="meditation-cushion-slots">
                  {[0, 1, 2].map((slotIndex) => {
                    const key = cushionKey(activity, slotIndex);
                    const locked = slotIndex >= unlocked;
                    const resident = occupants[slotIndex];
                    const pendingId = pending[key];
                    const pendingDisciple = pendingId ? save.disciples[pendingId] : undefined;
                    const dragOver = dragOverKey === key;
                    const stateClass = locked
                      ? ' is-locked'
                      : resident
                        ? ' is-active'
                        : pendingDisciple
                          ? ' is-pending'
                          : ' is-empty';
                    const pendingShort = Boolean(pendingDisciple) && stones < cost;
                    const shownDisciple = resident ?? pendingDisciple;
                    const clickableCushion = !locked && !resident;
                    return (
                      <div
                        key={slotIndex}
                        className={`meditation-cushion${stateClass}${dragOver && !locked && !resident ? ' is-drag-over' : ''}`}
                        data-ui-id={`meditation.cushion-${activity}-${slotIndex}`}
                        role={clickableCushion ? 'button' : undefined}
                        tabIndex={clickableCushion ? 0 : undefined}
                        aria-label={clickableCushion ? `${def.name} 空席蒲团，点击选择待命弟子` : undefined}
                        aria-expanded={clickableCushion ? picker?.key === key : undefined}
                        onKeyDown={(event) => {
                          if (!clickableCushion) return;
                          if (event.key !== 'Enter' && event.key !== ' ') return;
                          event.preventDefault();
                          handleCushionClick(activity, slotIndex, locked, Boolean(resident), event.currentTarget);
                        }}
                        onDragOver={(event) => {
                          if (locked || resident) return;
                          event.preventDefault();
                          event.dataTransfer.dropEffect = 'move';
                          setDragOverKey(key);
                        }}
                        onDragLeave={() => setDragOverKey((prev) => (prev === key ? null : prev))}
                        onDrop={(event) => handleDrop(event, activity, slotIndex, Boolean(locked || resident))}
                        onClick={(event) => handleCushionClick(activity, slotIndex, locked, Boolean(resident), event.currentTarget)}
                      >
                        <div className="meditation-cushion-meta">
                          {locked ? (
                            <>
                              <span className="meditation-meta-title is-muted">
                                {slotIndex === 1 ? '3 级解锁' : '6 级解锁'}
                              </span>
                              <span className="meditation-meta-pill is-locked">未启</span>
                            </>
                          ) : resident ? (
                            <>
                              <span className="meditation-meta-title">{resident.name}</span>
                              <span className="meditation-meta-pill is-active">静心疗养中</span>
                            </>
                          ) : pendingDisciple ? (
                            <>
                              <span className="meditation-meta-title">{pendingDisciple.name}</span>
                              <span className={`meditation-meta-pill is-cost${pendingShort ? ' is-short' : ''}`}>
                                {cost} 灵石{pendingShort ? ' · 不足' : ''}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="meditation-meta-title is-muted">空席蒲团</span>
                              <span className="meditation-meta-pill is-empty">点击或拖入</span>
                            </>
                          )}
                        </div>

                        <div className="meditation-cushion-art">
                          {shownDisciple ? (
                            <InkAssetImage
                              assetKey={`disciple.${shownDisciple.element}.portrait`}
                              className="meditation-cushion-portrait"
                              fit="cover"
                              hideLabel
                            />
                          ) : (
                            <>
                              <InkAssetImage
                                assetKey="ui.meditation_cushion"
                                className="meditation-cushion-base"
                                fit="cover"
                                hideLabel
                              />
                              {locked && (
                                <span className="meditation-cushion-lock">
                                  <InkAssetImage assetKey="ui.trait_lock_seal" transparent hideLabel />
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        {pendingDisciple && !resident && (
                          <div
                            className="meditation-cushion-actions"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <VermilionSealButton
                              className="meditation-confirm"
                              disabled={pendingShort}
                              onClick={() => confirmPending(activity, slotIndex, pendingDisciple.id)}
                            >
                              确定
                            </VermilionSealButton>
                            <button
                              type="button"
                              className="meditation-cushion-cancel"
                              aria-label="取消"
                              onClick={() => cancelPending(activity, slotIndex)}
                            >
                              ×
                            </button>
                          </div>
                        )}

                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <p className="meditation-col-foot">确定后即扣除灵石并进入疗养，秘境返程结算时按所择动作恢复道心。</p>
      </section>

      {picker && (() => {
        const pickerSlot = picker.slotIndex;
        const pickerLocked = pickerSlot >= getMeditationUnlockedCushions(save.meditationUpgrades?.[picker.activity] ?? 0);
        const pickerOccupants = resolveOccupants(roster, picker.activity);
        if (pickerLocked || pickerOccupants[pickerSlot]) return null;
        const node = (
          <div
            className="cushion-quick-picker is-floating"
            role="group"
            aria-label="选择空闲弟子"
            style={{ left: picker.left, top: picker.top, zIndex: 500 }}
            onClick={(event) => event.stopPropagation()}
          >
            {idleDisciples.length === 0 ? (
              <span className="cushion-quick-picker-empty">宗内暂无待命弟子</span>
            ) : (
              idleDisciples.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  className="cushion-quick-picker-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    chooseForPending(picker.activity, picker.slotIndex, candidate.id);
                    setPicker(null);
                  }}
                >
                  {candidate.name}
                </button>
              ))
            )}
          </div>
        );
        return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
      })()}
    </div>
  );
}
