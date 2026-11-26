import { useEffect, useState } from 'react';

/**
 * Returns `value`, but only after it has stayed the same for `stableMs`.
 * With `stableMs = 0` it follows `value` immediately (no debouncing).
 */
export function useStableFlag(value: boolean, stableMs: number): boolean {
  const [stable, setStable] = useState(value);

  useEffect(() => {
    if (stableMs <= 0) {
      setStable(value);
      return;
    }
    const id = setTimeout(() => setStable(value), stableMs);
    return () => clearTimeout(id);
  }, [value, stableMs]);

  return stableMs <= 0 ? value : stable;
}
