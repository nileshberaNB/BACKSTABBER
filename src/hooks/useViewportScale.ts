import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

export function computeHudScale(): number {
  if (typeof window === 'undefined') return 0.85;
  return Math.min(0.92, Math.max(0.68, window.innerHeight / 1080));
}

export function useHudScale(): number {
  const [hudScale, setHudScale] = useState<number>(() => computeHudScale());

  useEffect(() => {
    const handleResize = () => {
      setHudScale(computeHudScale());
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return hudScale;
}

export interface ModalAutoScaleOptions {
  containerRef?: RefObject<HTMLElement | null>;
  minScale?: number;
  marginY?: number;
  shortViewportThreshold?: number;
  reobserveKey?: unknown;
}

export function useModalAutoScale(
  ref: RefObject<HTMLElement | null>,
  maxHeightRatio = 0.68,
  maxScale = 1.0,
  options?: ModalAutoScaleOptions,
): number {
  const containerRef = options?.containerRef;
  const minScale = options?.minScale ?? 0.5;
  const marginY = options?.marginY ?? 20;
  const shortViewportThreshold = options?.shortViewportThreshold ?? 860;
  const reobserveKey = options?.reobserveKey;
  const [scale, setScale] = useState<number>(1);

  const updateScale = useCallback(() => {
    const el = ref.current;
    if (!el || el.offsetHeight <= 0 || el.offsetWidth <= 0) return;

    const containerEl = containerRef?.current;
    let targetHeight: number;
    let availableWidth: number;

    if (containerEl && containerEl.clientHeight > 0 && containerEl.clientWidth > 0) {
      const safeHeight = Math.max(200, containerEl.clientHeight - marginY * 2);
      const ratioHeight = containerEl.clientHeight * maxHeightRatio;
      targetHeight =
        window.innerHeight < shortViewportThreshold
          ? safeHeight
          : Math.min(safeHeight, ratioHeight);
      availableWidth = containerEl.clientWidth * 0.94;
    } else {
      targetHeight = window.innerHeight * maxHeightRatio;
      availableWidth = window.innerWidth * 0.9;
    }

    const scaleByHeight = targetHeight / el.offsetHeight;
    const scaleByWidth = availableWidth / el.offsetWidth;
    const nextScale = Math.min(maxScale, Math.max(minScale, Math.min(scaleByHeight, scaleByWidth)));
    setScale(nextScale);
  }, [ref, containerRef, maxHeightRatio, maxScale, minScale, marginY, shortViewportThreshold]);

  useLayoutEffect(() => {
    updateScale();
  }, [updateScale, reobserveKey]);

  useEffect(() => {
    window.addEventListener('resize', updateScale);
    const el = ref.current;
    const containerEl = containerRef?.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => updateScale())
        : null;
    if (resizeObserver) {
      if (el) resizeObserver.observe(el);
      if (containerEl) resizeObserver.observe(containerEl);
    }
    return () => {
      window.removeEventListener('resize', updateScale);
      resizeObserver?.disconnect();
    };
  }, [ref, containerRef, updateScale, reobserveKey]);

  return scale;
}
