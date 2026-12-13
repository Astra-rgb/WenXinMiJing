import { useGameStore } from '../../store/useGameStore';
import { audioManager, attachAudioToBus } from '../../services/AudioManager';
import { vfxDirector } from '../../vfx/VfxDirector';
import { gameBus } from '../../core/events/EventBus';
import { useEffect } from 'react';
import { PauseModal } from './PauseModal';
import { SettlementModal } from './SettlementModal';
import { ConfirmDialog } from './ConfirmDialog';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { monsterNameOf } from '../../store/selectors';

/**
 * 全局覆盖层：统一挂载暂停、结算、二次确认，并把 EventBus 接到音频与 VFX。
 * 覆盖层常驻顶层，任何场景都可呼出。
 */
export function OverlayManager(): JSX.Element {
  const settings = useGameStore((state) => state.settings);
  const scene = useGameStore((state) => state.scene);
  const save = useGameStore((state) => state.save);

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
  }, [settings]);

  useEffect(() => {
    vfxDirector.setUnitNameResolver((unitId) => {
      const body = unitId.replace(/^(player|enemy):/, '');
      const disciple = save?.disciples[body];
      if (disciple) return disciple.name;
      return monsterNameOf(body.replace(/:\d+$/, ''));
    });
  }, [save]);

  if (scene === SCENE_IDS.boot) return <></>;

  return (
    <>
      <SettlementModal />
      <PauseModal />
      <ConfirmDialog />
    </>
  );
}
