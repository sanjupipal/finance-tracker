import { useCallback, useContext, useState } from 'react';
import { ToastRegionContext } from './components/ui/toastContext';

export function useToast() {
  const region = useContext(ToastRegionContext);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const show = useCallback(
    (message: string, type: 'success' | 'error' = 'success') => {
      // With a shared region the page's own `toast` stays null, so nothing is shown twice.
      if (region) region.push(message, type);
      else setToast({ message, type });
    },
    [region],
  );
  const clear = useCallback(() => setToast(null), []);
  return { toast, show, clear };
}
