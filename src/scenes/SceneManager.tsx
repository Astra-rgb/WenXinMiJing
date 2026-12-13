import { useEffect } from 'react';
import { useGameStore } from '../store/useGameStore';
import { SCENE_IDS } from '../core/constants/scene.constants';
import { HOTKEYS } from '../core/constants/scene.constants';
import { BootScene } from './boot/BootScene';
import { LoadingScene } from './loading/LoadingScene';
import { TitleScene } from './title/TitleScene';
import { SectScene } from './sect/SectScene';
import { ExpeditionPrepScene } from './sect/ExpeditionPrepScene';
import { ExpeditionShopScene } from './sect/ExpeditionShopScene';
import { ExpeditionScene } from './expedition/ExpeditionScene';
import { CombatScene } from './combat/CombatScene';
import { OverlayManager } from './overlays/OverlayManager';
import { ToastBanner } from '../ui/feedback/ToastBanner';
import { FloatingTextLayer } from '../ui/feedback/FloatingTextLayer';
import { CutInPlayer } from '../vfx/CutInPlayer';
import { activeUnitSkillIds } from '../store/selectors';

/** 全局快捷键：ESC 取消选择/暂停，战斗内 1–4 选技、W 换位、Space 结束回合 */
function useGlobalHotkeys(): void {
  const scene = useGameStore((state) => state.scene);
  const paused = useGameStore((state) => state.paused);
  const confirm = useGameStore((state) => state.confirm);
  const setPaused = useGameStore((state) => state.setPaused);
  const resolveConfirm = useGameStore((state) => state.resolveConfirm);
  const selectSkill = useGameStore((state) => state.selectSkill);
  const toggleSwapMode = useGameStore((state) => state.toggleSwapMode);
  const endTurn = useGameStore((state) => state.endTurn);
  const selectedSkillId = useGameStore((state) => state.selectedSkillId);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === HOTKEYS.escape) {
        event.preventDefault();
        if (confirm) {
          resolveConfirm(false);
          return;
        }
        setPaused(!paused);
        return;
      }
      if (scene !== SCENE_IDS.combat || paused || confirm) return;
      if (event.key === HOTKEYS.swap) {
        event.preventDefault();
        toggleSwapMode();
        return;
      }
      if (event.key === HOTKEYS.endTurn) {
        event.preventDefault();
        endTurn();
        return;
      }
      const slotKeys: string[] = [HOTKEYS.skill1, HOTKEYS.skill2, HOTKEYS.skill3, HOTKEYS.skill4];
      const slotIndex = slotKeys.indexOf(event.key);
      if (slotIndex >= 0) {
        event.preventDefault();
        const skillIds = activeUnitSkillIds(useGameStore.getState());
        const skillId = skillIds[slotIndex];
        if (!skillId) return;
        selectSkill(selectedSkillId === skillId ? null : skillId);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [scene, paused, confirm, resolveConfirm, setPaused, selectSkill, toggleSwapMode, endTurn, selectedSkillId]);
}

export function SceneManager(): JSX.Element {
  const scene = useGameStore((state) => state.scene);
  const settings = useGameStore((state) => state.settings);
  useGlobalHotkeys();

  const renderScene = (): JSX.Element => {
    switch (scene) {
      case SCENE_IDS.boot:
        return <BootScene />;
      case SCENE_IDS.loading:
        return <LoadingScene />;
      case SCENE_IDS.title:
        return <TitleScene />;
      case SCENE_IDS.sect:
        return <SectScene />;
      case SCENE_IDS.expeditionPrep:
        return <ExpeditionPrepScene />;
      case SCENE_IDS.expeditionShop:
        return <ExpeditionShopScene />;
      case SCENE_IDS.expeditionMap:
        return <ExpeditionScene />;
      case SCENE_IDS.combat:
        return <CombatScene />;
      default:
        return <TitleScene />;
    }
  };

  return (
    <div className="wxmj-app">
      {renderScene()}
      <OverlayManager />
      <ToastBanner />
      <FloatingTextLayer />
      <CutInPlayer simple={settings.cutInSimple} />
    </div>
  );
}
