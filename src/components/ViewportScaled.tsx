import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface ViewportScaledProps {
  children: React.ReactNode;
  targetHeightRatio: number;
  minScale?: number;
  maxScale?: number;
  maxWidthRatio?: number;
  transformOrigin?: string;
  className?: string;
}

export const ViewportScaled: React.FC<ViewportScaledProps> = ({
  children,
  targetHeightRatio,
  minScale = 0.55,
  maxScale = 1.05,
  maxWidthRatio = 0.94,
  transformOrigin = 'center center',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(1);

  const updateScale = useCallback(() => {
    const el = containerRef.current;
    if (!el || el.offsetHeight <= 0 || el.offsetWidth <= 0) return;
    const targetHeight = window.innerHeight * targetHeightRatio;
    const scaleByHeight = targetHeight / el.offsetHeight;
    const scaleByWidth = (window.innerWidth * maxWidthRatio) / el.offsetWidth;
    const nextScale = Math.min(maxScale, Math.max(minScale, Math.min(scaleByHeight, scaleByWidth)));
    setScale(nextScale);
  }, [targetHeightRatio, minScale, maxScale, maxWidthRatio]);

  useLayoutEffect(() => {
    updateScale();
  }, [updateScale]);

  useEffect(() => {
    window.addEventListener('resize', updateScale);
    const el = containerRef.current;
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
  }, [updateScale]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ transform: `scale(${scale})`, transformOrigin }}
    >
      {children}
    </div>
  );
};
