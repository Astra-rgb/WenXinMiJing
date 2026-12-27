import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { useLayoutConfigStore } from '../../data/layoutConfigStore';
import { computeElementTarget } from '../../data/elementOverridesRuntime';
import type { ComputedElementTarget } from '../../data/elementOverridesRuntime';
import { getCurrentStageScale } from '../layout/viewportScale';

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface HoverState {
  rect: BoxRect;
  label: string;
}

interface DragStart {
  startX: number;
  startY: number;
  baseX: number;
  baseY: number;
}

const APP_ROOT_SELECTOR = '.wxmj-app';

let pickedDomNode: Element | null = null;

export function setPickedDomNode(node: Element | null): void {
  pickedDomNode = node;
}

export function getPickedDomNode(): Element | null {
  return pickedDomNode && pickedDomNode.isConnected ? pickedDomNode : null;
}

function toBox(el: Element): BoxRect {
  const rect = el.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function sameBox(a: BoxRect, b: BoxRect): boolean {
  return (
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

/** 编辑器自身 / HUD / 根容器本身不参与点选 */
function isExcluded(node: Element | null): boolean {
  if (!node) return true;
  if (node === document.documentElement || node === document.body) return true;
  if (node.classList.contains('wxmj-app')) return true;
  if (node.closest('.wxmj-dev-editor')) return true;
  if (node.closest('.wxmj-dev-picker-hud')) return true;
  return false;
}

function selectorOf(elementId: string): string {
  const index = elementId.indexOf('::');
  return index >= 0 ? elementId.slice(index + 2) : elementId;
}

function resolveSelectedNode(elementId: string | null): Element | null {
  if (!elementId) return null;
  const selector = selectorOf(elementId);
  const picked = getPickedDomNode();
  if (picked) {
    try {
      if (picked.matches(selector)) return picked;
    } catch {
      /* ignore invalid selector */
    }
  }
  const root = document.querySelector(APP_ROOT_SELECTOR);
  if (!root) return null;
  try {
    return root.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * 开发态画布点选覆盖层：捕获阶段悬停高亮 + 点击拦截选中 + 选中框角标拖拽改 offsetX/offsetY。
 * 仅在 `pickMode` 开启且未与建筑画布手柄冲突时接管指针。
 */
export function ElementPickerOverlay(): JSX.Element | null {
  const pickMode = useLayoutConfigStore((state) => state.pickMode);
  const activeTab = useLayoutConfigStore((state) => state.activeTab);
  const showHandles = useLayoutConfigStore((state) => state.showHandles);
  const selectedElementId = useLayoutConfigStore((state) => state.selectedElementId);
  const scene = useGameStore((state) => state.scene);

  const [hover, setHover] = useState<HoverState | null>(null);
  const [selectedRect, setSelectedRect] = useState<BoxRect | null>(null);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<DragStart | null>(null);
  const busyRef = useRef(false);

  const picking = pickMode && !(activeTab === 'buildings' && showHandles);

  useEffect(() => {
    if (!picking) {
      setHover(null);
      return;
    }
    const root = document.querySelector(APP_ROOT_SELECTOR);
    if (!root) return;

    const handleMove = (event: PointerEvent): void => {
      if (busyRef.current) return;
      const raw = event.target instanceof Element ? event.target : null;
      if (isExcluded(raw)) {
        setHover((prev) => (prev === null ? prev : null));
        return;
      }
      const node = raw as Element;
      const box = toBox(node);
      const target = computeElementTarget(node, root, scene, 'element');
      const label = `${target.label} · ${Math.round(box.width)}×${Math.round(box.height)}`;
      setHover((prev) =>
        prev && prev.label === label && sameBox(prev.rect, box) ? prev : { rect: box, label },
      );
    };

    const handleClick = (event: MouseEvent): void => {
      const raw = event.target instanceof Element ? event.target : null;
      if (isExcluded(raw)) return;
      event.preventDefault();
      event.stopPropagation();
      const node = raw as Element;
      setPickedDomNode(node);
      const scope = useLayoutConfigStore.getState().selectedElementScope;
      const target = computeElementTarget(node, root, scene, scope);
      useLayoutConfigStore.getState().selectElement(target.id, target.scope);
    };

    window.addEventListener('pointermove', handleMove, true);
    window.addEventListener('click', handleClick, true);
    return () => {
      window.removeEventListener('pointermove', handleMove, true);
      window.removeEventListener('click', handleClick, true);
    };
  }, [picking, scene]);

  // 选中框每帧对齐真实 DOM 位置（自动跟随 transform / 布局刷新）
  useEffect(() => {
    if (!selectedElementId) {
      setPickedDomNode(null);
      setSelectedRect(null);
      return;
    }
    let raf = 0;
    const tick = (): void => {
      const node = resolveSelectedNode(selectedElementId);
      const next = node ? toBox(node) : null;
      setSelectedRect((prev) => {
        if (prev === null && next === null) return prev;
        if (prev && next && sameBox(prev, next)) return prev;
        return next;
      });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [selectedElementId]);

  // 角标拖拽：直接写 offsetX / offsetY
  useEffect(() => {
    if (!dragging) return;

    const handleMove = (event: PointerEvent): void => {
      const start = dragRef.current;
      if (!start) return;
      const root = document.querySelector(APP_ROOT_SELECTOR);
      const node = resolveSelectedNode(useLayoutConfigStore.getState().selectedElementId);
      if (!root || !node) return;
      const scope = useLayoutConfigStore.getState().selectedElementScope;
      const target = computeElementTarget(node, root, scene, scope);
      const scale = getCurrentStageScale();
      useLayoutConfigStore.getState().patchElementOverride(
        { id: target.id, sceneId: target.sceneId, selector: target.selector, label: target.label, scope: target.scope },
        {
          offsetX: Math.round(start.baseX + (event.clientX - start.startX) / scale),
          offsetY: Math.round(start.baseY + (event.clientY - start.startY) / scale),
        },
      );
    };

    const handleUp = (): void => {
      busyRef.current = false;
      dragRef.current = null;
      setDragging(false);
    };

    window.addEventListener('pointermove', handleMove, true);
    window.addEventListener('pointerup', handleUp, true);
    return () => {
      window.removeEventListener('pointermove', handleMove, true);
      window.removeEventListener('pointerup', handleUp, true);
    };
  }, [dragging, scene]);

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!selectedElementId) return;
    event.preventDefault();
    event.stopPropagation();
    const existing = useLayoutConfigStore.getState().config.elements?.[selectedElementId];
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      baseX: existing?.offsetX ?? 0,
      baseY: existing?.offsetY ?? 0,
    };
    busyRef.current = true;
    setDragging(true);
  };

  if (!picking && !selectedRect) return null;

  return (
    <div className="wxmj-dev-picker-hud" aria-hidden="true">
      {picking && hover && (
        <div
          className="wxmj-dev-hover-box"
          style={{ left: hover.rect.left, top: hover.rect.top, width: hover.rect.width, height: hover.rect.height }}
        >
          <span className="wxmj-dev-hover-tag">{hover.label}</span>
        </div>
      )}

      {selectedRect && (
        <div
          className="wxmj-dev-selected-box"
          style={{ left: selectedRect.left, top: selectedRect.top, width: selectedRect.width, height: selectedRect.height }}
        >
          <div className="wxmj-dev-drag-pill" onPointerDown={startDrag} title="按住拖拽改偏移">
            拖
          </div>
        </div>
      )}
    </div>
  );
}
