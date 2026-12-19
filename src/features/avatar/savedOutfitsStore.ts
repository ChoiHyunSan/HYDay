import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRemoteEnabled } from '../../config/appVariant';
import { daytwoApi, type ApiOutfitSet, type ApiSavedOutfit } from '../../services/api/daytwoApi';
import { fromApiOutfitSet, toApiOutfitSet } from '../../services/repository/snapshotMapper';
import type { StudioAvatarLook } from '../../shared/domain/model';
import { DEFAULT_AVATAR_BACKGROUND, resolveStudioLook, studioDefault } from './avatarRules';

export const SAVED_OUTFITS_STORAGE_KEY = 'daytwo.saved-outfits.v1';
export const MAX_SAVED_OUTFITS = 20;

export type SavedCoupleOutfit = {
  id: string;
  male: StudioAvatarLook;
  female: StudioAvatarLook;
  background: string;
  createdAt: string;
};

export type SavedOutfitsRemoteClient = {
  getSession: () => Promise<{ user: { id: string } } | null>;
  listSavedOutfits: () => Promise<{ items: ApiSavedOutfit[] }>;
  createSavedOutfit: (outfitSet: ApiOutfitSet) => Promise<ApiSavedOutfit>;
  deleteSavedOutfit: (id: string) => Promise<void>;
};

export function createSavedCoupleOutfit(
  draft: { male: StudioAvatarLook; female: StudioAvatarLook; background: string },
  id = `outfit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  createdAt = new Date().toISOString(),
): SavedCoupleOutfit {
  return {
    id,
    male: resolveStudioLook(draft.male, 0),
    female: resolveStudioLook(draft.female, 1),
    background: draft.background || DEFAULT_AVATAR_BACKGROUND,
    createdAt,
  };
}

export function prependSavedOutfit(
  list: readonly SavedCoupleOutfit[],
  entry: SavedCoupleOutfit,
  maxCount = MAX_SAVED_OUTFITS,
): SavedCoupleOutfit[] {
  return [entry, ...list.filter((item) => item.id !== entry.id)].slice(0, maxCount);
}

export function removeSavedOutfit(
  list: readonly SavedCoupleOutfit[],
  id: string,
): SavedCoupleOutfit[] {
  return list.filter((item) => item.id !== id);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeSavedOutfit(raw: unknown): SavedCoupleOutfit | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  if (!isRecord(raw.male) || !isRecord(raw.female)) return null;
  if (!isRecord(raw.male.studio) || !isRecord(raw.female.studio)) return null;
  const male = resolveStudioLook({ kit: 'male', studio: raw.male.studio as StudioAvatarLook['studio'] }, 0);
  const female = resolveStudioLook({ kit: 'female', studio: raw.female.studio as StudioAvatarLook['studio'] }, 1);
  const background = typeof raw.background === 'string' && raw.background ? raw.background : DEFAULT_AVATAR_BACKGROUND;
  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString();
  return { id: raw.id, male, female, background, createdAt };
}

function fromApiSavedOutfit(item: ApiSavedOutfit): SavedCoupleOutfit {
  const mapped = fromApiOutfitSet(item.outfitSet);
  return {
    id: item.id,
    male: mapped?.male ? resolveStudioLook(mapped.male, 0) : studioDefault(0, 'male'),
    female: mapped?.female ? resolveStudioLook(mapped.female, 1) : studioDefault(1, 'female'),
    background: mapped?.background ?? DEFAULT_AVATAR_BACKGROUND,
    createdAt: item.createdAt,
  };
}

async function readLocalSavedOutfits(key: string): Promise<SavedCoupleOutfit[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeSavedOutfit)
      .filter((item): item is SavedCoupleOutfit => item !== null)
      .slice(0, MAX_SAVED_OUTFITS);
  } catch {
    return [];
  }
}

export async function persistSavedOutfits(
  list: readonly SavedCoupleOutfit[],
  key = SAVED_OUTFITS_STORAGE_KEY,
): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(list.slice(0, MAX_SAVED_OUTFITS)));
}

async function resolveSavedOutfitsStorage(client?: SavedOutfitsRemoteClient) {
  const target = client ?? (isRemoteEnabled ? daytwoApi : null);
  if (!target) return { key: SAVED_OUTFITS_STORAGE_KEY };
  const session = await target.getSession().catch(() => null);
  if (!session?.user?.id) return {};
  return { key: `${SAVED_OUTFITS_STORAGE_KEY}:${session.user.id}`, remote: target };
}

type PendingSavedOutfitOps = {
  adds: SavedCoupleOutfit[];
  deletes: string[];
};

const EMPTY_PENDING_OPS: PendingSavedOutfitOps = { adds: [], deletes: [] };

function pendingStorageKey(key: string): string {
  return `${key}:pending`;
}

function isNotFoundError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { status?: unknown }).status === 404;
}

async function readPendingOps(key: string): Promise<PendingSavedOutfitOps> {
  try {
    const raw = await AsyncStorage.getItem(pendingStorageKey(key));
    if (!raw) return { adds: [], deletes: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { adds: [], deletes: [] };
    const adds = Array.isArray(parsed.adds)
      ? parsed.adds
          .map(sanitizeSavedOutfit)
          .filter((item): item is SavedCoupleOutfit => item !== null)
          .slice(0, MAX_SAVED_OUTFITS)
      : [];
    const deletes = Array.isArray(parsed.deletes)
      ? Array.from(new Set(parsed.deletes.filter((id): id is string => typeof id === 'string' && id.length > 0)))
      : [];
    return { adds, deletes };
  } catch {
    return { adds: [], deletes: [] };
  }
}

async function persistPendingOps(key: string, ops: PendingSavedOutfitOps): Promise<void> {
  const storageKey = pendingStorageKey(key);
  if (ops.adds.length === 0 && ops.deletes.length === 0) {
    await AsyncStorage.removeItem(storageKey).catch(() => {});
    return;
  }
  await AsyncStorage.setItem(
    storageKey,
    JSON.stringify({
      adds: ops.adds.slice(0, MAX_SAVED_OUTFITS),
      deletes: Array.from(new Set(ops.deletes)),
    }),
  );
}

async function flushPendingOps(
  key: string,
  remote: SavedOutfitsRemoteClient,
  pending: PendingSavedOutfitOps,
): Promise<PendingSavedOutfitOps> {
  if (pending.adds.length === 0 && pending.deletes.length === 0) {
    return EMPTY_PENDING_OPS;
  }

  const remainingDeletes: string[] = [];
  for (const id of pending.deletes) {
    try {
      await remote.deleteSavedOutfit(id);
    } catch (error) {
      if (!isNotFoundError(error)) remainingDeletes.push(id);
    }
  }

  const failedOldestFirst: SavedCoupleOutfit[] = [];
  for (const entry of [...pending.adds].reverse()) {
    try {
      await remote.createSavedOutfit(toApiOutfitSet(entry));
    } catch {
      failedOldestFirst.push(entry);
    }
  }
  const remainingAdds = failedOldestFirst.reverse();
  const nextPending: PendingSavedOutfitOps = { adds: remainingAdds, deletes: remainingDeletes };
  await persistPendingOps(key, nextPending).catch(() => {});
  return nextPending;
}

function mergeServerWithPending(
  serverEntries: readonly SavedCoupleOutfit[],
  pending: PendingSavedOutfitOps,
): SavedCoupleOutfit[] {
  const deleted = new Set(pending.deletes);
  const pendingIds = new Set(pending.adds.map((item) => item.id));
  const filteredServer = serverEntries.filter((item) => !deleted.has(item.id) && !pendingIds.has(item.id));
  return [...pending.adds, ...filteredServer].slice(0, MAX_SAVED_OUTFITS);
}

export async function loadSavedOutfits(
  client?: SavedOutfitsRemoteClient,
  onCached?: (outfits: SavedCoupleOutfit[]) => void,
): Promise<SavedCoupleOutfit[]> {
  const { key, remote } = await resolveSavedOutfitsStorage(client);
  if (!key) return [];

  const [cached, pending] = await Promise.all([readLocalSavedOutfits(key), readPendingOps(key)]);
  if (!remote) return cached;
  if (cached.length) onCached?.(cached);

  const hasPending = pending.adds.length > 0 || pending.deletes.length > 0;
  const remainingPending = hasPending ? await flushPendingOps(key, remote, pending) : EMPTY_PENDING_OPS;

  const result = await remote.listSavedOutfits().catch(() => null);
  if (!result) return cached;

  const cachedById = new Map(cached.map((entry) => [entry.id, entry]));
  const serverEntries = result.items.slice(0, MAX_SAVED_OUTFITS).map((item) => {
    const entry = fromApiSavedOutfit(item);
    const previous = cachedById.get(entry.id);
    return previous && JSON.stringify(previous) === JSON.stringify(entry) ? previous : entry;
  });
  const next = mergeServerWithPending(serverEntries, remainingPending);
  if (next.length === cached.length && next.every((item, index) => item === cached[index])) return cached;
  await persistSavedOutfits(next, key).catch(() => {});
  return next;
}

export async function saveSavedOutfitEntry(
  draft: { male: StudioAvatarLook; female: StudioAvatarLook; background: string },
  currentList: readonly SavedCoupleOutfit[],
  client?: SavedOutfitsRemoteClient,
): Promise<SavedCoupleOutfit[]> {
  const { key, remote } = await resolveSavedOutfitsStorage(client);
  if (!key) throw new Error('저장한 코디에 접근하려면 로그인해 주세요.');
  let entry: SavedCoupleOutfit | undefined;
  let queuedOffline = false;
  if (remote) {
    try {
      const created = await remote.createSavedOutfit(toApiOutfitSet(draft));
      entry = fromApiSavedOutfit(created);
    } catch {
      queuedOffline = true;
    }
  }
  const savedEntry = entry ?? createSavedCoupleOutfit(draft);
  if (queuedOffline) {
    const pending = await readPendingOps(key);
    await persistPendingOps(key, {
      adds: prependSavedOutfit(pending.adds, savedEntry),
      deletes: pending.deletes.filter((id) => id !== savedEntry.id),
    });
  }
  const next = prependSavedOutfit(currentList, savedEntry);
  await persistSavedOutfits(next, key);
  return next;
}

export async function deleteSavedOutfitEntry(
  id: string,
  currentList: readonly SavedCoupleOutfit[],
  client?: SavedOutfitsRemoteClient,
): Promise<SavedCoupleOutfit[]> {
  const { key, remote } = await resolveSavedOutfitsStorage(client);
  if (!key) throw new Error('저장한 코디에 접근하려면 로그인해 주세요.');
  const next = removeSavedOutfit(currentList, id);
  await persistSavedOutfits(next, key);
  if (remote) {
    const pending = await readPendingOps(key);
    if (pending.adds.some((item) => item.id === id)) {
      await persistPendingOps(key, {
        adds: pending.adds.filter((item) => item.id !== id),
        deletes: pending.deletes,
      });
      return next;
    }
    try {
      await remote.deleteSavedOutfit(id);
      if (pending.deletes.includes(id)) {
        await persistPendingOps(key, {
          adds: pending.adds,
          deletes: pending.deletes.filter((item) => item !== id),
        });
      }
    } catch (error) {
      if (!isNotFoundError(error) && !pending.deletes.includes(id)) {
        await persistPendingOps(key, {
          adds: pending.adds,
          deletes: [...pending.deletes, id],
        });
      }
    }
  }
  return next;
}
