import { useGameStore } from '../../store/useGameStore';
import { audioManager, attachAudioToBus, resolveBgmTrack } from '../../services/AudioManager';
import { vfxDirector } from '../../vfx/VfxDirector';
import { gameBus } from '../../core/events/EventBus';
import { lazy, Suspense, useEffect } from 'react';
import { PauseModal } from './PauseModal';
import { SettlementModal } from './SettlementModal';
import { LootPickModal } from './LootPickModal';
import { ConfirmDialog } from './ConfirmDialog';
import { GlossaryModal } from './GlossaryModal';
import { TutorialOverlay } from './TutorialOverlay';
import { StoryPrologueOverlay } from './StoryPrologueOverlay';
import { EndingTheater } from './EndingTheater';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { monsterNameOf } from '../../store/selectors';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { getObsession } from '../../data/tables/obsessions.table';

const DevDebugPanelModal = import.meta.env.DEV
  ? lazy(() => import('./DebugPanelModal').then((module) => ({ default: module.DebugPanelModal })))
  : null;

/**
 * 全局覆盖层：统一挂载暂停、结算、二次确认，并把 EventBus 接到音频与 VFX。
 * 覆盖层常驻顶层，任何场景都可呼出。
 */
export function OverlayManager(): JSX.Element {
  const settings = useGameStore((state) => state.settings);
  const scene = useGameStore((state) => state.scene);
  const save = useGameStore((state) => state.save);
  const combatEncounterKind = useGameStore((state) => state.combat?.encounterKind ?? null);
  const miasma = useGameStore((state) => state.save?.activeExpedition?.miasma ?? 0);
  const pendingLootOpenId = useGameStore((state) => state.pendingLoot?.openId ?? null);

  useEffect(() => {
    const detachAudio = attachAudioToBus(gameBus);
    const detachVfx = vfxDirector.attach(gameBus);
    return () => {
      detachAudio();
      detachVfx();
    };
  }, []);

  useEffect(() => {
    audioManager.setVolumes(settings);
    vfxDirector.setSpeed(settings.battleSpeed);
    document.documentElement.style.setProperty('--combat-speed-scale', String(Number((1 / settings.battleSpeed).toFixed(3))));
  }, [settings]);

  useEffect(() => {
    if (scene === SCENE_IDS.loading) return;
    audioManager.playBgm(resolveBgmTrack({ scene, encounterKind: combatEncounterKind, miasma }));
  }, [scene, combatEncounterKind, miasma]);

  useEffect(() => {
    const handleUnlock = (): void => {
      audioManager.unlock();
    };
    window.addEventListener('pointerdown', handleUnlock);
    window.addEventListener('click', handleUnlock);
    window.addEventListener('keydown', handleUnlock);
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('click', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  useEffect(() => {
    const handleClick = (event: MouseEvent): void => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest('button');
      if (!button || button.disabled) return;
      if (button.closest('.ink-unit, .ink-skill-card-btn')) return;
      audioManager.play('ui_click');
    };
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, []);

  useEffect(() => {
    vfxDirector.setUnitNameResolver((unitId) => {
      const combatUnit = useGameStore.getState().combat?.units.find((candidate) => candidate.unitId === unitId);
      if (combatUnit?.isHeartDemonProjection) return `【心魔·${getObsession(combatUnit.obsessionId).name}】`;
      const body = unitId.replace(/^(player|enemy):/, '');
      const disciple = save?.disciples[body];
      if (disciple) return disciple.name;
      return monsterNameOf(body.replace(/:\d+$/, ''));
    });
    vfxDirector.setUnitElementResolver((unitId) => {
      // 优先从当前战斗单位解析真实五行（心魔化身 ID 不以弟子 ID 为前缀，避免回退到 'metal' 误播金系立绘）
      const combatUnit = useGameStore.getState().combat?.units.find((candidate) => candidate.unitId === unitId);
      if (combatUnit) return combatUnit.element;
      return save?.disciples[unitId.replace(/^(player|enemy):/, '')]?.element;
    });
    vfxDirector.setUnitMetaResolver((unitId) => {
      const combat = useGameStore.getState().combat;
      const unit = combat?.units.find((candidate) => candidate.unitId === unitId);
      if (!unit) return undefined;
      const body = unitId.replace(/^(player|enemy):/, '');
      const disciple = save?.disciples[body] ?? save?.disciples[unit.sourceId];
      const name = unit.isHeartDemonProjection
        ? `【心魔·${getObsession(unit.obsessionId).name}】`
        : unit.displayNameOverride
          ? unit.displayNameOverride
          : unit.faction === 'enemy' && unit.originalFaction === 'enemy'
            ? monsterNameOf(unit.sourceId)
            : disciple?.name ?? monsterNameOf(unit.sourceId);
      return {
        name,
        element: unit.element,
        faction: unit.faction,
        originalFaction: unit.originalFaction,
        sourceId: unit.sourceId,
        isHeartDemonProjection: Boolean(unit.isHeartDemonProjection),
      };
    });
  }, [save]);

  useEffect(() => {
    const bg = resolveAsset('scene.sect_main').src;
    if (!bg) return;
    let resolved = bg;
    try {
      if (typeof document !== 'undefined' && document.baseURI) {
        resolved = new URL(bg, document.baseURI).href;
      }
    } catch {
      // 保留原路径回退
    }
    document.documentElement.style.setProperty('--ink-portrait-bg', `url("${resolved}")`);
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'F3') {
        event.preventDefault();
        const state = useGameStore.getState();
        state.setDebugOpen(!state.debugOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (scene === SCENE_IDS.boot) return <></>;

  return (
    <>
      <TutorialOverlay />
      <SettlementModal />
      <EndingTheater />
      <StoryPrologueOverlay />
      {pendingLootOpenId !== null ? <LootPickModal key={pendingLootOpenId} /> : <LootPickModal />}
      <PauseModal />
      <ConfirmDialog />
      <GlossaryModal />
      {DevDebugPanelModal && (
        <Suspense fallback={null}>
          <DevDebugPanelModal />
        </Suspense>
      )}
    </>
  );
}
