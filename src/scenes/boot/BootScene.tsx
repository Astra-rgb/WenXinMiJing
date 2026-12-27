import { useEffect } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { preloadAssets } from '../../services/AssetLoader';
import { BOOT_MANIFEST } from '../../data/manifests/boot.manifest';
import { isMobileMemoryConstrained } from '../../ui/layout/viewportScale';

/** 启动页：宣纸淡墨 + 水墨印章淡入，后台检测存档与资产清单 */
export function BootScene(): JSX.Element {
  const startLoading = useGameStore((state) => state.startLoading);
  const setBootReady = useGameStore((state) => state.setBootReady);

  useEffect(() => {
    let cancelled = false;
    const keys = isMobileMemoryConstrained() ? (['scene.title', 'ui.title_logo'] as const) : BOOT_MANIFEST;
    void preloadAssets(keys).then(() => {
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
      <div className="ink-col ink-center" style={{ gap: 20 }}>
        <div
          style={{
            position: 'relative',
            width: 108,
            height: 108,
            display: 'grid',
            placeItems: 'center',
            borderRadius: '50%',
            border: '1px solid var(--ink-line)',
            background: 'radial-gradient(circle, rgba(250,247,240,0.95) 0%, rgba(239,233,220,0.5) 100%)',
            boxShadow: '0 10px 28px rgba(140, 42, 33, 0.14)',
            animation: 'ink-toast-in 0.85s var(--ink-ease)',
          }}
        >
          <div
            className="ink-boot-seal"
            style={{
              width: 78,
              height: 78,
              display: 'grid',
              placeItems: 'center',
              border: '2px solid var(--ink-cinnabar)',
              borderRadius: 4,
              color: 'var(--ink-cinnabar)',
              background: 'rgba(179, 58, 46, 0.06)',
              transform: 'rotate(-3deg)',
            }}
          >
            问心
          </div>
        </div>
      </div>
    </div>
  );
}
