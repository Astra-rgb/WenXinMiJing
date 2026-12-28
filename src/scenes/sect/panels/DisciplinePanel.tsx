import { useState } from 'react';
import type { DragEvent } from 'react';
import { useGameStore } from '../../../store/useGameStore';
import { selectRoster } from '../../../store/selectors';
import type {
  DisciplineActivityId,
  DisciplineUpgradeTrackId,
  Disciple,
} from '../../../core/types/common.types';
import {
  DISCIPLINE_ACTIVITIES,
  DISCIPLINE_ACTIVITY_ORDER,
  DISCIPLINE_UPGRADE_TRACKS,
  DISCIPLINE_UPGRADE_TRACK_ORDER,
  getDisciplineCost,
  getDisciplineDiscount,
  getDisciplineNextUpgradeCost,
  getDisciplineUnlockExpandLevel,
  getDisciplineUnlockedCushions,
} from '../../../data/tables/buildings.table';
import { getTrait, type TraitPolarity } from '../../../data/tables/traits.table';
import { resolveAsset } from '../../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../../ui/primitives/InkAssetImage';
import { Tooltip } from '../../../ui/primitives/Tooltip';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';
import { TraitBadge, describeTrait } from '../../../ui/widgets/TraitBadge';
import { UpgradeStepIcon } from '../../../ui/widgets/UpgradeStepIcon';

const DRAG_MIME = 'application/x-wxmj-disciple';
const STEP_NUMERALS = ['一', '二', '三', '四'] as const;

function cushionKey(activity: DisciplineActivityId, slotIndex: number): string {
  return `${activity}:${slotIndex}`;
}

function parseCushionKey(key: string): { activity: DisciplineActivityId; slotIndex: 0 | 1 | 2 } | null {
  const [rawActivity, rawSlot] = key.split(':');
  if (rawActivity !== 'self' && rawActivity !== 'abstain') return null;
  const idx = Number(rawSlot);
  if (idx !== 0 && idx !== 1 && idx !== 2) return null;
  return { activity: rawActivity, slotIndex: idx };
}

/** 戒律院蒲团占用解析：带槽位者按槽位，旧存档无槽位者按顺序顺延占位 */
function resolveOccupants(roster: readonly Disciple[], activity: DisciplineActivityId): (Disciple | null)[] {
  const slots: (Disciple | null)[] = [null, null, null];
  const legacy: Disciple[] = [];
  for (const disciple of roster) {
    if (disciple.status !== 'disciplining') continue;
    if ((disciple.disciplineActivity ?? 'abstain') !== activity) continue;
    const index = disciple.disciplineSlotIndex;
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

/** 戒律院大屏：左栏三线四级独立升级，右栏上部二动作蒲团 + 下部统一性格操作区 */
export function DisciplinePanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const assignDiscipline = useGameStore((state) => state.assignDiscipline);
  const upgradeDisciplineTrack = useGameStore((state) => state.upgradeDisciplineTrack);
  const pushToast = useGameStore((state) => state.pushToast);

  const [pending, setPending] = useState<Record<string, string>>({});
  const [activePendingKey, setActivePendingKey] = useState<string | null>(null);
  const [selectedTrait, setSelectedTrait] = useState<{ kind: TraitPolarity; traitId: string } | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [pickerKey, setPickerKey] = useState<string | null>(null);

  if (!save) return <div className="ink-muted">无存档</div>;

  const stones = save.spiritStones;
  const expandLevel = save.disciplineUpgrades?.expand ?? 0;
  const interiorSrc = resolveAsset('scene.sect_discipline_interior').src;
  const idleDisciples = roster.filter((d) => d.status === 'idle');

  // 过滤已失效或不再空闲的待确认占位
  const validPending: Record<string, string> = {};
  for (const [key, discipleId] of Object.entries(pending)) {
    const candidate = save.disciples[discipleId];
    if (candidate && candidate.status === 'idle') validPending[key] = discipleId;
  }
  const effectiveActiveKey =
    activePendingKey && validPending[activePendingKey]
      ? activePendingKey
      : (Object.keys(validPending)[0] ?? null);
  const activeParsed = effectiveActiveKey ? parseCushionKey(effectiveActiveKey) : null;
  const activeDisciple = effectiveActiveKey ? save.disciples[validPending[effectiveActiveKey]] : undefined;

  const trackSummary = (track: DisciplineUpgradeTrackId, level: number): string => {
    if (track === 'selfDiscount') return `固化费用 -${Math.round(getDisciplineDiscount(level) * 100)}%`;
    if (track === 'abstainDiscount') return `消除费用 -${Math.round(getDisciplineDiscount(level) * 100)}%`;
    return `自律 ${getDisciplineUnlockedCushions('self', level)} 席 · 戒断 ${getDisciplineUnlockedCushions('abstain', level)} 席`;
  };

  const handleDrop = (
    event: DragEvent<HTMLDivElement>,
    activity: DisciplineActivityId,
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
    const nextKey = cushionKey(activity, slotIndex);
    setPickerKey(null);
    setPending((prev) => {
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(prev)) {
        if (value !== discipleId) next[key] = value;
      }
      next[nextKey] = discipleId;
      return next;
    });
    setActivePendingKey(nextKey);
    setSelectedTrait(null);
  };

  const cancelPending = (key: string): void => {
    const remainingKeys = Object.keys(validPending).filter((candidate) => candidate !== key);
    setPickerKey(null);
    setPending((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setActivePendingKey((prev) => (prev === key ? (remainingKeys[0] ?? null) : prev));
    setSelectedTrait(null);
  };

  const activeDef = activeParsed ? DISCIPLINE_ACTIVITIES[activeParsed.activity] : null;
  const activeDiscountLevel = activeParsed
    ? (activeParsed.activity === 'self'
        ? (save.disciplineUpgrades?.selfDiscount ?? 0)
        : (save.disciplineUpgrades?.abstainDiscount ?? 0))
    : 0;
  const activeTraitSlot =
    activeDisciple && selectedTrait
      ? (selectedTrait.kind === 'positive'
          ? activeDisciple.positiveTraits
          : activeDisciple.negativeTraits
        ).find((slot) => slot.id === selectedTrait.traitId && !slot.locked)
      : undefined;
  const activeTraitDef = activeTraitSlot ? getTrait(activeTraitSlot.id) : undefined;
  const activeCost =
    activeParsed && activeTraitDef
      ? getDisciplineCost(activeParsed.activity, activeTraitDef.tier, activeDiscountLevel)
      : null;
  const activeShort = activeCost !== null && stones < activeCost;

  const confirmActive = (): void => {
    if (!effectiveActiveKey || !activeParsed || !activeDef || !activeDisciple || !selectedTrait || !activeTraitDef) {
      return;
    }
    assignDiscipline(
      activeDisciple.id,
      activeDef.action,
      selectedTrait.kind,
      selectedTrait.traitId,
      activeParsed.slotIndex,
    );
    const adopted = useGameStore.getState().save;
    if (adopted?.disciples[activeDisciple.id]?.status === 'disciplining') {
      cancelPending(effectiveActiveKey);
    }
  };

  return (
    <div className="discipline-hall">
      {interiorSrc && (
        <div
          className="discipline-hall-bg"
          style={{ backgroundImage: `url(${interiorSrc})` }}
          aria-hidden="true"
        />
      )}
      <div className="discipline-hall-shade" aria-hidden="true" />

      <section className="discipline-upgrade-col">
        <div className="discipline-upgrade-rows">
          {DISCIPLINE_UPGRADE_TRACK_ORDER.map((trackId) => {
            const def = DISCIPLINE_UPGRADE_TRACKS[trackId];
            const level = save.disciplineUpgrades?.[trackId] ?? 0;
            const nextCost = getDisciplineNextUpgradeCost(trackId, level);
            return (
              <div className="discipline-upgrade-row" key={trackId} data-ui-id={`discipline.upgrade-${trackId}`}>
                <div className="discipline-upgrade-head">
                  <span className="discipline-upgrade-name">{def.name}</span>
                  <span className="discipline-upgrade-stat">{trackSummary(trackId, level)}</span>
                </div>
                <ol className="discipline-step-track">
                  {def.stepLabels.map((label, index) => {
                    const done = index < level;
                    if (index === level && nextCost !== null) {
                      const short = stones < nextCost;
                      return (
                        <li key={index} className={`discipline-step is-next${short ? ' is-short' : ''}`}>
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
                              className="discipline-step-btn"
                              disabled={short}
                              onClick={() => upgradeDisciplineTrack(trackId)}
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
                        <li key={index} className="discipline-step is-done">
                          <Tooltip
                            title={`第${STEP_NUMERALS[index]}阶 · 已修成`}
                            content={<div>已生效：{label}</div>}
                          >
                            <span
                              className="discipline-step-node"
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
                      <li key={index} className="discipline-step is-locked">
                        <Tooltip
                          title={`第${STEP_NUMERALS[index]}阶 · 未解锁`}
                          content={<div>前阶修成后方可解锁查看</div>}
                        >
                          <span
                            className="discipline-step-node"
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

      <section className="discipline-main-col">
        <div className="discipline-cushion-section">
          <div className="discipline-cushion-rows">
            {DISCIPLINE_ACTIVITY_ORDER.map((activity) => {
              const def = DISCIPLINE_ACTIVITIES[activity];
              const unlocked = getDisciplineUnlockedCushions(activity, expandLevel);
              const discountLevel =
                activity === 'self'
                  ? (save.disciplineUpgrades?.selfDiscount ?? 0)
                  : (save.disciplineUpgrades?.abstainDiscount ?? 0);
              const discountPct = Math.round(getDisciplineDiscount(discountLevel) * 100);
              const occupants = resolveOccupants(roster, activity);
              return (
                <div className="discipline-cushion-row" key={activity}>
                  <div className="discipline-activity">
                    <div className="discipline-slot-meta">
                      <span className="discipline-meta-title">{def.name}</span>
                      <span className="discipline-meta-pill is-action">
                        {def.actionLabel}
                        {discountPct > 0 ? ` -${discountPct}%` : ''}
                      </span>
                    </div>
                    <div className="discipline-slot-art discipline-activity-art">
                      <InkAssetImage assetKey={def.iconKey} className="discipline-slot-base" fit="cover" hideLabel />
                    </div>
                  </div>
                  <div className="discipline-cushion-slots">
                    {([0, 1, 2] as const).map((slotIndex) => {
                      const key = cushionKey(activity, slotIndex);
                      const locked = slotIndex >= unlocked;
                      const resident = occupants[slotIndex];
                      const pendingId = validPending[key];
                      const pendingDisciple = pendingId ? save.disciples[pendingId] : undefined;
                      const dragOver = dragOverKey === key;
                      const isSelected = Boolean(pendingDisciple && effectiveActiveKey === key);
                      const stateClass = locked
                        ? ' is-locked'
                        : resident
                          ? ' is-active'
                          : pendingDisciple
                            ? ' is-pending'
                            : ' is-empty';
                      const shownDisciple = resident ?? pendingDisciple;
                      return (
                        <div
                          key={slotIndex}
                          className={`discipline-slot${stateClass}${isSelected ? ' is-selected' : ''}${dragOver && !locked && !resident ? ' is-drag-over' : ''}`}
                          data-ui-id={`discipline.cushion-${activity}-${slotIndex}`}
                          onClick={() => {
                            if (locked || resident) return;
                            if (pendingDisciple) {
                              setActivePendingKey(key);
                              setSelectedTrait(null);
                              setPickerKey(null);
                              return;
                            }
                            if (pickerKey === key) {
                              setPickerKey(null);
                              return;
                            }
                            if (idleDisciples.length === 0) {
                              pushToast('宗内暂无待命弟子', 'warn');
                              return;
                            }
                            setPickerKey(key);
                          }}
                          onDragOver={(event) => {
                            if (locked || resident) return;
                            event.preventDefault();
                            event.dataTransfer.dropEffect = 'move';
                            setDragOverKey(key);
                          }}
                          onDragLeave={() => setDragOverKey((prev) => (prev === key ? null : prev))}
                          onDrop={(event) => handleDrop(event, activity, slotIndex, Boolean(locked || resident))}
                        >
                          <div className="discipline-slot-meta">
                            {locked ? (
                              <>
                                <span className="discipline-meta-title is-muted">
                                  扩建 {getDisciplineUnlockExpandLevel(activity, slotIndex)} 级
                                </span>
                                <span className="discipline-meta-pill is-locked">未启</span>
                              </>
                            ) : resident ? (
                              <>
                                <span className="discipline-meta-title">{resident.name}</span>
                                <span className="discipline-meta-pill is-active">受戒中</span>
                              </>
                            ) : pendingDisciple ? (
                              <>
                                <span className="discipline-meta-title">{pendingDisciple.name}</span>
                                <span className="discipline-meta-pill is-pending">待择性格</span>
                              </>
                            ) : (
                              <>
                                <span className="discipline-meta-title is-muted">空席蒲团</span>
                                <span className="discipline-meta-pill is-empty">点击或拖入</span>
                              </>
                            )}
                          </div>

                          <div className="discipline-slot-art">
                            {shownDisciple ? (
                              <InkAssetImage
                                assetKey={`disciple.${shownDisciple.element}.portrait`}
                                className="discipline-slot-portrait"
                                fit="cover"
                                hideLabel
                              />
                            ) : (
                              <>
                                <InkAssetImage
                                  assetKey="ui.meditation_cushion"
                                  className="discipline-slot-base"
                                  fit="cover"
                                  hideLabel
                                />
                                {locked && (
                                  <span className="discipline-slot-lock">
                                    <InkAssetImage assetKey="ui.trait_lock_seal" transparent hideLabel />
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          {pickerKey === key && !locked && !resident && (
                            <div
                              className="cushion-quick-picker"
                              role="group"
                              aria-label="选择空闲弟子"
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
                                      setPending((prev) => {
                                        const next: Record<string, string> = {};
                                        for (const [k, v] of Object.entries(prev)) {
                                          if (v !== candidate.id) next[k] = v;
                                        }
                                        next[key] = candidate.id;
                                        return next;
                                      });
                                      setActivePendingKey(key);
                                      setSelectedTrait(null);
                                      setPickerKey(null);
                                    }}
                                  >
                                    {candidate.name}
                                  </button>
                                ))
                              )}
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
        </div>

        <div className="discipline-trait-section" data-ui-id="discipline.trait-panel">
          {!activeDisciple || !activeParsed || !activeDef ? (
            <div className="discipline-trait-empty">
              点击空蒲团或拖入弟子以调校心性
            </div>
          ) : (
            <>
              <div className="discipline-trait-head">
                <span className="discipline-trait-target">{activeDisciple.name}</span>
                <span className="discipline-trait-mode">
                  所择戒律：{activeDef.name}（{activeDef.actionLabel}）
                  {activeDiscountLevel > 0 ? ` · 已减费 ${Math.round(getDisciplineDiscount(activeDiscountLevel) * 100)}%` : ''}
                </span>
              </div>

              <div className="discipline-trait-list">
                {(['positive', 'negative'] as const).map((kind) => {
                  const slots = kind === 'positive' ? activeDisciple.positiveTraits : activeDisciple.negativeTraits;
                  return (
                    <div key={kind} className="discipline-trait-group">
                      <div className="discipline-trait-group-title">{kind === 'positive' ? '正面性格' : '负面性格'}</div>
                      {slots.length === 0 ? (
                        <div className="ink-muted">无</div>
                      ) : (
                        <div className="discipline-trait-grid">
                          {slots.map((slot) => {
                            const trait = getTrait(slot.id);
                            if (!trait) return null;
                            const doubleEdged =
                              trait.polarity === 'negative' && trait.tier >= 3 && (trait.flags ?? []).length > 0;
                            const cost = getDisciplineCost(activeParsed.activity, trait.tier, activeDiscountLevel);
                            const isSelected =
                              selectedTrait?.kind === kind && selectedTrait?.traitId === slot.id && !slot.locked;
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                disabled={slot.locked}
                                data-ui-id={`discipline.trait-${slot.id}`}
                                className={`discipline-trait-card${doubleEdged ? ' is-double-edged' : ''}${isSelected ? ' is-selected' : ''}${slot.locked ? ' is-locked' : ''}`}
                                onClick={() => setSelectedTrait({ kind, traitId: slot.id })}
                              >
                                <div className="discipline-trait-card-top">
                                  <TraitBadge traitId={slot.id} locked={slot.locked} />
                                  <span className="discipline-trait-meta">
                                    {trait.tier} 阶 · {slot.locked ? '已固化' : `${cost} 灵石`}
                                  </span>
                                </div>
                                <div className="discipline-trait-desc">{describeTrait(trait).join('；')}</div>
                                {doubleEdged && (
                                  <div className="discipline-trait-warn">双刃负面：附带正面收益，消除前请权衡</div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="discipline-action-bar">
                <div className="discipline-action-summary">
                  {activeTraitDef && activeCost !== null ? (
                    <>
                      <span>
                        已选「{activeTraitDef.name}」 · {activeDef.actionLabel}
                      </span>
                      <span className={`discipline-action-cost${activeShort ? ' is-short' : ''}`}>
                        {activeCost} 灵石{activeShort ? '（灵石不足）' : ''}
                      </span>
                    </>
                  ) : (
                    <span className="ink-muted">请点选上方一条未固化性格</span>
                  )}
                </div>
                <div className="discipline-action-btns">
                  <VermilionSealButton
                    className="discipline-confirm"
                    disabled={!activeTraitDef || activeCost === null || activeShort}
                    onClick={confirmActive}
                  >
                    确定
                  </VermilionSealButton>
                  <button
                    type="button"
                    className="discipline-cancel-btn"
                    aria-label="取消"
                    onClick={() => effectiveActiveKey && cancelPending(effectiveActiveKey)}
                  >
                    ×
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
