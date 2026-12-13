import { useGameStore } from '../../store/useGameStore';
import {
  OBJECTIVE_TEXT,
  TIER_LEVEL_TEXT,
  TIER_NAMES,
  TIER_REWARD_TEXT,
  prepPartyLegal,
  selectRoster,
  selectRosterCap,
  spiritRootLabelOf,
  tierUnlocked,
  unlockProgress,
} from '../../store/selectors';
import { canEnterTier } from '../../modules/sect/SectManager';
import { initialMiasmaForTier } from '../../modules/expedition/MiasmaSystem';
import { getMiasmaTier } from '../../modules/expedition/MiasmaSystem';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { InkCanvasLayer } from '../../vfx/InkCanvasLayer';
import { DiscipleCard } from '../../ui/widgets/DiscipleCard';
import { DisciplePanel } from './DisciplePanel';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import type { ExpeditionTier } from '../../core/types/common.types';

const MAP_POSITIONS: { tier: ExpeditionTier; left: string; top: string }[] = [
  { tier: 'outer', left: '12%', top: '54%' },
  { tier: 'deep', left: '38%', top: '26%' },
  { tier: 'abyss', left: '64%', top: '48%' },
  { tier: 'ancient', left: '82%', top: '18%' },
];

/** 出征整备：大地图选本 + 左栏详情 + 1–4 号位 + 右栏内门名单 + 右下「战前准备」 */
export function ExpeditionPrepScene(): JSX.Element {
  const store = useGameStore();
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const cap = useGameStore(selectRosterCap);
  const prep = useGameStore((state) => state.prep);
  const setPrepTier = useGameStore((state) => state.setPrepTier);
  const togglePrepParty = useGameStore((state) => state.togglePrepParty);
  const swapPrepParty = useGameStore((state) => state.swapPrepParty);
  const enterShop = useGameStore((state) => state.enterShop);
  const setScene = useGameStore((state) => state.setScene);
  const selectedDiscipleId = useGameStore((state) => state.selectedDiscipleId);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const legal = useGameStore(prepPartyLegal);

  if (!save) {
    return (
      <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
        <VermilionSealButton onClick={() => setScene(SCENE_IDS.title)}>返回主菜单</VermilionSealButton>
      </div>
    );
  }

  const tier = prep.tier;
  const miasma = initialMiasmaForTier(tier);
  const miasmaTier = getMiasmaTier(miasma);
  const slots = [0, 1, 2, 3];

  return (
    <div className="wxmj-scene">
      <InkCanvasLayer opacity={0.4} />
      <div className="wxmj-scene-body">
        <div className="ink-topbar">
          <VermilionSealButton ghost onClick={() => setScene(SCENE_IDS.sect)}>
            返回宗门
          </VermilionSealButton>
          <span className="ink-topbar-spacer" />
          <span className="ink-stat">
            灵石 <strong>{save.spiritStones.toLocaleString()}</strong>
          </span>
        </div>

        <div className="ink-row" style={{ alignItems: 'stretch', gap: 14 }}>
          <div style={{ width: 232 }}>
            <div className="ink-panel" style={{ height: '100%' }}>
              <header className="ink-panel-head">秘境详情</header>
              <div className="ink-panel-body ink-col tight">
                <div className="ink-strong">{TIER_NAMES[tier]}</div>
                <div className="ink-kv">
                  <span>适用</span>
                  <strong>{TIER_LEVEL_TEXT[tier]}</strong>
                  <span>初始迷障</span>
                  <strong>
                    {miasma}/100 · {miasmaTier.label}
                  </strong>
                  <span>任务</span>
                  <strong>{OBJECTIVE_TEXT[prep.tier === 'outer' ? 'slay_elite' : 'explore']}</strong>
                  <span>奖励</span>
                  <strong>{TIER_REWARD_TEXT[tier]}</strong>
                  <span>解锁</span>
                  <strong>{unlockProgress(store, tier)}</strong>
                </div>
                <div className="ink-muted">初始迷障档位决定入场环境词条，可在探索中靠破障珠压回清朗。</div>
                <div className="ink-divider" />
                <div className="ink-muted">编队 {prep.partyIds.length}/4 · {legal ? '满足出战条件' : '需 1–4 人且等级合规'}</div>
              </div>
            </div>
          </div>

          <div className="ink-grow ink-col" style={{ gap: 12 }}>
            <div style={{ position: 'relative', minHeight: 260, border: '1px solid #c9c2b4', borderRadius: 3, background: 'rgba(250,247,239,0.72)' }}>
              <div className="ink-small" style={{ position: 'absolute', left: 10, top: 8, color: '#8a8478' }}>秘境大地图（点击地标选本）</div>
              {MAP_POSITIONS.map((position) => {
                const unlocked = tierUnlocked(store, position.tier);
                const active = position.tier === tier;
                return (
                  <button
                    key={position.tier}
                    type="button"
                    className={`ink-btn${active ? ' active' : ''}`}
                    style={{
                      position: 'absolute',
                      left: position.left,
                      top: position.top,
                      flexDirection: 'column',
                      gap: 0,
                      opacity: unlocked ? 1 : 0.5,
                      padding: '6px 12px',
                    }}
                    onClick={() => unlocked && setPrepTier(position.tier)}
                    disabled={!unlocked}
                  >
                    <span>{TIER_NAMES[position.tier]}</span>
                    <span className="ink-small" style={{ color: '#8a8478' }}>
                      {unlocked ? TIER_LEVEL_TEXT[position.tier] : '墨雾锁印 · 前档通关 2 次解锁'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="ink-panel">
              <header className="ink-panel-head">
                <span>1–4 号位线性站位</span>
                <span className="ink-panel-sub">拖拽换序 · 点击弟子开面板</span>
              </header>
              <div className="ink-panel-body">
                <div className="ink-party-row">
                  {slots.map((index) => {
                    const discipleId = prep.partyIds[index];
                    const disciple = discipleId ? save.disciples[discipleId] : undefined;
                    const illegal = disciple ? !canEnterTier(save, tier, [disciple.id]) : false;
                    return (
                      <div
                        key={index}
                        className={`ink-slot-card${disciple ? ' filled' : ''}${illegal ? ' illegal' : ''}`}
                        draggable={Boolean(disciple)}
                        onDragStart={(event) => {
                          event.dataTransfer.setData('text/plain', String(index));
                        }}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          const from = Number(event.dataTransfer.getData('text/plain'));
                          if (!Number.isNaN(from)) swapPrepParty(from, index);
                        }}
                        onClick={() => disciple && openDisciplePanel(disciple.id)}
                      >
                        <div className="ink-small">{4 - index} 号位</div>
                        {disciple ? (
                          <>
                            <div className="ink-strong">{disciple.name}</div>
                            <div className="ink-small">{spiritRootLabelOf(disciple)} · Lv.{disciple.level}</div>
                            {illegal && <div className="ink-small" style={{ color: '#8f3229' }}>等级不合规</div>}
                            <button
                              type="button"
                              className="ink-btn"
                              style={{ marginTop: 4, padding: '2px 8px', minHeight: 24, fontSize: 11 }}
                              onClick={(event) => {
                                event.stopPropagation();
                                togglePrepParty(disciple.id);
                              }}
                            >
                              移出
                            </button>
                          </>
                        ) : (
                          <div className="ink-small" style={{ color: '#b6b0a6' }}>空缺</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="ink-roster">
            <div className="ink-panel">
              <header className="ink-panel-head">
                <span>内门弟子 ({roster.length}/{cap})</span>
              </header>
              <div className="ink-panel-body">
                <div className="ink-roster-list">
                  {roster.map((disciple) => {
                    const illegal = !canEnterTier(save, tier, [disciple.id]);
                    const selected = prep.partyIds.includes(disciple.id);
                    return (
                      <div key={disciple.id} className="ink-col tight">
                        <DiscipleCard disciple={disciple} illegal={illegal} active={selected} onClick={() => openDisciplePanel(disciple.id)} />
                        <button
                          type="button"
                          className={`ink-btn${selected ? ' active' : ''}`}
                          disabled={illegal || disciple.status !== 'idle'}
                          onClick={() => togglePrepParty(disciple.id)}
                        >
                          {selected ? '已选定 · 移出' : '上阵 / 选定'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
              <VermilionSealButton disabled={!legal} onClick={() => enterShop()}>
                战前准备
              </VermilionSealButton>
            </div>
          </div>
        </div>
      </div>

      {selectedDiscipleId && <DisciplePanel discipleId={selectedDiscipleId} />}
    </div>
  );
}
