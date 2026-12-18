import { createContext } from 'react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  onSelect: () => void;
}

export interface ToastRegionValue {
  push: (message: string, type?: ToastType, action?: ToastAction) => void;
}

/** `null` when no `ToastRegion` is mounted; `useToast` then keeps toasts local to the page. */
export const ToastRegionContext = createContext<ToastRegionValue | null>(null);
