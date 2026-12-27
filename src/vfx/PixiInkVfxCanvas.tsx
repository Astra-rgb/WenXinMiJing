import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ActionClashState, UnitEffectInstance } from './VfxDirector';
import type { InkVfxEngine, TargetAnchor } from './pixi/InkVfxEngine';
import type { Point2D } from './pixi/inkPresets';
import { isMobileMemoryConstrained } from '../ui/layout/viewportScale';

export interface PixiInkVfxCanvasProps {
  stageRef: RefObject<HTMLDivElement | null>;
  clash: ActionClashState | null;
  unitEffects: readonly UnitEffectInstance[];
  battleSpeed: number;
  onReadyChange?: (ready: boolean) => void;
}

function measureElementInStage(
  stageEl: HTMLElement,
  targetEl: HTMLElement,
  xRatio = 0.5,
  yRatio = 0.48,
): { center: Point2D; footY: number } {
  const stageRect = stageEl.getBoundingClientRect();
  const rect = targetEl.getBoundingClientRect();
  const scaleX = stageRect.width > 0 && stageEl.clientWidth > 0 ? stageRect.width / stageEl.clientWidth : 1;
  const scaleY = stageRect.height > 0 && stageEl.clientHeight > 0 ? stageRect.height / stageEl.clientHeight : 1;
  return {
    center: {
      x: (rect.left - stageRect.left + rect.width * xRatio) / scaleX,
      y: (rect.top - stageRect.top + rect.height * yRatio) / scaleY,
    },
    footY: (rect.bottom - stageRect.top) / scaleY,
  };
}

function escapeAttr(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function PixiInkVfxCanvas({
  stageRef,
  clash,
  unitEffects,
  battleSpeed,
  onReadyChange,
}: PixiInkVfxCanvasProps): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<InkVfxEngine | null>(null);
  const readyRef = useRef(false);
  const [readyTick, setReadyTick] = useState(0);
  const lastClashIdRef = useRef<number | null>(null);
  const seenEffectIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (isMobileMemoryConstrained()) {
      readyRef.current = false;
      onReadyChange?.(false);
      return undefined;
    }
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;

    void (async () => {
      try {
        const { InkVfxEngine: EngineCtor } = await import('./pixi/InkVfxEngine');
        if (cancelled || !hostRef.current) return;
        const engine = new EngineCtor();
        const ok = await engine.init(hostRef.current);
        if (cancelled || !ok) {
          engine.destroy();
          return;
        }
        engine.setSpeed(battleSpeed);
        engineRef.current = engine;
        readyRef.current = true;
        setReadyTick((n) => n + 1);
        onReadyChange?.(true);
      } catch {
        readyRef.current = false;
        onReadyChange?.(false);
      }
    })();

    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          const el = hostRef.current;
          if (!el || !engineRef.current) return;
          engineRef.current.resize(el.clientWidth, el.clientHeight);
        })
      : null;
    observer?.observe(host);

    return () => {
      cancelled = true;
      observer?.disconnect();
      readyRef.current = false;
      onReadyChange?.(false);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setSpeed(battleSpeed);
  }, [battleSpeed]);

  useEffect(() => {
    if (!clash || !readyRef.current || !engineRef.current) return;
    if (lastClashIdRef.current === clash.id) return;

    let rafId = 0;
    rafId = requestAnimationFrame(() => {
      const stageEl = stageRef.current;
      const engine = engineRef.current;
      if (!stageEl || !engine) return;
      lastClashIdRef.current = clash.id;

      const stageW = stageEl.clientWidth || 960;
      const stageH = stageEl.clientHeight || 420;
      const attackerEl = stageEl.querySelector<HTMLElement>(
        `[data-clash-unit-id="${escapeAttr(clash.attackerId)}"]`,
      );
      const weaponXRatio = clash.attackerFaction === 'player' ? 0.72 : 0.28;
      const attackerAnchor: Point2D = attackerEl
        ? measureElementInStage(stageEl, attackerEl, weaponXRatio, 0.42).center
        : {
            x: clash.attackerFaction === 'player' ? stageW * 0.40 : stageW * 0.60,
            y: stageH * 0.52,
          };

      const targets = clash.targets && clash.targets.length > 0
        ? clash.targets
        : clash.targetId
          ? [{
              unitId: clash.targetId,
              name: clash.targetName ?? '',
              faction: clash.targetFaction ?? 'enemy',
              artKey: clash.targetArtKey ?? clash.attackerArtKey,
              valueText: clash.damageText ?? clash.supportText,
            }]
          : [];

      const targetAnchors: TargetAnchor[] = targets.map((t, idx) => {
        const el = stageEl.querySelector<HTMLElement>(`[data-clash-unit-id="${escapeAttr(t.unitId)}"]`);
        if (el) {
          const measured = measureElementInStage(stageEl, el);
          return { target: t, point: measured.center, footY: measured.footY };
        }
        const fallbackX = t.faction === 'enemy' ? stageW * (0.58 + idx * 0.08) : stageW * (0.42 - idx * 0.08);
        return { target: t, point: { x: fallbackX, y: stageH * 0.56 }, footY: stageH * 0.82 };
      });

      engine.playClash(clash, attackerAnchor, targetAnchors);
    });

    return () => cancelAnimationFrame(rafId);
  }, [clash, readyTick, stageRef]);

  useEffect(() => {
    if (!readyRef.current || !engineRef.current || unitEffects.length === 0) return;
    const stageEl = stageRef.current;
    const engine = engineRef.current;
    if (!stageEl) return;

    const clashOwnedIds = new Set<string>();
    if (clash) {
      clashOwnedIds.add(clash.attackerId);
      if (clash.targetId) clashOwnedIds.add(clash.targetId);
      for (const t of clash.targets ?? []) clashOwnedIds.add(t.unitId);
    }

    for (const fx of unitEffects) {
      if (seenEffectIdsRef.current.has(fx.id)) continue;
      seenEffectIdsRef.current.add(fx.id);
      if (clashOwnedIds.has(fx.unitId)) continue;

      const unitEl = stageEl.querySelector<HTMLElement>(
        `[data-stage-unit-id="${escapeAttr(fx.unitId)}"] .ink-unit-art`,
      );
      if (!unitEl) continue;
      const measured = measureElementInStage(stageEl, unitEl);
      const facingRight = !fx.unitId.startsWith('enemy:');
      engine.playUnitEffect(fx.kind, measured.center, measured.footY, facingRight);
    }

    if (seenEffectIdsRef.current.size > 120) {
      const liveIds = new Set(unitEffects.map((e) => e.id));
      for (const id of Array.from(seenEffectIdsRef.current)) {
        if (!liveIds.has(id)) seenEffectIdsRef.current.delete(id);
      }
    }
  }, [unitEffects, clash, stageRef]);

  return <div ref={hostRef} className="pixi-ink-vfx-layer" aria-hidden="true" />;
}
