import { liveQuery, type Observable } from 'dexie';
import { useEffect, useState } from 'react';

/**
 * 订阅 Dexie liveQuery（精简版 dexie-react-hooks，避免额外依赖）。
 */
export function useLiveQuery<T>(querier: () => T | Promise<T>, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);

  useEffect(() => {
    const observable: Observable<T> = liveQuery(querier);
    const subscription = observable.subscribe({
      next: (v) => setValue(v),
      error: (e) => console.error('[liveQuery]', e),
    });
    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return value;
}
