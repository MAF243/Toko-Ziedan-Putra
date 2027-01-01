import { useEffect, type CSSProperties } from 'react';
import { OverlayPortal } from './portal';

interface FloatingToastProps {
  message: string;
  onDismiss: () => void;
  durationMs?: number;
  variant?: 'success' | 'info' | 'dark';
  position?: 'bottom-right' | 'bottom-left';
}

export function FloatingToast({
  message,
  onDismiss,
  durationMs = 3600,
  variant = 'success',
  position = 'bottom-right',
}: FloatingToastProps) {
  useEffect(() => {
    if (!message || durationMs <= 0) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs, onDismiss]);

  if (!message) return null;

  const tone =
    variant === 'dark'
      ? {
          box: 'bg-slate-900/95 border-slate-700 text-white',
          iconBg: 'bg-emerald-500/20 text-emerald-300',
          bar: 'bg-emerald-400',
          close: 'text-slate-400 hover:text-white',
        }
      : variant === 'info'
        ? {
            box: 'bg-white/95 border-sky-200 text-slate-800',
            iconBg: 'bg-sky-50 text-sky-600',
            bar: 'bg-sky-500',
            close: 'text-slate-400 hover:text-slate-700',
          }
        : {
            box: 'bg-white/95 border-emerald-200 text-slate-800',
            iconBg: 'bg-emerald-50 text-[#00897b]',
            bar: 'bg-[#00897b]',
            close: 'text-slate-400 hover:text-slate-700',
          };

  return (
    <OverlayPortal>
      {/* Mobile: sits cleanly BELOW the 56px mobile top app bar; Desktop: bottom-right so it NEVER covers top headers or cart controls */}
      <div
        className={`fixed top-[68px] inset-x-4 sm:top-auto sm:bottom-6 z-[95] pointer-events-none flex justify-center ${
          position === 'bottom-left'
            ? 'sm:left-6 sm:right-auto sm:justify-start'
            : 'sm:left-auto sm:right-6 sm:justify-end'
        }`}
      >
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-auto relative overflow-hidden w-full max-w-sm rounded-2xl border shadow-xl backdrop-blur-md toast-enter ${tone.box}`}
        >
          <div className="px-4 py-3 flex items-start gap-3">
            <div
              className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${tone.iconBg}`}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <p className="flex-1 text-xs font-semibold leading-relaxed pr-1">
              {message}
            </p>
            <button
              type="button"
              aria-label="Tutup notifikasi"
              onClick={onDismiss}
              className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 transition cursor-pointer ${tone.close}`}
            >
              ✕
            </button>
          </div>
          {durationMs > 0 && (
            <div className="h-0.5 w-full bg-black/5 overflow-hidden">
              <div
                key={message}
                className={`h-full w-full toast-progress ${tone.bar}`}
                style={
                  {
                    '--toast-duration': `${durationMs}ms`,
                  } as CSSProperties
                }
              />
            </div>
          )}
        </div>
      </div>
    </OverlayPortal>
  );
}
