import { lazy, Suspense, useEffect } from 'react';
import { useGameStore } from '../store/useGameStore';
import { SCENE_IDS } from '../core/constants/scene.constants';
import { HOTKEYS } from '../core/constants/scene.constants';
import { applyLayoutCssVars, useLayoutConfigStore } from '../data/layoutConfigStore';
import { applyElementOverridesStyle, applyElementTextOverrides } from '../data/elementOverridesRuntime';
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
import { SKILLS, isAoeSkill } from '../data/tables/skills.table';
import { evaluateSkillAvailability } from '../modules/combat/SkillAvailability';
import { ViewportStage } from '../ui/layout/ViewportStage';

/** 开发态才存在：生产构建下该常量为 null，编辑器动态导入随之被摇树剔除 */
const DevVisualEditor = import.meta.env.DEV
  ? lazy(() =>
      import('../ui/dev/VisualEditorOverlay').then((module) => ({ default: module.VisualEditorOverlay })),
    )
  : null;

/** 全局快捷键：ESC 取消选择/暂停，战斗内 1–4 选技、W 换位、Space 结束回合，F2 开发态布局编辑器 */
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
  const swapMode = useGameStore((state) => state.swapMode);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const toggleEditor = useLayoutConfigStore((state) => state.toggleEditor);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (import.meta.env.DEV && event.key === 'F2') {
        event.preventDefault();
        toggleEditor();
        return;
      }
      if (event.key === HOTKEYS.escape) {
        if (import.meta.env.DEV) {
          const layout = useLayoutConfigStore.getState();
          if (layout.editorOpen && (layout.selectedElementId !== null || layout.pickMode)) {
            event.preventDefault();
            if (layout.selectedElementId !== null) layout.selectElement(null);
            else layout.setPickMode(false);
            return;
          }
        }
        event.preventDefault();
        const state = useGameStore.getState();
        if (state.confirm) {
          state.resolveConfirm(false);
          return;
        }
        if (state.endingTheaterOpen) {
          state.setEndingTheaterOpen(false);
          return;
        }
        if (state.questOpen) {
          state.setQuestOpen(false);
          return;
        }
        if (state.glossaryOpen) {
          state.setGlossaryOpen(false);
          return;
        }
        if (state.vaultOpen) {
          state.setVaultOpen(false);
          return;
        }
        if (state.selectedDiscipleId) {
          state.openDisciplePanel(null);
          return;
        }
        if (state.selectedBuilding) {
          state.openBuildingPanel(null);
          return;
        }
        if (state.scene === SCENE_IDS.combat) {
          if (state.logOpen) {
            state.setLogOpen(false);
            return;
          }
          let handled = false;
          if (state.selectedSkillId !== null) {
            state.selectSkill(null);
            handled = true;
          }
          if (state.swapMode) {
            state.toggleSwapMode();
            handled = true;
          }
          const potionEvent = new CustomEvent('wxmj:combat-escape', { cancelable: true });
          window.dispatchEvent(potionEvent);
          if (handled || potionEvent.defaultPrevented) return;
        }
        setPaused(!state.paused);
        return;
      }
      if (scene !== SCENE_IDS.combat || paused || confirm) return;
      const state = useGameStore.getState();
      if (state.resolving) return;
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
        const combat = state.combat;
        if (!combat) return;
        const skillIds = activeUnitSkillIds(state);
        const skillId = skillIds[slotIndex];
        const skill = skillId ? SKILLS[skillId] : undefined;
        if (!skillId || !skill) return;
        const level = combat.skillLevelsByUnit[combat.activeUnitId ?? '']?.[skillId] ?? 1;
        const avail = evaluateSkillAvailability(combat, combat.activeUnitId ?? '', skillId, { skillLevel: level });
        if (!avail.usable) {
          if (avail.blockReason === 'no_legal_target') state.pushToast(avail.reasonText, 'warn');
          return;
        }
        const legal = avail.legalTargets;
        if (isAoeSkill(skill) || skill.targetKind === 'self') {
          state.castSkill(skillId, undefined);
          return;
        }
        if ((skill.targetKind === 'enemy' || skill.targetKind === 'ally') && legal.length > 1) {
          selectSkill(selectedSkillId === skillId ? null : skillId);
          return;
        }
        state.castSkill(skillId, legal[0]?.unitId);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [scene, paused, confirm, resolveConfirm, setPaused, selectSkill, toggleSwapMode, endTurn, selectedSkillId, swapMode, openDisciplePanel, toggleEditor]);
}

export function SceneManager(): JSX.Element {
  const scene = useGameStore((state) => state.scene);
  const settings = useGameStore((state) => state.settings);
  const layoutConfig = useLayoutConfigStore((state) => state.config);
  const editorOpen = useLayoutConfigStore((state) => state.editorOpen);
  useGlobalHotkeys();

  useEffect(() => {
    applyLayoutCssVars(layoutConfig);
  }, [layoutConfig]);

  const elements = layoutConfig.elements ?? {};

  // 元素覆写：CSS 规则注入（开发态与生产态均生效）
  useEffect(() => {
    applyElementOverridesStyle(elements);
  }, [elements]);

  // 文本覆写：仅在存在 text 覆写时才挂 MutationObserver，状态刷新后重新覆盖
  useEffect(() => {
    applyElementTextOverrides(elements);
    const hasText = Object.values(elements).some((item) => typeof item.text === 'string' && item.text !== '');
    if (!hasText) return undefined;
    const host = document.querySelector('.wxmj-app');
    if (!host) return undefined;

    let pending = false;
    const observer = new MutationObserver(() => {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(() => {
        pending = false;
        applyElementTextOverrides(elements, host as HTMLElement);
      });
    });
    observer.observe(host, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [elements]);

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
    <ViewportStage
      externalOverlay={
        DevVisualEditor && editorOpen ? (
          <Suspense fallback={null}>
            <DevVisualEditor />
          </Suspense>
        ) : null
      }
    >
      <div className="wxmj-app" data-scene={scene}>
        {renderScene()}
        <OverlayManager />
        <ToastBanner />
        <FloatingTextLayer />
        <CutInPlayer simple={settings.cutInSimple} />
      </div>
    </ViewportStage>
  );
}
