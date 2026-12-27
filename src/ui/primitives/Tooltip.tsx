import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface TooltipProps {
  content: ReactNode;
  title?: ReactNode;
  children: ReactNode;
  placement?: 'bottom' | 'top' | 'left';
}

const VIEW_PAD = 12;
const GAP = 8;

/** 宣纸富文本悬停提示：通过 Portal 挂载到 body，自动按视口边界夹紧与翻转，绝不被滚动容器或弹窗裁切 */
export function Tooltip({ content, title, children, placement = 'bottom' }: TooltipProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<CSSProperties>({ position: 'fixed', left: -9999, top: -9999, visibility: 'hidden' });
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;

    const aRect = anchor.getBoundingClientRect();
    const tRect = tip.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = 0;
    let left = 0;

    if (placement === 'left') {
      left = aRect.left - tRect.width - GAP;
      if (left < VIEW_PAD) {
        left = aRect.right + GAP;
      }
      top = aRect.top + aRect.height / 2 - tRect.height / 2;
    } else if (placement === 'top') {
      left = aRect.left;
      top = aRect.top - tRect.height - GAP;
      if (top < VIEW_PAD) {
        top = aRect.bottom + GAP;
      }
    } else {
      left = aRect.left;
      top = aRect.bottom + GAP;
      if (top + tRect.height > vh - VIEW_PAD && aRect.top - tRect.height - GAP >= VIEW_PAD) {
        top = aRect.top - tRect.height - GAP;
      }
    }

    if (left + tRect.width > vw - VIEW_PAD) {
      left = vw - VIEW_PAD - tRect.width;
    }
    if (left < VIEW_PAD) left = VIEW_PAD;

    if (top + tRect.height > vh - VIEW_PAD) {
      top = vh - VIEW_PAD - tRect.height;
    }
    if (top < VIEW_PAD) top = VIEW_PAD;

    setCoords({
      position: 'fixed',
      left: Math.round(left),
      top: Math.round(top),
      visibility: 'visible',
    });
  }, [placement]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    reposition();
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [open, reposition, content, title]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (anchorRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <span
      ref={anchorRef}
      className="ink-tooltip-anchor"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onDragStart={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onClick={(event) => {
        const isCoarse =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(pointer: coarse)').matches;
        if (!isCoarse) return;
        const targetEl = event.target as HTMLElement | null;
        if (targetEl?.closest('button, a, input, [role="button"]')) {
          setOpen(false);
          return;
        }
        setOpen((prev) => !prev);
      }}
    >
      {children}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div ref={tipRef} className="ink-tooltip is-portal" role="tooltip" style={coords}>
            {title && <div className="ink-tooltip-title">{title}</div>}
            <div className="ink-tooltip-line">{content}</div>
          </div>,
          document.body,
        )}
    </span>
  );
}
