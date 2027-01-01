import { useEffect, useRef } from 'react';
import { OverlayPortal } from '../portal';

export type ConfirmVariant = 'danger' | 'warning' | 'info' | 'primary';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: ConfirmVariant;
}

interface ConfirmDialogProps {
  open: boolean;
  closing: boolean;
  options: ConfirmOptions | null;
  onConfirm: () => void;
  onCancel: () => void;
}

const VARIANT_META: Record<
  ConfirmVariant,
  {
    iconBg: string;
    iconText: string;
    confirmBtn: string;
    accentBorder: string;
  }
> = {
  danger: {
    iconBg: 'bg-rose-50 border-rose-200/80',
    iconText: 'text-rose-600',
    confirmBtn:
      'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/25 focus-visible:ring-rose-500',
    accentBorder: 'border-rose-100',
  },
  warning: {
    iconBg: 'bg-amber-50 border-amber-200/80',
    iconText: 'text-amber-600',
    confirmBtn:
      'bg-amber-500 hover:bg-amber-600 text-white shadow-sm shadow-amber-500/25 focus-visible:ring-amber-500',
    accentBorder: 'border-amber-100',
  },
  info: {
    iconBg: 'bg-sky-50 border-sky-200/80',
    iconText: 'text-sky-600',
    confirmBtn:
      'bg-sky-600 hover:bg-sky-700 text-white shadow-sm shadow-sky-600/25 focus-visible:ring-sky-500',
    accentBorder: 'border-sky-100',
  },
  primary: {
    iconBg: 'bg-emerald-50 border-emerald-200/80',
    iconText: 'text-[#00897b]',
    confirmBtn:
      'bg-[#00897b] hover:bg-[#00796b] text-white shadow-sm shadow-[#00897b]/25 focus-visible:ring-[#00897b]',
    accentBorder: 'border-emerald-100',
  },
};

function VariantIcon({ variant }: { variant: ConfirmVariant }) {
  if (variant === 'danger') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      </svg>
    );
  }
  if (variant === 'warning') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    );
  }
  if (variant === 'info') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4" />
        <path d="M12 8h.01" />
      </svg>
    );
  }
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

export function ConfirmDialog({
  open,
  closing,
  options,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const variant: ConfirmVariant = options?.variant ?? 'primary';
  const meta = VARIANT_META[variant];

  // Lock body scroll while dialog is mounted and open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Safe auto-focus (focus Cancel on danger to prevent accidental destructive confirm)
  useEffect(() => {
    if (!open || closing) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const target = variant === 'danger' ? cancelRef.current : confirmRef.current;
    target?.focus();
    return () => {
      previousFocusRef.current?.focus?.();
    };
  }, [open, closing, variant, options]);

  // Keyboard shortcuts: Escape cancels; Enter confirms when focus is outside Cancel button (safe on danger)
  useEffect(() => {
    if (!open || closing) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
        return;
      }
      if (event.key === 'Enter') {
        const active = document.activeElement;
        if (active === cancelRef.current || active === confirmRef.current) {
          // Let native focused button handle Enter cleanly
          return;
        }
        if (variant !== 'danger') {
          event.preventDefault();
          event.stopPropagation();
          onConfirm();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, closing, variant, onCancel, onConfirm]);

  if (!open || !options) return null;

  const confirmText = options.confirmText ?? 'Ya, Lanjutkan';
  const cancelText = options.cancelText ?? 'Batal';

  return (
    <OverlayPortal>
      <div
        style={{ margin: 0 }}
        data-testid="confirm-dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !closing) {
          onCancel();
        }
      }}
      className={`fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 ${
        closing ? 'confirm-backdrop-out' : 'confirm-backdrop-in'
      }`}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        data-variant={variant}
        className={`bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border ${meta.accentBorder} shadow-2xl overflow-hidden pb-safe ${
          closing ? 'confirm-panel-out' : 'mobile-sheet-in'
        }`}
      >
        <div className="sm:hidden pt-3 pb-0.5 flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-4">
            <div
              className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${meta.iconBg} ${meta.iconText}`}
            >
              <VariantIcon variant={variant} />
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <h2
                id="confirm-dialog-title"
                className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-snug"
              >
                {options.title}
              </h2>
              <p
                id="confirm-dialog-message"
                className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed"
              >
                {options.message}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              className="w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              {cancelText}
            </button>
            <button
              ref={confirmRef}
              type="button"
              onClick={onConfirm}
              className={`w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${meta.confirmBtn}`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
    </OverlayPortal>
  );
}
