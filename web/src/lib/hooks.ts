'use client';

import { useEffect, useState } from 'react';

/** Devuelve el valor después de `ms` sin cambios (para búsquedas mientras se escribe). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}
