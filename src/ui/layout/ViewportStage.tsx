import { useLayoutEffect, useState, type ReactNode } from 'react';
import { computeViewportLayout, type ViewportLayout } from './viewportScale';

export interface ViewportStageProps {
  children: ReactNode;
  externalOverlay?: ReactNode;
}

function readWindowLayout(): ViewportLayout {
  if (typeof window === 'undefined') return computeViewportLayout(0, 0);
  return computeViewportLayout(window.innerWidth, window.innerHeight);
}

/** 等比缩放舞台外壳：宣纸云烟装裱外延 + 固定 1600×900 变换舞台 + 未缩放外部插槽 */
export function ViewportStage({ children, externalOverlay }: ViewportStageProps): JSX.Element {
  const [layout, setLayout] = useState<ViewportLayout>(readWindowLayout);
  const [hintDismissed, setHintDismissed] = useState(false);

  useLayoutEffect(() => {
    const sync = (): void => {
      const next = readWindowLayout();
      setLayout(next);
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

  return (
    <div className="wxmj-viewport">
      <div className="wxmj-stage" data-stage-scale={layout.scale.toFixed(4)}>
        {children}
      </div>
      {layout.isCompactWarning && !hintDismissed && (
        <button
          type="button"
          className="wxmj-viewport-hint"
          onClick={() => setHintDismissed(true)}
        >
          当前窗口较小，建议横屏或放大至 1280×720 以上观览长卷 · 点击关闭
        </button>
      )}
      {externalOverlay}
    </div>
  );
}
