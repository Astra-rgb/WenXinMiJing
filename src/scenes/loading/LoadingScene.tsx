import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { preloadAssets } from '../../services/AssetLoader';
import type { AssetKey } from '../../core/types/asset.types';
import type { ElementType } from '../../core/types/common.types';
import { BOOT_MANIFEST } from '../../data/manifests/boot.manifest';
import { SECT_MANIFEST } from '../../data/manifests/sect.manifest';
import {
  OUTER_MANIFEST,
  buildCombatEssentialKeys,
  buildExpeditionPreloadPlan,
} from '../../data/manifests/outer.manifest';
import { BrushProgressBar } from '../../ui/primitives/BrushProgressBar';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { isMobileMemoryConstrained } from '../../ui/layout/viewportScale';
import { FOOD_CHECK_INTERVAL, STACK_LIMITS } from '../../core/constants/economy.constants';
import {
  CLEAR_MIASMA_CRIT_BONUS,
  CLEAR_MIASMA_DAO_HEART_REDUCTION,
  CLEAR_MIASMA_HIT_BONUS,
  POTION_COOLDOWN,
} from '../../core/constants/combat.constants';

const MANIFESTS: Record<string, readonly AssetKey[]> = {
  [SCENE_IDS.title]: BOOT_MANIFEST,
  [SCENE_IDS.sect]: SECT_MANIFEST,
  [SCENE_IDS.expeditionPrep]: SECT_MANIFEST,
  [SCENE_IDS.expeditionShop]: SECT_MANIFEST,
  [SCENE_IDS.expeditionMap]: OUTER_MANIFEST,
  [SCENE_IDS.combat]: OUTER_MANIFEST,
};

const MOBILE_MANIFESTS: Record<string, readonly AssetKey[]> = {
  [SCENE_IDS.title]: ['scene.title', 'ui.title_logo'],
  [SCENE_IDS.sect]: ['scene.sect_main'],
  [SCENE_IDS.expeditionPrep]: ['scene.world_map'],
  [SCENE_IDS.expeditionShop]: ['scene.expedition_shop'],
  [SCENE_IDS.expeditionMap]: ['scene.expedition_map'],
  [SCENE_IDS.combat]: ['scene.combat_outer'],
};

const TIPS = [
  `小型秘境 1 格 ${STACK_LIMITS.ward_orb} 颗破障珠恰可维持三档·浓障`,
  `迷障一档·清朗时我方命中 +${CLEAR_MIASMA_HIT_BONUS}%、暴击 +${CLEAR_MIASMA_CRIT_BONUS}%，道心扣减 -${Math.round(CLEAR_MIASMA_DAO_HEART_REDUCTION * 100)}%`,
  `食物每 ${FOOD_CHECK_INTERVAL} 个新节点判定一次（序章与终点首领节点豁免），断粮全队道心 -30`,
  `丹药各自独立 ${POTION_COOLDOWN} 调息，可在战斗中直接点击行囊服用`,
  '道心破碎将在敌方空位具象【心魔化身】，击杀化身可令本体回复 +50 道心与 +2 灵气',
];

/** 加载页：按目标场景 manifest 预加载，底部毛笔墨迹进度条 */
export function LoadingScene(): JSX.Element {
  const loading = useGameStore((state) => state.loading);
  const reportLoading = useGameStore((state) => state.reportLoading);
  const finishLoading = useGameStore((state) => state.finishLoading);
  const [showSkip, setShowSkip] = useState(false);

  useEffect(() => {
    const target = loading.targetScene ?? SCENE_IDS.title;
    const constrained = isMobileMemoryConstrained();
    const manifests = constrained ? MOBILE_MANIFESTS : MANIFESTS;
    let keys: readonly AssetKey[] = manifests[target] ?? (constrained ? (['scene.title'] as const) : BOOT_MANIFEST);
    if (!constrained) {
      const state = useGameStore.getState();
      const activeExpedition = state.save?.activeExpedition;
      const partyElements: ElementType[] = (activeExpedition?.partyOrder ?? [])
        .map((discipleId) => state.save?.disciples[discipleId]?.element)
        .filter((element): element is ElementType => Boolean(element));
      if (target === SCENE_IDS.expeditionMap) {
        keys = buildExpeditionPreloadPlan(partyElements, { isTutorial: activeExpedition?.isTutorial }).essential;
      } else if (target === SCENE_IDS.combat) {
        keys = buildCombatEssentialKeys(partyElements);
      }
    }
    let cancelled = false;
    let finishTimer: ReturnType<typeof setTimeout> | undefined;
    setShowSkip(false);
    const skipTimer = setTimeout(() => {
      if (!cancelled) setShowSkip(true);
    }, 5000);

    void preloadAssets(keys, (progress) => {
      if (cancelled) return;
      reportLoading({ loaded: progress.loaded, total: progress.total, label: progress.label });
    }).then(() => {
      if (cancelled) return;
      finishTimer = setTimeout(() => finishLoading(), 180);
    });
    return () => {
      cancelled = true;
      clearTimeout(skipTimer);
      if (finishTimer !== undefined) clearTimeout(finishTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading.targetScene]);

  const tip = TIPS[Math.floor((loading.loaded + 1) % TIPS.length)];

  return (
    <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
      <div className="ink-col" style={{ width: 'min(660px, 92%)', gap: 18 }}>
        <div
          className="ink-loading-title"
          style={{ textAlign: 'center', color: 'var(--ink-text)' }}
        >
          展卷 · {loading.label || '研墨'}
        </div>
        <BrushProgressBar
          value={loading.total > 0 ? loading.loaded : 0}
          max={Math.max(loading.total, 1)}
          tone="cinnabar"
          height={18}
          showValue
        />
        <div className="ink-muted" style={{ textAlign: 'center' }}>
          {loading.total > 0 ? `已铺宣纸 ${loading.loaded} / ${loading.total} 幅` : '正在读取资产清单'}
        </div>
        <div className="ink-panel" style={{ marginTop: 8 }}>
          <div className="ink-panel-body ink-row" style={{ gap: 12 }}>
            <span className="ink-badge danger" style={{ flexShrink: 0 }}>秘境锦囊</span>
            <span className="ink-muted">{tip}</span>
          </div>
        </div>
        {showSkip && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}>
            <button type="button" className="ink-btn is-sm" onClick={() => finishLoading()}>
              跳过等待，直接进入
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
