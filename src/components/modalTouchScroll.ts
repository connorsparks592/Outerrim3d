import type React from 'react';
import { useRef } from 'react';

/**
 * Ensures modals scroll smoothly on iOS (iPhone Air) and Android (Samsung Galaxy),
 * including inside 90deg CSS-rotated landscape fullscreen where physical touch X maps
 * to visual vertical scroll Y, while preserving quick taps (< 6px).
 */
export function useModalTouchScroll<T extends HTMLElement = HTMLDivElement>(
  cssRotatedLandscape = false
) {
  const dragRef = useRef<{ startX: number; startTop: number } | null>(null);

  const onTouchStart = (e: React.TouchEvent<T>) => {
    e.stopPropagation();
    if (!cssRotatedLandscape || e.touches.length !== 1) {
      dragRef.current = null;
      return;
    }
    dragRef.current = {
      startX: e.touches[0].clientX,
      startTop: e.currentTarget.scrollTop,
    };
  };

  const onTouchMove = (e: React.TouchEvent<T>) => {
    e.stopPropagation();
    if (!cssRotatedLandscape || !dragRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - dragRef.current.startX;
    if (Math.abs(dx) > 6) {
      e.currentTarget.scrollTop = dragRef.current.startTop + dx;
    }
  };

  const onTouchEnd = (e: React.TouchEvent<T>) => {
    e.stopPropagation();
    dragRef.current = null;
  };

  const onWheel = (e: React.WheelEvent<T>) => {
    e.stopPropagation();
  };

  return { onTouchStart, onTouchMove, onTouchEnd, onWheel };
}
