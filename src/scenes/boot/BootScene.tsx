import { useEffect } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { hasSave } from '../../services/SaveService';
import { preloadAssets } from '../../services/AssetLoader';
import { BOOT_MANIFEST } from '../../data/manifests/boot.manifest';

/** 启动页：宣纸淡墨 + 水墨印章淡入，后台检测存档与资产清单 */
export function BootScene(): JSX.Element {
  const startLoading = useGameStore((state) => state.startLoading);
  const setBootReady = useGameStore((state) => state.setBootReady);
  const bootReady = useGameStore((state) => state.bootReady);
  const canResume = hasSave();

  useEffect(() => {
    let cancelled = false;
    void preloadAssets(BOOT_MANIFEST).then(() => {
      if (!cancelled) setBootReady(true);
    });
    const timer = setTimeout(() => {
      if (!cancelled) startLoading('title');
    }, 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [startLoading, setBootReady]);

  return (
    <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
      <div className="ink-col ink-center" style={{ gap: 18 }}>
        <div
          style={{
            width: 88,
            height: 88,
            display: 'grid',
            placeItems: 'center',
            border: '2px solid #8f3229',
            color: '#8f3229',
            fontSize: 30,
            letterSpacing: '0.1em',
            transform: 'rotate(-3deg)',
            animation: 'ink-toast-in 0.9s ease',
          }}
        >
          问心
        </div>
        <div className="ink-title-sub">水墨问心 · 秘境长卷</div>
        <div className="ink-muted">
          {bootReady ? '资产清单已校验' : '正在校验资产清单…'} · {canResume ? '检测到本地存档' : '未发现本地存档'}
        </div>
      </div>
    </div>
  );
}
