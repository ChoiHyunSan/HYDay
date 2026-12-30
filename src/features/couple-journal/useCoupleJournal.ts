import { useCallback, useEffect, useRef, useState } from 'react';
import type { JournalRepository } from '../../services/repository/journalRepository';
import { defaultJournalRepository } from '../../services/repository/localJournalRepository';
import { emptyCoupleJournal, type CoupleJournal } from './coupleJournal';

const minRefreshDurationMs = 520;

type PendingMutation = {
  id: number;
  mutate: (data: CoupleJournal) => CoupleJournal;
};

function replayPending(base: CoupleJournal, ops: readonly PendingMutation[]): CoupleJournal {
  let state = base;
  for (const op of ops) {
    state = op.mutate(state);
  }
  return state;
}

export function useCoupleJournal(repository: JournalRepository = defaultJournalRepository, enabled = true) {
  const [data, setData] = useState(emptyCoupleJournal);
  const [loading, setLoading] = useState(enabled);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const committed = useRef(emptyCoupleJournal);
  const current = useRef(emptyCoupleJournal);
  const pendingOps = useRef<PendingMutation[]>([]);
  const nextOpId = useRef(1);
  const mutationEpoch = useRef(0);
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
      const epochBeforeLoad = mutationEpoch.current;
      const next = await repository.load();
      if (mutationEpoch.current !== epochBeforeLoad) return;
      committed.current = next;
      const view = replayPending(next, pendingOps.current);
      current.current = view;
      setData(view);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
      setInitialLoadComplete(true);
    }
  }, [repository, enabled]);

  const sync = useCallback(async () => {
    if (!enabled || refreshingRef.current) return;
    refreshingRef.current = true;
    try {
      await pending.current;
      const epochBeforeLoad = mutationEpoch.current;
      const next = await repository.load();
      // Discard snapshot if a user mutation started/committed while this background sync was in flight
      if (mutationEpoch.current !== epochBeforeLoad) return;
      committed.current = next;
      const view = replayPending(next, pendingOps.current);
      if (view !== current.current) {
        current.current = view;
        setData(view);
      }
      setFailed(false);
    } catch {
      // Preserve currently rendered data on transient foreground sync error
    } finally {
      refreshingRef.current = false;
    }
  }, [repository, enabled]);

  const refresh = useCallback(async () => {
    if (!enabled || refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    const startedAt = Date.now();
    try {
      await pending.current;
      const epochBeforeLoad = mutationEpoch.current;
      const next = await repository.load();
      if (mutationEpoch.current !== epochBeforeLoad) return;
      committed.current = next;
      const view = replayPending(next, pendingOps.current);
      if (view !== current.current) {
        current.current = view;
        setData(view);
      }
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
      committed.current = emptyCoupleJournal;
      current.current = emptyCoupleJournal;
      pendingOps.current = [];
      setData(emptyCoupleJournal);
      setLoading(false);
      setInitialLoadComplete(false);
      setFailed(false);
      return;
    }

    let alive = true;
    const bootstrap = async () => {
      if (repository.loadCached) {
        const cached = await repository.loadCached().catch(() => null);
        if (!alive) return;
        if (cached) {
          committed.current = cached;
          current.current = cached;
          setData(cached);
          setLoading(false);
          setFailed(false);
          setInitialLoadComplete(true);
          // Revalidate silently against server using cached ETag (304 on unchanged)
          void sync();
          return;
        }
      }
      if (alive) {
        await load();
      }
    };
    void bootstrap();
    return () => {
      alive = false;
    };
  }, [repository, enabled, load, sync]);

  const replace = useCallback((next: CoupleJournal) => {
    mutationEpoch.current += 1;
    committed.current = next;
    pendingOps.current = [];
    current.current = next;
    setData(next);
    setFailed(false);
  }, []);

  const update = useCallback(
    (mutate: (data: CoupleJournal) => CoupleJournal) => {
      // Enqueue mutation and apply optimistically on the calling tick (<16ms UI feedback)
      mutationEpoch.current += 1;
      const op: PendingMutation = { id: nextOpId.current++, mutate };
      pendingOps.current = [...pendingOps.current, op];
      const optimistic = replayPending(committed.current, pendingOps.current);
      current.current = optimistic;
      setData(optimistic);

      const write = pending.current.then(async () => {
        const target = op.mutate(committed.current);
        try {
          const reconciled = await repository.save(target);
          committed.current = reconciled ?? target;
        } finally {
          pendingOps.current = pendingOps.current.filter((item) => item.id !== op.id);
          const nextView = replayPending(committed.current, pendingOps.current);
          if (nextView !== current.current) {
            current.current = nextView;
            setData(nextView);
          }
        }
      });
      pending.current = write.catch(() => {});
      return write;
    },
    [repository],
  );

  return { data, loading, initialLoadComplete, refreshing, failed, load, refresh, sync, replace, update, mode: repository.mode };
}
