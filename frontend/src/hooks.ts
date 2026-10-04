import { useCallback, useState } from 'react';

export function useToast() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const show = useCallback((message: string, type: 'success' | 'error' = 'success') => setToast({ message, type }), []);
  const clear = useCallback(() => setToast(null), []);
  return { toast, show, clear };
}
