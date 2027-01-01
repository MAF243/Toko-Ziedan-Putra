import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ConfirmDialog, type ConfirmOptions } from './ConfirmDialog';

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

interface QueuedConfirm {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

export const ConfirmContext = createContext<ConfirmFn | null>(null);

const EXIT_ANIMATION_MS = 140;

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const queueRef = useRef<QueuedConfirm[]>([]);
  const activeRef = useRef<QueuedConfirm | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [active, setActive] = useState<QueuedConfirm | null>(null);
  const [closing, setClosing] = useState(false);

  const showNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null;
    activeRef.current = next;
    setClosing(false);
    setActive(next);
  }, []);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      const entry: QueuedConfirm = { options, resolve };
      if (!activeRef.current) {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
        activeRef.current = entry;
        setClosing(false);
        setActive(entry);
      } else {
        queueRef.current.push(entry);
      }
    });
  }, []);

  const settle = useCallback(
    (result: boolean) => {
      const current = activeRef.current;
      if (!current) return;
      activeRef.current = null;
      current.resolve(result);

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion || queueRef.current.length > 0) {
        showNext();
        return;
      }

      setClosing(true);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        if (!activeRef.current) {
          showNext();
        }
      }, EXIT_ANIMATION_MS);
    },
    [showNext],
  );

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (activeRef.current) {
        activeRef.current.resolve(false);
        activeRef.current = null;
      }
      while (queueRef.current.length > 0) {
        queueRef.current.shift()?.resolve(false);
      }
    };
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        open={active !== null}
        closing={closing}
        options={active?.options ?? null}
        onConfirm={() => settle(true)}
        onCancel={() => settle(false)}
      />
    </ConfirmContext.Provider>
  );
}
