import { useEffect } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { preloadAssets } from '../../services/AssetLoader';
import type { AssetKey } from '../../core/types/asset.types';
import { BOOT_MANIFEST } from '../../data/manifests/boot.manifest';
import { SECT_MANIFEST } from '../../data/manifests/sect.manifest';
import { OUTER_MANIFEST } from '../../data/manifests/outer.manifest';
import { BrushProgressBar } from '../../ui/primitives/BrushProgressBar';
import { SCENE_IDS } from '../../core/constants/scene.constants';

const MANIFESTS: Record<string, readonly AssetKey[]> = {
  [SCENE_IDS.title]: BOOT_MANIFEST,
  [SCENE_IDS.sect]: SECT_MANIFEST,
  [SCENE_IDS.expeditionPrep]: SECT_MANIFEST,
  [SCENE_IDS.expeditionShop]: SECT_MANIFEST,
  [SCENE_IDS.expeditionMap]: OUTER_MANIFEST,
  [SCENE_IDS.combat]: OUTER_MANIFEST,
};

const TIPS = [
  '小型秘境 1 格 3 颗破障珠恰可维持三档·浓障',
  '迷障一档·清朗时我方命中 +5%、暴击 +5%，道心扣减 -10%',
  '食物每 4 个新节点判定一次，断粮全队道心 -30',
  '丹药各自独立 1 CD，可在战斗中直接点击行囊服用',
  '魔化弟子会被镜像移到敌方阵营，打醒可拉回',
];

/** 加载页：按目标场景 manifest 预加载，底部毛笔墨迹进度条 */
export function LoadingScene(): JSX.Element {
  const loading = useGameStore((state) => state.loading);
  const reportLoading = useGameStore((state) => state.reportLoading);
  const finishLoading = useGameStore((state) => state.finishLoading);

  useEffect(() => {
    const target = loading.targetScene ?? SCENE_IDS.title;
    const keys = MANIFESTS[target] ?? BOOT_MANIFEST;
    let cancelled = false;
    void preloadAssets(keys, (progress) => {
      if (cancelled) return;
      reportLoading({ loaded: progress.loaded, total: progress.total, label: progress.label });
    }).then(() => {
      if (cancelled) return;
      const timer = setTimeout(() => finishLoading(), 180);
      return () => clearTimeout(timer);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading.targetScene]);

  const tip = TIPS[Math.floor((loading.loaded + 1) % TIPS.length)];

  return (
    <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
      <div className="ink-col" style={{ width: '660px', gap: 18 }}>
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
      </div>
    </div>
  );
}
