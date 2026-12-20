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

export function useModalAutoScale(
  ref: RefObject<HTMLElement | null>,
  maxHeightRatio = 0.68,
  maxScale = 1.0,
): number {
  const [scale, setScale] = useState<number>(1);

  const updateScale = useCallback(() => {
    const el = ref.current;
    if (!el || el.offsetHeight <= 0 || el.offsetWidth <= 0) return;
    const targetHeight = window.innerHeight * maxHeightRatio;
    const scaleByHeight = targetHeight / el.offsetHeight;
    const scaleByWidth = (window.innerWidth * 0.9) / el.offsetWidth;
    const nextScale = Math.min(maxScale, Math.max(0.5, Math.min(scaleByHeight, scaleByWidth)));
    setScale(nextScale);
  }, [ref, maxHeightRatio, maxScale]);

  useLayoutEffect(() => {
    updateScale();
  }, [updateScale]);

  useEffect(() => {
    window.addEventListener('resize', updateScale);
    const el = ref.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && el
        ? new ResizeObserver(() => updateScale())
        : null;
    if (resizeObserver && el) {
      resizeObserver.observe(el);
    }
    return () => {
      window.removeEventListener('resize', updateScale);
      resizeObserver?.disconnect();
    };
  }, [ref, updateScale]);

  return scale;
}
