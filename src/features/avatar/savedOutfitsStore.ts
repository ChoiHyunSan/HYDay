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
  getSession: () => Promise<unknown | null>;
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

async function readLocalSavedOutfits(): Promise<SavedCoupleOutfit[]> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_OUTFITS_STORAGE_KEY);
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

export async function persistSavedOutfits(list: readonly SavedCoupleOutfit[]): Promise<void> {
  await AsyncStorage.setItem(SAVED_OUTFITS_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_SAVED_OUTFITS)));
}

async function canUseRemote(client?: SavedOutfitsRemoteClient): Promise<SavedOutfitsRemoteClient | null> {
  const target = client ?? (isRemoteEnabled ? daytwoApi : null);
  if (!target) return null;
  try {
    const session = await target.getSession();
    return session ? target : null;
  } catch {
    return null;
  }
}

export async function loadSavedOutfits(client?: SavedOutfitsRemoteClient): Promise<SavedCoupleOutfit[]> {
  const remote = await canUseRemote(client);
  if (remote) {
    try {
      const { items } = await remote.listSavedOutfits();
      const mapped = items.map(fromApiSavedOutfit).slice(0, MAX_SAVED_OUTFITS);
      await persistSavedOutfits(mapped).catch(() => {});
      return mapped;
    } catch {
      // Fall back to local cache if offline or server migration is pending
    }
  }
  return readLocalSavedOutfits();
}

export async function saveSavedOutfitEntry(
  draft: { male: StudioAvatarLook; female: StudioAvatarLook; background: string },
  currentList: readonly SavedCoupleOutfit[],
  client?: SavedOutfitsRemoteClient,
): Promise<SavedCoupleOutfit[]> {
  const remote = await canUseRemote(client);
  let entry: SavedCoupleOutfit | undefined;
  if (remote) {
    try {
      const created = await remote.createSavedOutfit(toApiOutfitSet(draft));
      entry = fromApiSavedOutfit(created);
    } catch {
      // Fall back to local save so the user's outfit is never lost
    }
  }
  const next = prependSavedOutfit(currentList, entry ?? createSavedCoupleOutfit(draft));
  await persistSavedOutfits(next);
  return next;
}

export async function deleteSavedOutfitEntry(
  id: string,
  currentList: readonly SavedCoupleOutfit[],
  client?: SavedOutfitsRemoteClient,
): Promise<SavedCoupleOutfit[]> {
  const next = removeSavedOutfit(currentList, id);
  await persistSavedOutfits(next);
  const remote = await canUseRemote(client);
  if (remote) {
    try {
      await remote.deleteSavedOutfit(id);
    } catch {
      // Local deletion already persisted; ignore 404/offline errors cleanly
    }
  }
  return next;
}
