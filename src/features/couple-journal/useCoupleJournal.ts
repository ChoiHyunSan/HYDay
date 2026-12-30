import { useCallback, useEffect, useRef, useState } from 'react';
import type { JournalRepository } from '../../services/repository/journalRepository';
import { defaultJournalRepository } from '../../services/repository/localJournalRepository';
import { emptyCoupleJournal, type CoupleJournal } from './coupleJournal';

const minRefreshDurationMs = 520;

export function useCoupleJournal(repository: JournalRepository = defaultJournalRepository, enabled = true) {
  const [data, setData] = useState(emptyCoupleJournal);
  const [loading, setLoading] = useState(enabled);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const current = useRef(emptyCoupleJournal);
  const pending = useRef<Promise<void>>(Promise.resolve());
  const refreshingRef = useRef(false);

  const load = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFailed(false);
    try {
      const next = await repository.load();
      current.current = next;
      setData(next);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
      setInitialLoadComplete(true);
    }
  }, [repository, enabled]);

  const refresh = useCallback(async () => {
    if (!enabled || refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    const startedAt = Date.now();
    try {
      await pending.current;
      const next = await repository.load();
      current.current = next;
      setData(next);
      setFailed(false);
    } catch {
      // Preserve currently rendered data on transient refresh error
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < minRefreshDurationMs) {
        await new Promise((resolve) => setTimeout(resolve, minRefreshDurationMs - elapsed));
      }
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [repository, enabled]);

  useEffect(() => {
    if (!enabled) {
      current.current = emptyCoupleJournal;
      setData(emptyCoupleJournal);
      setLoading(false);
      setInitialLoadComplete(false);
      setFailed(false);
      return;
    }
    void load();
  }, [load, enabled]);

  const replace = useCallback((next: CoupleJournal) => {
    current.current = next;
    setData(next);
    setFailed(false);
  }, []);

  const update = useCallback(
    (mutate: (data: CoupleJournal) => CoupleJournal) => {
      // Apply optimistic state immediately on the calling tick (<16ms UI feedback)
      const previous = current.current;
      const next = mutate(previous);
      current.current = next;
      setData(next);

      const write = pending.current.then(async () => {
        try {
          const reconciled = await repository.save(next);
          // Only apply server reconciliation if no newer optimistic update superseded `next`
          if (reconciled && current.current === next && reconciled !== next) {
            current.current = reconciled;
            setData(reconciled);
          }
        } catch (err) {
          if (current.current === next) {
            current.current = previous;
            setData(previous);
          }
          throw err;
        }
      });
      pending.current = write.catch(() => {});
      return write;
    },
    [repository],
  );

  const sync = useCallback(async () => {
    if (!enabled || refreshingRef.current) return;
    refreshingRef.current = true;
    try {
      await pending.current;
      const next = await repository.load();
      current.current = next;
      setData(next);
      setFailed(false);
    } catch {
      // Preserve currently rendered data on transient foreground sync error
    } finally {
      refreshingRef.current = false;
    }
  }, [repository, enabled]);

  return { data, loading, initialLoadComplete, refreshing, failed, load, refresh, sync, replace, update, mode: repository.mode };
}
