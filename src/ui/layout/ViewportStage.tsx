import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { computeViewportLayout, type ViewportLayout } from './viewportScale';

export interface ViewportStageProps {
  children: ReactNode;
  externalOverlay?: ReactNode;
}

function readWindowLayout(): ViewportLayout {
  if (typeof window === 'undefined') return computeViewportLayout(0, 0);
  return computeViewportLayout(window.innerWidth, window.innerHeight);
}

function detectCoarsePointer(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return coarse || touchPoints;
}

function detectFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  return typeof document.documentElement?.requestFullscreen === 'function';
}

/** 等比缩放舞台外壳：宣纸云烟装裱外延 + 固定 1600×900 变换舞台 + 移动端横屏引导/全屏切换 + 未缩放外部插槽 */
export function ViewportStage({ children, externalOverlay }: ViewportStageProps): JSX.Element {
  const [layout, setLayout] = useState<ViewportLayout>(readWindowLayout);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [isCoarsePointer, setIsCoarsePointer] = useState(detectCoarsePointer);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const fullscreenSupported = detectFullscreenSupported();

  useLayoutEffect(() => {
    const sync = (): void => {
      const next = readWindowLayout();
      setLayout(next);
      setIsCoarsePointer(detectCoarsePointer());
      document.documentElement.style.setProperty('--wxmj-stage-scale', String(next.scale));
    };
    sync();
    const visualViewport = window.visualViewport;
    window.addEventListener('resize', sync);
    visualViewport?.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      visualViewport?.removeEventListener('resize', sync);
      document.documentElement.style.setProperty('--wxmj-stage-scale', '1');
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onFsChange = (): void => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    onFsChange();
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const enterFullscreenLandscape = async (): Promise<void> => {
    try {
      if (!document.fullscreenElement && document.documentElement?.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      const orientation = (window.screen as unknown as { orientation?: { lock?: (mode: string) => Promise<void> } })
        ?.orientation;
      await orientation?.lock?.('landscape');
    } catch {
      // 部分浏览器（如 iOS Safari）不支持方向锁定或全屏，静默降级
    }
  };

  const toggleFullscreen = async (): Promise<void> => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else {
        await enterFullscreenLandscape();
      }
    } catch {
      // 静默回退
    }
  };

  return (
    <div className="wxmj-viewport">
      <div className="wxmj-stage" data-stage-scale={layout.scale.toFixed(4)}>
        {children}
      </div>
      {layout.isPortrait && !portraitDismissed && (
        <div className="wxmj-portrait-overlay" role="dialog" aria-modal="true" aria-label="建议横屏观览">
          <div className="wxmj-portrait-card">
            <div className="wxmj-portrait-title">横屏观览长卷</div>
            <p className="wxmj-portrait-desc">
              本作为 16:9 横屏水墨长卷，旋转手机横屏可获完整视野与触控体验。
            </p>
            <div className="wxmj-portrait-actions">
              {fullscreenSupported && (
                <button
                  type="button"
                  className="ink-btn is-primary"
                  onClick={() => {
                    void enterFullscreenLandscape();
                  }}
                >
                  全屏横屏
                </button>
              )}
              <button
                type="button"
                className="ink-btn"
                onClick={() => setPortraitDismissed(true)}
              >
                仍以竖屏继续
              </button>
            </div>
          </div>
        </div>
      )}
      {isCoarsePointer && fullscreenSupported && !layout.isPortrait && (
        <button
          type="button"
          className="wxmj-fullscreen-btn"
          onClick={() => {
            void toggleFullscreen();
          }}
        >
          {isFullscreen ? '退出全屏' : '全屏'}
        </button>
      )}
      {!isCoarsePointer && layout.isCompactWarning && !layout.isPortrait && layout.offsetY >= 28 && !hintDismissed && (
        <button
          type="button"
          className="wxmj-viewport-hint"
          onClick={() => setHintDismissed(true)}
        >
          当前窗口较小，建议放大至 1280×720 以上观览长卷 · 点击关闭
        </button>
      )}
      {externalOverlay}
    </div>
  );
}
