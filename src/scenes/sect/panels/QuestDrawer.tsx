import { useEffect, useState } from 'react';
import type { GameSave } from '../../../core/types/save.types';
import { TIER_LABELS } from '../../../core/constants/taxonomy.constants';
import {
  QUEST_BY_ID,
  QUEST_VOLUMES,
  type QuestId,
  type QuestRewardDef,
  type QuestVolumeId,
} from '../../../data/tables/quests.table';
import {
  evaluateAllQuests,
  evaluateQuest,
  isVolumeUnlocked,
} from '../../../modules/quest/QuestSystem';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';
import { useGameStore } from '../../../store/useGameStore';

const VOLUME_NUMERALS: readonly string[] = ['一', '二', '三', '四', '五'];

function formatQuestReward(reward: QuestRewardDef): string {
  const parts: string[] = [];
  if (reward.spiritStones) parts.push(`灵石 +${reward.spiritStones}`);
  if (reward.treasureTier) parts.push(`${TIER_LABELS[reward.treasureTier]}法宝 1 件`);
  if (reward.sealTitle) parts.push(`掌印「${reward.sealTitle}」`);
  return parts.join(' · ');
}

function pickInitialVolume(save: GameSave | null): QuestVolumeId {
  if (!save) return 'vol_1';
  const unlocked = QUEST_VOLUMES.filter((volume) => isVolumeUnlocked(save, volume.id));
  const withClaimable = unlocked.filter((volume) =>
    volume.questIds.some((questId) => evaluateQuest(save, questId).claimable),
  );
  if (withClaimable.length > 0) return withClaimable[withClaimable.length - 1].id;
  const seen = save.questProgress?.seenVolumes ?? [];
  const unseen = unlocked.filter((volume) => !seen.includes(volume.id));
  if (unseen.length > 0) return unseen[unseen.length - 1].id;
  return unlocked[unlocked.length - 1]?.id ?? 'vol_1';
}

/** 问心卷宗宣纸侧抽屉：5 卷页签 + 1 句卷引 + 3 行底边细线清单 + 终卷重温落款 */
export function QuestDrawer({ onClose }: { onClose: () => void }): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const claimQuestReward = useGameStore((state) => state.claimQuestReward);
  const markQuestVolumeSeen = useGameStore((state) => state.markQuestVolumeSeen);
  const setEndingTheaterOpen = useGameStore((state) => state.setEndingTheaterOpen);
  const [activeVolumeId, setActiveVolumeId] = useState<QuestVolumeId>(() => pickInitialVolume(save));

  const activeVolume = QUEST_VOLUMES.find((volume) => volume.id === activeVolumeId) ?? QUEST_VOLUMES[0];
  const volumeUnlocked = save ? isVolumeUnlocked(save, activeVolume.id) : false;

  useEffect(() => {
    if (!save || !volumeUnlocked) return;
    const seen = save.questProgress?.seenVolumes ?? [];
    if (seen.includes(activeVolume.id)) return;
    markQuestVolumeSeen(activeVolume.id);
  }, [save, activeVolume.id, volumeUnlocked, markQuestVolumeSeen]);

  if (!save) return null;

  const evaluations = new Map(evaluateAllQuests(save).map((evaluation) => [evaluation.id, evaluation]));
  const showEndingRecall = activeVolume.id === 'vol_5' && save.endingSeen === true;

  return (
    <aside className="quest-overlay" data-ui-id="sect.quest-drawer" aria-label="问心卷宗">
      <div className="quest-panel">
        <header className="ink-modal-head">
          <span>问心卷宗</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="quest-drawer-body">
          <nav className="quest-tabs" role="tablist" aria-label="五卷卷宗">
            {QUEST_VOLUMES.map((volume, index) => {
              const unlocked = isVolumeUnlocked(save, volume.id);
              const isActive = volume.id === activeVolume.id;
              return (
                <button
                  key={volume.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  disabled={!unlocked}
                  className={`quest-tab${isActive ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}`}
                  data-ui-id={`quest.volume-tab-${volume.id}`}
                  onClick={() => setActiveVolumeId(volume.id)}
                >
                  卷{VOLUME_NUMERALS[index] ?? index + 1}
                </button>
              );
            })}
          </nav>

          <section className="quest-volume" data-ui-id={`quest.volume-${activeVolume.id}`}>
            <div className="quest-volume-title">{activeVolume.title}</div>
            <p className="quest-quote">「{activeVolume.quote}」</p>

            <div className="quest-list">
              {activeVolume.questIds.map((questId: QuestId) => {
                const def = QUEST_BY_ID[questId];
                const evaluation = evaluations.get(questId);
                if (!def || !evaluation) return null;
                const progress = Math.min(evaluation.current, evaluation.target);
                return (
                  <div
                    key={questId}
                    className={`quest-row${evaluation.completed ? ' is-completed' : ''}${evaluation.claimed ? ' is-claimed' : ''}`}
                    data-ui-id={`quest.row-${questId}`}
                  >
                    <div className="quest-row-main">
                      <div className="quest-row-title-line">
                        <span className="quest-row-title">{def.title}</span>
                        {def.isGate && <span className="quest-row-gate">叩关</span>}
                        <span className="quest-row-progress">{progress}/{evaluation.target}</span>
                      </div>
                      <div className="quest-row-desc">{def.desc}</div>
                      <div className="quest-row-reward">赏格：{formatQuestReward(def.reward)}</div>
                    </div>
                    <div className="quest-row-action">
                      {evaluation.claimed ? (
                        <span className="quest-row-done">已领</span>
                      ) : evaluation.claimable ? (
                        <button
                          type="button"
                          className="ink-btn quest-claim-btn"
                          data-ui-id={`quest.btn-claim-${questId}`}
                          onClick={() => claimQuestReward(questId)}
                        >
                          领赏
                        </button>
                      ) : (
                        <span className="quest-row-wait">未完</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {showEndingRecall && (
              <div className="quest-ending-recall" data-ui-id="quest.ending-recall">
                <VermilionSealButton
                  ghost
                  size="sm"
                  className="quest-ending-btn"
                  onClick={() => {
                    setEndingTheaterOpen(true);
                    onClose();
                  }}
                >
                  重温终局落款
                </VermilionSealButton>
              </div>
            )}
          </section>
        </div>
      </div>
    </aside>
  );
}
