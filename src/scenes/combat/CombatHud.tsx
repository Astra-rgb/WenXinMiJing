import { useGameStore } from '../../store/useGameStore';
import { activeUnit, battleMiasmaTier, monsterNameOf } from '../../store/selectors';
import { SKILLS, getSkillAtLevel } from '../../data/tables/skills.table';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { SWAP_AP_COST } from '../../core/constants/combat.constants';
import { ActionTimeline } from '../../ui/widgets/ActionTimeline';
import { ApOrbs } from '../../ui/widgets/ApOrbs';
import { BackpackGrid } from '../../ui/widgets/BackpackGrid';
import { BrushProgressBar } from '../../ui/primitives/BrushProgressBar';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { TREASURES } from '../../data/tables/treasures.table';
import { TIER_LABELS } from '../../core/constants/taxonomy.constants';
import { ELEMENT_LABELS } from '../../core/constants/taxonomy.constants';
import { useSyncExternalStore } from 'react';
import { vfxDirector } from '../../vfx/VfxDirector';
import type { CombatUnit, ElementType } from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';

function nameOfUnit(unit: CombatUnit, rosterNames: Record<string, string>): string {
  if (unit.faction === 'enemy' && unit.originalFaction === 'enemy') return monsterNameOf(unit.sourceId);
  return rosterNames[unit.sourceId] ?? '无名弟子';
}

function rosterNamesOf(save: GameSave): Record<string, string> {
  return Object.fromEntries(Object.values(save.disciples).map((disciple) => [disciple.id, disciple.name]));
}

/** 顶栏：大回合 / 行动轴 / 迷障悬停 / 战斗日志（日志以浮层展开，不挤压战场） */
export function CombatTopBar(): JSX.Element | null {
  const combat = useGameStore((state) => state.combat);
  const save = useGameStore((state) => state.save);
  const logOpen = useGameStore((state) => state.logOpen);
  const setLogOpen = useGameStore((state) => state.setLogOpen);
  const vfx = useSyncExternalStore(vfxDirector.subscribe, vfxDirector.getSnapshot, vfxDirector.getSnapshot);

  if (!combat || !save) return null;

  const tier = battleMiasmaTier(useGameStore.getState());
  const rosterNames = rosterNamesOf(save);

  return (
    <div className="ink-topbar" style={{ position: 'relative', zIndex: 20 }}>
      <span className="ink-topbar-title">大回合 {combat.round}</span>
      <ActionTimeline
        units={combat.units}
        turnOrder={combat.turnOrder}
        activeUnitId={combat.activeUnitId}
        nameOf={(unitId) => {
          const unit = combat.units.find((candidate) => candidate.unitId === unitId);
          if (!unit) return '无名弟子';
          return nameOfUnit(unit, rosterNames);
        }}
      />
      <span className="ink-topbar-spacer" />
      <Tooltip title={`迷障 ${combat.miasma}/100 · ${tier.label}`} content={tier.effectText}>
        <span className={`ink-badge miasma${combat.miasma >= 46 ? ' danger' : ''}`}>
          {resolveAsset('ui.mist_cloud_badge').src && (
            <img src={resolveAsset('ui.mist_cloud_badge').src!} alt="" className="ink-mist-icon" draggable={false} />
          )}
          <span>迷障：{tier.label}</span>
        </span>
      </Tooltip>
      <div style={{ width: 96 }}>
        <BrushProgressBar value={combat.miasma} max={100} tone="miasma" height={7} />
      </div>
      <button type="button" className="ink-btn" onClick={() => setLogOpen(!logOpen)}>
        {logOpen ? '收起日志' : '战斗日志'}
      </button>

      {logOpen && (
        <div
          className="ink-panel"
          style={{ position: 'absolute', top: '100%', right: 0, width: 420, marginTop: 6, zIndex: 30, boxShadow: '0 10px 26px rgba(24, 20, 14, 0.22)' }}
        >
          <div className="ink-panel-body ink-col ink-small" style={{ gap: 2, maxHeight: 190, overflow: 'auto' }}>
            {vfx.log.slice(-18).map((line, index) => (
              <div key={`${line}-${index}`} className="ink-muted">
                {line}
              </div>
            ))}
            {vfx.log.length === 0 && <span className="ink-muted">暂无战斗记录</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export interface CombatBottomBarProps {
  pendingPotion: string | null;
  onSelectPotion: (itemId: string | null) => void;
}

/** 底栏：技能 + 换位 + 结束回合、当前行动属性与装备、右下 12 格行囊 */
export function CombatBottomBar({ pendingPotion, onSelectPotion }: CombatBottomBarProps): JSX.Element | null {
  const combat = useGameStore((state) => state.combat);
  const save = useGameStore((state) => state.save);
  const selectedSkillId = useGameStore((state) => state.selectedSkillId);
  const swapMode = useGameStore((state) => state.swapMode);
  const selectSkill = useGameStore((state) => state.selectSkill);
  const toggleSwapMode = useGameStore((state) => state.toggleSwapMode);
  const endTurn = useGameStore((state) => state.endTurn);
  const castSkill = useGameStore((state) => state.castSkill);
  const legalTargetsFor = useGameStore((state) => state.legalTargetsFor);
  const pushToast = useGameStore((state) => state.pushToast);

  const active = useGameStore(activeUnit);
  if (!combat || !save || !active) return null;

  const isPlayerTurn = active.faction === 'player';
  const rosterNames = rosterNamesOf(save);
  const skillIds = Object.keys(active.skillCooldowns).filter((id) => SKILLS[id]).slice(0, 4);
  const swapBlocked = active.ap < SWAP_AP_COST || active.statuses.some((status) => status.kind === 'root');

  const disciple = save.disciples[active.sourceId];
  const equipment = disciple?.treasureIds.filter((id): id is string => id !== null) ?? [];

  const handleSkill = (skillId: string): void => {
    const skill = SKILLS[skillId];
    if (!skill) return;
    const legal = legalTargetsFor(skillId);
    if (legal.length === 0) {
      pushToast('此刻没有可选目标', 'warn');
      return;
    }
    const needsChoice = skill.targetKind === 'enemy' || skill.targetKind === 'ally';
    if (needsChoice && legal.length > 1) {
      selectSkill(selectedSkillId === skillId ? null : skillId);
      return;
    }
    castSkill(skillId, legal[0].unitId);
  };

  return (
    <div className="ink-row" style={{ alignItems: 'stretch', gap: 12 }}>
      <div className="ink-grow ink-col" style={{ gap: 8 }}>
        <div className="ink-panel">
          <div className="ink-panel-body ink-col" style={{ gap: 8 }}>
            <div className="ink-skill-row">
              {skillIds.map((skillId, index) => {
                const skill = SKILLS[skillId];
                const level = disciple?.skillLevels[skillId] ?? 1;
                const effective = getSkillAtLevel(skill, level);
                const cooldown = active.skillCooldowns[skillId] ?? 0;
                const slotOk = skill.castSlots.includes(active.position);
                const disabled = !isPlayerTurn || cooldown > 0 || active.ap < effective.ap || !slotOk;
                return (
                  <Tooltip
                    key={skillId}
                    placement="top"
                    title={`${index + 1}. ${skill.name} Lv.${level}`}
                    content={`AP ${effective.ap} · CD ${effective.cd} · 倍率 ×${effective.power.toFixed(2)}${cooldown > 0 ? ` · 冷却 ${cooldown}` : ''}${slotOk ? '' : ' · 站位不可用'}`}
                  >
                    <button
                      type="button"
                      className={`ink-skill-btn${selectedSkillId === skillId ? ' selected' : ''}`}
                      disabled={disabled}
                      onClick={() => handleSkill(skillId)}
                    >
                      <span>
                        {index + 1}. {skill.name}
                      </span>
                      <span className="ink-skill-meta">
                        AP {effective.ap} · CD {cooldown > 0 ? cooldown : effective.cd}
                      </span>
                    </button>
                  </Tooltip>
                );
              })}
            </div>
            <div className="ink-row" style={{ gap: 6 }}>
              <button
                type="button"
                className={`ink-btn${swapMode ? ' active' : ''}`}
                disabled={!isPlayerTurn || swapBlocked}
                onClick={toggleSwapMode}
                title={swapBlocked ? 'AP 不足或被定身' : '点击后选择相邻队友'}
              >
                换位 (1AP)
              </button>
              <button type="button" className="ink-btn" disabled={!isPlayerTurn} onClick={endTurn}>
                结束回合
              </button>
              {selectedSkillId && <span className="ink-muted">已选技：舞台亮起的合法目标可点击</span>}
              {swapMode && <span className="ink-muted">换位模式：仅相邻队友脚下亮起朱砂圈</span>}
              {pendingPotion && <span className="ink-muted">已取丹药：点击友方目标服用</span>}
            </div>
          </div>
        </div>

        <div className="ink-panel">
          <header className="ink-panel-head">
            <span>当前行动：{disciple?.name ?? nameOfUnit(active, rosterNames)}</span>
            <span className="ink-panel-sub">
              <ApOrbs ap={active.ap} maxAp={active.maxAp} />
            </span>
          </header>
          <div className="ink-panel-body ink-row" style={{ alignItems: 'flex-start', gap: 14 }}>
            <div className="ink-kv" style={{ minWidth: 210 }}>
              <span>生命</span>
              <strong>
                {active.hp}/{active.maxHp}
                {active.shield > 0 ? `（盾 ${active.shield}）` : ''}
              </strong>
              <span>道心</span>
              <strong style={{ color: active.daoHeart <= -100 ? '#8f3229' : undefined }}>{active.daoHeart}</strong>
              <span>濒死抗性</span>
              <strong>{active.deathDoorResist}%</strong>
              <span>五行抗性</span>
              <strong>
                {(Object.keys(ELEMENT_LABELS) as ElementType[])
                  .map((element) => `${ELEMENT_LABELS[element]}${combat.stats[active.unitId]?.resistances[element] ?? 0}`)
                  .join(' / ')}
              </strong>
            </div>
            <div className="ink-col tight" style={{ flex: 1 }}>
              <span className="ink-muted">装备法宝（{equipment.length}/3）</span>
              <div className="ink-row wrap" style={{ gap: 6 }}>
                {equipment.map((id) => (
                  <Tooltip key={id} title={TREASURES[id]?.name ?? id} content={`${TIER_LABELS[TREASURES[id]?.tier ?? 'huang']} · 装备中`}>
                    <span className="ink-trait">{TREASURES[id]?.name ?? id}</span>
                  </Tooltip>
                ))}
                {equipment.length === 0 && <span className="ink-muted">无</span>}
              </div>
              <span className="ink-muted">丹药各自独立 1 CD，点击行囊中的丹药即可服用</span>
            </div>
          </div>
        </div>
      </div>

      <div style={{ width: 380 }}>
        <div className="ink-panel">
          <header className="ink-panel-head">
            <span>行囊（{(combat.backpack ?? []).length} / 12 格）</span>
            <span className="ink-panel-sub">丹药可点击</span>
          </header>
          <div className="ink-panel-body">
            <BackpackGrid
              slots={combat.backpack ?? []}
              maxSlots={12}
              interactive
              potionCooldowns={active.potionCooldowns}
              onUsePotion={(itemId) => onSelectPotion(pendingPotion === itemId ? null : itemId)}
            />
            <div className="ink-muted" style={{ marginTop: 6 }}>
              回血丹 / 清心丹 / 净厄丹各自独立 1 CD；食物、破障珠与宝物灰显只读。
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
