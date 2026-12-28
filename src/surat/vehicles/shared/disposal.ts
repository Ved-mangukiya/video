import { useEffect, useMemo } from 'react';

interface Entry { value: unknown; refs: number; free: () => void }
const cache = new Map<string, Entry>();

/** Shared resource: built once per key, freed when the last user unmounts. */
export const useCachedResource = <T>(key: string, build: () => T, free: (value: T) => void): T => {
  const entry = useMemo(() => {
    let e = cache.get(key);
    if (!e) { const value = build(); e = { value, refs: 0, free: () => free(value) }; cache.set(key, e); }
    return e;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!cache.has(key)) cache.set(key, entry);
    entry.refs += 1;
    return () => { entry.refs -= 1; if (entry.refs === 0) { entry.free(); cache.delete(key); } };
  }, [key, entry]);
  return entry.value as T;
};
export const vehicleCacheSize = () => cache.size;
/** Frees everything nobody uses any more; returns how many entries are still held. */
export const disposeAllVehicleCaches = (): number => {
  for (const [k, e] of cache) if (e.refs === 0) { e.free(); cache.delete(k); }
  return cache.size;
};
