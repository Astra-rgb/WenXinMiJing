import { useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { activeUnit, monsterNameOf } from '../../store/selectors';
import type { AssetKey } from '../../core/types/asset.types';
import type { CombatUnit } from '../../core/types/common.types';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { MiasmaOverlay } from '../../vfx/MiasmaOverlay';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { CombatBottomBar, CombatTopBar } from './CombatHud';
import { SCENE_IDS } from '../../core/constants/scene.constants';

function artKeyOf(unit: CombatUnit): AssetKey {
  if (unit.originalFaction === 'player') return `disciple.${unit.element}.idle` as AssetKey;
  const monster = unit.sourceId.replace(/^monster_/, '');
  return `monster.${monster}.idle` as AssetKey;
}

function alive(unit: CombatUnit): boolean {
  return unit.hp > 0 || unit.isAtDeathsDoor;
}

/** 1-2-3-4 横版战斗：我方清墨朝右、敌方浊墨朝左，四周迷障暗角浸润 */
export function CombatScene(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const combat = useGameStore((state) => state.combat);
  const swapMode = useGameStore((state) => state.swapMode);
  const selectedSkillId = useGameStore((state) => state.selectedSkillId);
  const castSkill = useGameStore((state) => state.castSkill);
  const swapWith = useGameStore((state) => state.swapWith);
  const usePotion = useGameStore((state) => state.usePotion);
  const legalTargetsFor = useGameStore((state) => state.legalTargetsFor);
  const fleeBattle = useGameStore((state) => state.fleeBattle);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const setScene = useGameStore((state) => state.setScene);
  const [pendingPotion, setPendingPotion] = useState<string | null>(null);

  const active = useGameStore(activeUnit);

  if (!save || !combat) {
    return (
      <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
        <VermilionSealButton onClick={() => setScene(SCENE_IDS.expeditionMap)}>返回舆图</VermilionSealButton>
      </div>
    );
  }

  // 阵营按当前 faction 分组：被魔化的弟子 faction 已转 enemy，必须落到右侧敌方侧
  const players = combat.units.filter((unit) => unit.faction === 'player').sort((a, b) => b.position - a.position);
  const enemies = combat.units.filter((unit) => unit.faction === 'enemy').sort((a, b) => a.position - b.position);
  const skillTargetIds = selectedSkillId ? legalTargetsFor(selectedSkillId).map((unit) => unit.unitId) : [];
  const nameOf = (unit: CombatUnit): string => {
    if (unit.faction === 'enemy' && unit.originalFaction === 'enemy') return monsterNameOf(unit.sourceId);
    return save.disciples[unit.sourceId]?.name ?? '无名弟子';
  };

  const swapTargets = swapMode && active
    ? combat.units
        .filter((unit) => unit.faction === 'player' && unit.unitId !== active.unitId && alive(unit) && Math.abs(unit.position - active.position) === 1)
        .map((unit) => unit.unitId)
    : [];

  const potionTargets = pendingPotion
    ? combat.units.filter((unit) => unit.faction === 'player' && alive(unit)).map((unit) => unit.unitId)
    : [];

  const onUnitClick = (unit: CombatUnit): void => {
    if (pendingPotion && potionTargets.includes(unit.unitId)) {
      usePotion(pendingPotion, unit.unitId);
      setPendingPotion(null);
      return;
    }
    if (swapMode && swapTargets.includes(unit.unitId)) {
      swapWith(unit.unitId);
      return;
    }
    if (selectedSkillId && skillTargetIds.includes(unit.unitId)) {
      castSkill(selectedSkillId, unit.unitId);
    }
  };

  const renderUnit = (unit: CombatUnit) => {
    const isLegal = skillTargetIds.includes(unit.unitId) || swapTargets.includes(unit.unitId) || potionTargets.includes(unit.unitId);
    const isActive = unit.unitId === combat.activeUnitId;
    const berserk = unit.faction === 'enemy' && unit.originalFaction === 'player';
    const hpRatio = unit.maxHp > 0 ? Math.max(0, unit.hp) / unit.maxHp : 0;
    return (
      <button
        key={unit.unitId}
        type="button"
        className={`ink-unit${isLegal ? ' legal-target' : ''}${isActive ? ' active-unit' : ''}${unit.hp <= 0 && !unit.isAtDeathsDoor ? ' hit' : ''}`}
        onClick={() => onUnitClick(unit)}
        style={{ cursor: isLegal ? 'pointer' : 'default' }}
      >
        <span className="ink-unit-art">
          <InkAssetImage assetKey={artKeyOf(unit)} className={berserk ? 'ink-berserk-enemy' : 'ink-desaturate'} hideLabel />
        </span>
        {(isLegal || berserk) && (
          <span className="ink-target-ring">
            <InkAssetImage assetKey="ui.combat_target_ring" />
          </span>
        )}
        <span className="ink-unit-name">
          {unit.position} · {nameOf(unit)}
        </span>
        <span className={`ink-hpbar${unit.faction === 'enemy' ? ' enemy' : ''}`}>
          <span style={{ width: `${hpRatio * 100}%` }} />
        </span>
        <span className="ink-small" style={{ color: unit.daoHeart <= -100 ? '#8f3229' : '#8a8478' }}>
          {unit.isAtDeathsDoor ? '濒死' : `道心 ${unit.daoHeart}`}
          {unit.shield > 0 ? ` · 盾${unit.shield}` : ''}
        </span>
      </button>
    );
  };

  return (
    <div className="wxmj-scene">
      <div className="wxmj-scene-bg">
        <InkAssetImage assetKey="scene.combat_outer" className="ink-multiply" hideLabel />
      </div>
      <div className="wxmj-scene-body" style={{ position: 'relative' }}>
        <CombatTopBar />

        <div className="ink-panel" style={{ position: 'relative' }}>
          <MiasmaOverlay miasma={combat.miasma} />
          <div className="ink-panel-body">
            <div className="ink-stage">
              <div className="ink-stage-side">{players.map(renderUnit)}</div>
              <span className="ink-vs">问心</span>
              <div className="ink-stage-side">{enemies.map(renderUnit)}</div>
            </div>
            <div className="ink-row" style={{ justifyContent: 'space-between' }}>
              <span className="ink-muted">我方清墨朝右 · 敌方浊墨朝左；魔化弟子自动镜像至敌方侧</span>
              <button
                type="button"
                className="ink-btn"
                onClick={() =>
                  requestConfirm({
                    title: '撤离战斗',
                    body: '逃跑将全队道心 -40，并返回舆图（本次战斗奖励放弃）。',
                    confirmLabel: '确认逃跑',
                    cancelLabel: '继续战斗',
                    onConfirm: fleeBattle,
                  })
                }
              >
                逃跑
              </button>
            </div>
          </div>
        </div>

        <CombatBottomBar pendingPotion={pendingPotion} onSelectPotion={setPendingPotion} />
      </div>
    </div>
  );
}
