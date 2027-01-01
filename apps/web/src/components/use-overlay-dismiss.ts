import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type TouchEvent,
} from 'react';

const EXIT_MS = 145;
const SWIPE_CLOSE_THRESHOLD_PX = 84;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Unifies modal & mobile bottom-sheet UX with ConfirmDialog:
 * - Locks background page scroll while active
 * - Smooth exit animation (fade/scale on desktop, slide-down on mobile)
 * - Pressing Escape or clicking backdrop directly triggers smooth close
 * - Native touch swipe-down gesture on mobile drag handle/header closes sheet naturally
 */
export function useOverlayDismiss(
  active: boolean,
  onClose: () => void,
  disabled = false,
) {
  const [closing, setClosing] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const timerRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) {
      setClosing(false);
      setDragOffsetY(0);
      setIsDragging(false);
    }
  }, [active]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const requestClose = useCallback(() => {
    if (disabled || closing) return;
    if (prefersReducedMotion()) {
      onCloseRef.current();
      return;
    }
    setClosing(true);
    setDragOffsetY(0);
    setIsDragging(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setClosing(false);
      onCloseRef.current();
    }, EXIT_MS);
  }, [disabled, closing]);

  useEffect(() => {
    if (!active) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [active]);

  useEffect(() => {
    if (!active || disabled) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[role="alertdialog"]')) return;
      event.preventDefault();
      requestClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, disabled, requestClose]);

  function onBackdropMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (disabled || closing) return;
    if (event.target !== event.currentTarget) return;
    if (document.querySelector('[role="alertdialog"]')) return;
    requestClose();
  }

  function onTouchStart(event: TouchEvent<HTMLElement>) {
    if (disabled || closing) return;
    const touch = event.touches[0];
    if (!touch) return;
    touchStartYRef.current = touch.clientY;
    touchStartTimeRef.current = Date.now();
    setIsDragging(true);
  }

  function onTouchMove(event: TouchEvent<HTMLElement>) {
    if (touchStartYRef.current === null || disabled || closing) return;
    const touch = event.touches[0];
    if (!touch) return;
    const delta = touch.clientY - touchStartYRef.current;
    setDragOffsetY(delta > 0 ? Math.min(delta, 360) : 0);
  }

  function onTouchEnd() {
    if (touchStartYRef.current === null) return;
    const elapsed = Math.max(1, Date.now() - touchStartTimeRef.current);
    const velocity = dragOffsetY / elapsed;
    touchStartYRef.current = null;
    setIsDragging(false);
    if (dragOffsetY >= SWIPE_CLOSE_THRESHOLD_PX || (dragOffsetY > 36 && velocity > 0.45)) {
      requestClose();
    } else {
      setDragOffsetY(0);
    }
  }

  const sheetDragStyle: CSSProperties | undefined =
    dragOffsetY > 0
      ? {
          transform: `translateY(${dragOffsetY}px)`,
          transition: isDragging
            ? 'none'
            : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }
      : undefined;

  return {
    closing,
    requestClose,
    onBackdropMouseDown,
    backdropMotionClass: closing ? 'confirm-backdrop-out' : 'confirm-backdrop-in',
    sheetMotionClass: closing
      ? 'mobile-sheet-out'
      : isDragging
        ? ''
        : 'mobile-sheet-in',
    sheetDragStyle,
    dragHandleProps: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
    },
  };
}
