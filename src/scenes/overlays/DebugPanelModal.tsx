import { useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import type { DebugSyncCombatDiscipleOptions } from '../../store/slices/combat.slice';
import {
  ELEMENT_LABELS,
  SPIRIT_ROOT_RANGES,
  TIER_LABELS,
} from '../../core/constants/taxonomy.constants';
import { DAO_HEART_MAX, DAO_HEART_MIN, ELEMENTS, SKILL_MAX_LEVEL } from '../../core/constants/combat.constants';
import type { Disciple, ElementType, ExpeditionTier, QualityTier } from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { TREASURE_LIST, TREASURES } from '../../data/tables/treasures.table';
import { SKILL_LIST } from '../../data/tables/skills.table';
import { TRAIT_LIST, TRAITS } from '../../data/tables/traits.table';
import { ITEM_LIST } from '../../data/tables/items.table';
import { createDisciple } from '../../modules/disciples/DiscipleFactory';
import { formatRealmName } from '../../modules/disciples/RealmSystem';
import { clamp } from '../../core/utils/math';
import type { MapNode } from '../../core/types/common.types';

type DebugTab = 'global' | 'disciple' | 'gear' | 'trait_combat';

const TIERS: readonly QualityTier[] = ['huang', 'xuan', 'di', 'tian'];
const EXPEDITION_TIERS: readonly ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];
const STATUS_LABELS: Record<Disciple['status'], string> = {
  idle: '闲置',
  meditating: '疗养中',
  disciplining: '受戒中',
  dead: '阵亡',
};

const MAP_NODE_TYPE_LABELS: Record<MapNode['type'], string> = {
  start: '起点',
  battle: '妖氛',
  miniboss: '煞敌',
  elite: '精英',
  chest: '古匣',
  camp: '山石歇处',
  shop: '宝肆',
  event: '奇遇',
};

const DEBUG_QUICK_JUMP_TYPES: readonly { target: string; label: string; type: MapNode['type'] }[] = [
  { target: 'n0', label: '入画口', type: 'start' },
  { target: 'type:battle', label: '首个妖氛', type: 'battle' },
  { target: 'type:event', label: '首个奇遇', type: 'event' },
  { target: 'type:chest', label: '首个古匣', type: 'chest' },
  { target: 'type:shop', label: '首个商店', type: 'shop' },
  { target: 'type:camp', label: '首个山石歇处', type: 'camp' },
  { target: 'type:miniboss', label: '首个煞敌', type: 'miniboss' },
  { target: 'n19', label: '终局首领', type: 'elite' },
];

/** 内置全参数调试面板（F3 / 按钮呼出）：实时调整灵石、等级、灵根、属性、法宝、技能、性格与战斗状态 */
export function DebugPanelModal(): JSX.Element | null {
  const debugOpen = useGameStore((state) => state.debugOpen);
  const setDebugOpen = useGameStore((state) => state.setDebugOpen);
  const save = useGameStore((state) => state.save);
  const adoptSave = useGameStore((state) => state.adoptSave);
  const combat = useGameStore((state) => state.combat);
  const pushToast = useGameStore((state) => state.pushToast);
  const debugJumpToNode = useGameStore((state) => state.debugJumpToNode);
  const debugApplyCombatDaoHeart = useGameStore((state) => state.debugApplyCombatDaoHeart);
  const debugSyncCombatDisciple = useGameStore((state) => state.debugSyncCombatDisciple);
  const debugPatchCombatUnit = useGameStore((state) => state.debugPatchCombatUnit);

  const [tab, setTab] = useState<DebugTab>('global');
  const [selectedDiscipleId, setSelectedDiscipleId] = useState<string>('');
  const [addTreasureId, setAddTreasureId] = useState<string>(TREASURE_LIST[0]?.id ?? 'treasure_001');
  const [addTraitId, setAddTraitId] = useState<string>(TRAIT_LIST[0]?.id ?? 'pos_001');
  const [addItemId, setAddItemId] = useState<string>(ITEM_LIST[0]?.id ?? 'food');
  const [jumpTriggerEvent, setJumpTriggerEvent] = useState(false);
  const [debugUnitId, setDebugUnitId] = useState('');

  if (!debugOpen) return null;

  const disciples = save ? Object.values(save.disciples) : [];
  const combatDisciples = combat
    ? combat.units.filter((unit) => unit.originalFaction === 'player')
    : [];
  const inCombatIds = new Set(combatDisciples.map((unit) => unit.sourceId));
  const defaultCombatDiscipleId = combat
    ? (combat.units.find((unit) => unit.unitId === combat.activeUnitId && unit.originalFaction === 'player')?.sourceId
      ?? combatDisciples[0]?.sourceId)
    : undefined;
  const activeDisciple = disciples.find((d) => d.id === selectedDiscipleId)
    ?? (defaultCombatDiscipleId ? disciples.find((d) => d.id === defaultCombatDiscipleId) : undefined)
    ?? disciples[0];
  const liveCombatUnit = activeDisciple && combat
    ? combat.units.find((unit) => unit.originalFaction === 'player' && unit.sourceId === activeDisciple.id)
    : undefined;
  const liveCombatStats = liveCombatUnit && combat ? combat.stats[liveCombatUnit.unitId] : undefined;
  const activeCombatUnit = combatDisciples.find((unit) => unit.unitId === debugUnitId) ?? combatDisciples[0];

  const updateSave = (mutator: (draft: GameSave) => GameSave): void => {
    if (!save) return;
    adoptSave(mutator(save));
  };

  const patchDisciple = (
    discipleId: string,
    updater: (d: Disciple) => Disciple,
    syncOptions?: DebugSyncCombatDiscipleOptions,
  ): void => {
    updateSave((s) => {
      const target = s.disciples[discipleId];
      if (!target) return s;
      return {
        ...s,
        disciples: {
          ...s.disciples,
          [discipleId]: updater(target),
        },
      };
    });
    if (useGameStore.getState().combat) {
      debugSyncCombatDisciple(discipleId, syncOptions);
    }
  };

  const handleAddDisciple = (element: ElementType): void => {
    updateSave((s) => {
      const created = createDisciple(element, (s.rngSeed + Object.keys(s.disciples).length + 7) >>> 0);
      const id = `debug_${element}_${Date.now().toString(36).slice(-4)}`;
      const disciple: Disciple = {
        ...created.nextState,
        id,
        name: `${ELEMENT_LABELS[element]}修·试${Object.keys(s.disciples).length + 1}`,
      };
      setSelectedDiscipleId(id);
      return {
        ...s,
        rngSeed: created.rngState,
        disciples: { ...s.disciples, [id]: disciple },
      };
    });
    pushToast('已生成测试弟子');
  };

  return (
    <div className="ink-modal-mask" onClick={() => setDebugOpen(false)}>
      <div className="ink-modal debug-modal" onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span>调试面板 · 全游戏参数实时修改（F3）</span>
          <button type="button" className="ink-close" onClick={() => setDebugOpen(false)} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="ink-modal-body ink-col">
          {!save ? (
            <div className="ink-muted">当前尚未开宗读档，请先在主菜单「继续问心」或「新开宗门」。</div>
          ) : (
            <>
              <div className="debug-tabs">
                {([
                  ['global', '宗门与全局'],
                  ['disciple', '弟子属性与灵根'],
                  ['gear', '法宝与技能'],
                  ['trait_combat', '性格与战斗'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`ink-btn is-sm${tab === id ? ' active' : ''}`}
                    onClick={() => setTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === 'global' && (
                <div className="debug-scroll ink-col">
                  <div className="ink-subcard">
                    <div className="ink-section-title">资源与轮次</div>
                    <div className="debug-grid">
                      <label className="debug-field">
                        <span>宗门灵石</span>
                        <input
                          type="number"
                          value={save.spiritStones}
                          onChange={(e) => updateSave((s) => ({ ...s, spiritStones: Math.max(0, Math.round(Number(e.target.value) || 0)) }))}
                        />
                      </label>
                      <label className="debug-field">
                        <span>当前轮次</span>
                        <input
                          type="number"
                          min={0}
                          value={save.turnCount}
                          onChange={(e) => updateSave((s) => ({ ...s, turnCount: Math.max(0, Math.round(Number(e.target.value) || 0)) }))}
                        />
                      </label>
                    </div>
                    <div className="ink-row wrap" style={{ gap: 6 }}>
                      {[1000, 10000, 100000].map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          className="ink-btn is-sm"
                          onClick={() => updateSave((s) => ({ ...s, spiritStones: s.spiritStones + delta }))}
                        >
                          +{delta.toLocaleString()} 灵石
                        </button>
                      ))}
                      <button
                        type="button"
                        className="ink-btn is-sm"
                        onClick={() => updateSave((s) => ({ ...s, spiritStones: 0 }))}
                      >
                        灵石清零
                      </button>
                    </div>
                  </div>

                  <div className="ink-subcard">
                    <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                      <span className="ink-section-title" style={{ marginBottom: 0 }}>秘境通关解锁进度</span>
                      <button
                        type="button"
                        className="ink-btn is-sm"
                        onClick={() =>
                          updateSave((s) => ({
                            ...s,
                            completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 2 },
                          }))
                        }
                      >
                        一键解锁全部秘境
                      </button>
                    </div>
                    <div className="debug-grid-4">
                      {EXPEDITION_TIERS.map((tier) => (
                        <label key={tier} className="debug-field">
                          <span>{tier} 通关</span>
                          <input
                            type="number"
                            min={0}
                            value={save.completedRunsByTier[tier]}
                            onChange={(e) =>
                              updateSave((s) => ({
                                ...s,
                                completedRunsByTier: { ...s.completedRunsByTier, [tier]: Math.max(0, Math.round(Number(e.target.value) || 0)) },
                              }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="ink-subcard">
                    <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                      <span className="ink-section-title" style={{ marginBottom: 0 }}>五大建筑升级轨</span>
                      <button
                        type="button"
                        className="ink-btn is-sm"
                        onClick={() =>
                          updateSave((s) => ({
                            ...s,
                            buildings: { meditation: 5, discipline: 5, forge: 5, library: 5, courtyard: 5 },
                            meditationUpgrades: { sit: 6, tea: 6, inquire: 6 },
                            disciplineUpgrades: { selfDiscount: 4, abstainDiscount: 4, expand: 4 },
                            forgeUpgrades: { spiritDiscount: 4, hpDiscount: 4 },
                            libraryUpgrades: { learnDiscount: 4, upgradeDiscount: 4 },
                            courtyardUpgrades: { refreshCount: 4, rosterCap: 4, highTierRate: 4 },
                          }))
                        }
                      >
                        一键全建筑满级
                      </button>
                    </div>
                    <div className="debug-grid-3">
                      {(['sit', 'tea', 'inquire'] as const).map((k) => (
                        <label key={k} className="debug-field">
                          <span>静心·{k} (0–6)</span>
                          <input
                            type="number"
                            min={0}
                            max={6}
                            value={save.meditationUpgrades[k]}
                            onChange={(e) =>
                              updateSave((s) => ({
                                ...s,
                                meditationUpgrades: { ...s.meditationUpgrades, [k]: clamp(Math.round(Number(e.target.value) || 0), 0, 6) },
                              }))
                            }
                          />
                        </label>
                      ))}
                      {(['selfDiscount', 'abstainDiscount', 'expand'] as const).map((k) => (
                        <label key={k} className="debug-field">
                          <span>戒律·{k} (0–4)</span>
                          <input
                            type="number"
                            min={0}
                            max={4}
                            value={save.disciplineUpgrades[k]}
                            onChange={(e) =>
                              updateSave((s) => ({
                                ...s,
                                disciplineUpgrades: { ...s.disciplineUpgrades, [k]: clamp(Math.round(Number(e.target.value) || 0), 0, 4) },
                              }))
                            }
                          />
                        </label>
                      ))}
                      {(['spiritDiscount', 'hpDiscount'] as const).map((k) => (
                        <label key={k} className="debug-field">
                          <span>炼器·{k} (0–4)</span>
                          <input
                            type="number"
                            min={0}
                            max={4}
                            value={save.forgeUpgrades[k]}
                            onChange={(e) =>
                              updateSave((s) => ({
                                ...s,
                                forgeUpgrades: { ...s.forgeUpgrades, [k]: clamp(Math.round(Number(e.target.value) || 0), 0, 4) },
                              }))
                            }
                          />
                        </label>
                      ))}
                      {(['learnDiscount', 'upgradeDiscount'] as const).map((k) => (
                        <label key={k} className="debug-field">
                          <span>藏经·{k} (0–4)</span>
                          <input
                            type="number"
                            min={0}
                            max={4}
                            value={save.libraryUpgrades[k]}
                            onChange={(e) =>
                              updateSave((s) => ({
                                ...s,
                                libraryUpgrades: { ...s.libraryUpgrades, [k]: clamp(Math.round(Number(e.target.value) || 0), 0, 4) },
                              }))
                            }
                          />
                        </label>
                      ))}
                      {(['refreshCount', 'rosterCap', 'highTierRate'] as const).map((k) => (
                        <label key={k} className="debug-field">
                          <span>前院·{k} (0–4)</span>
                          <input
                            type="number"
                            min={0}
                            max={4}
                            value={save.courtyardUpgrades[k]}
                            onChange={(e) =>
                              updateSave((s) => ({
                                ...s,
                                courtyardUpgrades: { ...s.courtyardUpgrades, [k]: clamp(Math.round(Number(e.target.value) || 0), 0, 4) },
                              }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  {save.activeExpedition && (
                    <div className="ink-subcard">
                      <div className="ink-section-title">秘境探索参数</div>
                      <div className="debug-grid">
                        <label className="debug-field">
                          <span>当前迷障 (0–100)</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={save.activeExpedition.miasma}
                            onChange={(e) =>
                              updateSave((s) =>
                                s.activeExpedition
                                  ? { ...s, activeExpedition: { ...s.activeExpedition, miasma: clamp(Math.round(Number(e.target.value) || 0), 0, 100) } }
                                  : s,
                              )
                            }
                          />
                        </label>
                        <div className="debug-field">
                          <span>添加物品到行囊</span>
                          <div className="ink-row" style={{ gap: 6 }}>
                            <select value={addItemId} onChange={(e) => setAddItemId(e.target.value)}>
                              {ITEM_LIST.map((it) => (
                                <option key={it.id} value={it.id}>{it.name}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="ink-btn is-sm"
                              onClick={() => {
                                const def = ITEM_LIST.find((it) => it.id === addItemId);
                                if (!def) return;
                                updateSave((s) => {
                                  if (!s.activeExpedition) return s;
                                  const nextPack = [...s.activeExpedition.backpack, { itemId: def.id, kind: def.kind, quantity: def.stackLimit }];
                                  return { ...s, activeExpedition: { ...s.activeExpedition, backpack: nextPack } };
                                });
                              }}
                            >
                              +1 组
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="ink-subcard">
                    <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                      <span className="ink-section-title" style={{ marginBottom: 0 }}>秘境节点直达</span>
                      <span className="ink-muted">
                        当前：{save.activeExpedition ? save.activeExpedition.currentNodeId : '未出征'}
                      </span>
                    </div>
                    <label className="wxmj-dev-check" style={{ marginBottom: 6 }}>
                      <input
                        type="checkbox"
                        checked={jumpTriggerEvent}
                        onChange={(e) => setJumpTriggerEvent(e.target.checked)}
                      />
                      直达并触发事件
                    </label>
                    <div className="debug-node-grid">
                      {save.activeExpedition
                        ? Object.values(save.activeExpedition.nodes)
                            .sort((a, b) => (a.layer - b.layer) || ((a.lane ?? 0) - (b.lane ?? 0)) || a.id.localeCompare(b.id))
                            .map((node) => (
                              <button
                                key={node.id}
                                type="button"
                                className={`debug-node-chip is-${node.type}${save.activeExpedition?.currentNodeId === node.id ? ' active' : ''}`}
                                title={`第 ${node.layer} 层 · ${MAP_NODE_TYPE_LABELS[node.type]}`}
                                onClick={() => {
                                  const ok = debugJumpToNode(node.id, jumpTriggerEvent);
                                  if (!ok) pushToast(`${node.id} 跳转失败`, 'warn');
                                  else if (jumpTriggerEvent) setDebugOpen(false);
                                }}
                              >
                                <span className="debug-node-id">L{node.layer}·{node.id}</span>
                                <span className="debug-node-type">{MAP_NODE_TYPE_LABELS[node.type]}</span>
                              </button>
                            ))
                        : DEBUG_QUICK_JUMP_TYPES.map((item) => (
                            <button
                              key={item.target}
                              type="button"
                              className={`debug-node-chip is-${item.type}`}
                              title={`自动出征并直达：${item.label}`}
                              onClick={() => {
                                const ok = debugJumpToNode(item.target, jumpTriggerEvent);
                                if (!ok) pushToast(`${item.label} 跳转失败`, 'warn');
                                else if (jumpTriggerEvent) setDebugOpen(false);
                              }}
                            >
                              <span className="debug-node-id">{item.label}</span>
                              <span className="debug-node-type">{MAP_NODE_TYPE_LABELS[item.type]}</span>
                            </button>
                          ))}
                    </div>
                    <div className="ink-muted" style={{ marginTop: 6, fontSize: 12 }}>
                      {save.activeExpedition
                        ? `当前秘境共 ${Object.keys(save.activeExpedition.nodes).length} 个节点（点击即直达真实节点）`
                        : '未出征时按类型直达将自动补齐存档与随机外围秘境'}
                    </div>
                  </div>
                </div>
              )}

              {tab !== 'global' && (
                <div className="debug-disciple-bar">
                  <span>当前弟子：</span>
                  <select
                    value={activeDisciple?.id ?? ''}
                    onChange={(e) => setSelectedDiscipleId(e.target.value)}
                  >
                    {disciples.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}（{ELEMENT_LABELS[d.element]} · {formatRealmName(d.level)}{inCombatIds.has(d.id) ? ' · 出战中' : ''}）
                      </option>
                    ))}
                  </select>
                  <div className="ink-row wrap" style={{ gap: 4 }}>
                    {ELEMENTS.map((el) => (
                      <button key={el} type="button" className="ink-btn is-sm" onClick={() => handleAddDisciple(el)}>
                        +{ELEMENT_LABELS[el]}修
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'disciple' && activeDisciple && (
                <div className="debug-scroll ink-col">
                  {liveCombatUnit && (
                    <div className="ink-muted" style={{ fontSize: 12 }}>
                      战斗中修改将实时生效于当前出战单位（{liveCombatUnit.position} 号位）
                    </div>
                  )}
                  <div className="ink-subcard">
                    <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                      <span className="ink-section-title" style={{ marginBottom: 0 }}>等级、状态与灵根</span>
                      <button
                        type="button"
                        className="ink-btn is-sm"
                        onClick={() =>
                          patchDisciple(
                            activeDisciple.id,
                            (d) => ({
                              ...d,
                              hp: liveCombatUnit?.maxHp ?? d.maxHp,
                              daoHeart: 0,
                              status: 'idle',
                            }),
                            { syncHp: true, syncDaoHeart: true },
                          )
                        }
                      >
                        一键满血闲置+澄澈
                      </button>
                    </div>
                    <div className="debug-grid-4">
                      <label className="debug-field">
                        <span>等级 (1–10)</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={activeDisciple.level}
                          onChange={(e) =>
                            patchDisciple(
                              activeDisciple.id,
                              (d) => ({
                                ...d,
                                level: clamp(Math.round(Number(e.target.value) || 1), 1, 10),
                              }),
                              { recomputeDerived: true },
                            )
                          }
                        />
                      </label>
                      <label className="debug-field">
                        <span>经验值</span>
                        <input
                          type="number"
                          min={0}
                          value={activeDisciple.exp}
                          onChange={(e) =>
                            patchDisciple(activeDisciple.id, (d) => ({
                              ...d,
                              exp: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            }))
                          }
                        />
                      </label>
                      <label className="debug-field">
                        <span>状态</span>
                        <select
                          value={activeDisciple.status}
                          onChange={(e) =>
                            patchDisciple(activeDisciple.id, (d) => ({
                              ...d,
                              status: e.target.value as Disciple['status'],
                            }))
                          }
                        >
                          {(Object.keys(STATUS_LABELS) as Disciple['status'][]).map((st) => (
                            <option key={st} value={st}>{STATUS_LABELS[st]}</option>
                          ))}
                        </select>
                      </label>
                      <label className="debug-field">
                        <span>道心 (-200..200)</span>
                        <input
                          type="number"
                          min={DAO_HEART_MIN}
                          max={DAO_HEART_MAX}
                          value={liveCombatUnit ? liveCombatUnit.daoHeart : activeDisciple.daoHeart}
                          onChange={(e) =>
                            patchDisciple(
                              activeDisciple.id,
                              (d) => ({
                                ...d,
                                daoHeart: clamp(Math.round(Number(e.target.value) || 0), DAO_HEART_MIN, DAO_HEART_MAX),
                              }),
                              { syncDaoHeart: true },
                            )
                          }
                        />
                      </label>
                    </div>
                    <div className="ink-row wrap" style={{ gap: 6 }}>
                      {([
                        ['通明(+120)', 120],
                        ['澄澈(0)', 0],
                        ['蒙尘(-120)', -120],
                        ['魔化(-200)', -200],
                      ] as const).map(([label, val]) => (
                        <button
                          key={label}
                          type="button"
                          className="ink-btn is-sm"
                          onClick={() => patchDisciple(activeDisciple.id, (d) => ({ ...d, daoHeart: val }), { syncDaoHeart: true })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="debug-grid-4">
                      <label className="debug-field">
                        <span>灵根属性</span>
                        <select
                          value={activeDisciple.element}
                          onChange={(e) =>
                            patchDisciple(
                              activeDisciple.id,
                              (d) => ({
                                ...d,
                                element: e.target.value as ElementType,
                              }),
                              { recomputeDerived: true },
                            )
                          }
                        >
                          {ELEMENTS.map((el) => (
                            <option key={el} value={el}>{ELEMENT_LABELS[el]}系</option>
                          ))}
                        </select>
                      </label>
                      <label className="debug-field">
                        <span>灵根值 (1–100)</span>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={activeDisciple.spiritRootValue}
                          onChange={(e) =>
                            patchDisciple(
                              activeDisciple.id,
                              (d) => ({
                                ...d,
                                spiritRootValue: clamp(Math.round(Number(e.target.value) || 1), 1, 100),
                              }),
                              { recomputeDerived: true },
                            )
                          }
                        />
                      </label>
                      <label className="debug-field">
                        <span>炼器·灵力阶 (0–5)</span>
                        <input
                          type="number"
                          min={0}
                          max={5}
                          value={activeDisciple.spiritForgeTier ?? activeDisciple.forgeTier}
                          onChange={(e) =>
                            patchDisciple(
                              activeDisciple.id,
                              (d) => ({
                                ...d,
                                spiritForgeTier: clamp(Math.round(Number(e.target.value) || 0), 0, 5),
                              }),
                              { recomputeDerived: true },
                            )
                          }
                        />
                      </label>
                      <label className="debug-field">
                        <span>炼器·生命阶 (0–5)</span>
                        <input
                          type="number"
                          min={0}
                          max={5}
                          value={activeDisciple.hpForgeTier ?? activeDisciple.forgeTier}
                          onChange={(e) =>
                            patchDisciple(
                              activeDisciple.id,
                              (d) => ({
                                ...d,
                                hpForgeTier: clamp(Math.round(Number(e.target.value) || 0), 0, 5),
                              }),
                              { recomputeDerived: true },
                            )
                          }
                        />
                      </label>
                    </div>
                    <div className="ink-row wrap" style={{ gap: 6 }}>
                      <span className="ink-muted">一键设灵根品阶：</span>
                      {TIERS.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className="ink-btn is-sm"
                          onClick={() =>
                            patchDisciple(
                              activeDisciple.id,
                              (d) => ({
                                ...d,
                                spiritRootValue: Math.round((SPIRIT_ROOT_RANGES[t].min + SPIRIT_ROOT_RANGES[t].max) / 2),
                              }),
                              { recomputeDerived: true },
                            )
                          }
                        >
                          {TIER_LABELS[t]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="ink-subcard">
                    <div className="ink-section-title">基础属性与五行抗性</div>
                    <div className="debug-grid-4">
                      {([
                        ['maxHp', '生命上限'],
                        ['hp', '当前生命'],
                        ['atk', '灵力'],
                        ['speed', '速度'],
                        ['critRate', '暴击%'],
                        ['hitRate', '命中%'],
                        ['evasion', '闪避%'],
                        ['deathDoorResist', '濒死抗性%'],
                      ] as const).map(([field, label]) => {
                        const displayVal = liveCombatUnit
                          ? field === 'hp'
                            ? liveCombatUnit.hp
                            : field === 'deathDoorResist'
                              ? liveCombatUnit.deathDoorResist
                              : Math.round(liveCombatStats?.[field] ?? activeDisciple[field])
                          : activeDisciple[field];
                        return (
                          <label key={field} className="debug-field">
                            <span>{label}</span>
                            <input
                              type="number"
                              value={displayVal}
                              onChange={(e) =>
                                patchDisciple(
                                  activeDisciple.id,
                                  (d) => ({
                                    ...d,
                                    [field]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                  }),
                                  field === 'hp' ? { syncHp: true } : undefined,
                                )
                              }
                            />
                          </label>
                        );
                      })}
                    </div>
                    <div className="debug-grid-5">
                      {ELEMENTS.map((el) => {
                        const displayRes = liveCombatStats
                          ? Math.round(liveCombatStats.resistances[el])
                          : activeDisciple.resistances[el];
                        return (
                          <label key={el} className="debug-field">
                            <span>{ELEMENT_LABELS[el]}抗</span>
                            <input
                              type="number"
                              value={displayRes}
                              onChange={(e) =>
                                patchDisciple(activeDisciple.id, (d) => ({
                                  ...d,
                                  resistances: { ...d.resistances, [el]: Math.round(Number(e.target.value) || 0) },
                                }))
                              }
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'gear' && activeDisciple && (
                <div className="debug-scroll ink-col">
                  <div className="ink-subcard">
                    <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                      <span className="ink-section-title" style={{ marginBottom: 0 }}>宗门宝库（{save.inventoryTreasureIds.length} 件）</span>
                      <div className="ink-row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="ink-btn is-sm"
                          onClick={() =>
                            updateSave((s) => ({
                              ...s,
                              inventoryTreasureIds: [...s.inventoryTreasureIds, ...TREASURE_LIST.map((t) => t.id)],
                            }))
                          }
                        >
                          全法宝入库
                        </button>
                        <button
                          type="button"
                          className="ink-btn is-sm"
                          onClick={() => updateSave((s) => ({ ...s, inventoryTreasureIds: [] }))}
                        >
                          清空宝库
                        </button>
                      </div>
                    </div>
                    <div className="ink-row" style={{ gap: 6 }}>
                      <select value={addTreasureId} onChange={(e) => setAddTreasureId(e.target.value)}>
                        {TREASURE_LIST.map((t) => (
                          <option key={t.id} value={t.id}>{t.name}（{TIER_LABELS[t.tier]}）</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="ink-btn is-sm"
                        onClick={() =>
                          updateSave((s) => ({ ...s, inventoryTreasureIds: [...s.inventoryTreasureIds, addTreasureId] }))
                        }
                      >
                        添加到宝库
                      </button>
                    </div>
                    <div className="debug-grid-3">
                      {([0, 1, 2] as const).map((slotIndex) => (
                        <label key={slotIndex} className="debug-field">
                          <span>弟子法宝槽 {slotIndex + 1}</span>
                          <select
                            value={activeDisciple.treasureIds[slotIndex] ?? ''}
                            onChange={(e) => {
                              const nextId = e.target.value || null;
                              patchDisciple(
                                activeDisciple.id,
                                (d) => {
                                  const next = d.treasureIds.slice();
                                  next[slotIndex] = nextId;
                                  return { ...d, treasureIds: next };
                                },
                                { recomputeDerived: true },
                              );
                            }}
                          >
                            <option value="">（空）</option>
                            {TREASURE_LIST.map((t) => (
                              <option key={t.id} value={t.id}>{t.name}（{TIER_LABELS[t.tier]}）</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="ink-subcard">
                    <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                      <span className="ink-section-title" style={{ marginBottom: 0 }}>弟子技能与等级（{ELEMENT_LABELS[activeDisciple.element]}系）</span>
                      <button
                        type="button"
                        className="ink-btn is-sm"
                        onClick={() => {
                          const elementSkills = SKILL_LIST.filter((sk) => sk.element === activeDisciple.element).map((sk) => sk.id);
                          patchDisciple(
                            activeDisciple.id,
                            (d) => ({
                              ...d,
                              learnedSkillIds: elementSkills,
                              skillLevels: Object.fromEntries(elementSkills.map((id) => [id, SKILL_MAX_LEVEL])),
                            }),
                            { recomputeDerived: true },
                          );
                        }}
                      >
                        全学且升至 Lv.{SKILL_MAX_LEVEL}
                      </button>
                    </div>
                    <div className="debug-col-list">
                      {SKILL_LIST.filter((sk) => sk.element === activeDisciple.element).map((sk) => {
                        const learned = activeDisciple.learnedSkillIds.includes(sk.id);
                        const equipped = activeDisciple.equippedSkillIds.includes(sk.id);
                        const lv = activeDisciple.skillLevels[sk.id] ?? 1;
                        return (
                          <div key={sk.id} className="debug-skill-row">
                            <strong style={{ minWidth: 96 }}>{sk.name}</strong>
                            <button
                              type="button"
                              className={`ink-btn is-sm${learned ? ' active' : ''}`}
                              onClick={() =>
                                patchDisciple(activeDisciple.id, (d) => ({
                                  ...d,
                                  learnedSkillIds: learned
                                    ? d.learnedSkillIds.filter((id) => id !== sk.id)
                                    : [...d.learnedSkillIds, sk.id],
                                  equippedSkillIds: learned
                                    ? d.equippedSkillIds.filter((id) => id !== sk.id)
                                    : d.equippedSkillIds,
                                }))
                              }
                            >
                              {learned ? '已学' : '未学'}
                            </button>
                            <button
                              type="button"
                              className={`ink-btn is-sm${equipped ? ' active' : ''}`}
                              disabled={!learned || (!equipped && activeDisciple.equippedSkillIds.length >= 4)}
                              onClick={() =>
                                patchDisciple(activeDisciple.id, (d) => ({
                                  ...d,
                                  equippedSkillIds: equipped
                                    ? d.equippedSkillIds.filter((id) => id !== sk.id)
                                    : [...d.equippedSkillIds, sk.id],
                                }))
                              }
                            >
                              {equipped ? '已出战' : '备选'}
                            </button>
                            <label className="ink-row" style={{ gap: 4 }}>
                              <span>Lv.</span>
                              <input
                                type="number"
                                min={1}
                                max={SKILL_MAX_LEVEL}
                                style={{ width: 52 }}
                                value={lv}
                                onChange={(e) =>
                                  patchDisciple(activeDisciple.id, (d) => ({
                                    ...d,
                                    skillLevels: {
                                      ...d.skillLevels,
                                      [sk.id]: clamp(Math.round(Number(e.target.value) || 1), 1, SKILL_MAX_LEVEL),
                                    },
                                  }))
                                }
                              />
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'trait_combat' && activeDisciple && (
                <div className="debug-scroll ink-col">
                  <div className="ink-subcard">
                    <div className="ink-section-title">弟子性格编辑</div>
                    <div className="ink-row" style={{ gap: 6 }}>
                      <select value={addTraitId} onChange={(e) => setAddTraitId(e.target.value)}>
                        {TRAIT_LIST.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            [{tr.polarity === 'positive' ? '正' : '负'}·{tr.tier}阶] {tr.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="ink-btn is-sm"
                        onClick={() => {
                          const def = TRAITS[addTraitId];
                          if (!def) return;
                          patchDisciple(
                            activeDisciple.id,
                            (d) => {
                              const key = def.polarity === 'positive' ? 'positiveTraits' : 'negativeTraits';
                              if (d[key].some((slot) => slot.id === def.id)) return d;
                              return { ...d, [key]: [...d[key], { id: def.id, locked: false }] };
                            },
                            { recomputeDerived: true },
                          );
                        }}
                      >
                        添加性格
                      </button>
                    </div>
                    {(['positiveTraits', 'negativeTraits'] as const).map((field) => (
                      <div key={field} className="debug-col-list">
                        <span className="ink-muted">{field === 'positiveTraits' ? '正面性格' : '负面性格'}：</span>
                        {activeDisciple[field].map((slot) => (
                          <div key={slot.id} className="debug-skill-row">
                            <span style={{ minWidth: 96 }}>{TRAITS[slot.id]?.name ?? slot.id}</span>
                            <button
                              type="button"
                              className={`ink-btn is-sm${slot.locked ? ' active' : ''}`}
                              onClick={() =>
                                patchDisciple(activeDisciple.id, (d) => ({
                                  ...d,
                                  [field]: d[field].map((item) => (item.id === slot.id ? { ...item, locked: !item.locked } : item)),
                                }))
                              }
                            >
                              {slot.locked ? '已固化' : '未固化'}
                            </button>
                            <button
                              type="button"
                              className="ink-btn is-sm"
                              onClick={() =>
                                patchDisciple(
                                  activeDisciple.id,
                                  (d) => ({
                                    ...d,
                                    [field]: d[field].filter((item) => item.id !== slot.id),
                                  }),
                                  { recomputeDerived: true },
                                )
                              }
                            >
                              移除
                            </button>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>

                  {combat && (
                    <div className="ink-subcard">
                      <div className="ink-section-title">战斗实时调试</div>
                      <div className="ink-row wrap" style={{ gap: 6, alignItems: 'center' }}>
                        <label className="ink-row" style={{ gap: 4, fontSize: 12 }}>
                          <span>弟子</span>
                          <select
                            value={activeCombatUnit?.unitId ?? ''}
                            onChange={(e) => setDebugUnitId(e.target.value)}
                          >
                            {combatDisciples.map((unit) => (
                              <option key={unit.unitId} value={unit.unitId}>
                                {save.disciples[unit.sourceId]?.name ?? unit.sourceId} · 道心 {unit.daoHeart}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          className="ink-btn is-sm"
                          disabled={!activeCombatUnit}
                          onClick={() => {
                            if (!activeCombatUnit) return;
                            debugApplyCombatDaoHeart(activeCombatUnit.unitId, 100);
                            pushToast('已触发道心通明特写');
                            setDebugOpen(false);
                          }}
                        >
                          通明 (+100)
                        </button>
                        <button
                          type="button"
                          className="ink-btn is-sm"
                          disabled={!activeCombatUnit}
                          onClick={() => {
                            if (!activeCombatUnit) return;
                            debugApplyCombatDaoHeart(activeCombatUnit.unitId, -100);
                            pushToast('已触发道心蒙尘特写');
                            setDebugOpen(false);
                          }}
                        >
                          蒙尘 (-100)
                        </button>
                        <button
                          type="button"
                          className="ink-btn is-sm"
                          disabled={!activeCombatUnit}
                          onClick={() => {
                            if (!activeCombatUnit) return;
                            debugApplyCombatDaoHeart(activeCombatUnit.unitId, -200);
                            pushToast('已触发道心魔化特写');
                            setDebugOpen(false);
                          }}
                        >
                          魔化 (-200)
                        </button>
                      </div>
                      {activeCombatUnit && (
                        <div className="debug-grid-3" style={{ marginTop: 6, marginBottom: 6 }}>
                          <label className="debug-field">
                            <span>当前血量 (0–{activeCombatUnit.maxHp})</span>
                            <input
                              type="number"
                              min={0}
                              max={activeCombatUnit.maxHp}
                              value={activeCombatUnit.hp}
                              onChange={(e) =>
                                debugPatchCombatUnit(activeCombatUnit.unitId, {
                                  hp: Math.round(Number(e.target.value) || 0),
                                })
                              }
                            />
                          </label>
                          <label className="debug-field">
                            <span>当前护盾</span>
                            <input
                              type="number"
                              min={0}
                              value={activeCombatUnit.shield}
                              onChange={(e) =>
                                debugPatchCombatUnit(activeCombatUnit.unitId, {
                                  shield: Math.round(Number(e.target.value) || 0),
                                })
                              }
                            />
                          </label>
                          <label className="debug-field">
                            <span>当前灵气 (0–{activeCombatUnit.maxAp})</span>
                            <input
                              type="number"
                              min={0}
                              max={activeCombatUnit.maxAp}
                              value={activeCombatUnit.ap}
                              onChange={(e) =>
                                debugPatchCombatUnit(activeCombatUnit.unitId, {
                                  ap: Math.round(Number(e.target.value) || 0),
                                })
                              }
                            />
                          </label>
                        </div>
                      )}
                      <div className="ink-row wrap" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="ink-btn is-sm"
                          onClick={() => {
                            const cur = useGameStore.getState().combat;
                            if (!cur) return;
                            useGameStore.setState({
                              combat: {
                                ...cur,
                                units: cur.units.map((u) =>
                                  u.faction === 'player'
                                    ? {
                                        ...u,
                                        ap: u.maxAp,
                                        hp: u.maxHp,
                                        skillCooldowns: Object.fromEntries(Object.keys(u.skillCooldowns).map((k) => [k, 0])),
                                        potionCooldowns: Object.fromEntries(Object.keys(u.potionCooldowns).map((k) => [k, 0])),
                                      }
                                    : u,
                                ),
                              },
                            });
                            pushToast('我方灵气已补满、调息已清零');
                          }}
                        >
                          我方满血满灵气清调息
                        </button>
                        <button
                          type="button"
                          className="ink-btn is-sm"
                          onClick={() => {
                            const cur = useGameStore.getState().combat;
                            if (!cur) return;
                            useGameStore.setState({
                              combat: {
                                ...cur,
                                units: cur.units.map((u) => (u.faction === 'enemy' && u.hp > 0 ? { ...u, hp: 1 } : u)),
                              },
                            });
                            pushToast('敌方全员生命设为 1');
                          }}
                        >
                          敌方全员 1 血
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="ink-muted" style={{ fontSize: 12 }}>
                当前修改均已实时写入本地存档（宝库参考表共 {Object.keys(TREASURES).length} 件法宝）。
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
