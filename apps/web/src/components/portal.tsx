import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders overlays (modals, bottom sheets, toasts, confirm dialogs) directly
 * under document.body so parent transforms, stacking contexts, or overflow rules
 * can never trap or clip fixed-position backdrops.
 */
export function OverlayPortal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
