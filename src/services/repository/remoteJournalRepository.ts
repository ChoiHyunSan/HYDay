import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSharedOutfitSet, type CoupleJournal, type MemoNote, type Schedule } from '../../features/couple-journal/coupleJournal';
import type { DaylogEntry } from '../../shared/domain/model';
import {
  ApiError,
  daytwoApi,
  type ApiInvite,
  type ApiMemo,
  type ApiMemoInput,
  type ApiScheduleInput,
  type DayTwoApiClient,
} from '../api/daytwoApi';
import { readAsset, removeAsset, writeAsset } from '../media/media';
import type { RemoteMediaSource } from '../media/remoteMediaResolver';
import type { JournalRepository } from './journalRepository';
import {
  extractLocalPrefs,
  snapshotToJournal,
  toApiOutfitSet,
  type LocalDevicePrefs,
  type SyncVersions,
} from './snapshotMapper';

const PREFS_KEY = 'daytwo.remote.prefs.v1';
const SNAPSHOT_CACHE_KEY = 'daytwo.remote.snapshot.v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function optionalUuid(id: string): { id?: string } {
  return UUID_RE.test(id) ? { id } : {};
}

type PersistedSnapshotCache = {
  etag?: string;
  journal: CoupleJournal;
  versions: {
    spaceId: string;
    spaceVersion: number;
    memoVersions: Array<[string, number]>;
    scheduleVersions: Array<[string, number]>;
    daylogVersions: Array<[string, number]>;
  };
};

type MediaAdapter = {
  readAsset: typeof readAsset;
  writeAsset: typeof writeAsset;
  removeAsset: typeof removeAsset;
};

type PrefsStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
};

type MediaUrlBatch = Map<string, Array<{ resolve: (value: RemoteMediaSource | null) => void; reject: (error: unknown) => void }>>;

function memoToApiInput(memo: MemoNote): ApiMemoInput {
  const fontSize = Math.min(32, Math.max(10, Math.round(memo.fontSize ?? 15)));
  return {
    title: memo.title.slice(0, 120),
    body: memo.body.slice(0, 5000),
    owner: memo.owner,
    category: memo.category ? memo.category.trim().slice(0, 20) || null : null,
    pinned: memo.pinned,
    size: memo.size,
    order: Math.max(0, Math.round(memo.order)),
    background: memo.background,
    textColor: memo.textColor ?? '#000000',
    checklist: memo.checklist,
    items: memo.items.map((item) => ({
      id: item.id,
      text: item.text.slice(0, 300),
      done: Boolean(item.done),
    })),
    images: memo.images.slice(0, 12),
    bold: Boolean(memo.bold),
    underline: Boolean(memo.underline),
    italic: Boolean(memo.italic),
    fontSize,
  };
}

function apiMemoToLocal(server: ApiMemo, base: MemoNote): MemoNote {
  return {
    ...base,
    id: server.id,
    title: server.title,
    body: server.body,
    owner: server.owner,
    category: server.category ?? undefined,
    pinned: server.pinned,
    size: server.size,
    order: server.order,
    background: server.background as MemoNote['background'],
    textColor: (server.textColor ?? '#000000') as MemoNote['textColor'],
    checklist: server.checklist,
    items: server.items,
    images: server.images,
    bold: server.bold,
    underline: server.underline,
    italic: server.italic,
    fontSize: server.fontSize ?? 15,
  };
}

function extractConflictMemo(err: unknown): ApiMemo | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null;
  const current = (err.details as { current?: unknown } | undefined)?.current;
  if (!current || typeof current !== 'object') return null;
  const candidate = current as Partial<ApiMemo>;
  if (typeof candidate.id !== 'string' || typeof candidate.version !== 'number') return null;
  return candidate as ApiMemo;
}

function mergeMemoConflict(before: MemoNote, next: MemoNote, serverCurrent: ApiMemo): ApiMemoInput {
  const prevIn = memoToApiInput(before);
  const nextIn = memoToApiInput(next);
  const merged: ApiMemoInput = {
    title: serverCurrent.title,
    body: serverCurrent.body,
    owner: serverCurrent.owner,
    category: serverCurrent.category,
    pinned: serverCurrent.pinned,
    size: serverCurrent.size,
    order: serverCurrent.order,
    background: serverCurrent.background,
    textColor: serverCurrent.textColor,
    checklist: serverCurrent.checklist,
    items: serverCurrent.items,
    images: serverCurrent.images,
    bold: serverCurrent.bold,
    underline: serverCurrent.underline,
    italic: serverCurrent.italic,
    fontSize: serverCurrent.fontSize,
  };

  if (nextIn.title !== prevIn.title) merged.title = nextIn.title;
  if (nextIn.body !== prevIn.body) merged.body = nextIn.body;
  if (nextIn.owner !== prevIn.owner) merged.owner = nextIn.owner;
  if (nextIn.category !== prevIn.category) merged.category = nextIn.category;
  if (nextIn.pinned !== prevIn.pinned) merged.pinned = nextIn.pinned;
  if (nextIn.size !== prevIn.size) merged.size = nextIn.size;
  if (nextIn.order !== prevIn.order) merged.order = nextIn.order;
  if (nextIn.background !== prevIn.background) merged.background = nextIn.background;
  if (nextIn.textColor !== prevIn.textColor) merged.textColor = nextIn.textColor;
  if (nextIn.checklist !== prevIn.checklist) merged.checklist = nextIn.checklist;
  if (nextIn.bold !== prevIn.bold) merged.bold = nextIn.bold;
  if (nextIn.underline !== prevIn.underline) merged.underline = nextIn.underline;
  if (nextIn.italic !== prevIn.italic) merged.italic = nextIn.italic;
  if (nextIn.fontSize !== prevIn.fontSize) merged.fontSize = nextIn.fontSize;
  if (JSON.stringify(nextIn.images) !== JSON.stringify(prevIn.images)) merged.images = nextIn.images;

  if (JSON.stringify(nextIn.items) !== JSON.stringify(prevIn.items)) {
    const sameStructure =
      prevIn.items.length === nextIn.items.length &&
      prevIn.items.every((item, idx) => item.id === nextIn.items[idx].id && item.text === nextIn.items[idx].text);
    if (sameStructure) {
      // Pure checklist done-toggle: apply only toggled item IDs onto latest server items
      const toggled = new Map<string, boolean>();
      for (let idx = 0; idx < prevIn.items.length; idx++) {
        if (prevIn.items[idx].done !== nextIn.items[idx].done) {
          toggled.set(nextIn.items[idx].id, nextIn.items[idx].done);
        }
      }
      merged.items = serverCurrent.items.map((item) =>
        toggled.has(item.id) ? { ...item, done: toggled.get(item.id)! } : item,
      );
    } else {
      merged.items = nextIn.items;
    }
  }

  return merged;
}

function isPureTopInsertShift(before: MemoNote, next: MemoNote, shift: number): boolean {
  if (shift <= 0 || next.order !== before.order + shift) return false;
  return memoSyncEqual({ ...before, order: next.order }, next);
}

function scheduleToApiInput(item: Schedule): ApiScheduleInput {
  return {
    title: item.title,
    date: item.date,
    endDate: item.endDate || item.date,
    start: item.start,
    end: item.end,
    allDay: item.allDay,
    note: item.note,
    location: item.location ?? '',
    owner: item.owner,
    color: item.owner === 3 ? (item.color ?? 3) : null,
    items: (item.items ?? []).map((check) => ({
      id: check.id,
      text: check.text.slice(0, 300),
      done: Boolean(check.done),
    })),
  };
}

function memoSyncEqual(a: MemoNote, b: MemoNote): boolean {
  if (a === b) return true;
  return JSON.stringify(memoToApiInput(a)) === JSON.stringify(memoToApiInput(b));
}

function scheduleSyncEqual(a: Schedule, b: Schedule): boolean {
  if (a === b) return true;
  return JSON.stringify(scheduleToApiInput(a)) === JSON.stringify(scheduleToApiInput(b));
}

function daylogSyncEqual(a: DaylogEntry, b: DaylogEntry): boolean {
  if (a === b) return true;
  return a.date === b.date && a.note === b.note && a.location === b.location && a.media.join() === b.media.join();
}

function apiMemoMatchesLocal(server: ApiMemo, local: MemoNote): boolean {
  return (
    server.id === local.id &&
    server.title === local.title &&
    server.body === local.body &&
    server.owner === local.owner &&
    (server.category ?? undefined) === local.category &&
    server.pinned === local.pinned &&
    server.size === local.size &&
    server.order === local.order &&
    server.background === local.background &&
    (server.textColor ?? '#000000') === (local.textColor ?? '#000000') &&
    server.checklist === local.checklist &&
    Boolean(server.bold) === Boolean(local.bold) &&
    Boolean(server.underline) === Boolean(local.underline) &&
    Boolean(server.italic) === Boolean(local.italic) &&
    (server.fontSize ?? 15) === (local.fontSize ?? 15) &&
    JSON.stringify(server.items) === JSON.stringify(local.items) &&
    JSON.stringify(server.images) === JSON.stringify(local.images)
  );
}

export class RemoteJournalRepository implements JournalRepository {
  readonly mode = 'remote' as const;

  private readonly api: DayTwoApiClient;
  private readonly mediaAdapter: MediaAdapter;
  private readonly storage: PrefsStorage;
  private lastEtag?: string;
  private lastJournal?: CoupleJournal;
  private versions?: SyncVersions;
  private lastCacheUserId?: string;
  private lastSavedPrefsJson?: string;
  private urlCache = new Map<string, { url: string; expiresAt: number }>();
  private pendingUrlBatch: MediaUrlBatch = new Map();
  private activeUrlBatches = new Set<MediaUrlBatch>();
  private batchTimer?: ReturnType<typeof setTimeout>;

  constructor(options: { api?: DayTwoApiClient; mediaAdapter?: MediaAdapter; storage?: PrefsStorage } = {}) {
    this.api = options.api ?? daytwoApi;
    this.mediaAdapter = options.mediaAdapter ?? { readAsset, writeAsset, removeAsset };
    this.storage = options.storage ?? AsyncStorage;
  }

  reset() {
    this.lastEtag = undefined;
    this.lastJournal = undefined;
    this.versions = undefined;
    this.lastSavedPrefsJson = undefined;
    this.clearMediaRequests();
  }

  private async snapshotCacheKey(): Promise<string | null> {
    const session = await this.api.getSession?.().catch(() => null);
    const userId = session?.user?.id ?? this.lastCacheUserId;
    if (session?.user?.id) this.lastCacheUserId = session.user.id;
    return userId ? `${SNAPSHOT_CACHE_KEY}:${userId}` : null;
  }

  private persistSnapshotCache(journal: CoupleJournal, versions: SyncVersions, etag?: string) {
    void this.snapshotCacheKey()
      .then((key) => {
        if (!key) return;
        const payload: PersistedSnapshotCache = {
          etag,
          journal,
          versions: {
            spaceId: versions.spaceId,
            spaceVersion: versions.spaceVersion,
            memoVersions: [...versions.memoVersions.entries()],
            scheduleVersions: [...versions.scheduleVersions.entries()],
            daylogVersions: [...versions.daylogVersions.entries()],
          },
        };
        return this.storage.setItem(key, JSON.stringify(payload));
      })
      .catch(() => {});
  }

  async clearCache() {
    await this.clearSnapshotCache();
    this.lastCacheUserId = undefined;
  }

  private async clearSnapshotCache() {
    try {
      const key = await this.snapshotCacheKey();
      if (key && this.storage.removeItem) {
        await this.storage.removeItem(key);
      }
    } catch {
      // Ignore cache clear failure
    }
  }

  async loadCached(): Promise<CoupleJournal | null> {
    try {
      const key = await this.snapshotCacheKey();
      if (!key) return null;
      const raw = await this.storage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PersistedSnapshotCache>;
      if (!parsed?.journal || !parsed?.versions?.spaceId) return null;
      const versions: SyncVersions = {
        spaceId: parsed.versions.spaceId,
        spaceVersion: parsed.versions.spaceVersion ?? 1,
        memoVersions: new Map(parsed.versions.memoVersions ?? []),
        scheduleVersions: new Map(parsed.versions.scheduleVersions ?? []),
        daylogVersions: new Map(parsed.versions.daylogVersions ?? []),
      };
      this.lastEtag = parsed.etag;
      this.lastJournal = parsed.journal;
      this.versions = versions;
      this.lastSavedPrefsJson = JSON.stringify(extractLocalPrefs(parsed.journal));
      return parsed.journal;
    } catch {
      return null;
    }
  }

  private clearMediaRequests() {
    this.urlCache = new Map();
    if (this.batchTimer) clearTimeout(this.batchTimer);
    this.batchTimer = undefined;
    for (const batch of [this.pendingUrlBatch, ...this.activeUrlBatches]) {
      for (const listeners of batch.values()) listeners.forEach((listener) => listener.resolve(null));
    }
    this.pendingUrlBatch = new Map();
    this.activeUrlBatches.clear();
  }

  private async prefsKey(): Promise<string> {
    const session = await this.api.getSession?.().catch(() => null);
    return session?.user?.id ? `${PREFS_KEY}:${session.user.id}` : PREFS_KEY;
  }

  private async loadPrefs(): Promise<Partial<LocalDevicePrefs>> {
    try {
      const raw = await this.storage.getItem(await this.prefsKey());
      return raw ? (JSON.parse(raw) as Partial<LocalDevicePrefs>) : {};
    } catch {
      return {};
    }
  }

  private async savePrefs(prefs: LocalDevicePrefs): Promise<void> {
    await this.storage.setItem(await this.prefsKey(), JSON.stringify(prefs));
  }

  async load(): Promise<CoupleJournal> {
    const prefs = this.loadPrefs();
    let result: Awaited<ReturnType<DayTwoApiClient['getSnapshot']>>;
    try {
      result = await this.api.getSnapshot(this.lastEtag);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.code === 'NOT_IN_SPACE' || err.code === 'SPACE_NOT_FOUND')) {
        const session = await this.api.getSession();
        await this.api.createSpace({ displayName: session?.user.displayName || '' });
        this.lastEtag = undefined;
        result = await this.api.getSnapshot();
      } else {
        throw err;
      }
    }

    const localPrefs = await prefs;
    if (result.notModified && this.lastJournal) {
      return this.lastJournal;
    }
    if (result.notModified) {
      this.lastEtag = undefined;
      result = await this.api.getSnapshot();
      if (result.notModified) throw new Error('공간 데이터를 불러올 수 없어요.');
    }

    const mapped = snapshotToJournal(result.data, localPrefs);
    this.lastEtag = result.etag;
    this.lastJournal = mapped.journal;
    this.versions = mapped.versions;
    this.lastSavedPrefsJson = JSON.stringify(extractLocalPrefs(mapped.journal));
    this.persistSnapshotCache(mapped.journal, mapped.versions, result.etag);
    return mapped.journal;
  }

  private async uploadLocalMedia(spaceId: string, localId: string, mime: string): Promise<string> {
    const bytes = await this.mediaAdapter.readAsset(localId, mime);
    let mediaId: string;
    if (typeof this.api.uploadMediaDirect === 'function') {
      try {
        const direct = await this.api.uploadMediaDirect(spaceId, bytes, mime);
        mediaId = direct.mediaId;
      } catch (err) {
        if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
          const { mediaId: fallbackId, uploadUrl } = await this.api.requestMediaUploadUrl(spaceId, mime, bytes.byteLength);
          await this.api.uploadMediaBinary(uploadUrl, bytes, mime);
          await this.api.completeMediaUpload(spaceId, fallbackId);
          mediaId = fallbackId;
        } else {
          throw err;
        }
      }
    } else {
      const { mediaId: fallbackId, uploadUrl } = await this.api.requestMediaUploadUrl(spaceId, mime, bytes.byteLength);
      await this.api.uploadMediaBinary(uploadUrl, bytes, mime);
      await this.api.completeMediaUpload(spaceId, fallbackId);
      mediaId = fallbackId;
    }
    if (mediaId !== localId) {
      await this.mediaAdapter.writeAsset(bytes, mediaId, mime);
    }
    return mediaId;
  }

  async save(nextInput: CoupleJournal): Promise<CoupleJournal> {
    if (!this.lastJournal || !this.versions) {
      await this.load();
    }
    const prev = this.lastJournal!;
    const versions: SyncVersions = {
      spaceId: this.versions!.spaceId,
      spaceVersion: this.versions!.spaceVersion,
      memoVersions: new Map(this.versions!.memoVersions),
      scheduleVersions: new Map(this.versions!.scheduleVersions),
      daylogVersions: new Map(this.versions!.daylogVersions),
    };
    const spaceId = versions.spaceId;
    // Copy-on-write state: keep exact input references unless server reconciliation actually changes a field/ID,
    // eliminating redundant downstream React re-renders after optimistic saves complete.
    let next: CoupleJournal = nextInput;
    let nextMemos: MemoNote[] | undefined;
    let nextSchedules: Schedule[] | undefined;
    let nextRecords: DaylogEntry[] | undefined;
    let nextAuthors: CoupleJournal['authors'] | undefined;
    let nextComments: CoupleJournal['comments'] | undefined;
    let nextMedia: CoupleJournal['media'] | undefined;

    const ensureMemos = () => (nextMemos ??= [...next.memos]);
    const ensureSchedules = () => (nextSchedules ??= [...next.schedules]);
    const ensureRecords = () => (nextRecords ??= [...next.records]);
    const ensureAuthors = () => (nextAuthors ??= { ...next.authors });
    const ensureComments = () => (nextComments ??= { ...next.comments });
    const ensureMedia = () => (nextMedia ??= { ...next.media });

    this.api.consumeLastSpaceVersion?.();
    let remoteMutated = false;
    const mediaIdMap = new Map<string, string>();

    try {
      // 1. Space metadata (D-day, couple name, symbol colors, character role)
      const spaceChanged =
        prev.name !== next.name ||
        prev.firstDay !== next.firstDay ||
        prev.includeFirstDay !== next.includeFirstDay ||
        prev.symbolColors !== next.symbolColors && prev.symbolColors.join() !== next.symbolColors.join() ||
        prev.maleSlot !== next.maleSlot;
      if (spaceChanged) {
        // Server bumps spaces.version on every memo/schedule/daylog/media write, so sync version if dirty
        if (!this.lastEtag) {
          const latestSpace = await this.api.getSpace();
          versions.spaceVersion = latestSpace.version;
        }
        const updated = await this.api.patchSpace({
          version: versions.spaceVersion,
          name: next.name,
          firstDay: next.firstDay,
          includeFirstDay: next.includeFirstDay,
          symbolColors: next.symbolColors,
          maleSlot: next.maleSlot,
        });
        versions.spaceVersion = updated.version;
        remoteMutated = true;
      }

      // 2. My member profile (displayName, shared bubble, shared outfitSet)
      const active = prev.active;
      const nameChanged = prev.names[active] !== next.names[active];
      const bubbleChanged =
        prev.sharedBubble !== next.sharedBubble ||
        prev.bubbleAuthor !== next.bubbleAuthor ||
        prev.bubbles[active] !== next.bubbles[active];
      const prevSharedOutfit = getSharedOutfitSet(prev);
      const nextSharedOutfit = getSharedOutfitSet(next);
      const sharedOutfitChanged =
        prevSharedOutfit !== nextSharedOutfit &&
        JSON.stringify(toApiOutfitSet(prevSharedOutfit)) !==
          JSON.stringify(toApiOutfitSet(nextSharedOutfit));
      const memberChanged = nameChanged || bubbleChanged || sharedOutfitChanged;
      if (memberChanged) {
        await this.api.patchMyMember({
          ...(nameChanged ? { displayName: next.names[active] } : {}),
          ...(bubbleChanged ? { bubble: next.sharedBubble } : {}),
          ...(sharedOutfitChanged ? { outfitSet: toApiOutfitSet(nextSharedOutfit) } : {}),
        });
        remoteMutated = true;
      }

      // 3. Memo categories
      if (prev.memoCategories !== next.memoCategories) {
        const prevCats = new Set(prev.memoCategories);
        const nextCats = new Set(next.memoCategories);
        for (const name of next.memoCategories) {
          if (!prevCats.has(name)) {
            try {
              await this.api.createMemoCategory(spaceId, name);
              remoteMutated = true;
            } catch (err) {
              if (!(err instanceof ApiError && err.status === 409 && err.code === 'DUPLICATE_CATEGORY')) {
                throw err;
              }
            }
          }
        }
        for (const name of prev.memoCategories) {
          if (!nextCats.has(name)) {
            await this.api.deleteMemoCategory(spaceId, name);
            remoteMutated = true;
          }
        }
      }

      // 4. Upload any newly added local media in parallel (concurrency 3) before saving memos / daylogs
      if (prev.media !== next.media) {
        const newMediaIds = Object.keys(next.media).filter((id) => !(id in prev.media));
        const uploadConcurrency = 3;
        for (let i = 0; i < newMediaIds.length; i += uploadConcurrency) {
          const chunk = newMediaIds.slice(i, i + uploadConcurrency);
          const uploaded = await Promise.allSettled(
            chunk.map(async (localId) => {
              const mime = next.media[localId];
              const serverId = await this.uploadLocalMedia(spaceId, localId, mime);
              return { localId, serverId, mime };
            }),
          );
          for (const result of uploaded) {
            if (result.status !== 'fulfilled') continue;
            const { localId, serverId, mime } = result.value;
            mediaIdMap.set(localId, serverId);
            if (serverId !== localId) {
              const mediaMap = ensureMedia();
              delete mediaMap[localId];
              mediaMap[serverId] = mime;
            }
            remoteMutated = true;
          }
          const failed = uploaded.find((result) => result.status === 'rejected');
          if (failed) throw failed.reason;
        }
        if (mediaIdMap.size > 0) {
          const remap = (id: string) => mediaIdMap.get(id) ?? id;
          nextMemos = (nextMemos ?? next.memos).map((m) =>
            m.images.some((img) => mediaIdMap.has(img)) ? { ...m, images: m.images.map(remap) } : m,
          );
          nextRecords = (nextRecords ?? next.records).map((r) =>
            r.media.some((img) => mediaIdMap.has(img)) ? { ...r, media: r.media.map(remap) } : r,
          );
        }
      }

      // 5. Memos
      const currentMemos = nextMemos ?? next.memos;
      if (prev.memos !== currentMemos) {
        const prevMemos = new Map(prev.memos.map((m) => [m.id, m]));
        const nextMemoIds = new Set(currentMemos.map((m) => m.id));
        for (const prevMemo of prev.memos) {
          if (!nextMemoIds.has(prevMemo.id)) {
            try {
              await this.api.deleteMemo(spaceId, prevMemo.id);
              remoteMutated = true;
            } catch (err) {
              if (!(err instanceof ApiError && err.status === 404)) throw err;
            }
            versions.memoVersions.delete(prevMemo.id);
          }
        }
        const createdAtTopCount = currentMemos.filter((m) => !prevMemos.has(m.id) && m.order === 0).length;
        for (let i = 0; i < currentMemos.length; i++) {
          const memo = currentMemos[i];
          const before = prevMemos.get(memo.id);
          if (!before) {
            const created = await this.api.createMemo(spaceId, { ...optionalUuid(memo.id), ...memoToApiInput(memo) });
            versions.memoVersions.set(created.id, created.version);
            if (!apiMemoMatchesLocal(created, memo)) {
              ensureMemos()[i] = apiMemoToLocal(created, memo);
            }
            remoteMutated = true;
          } else if (!memoSyncEqual(before, memo)) {
            // Server atomically shifts existing memos' order on POST /memos(order: 0) without bumping version
            if (createdAtTopCount > 0 && isPureTopInsertShift(before, memo, createdAtTopCount)) continue;
            // Server rejects PATCH on partner's personal memo (403 FORBIDDEN_MEMO_OWNER)
            if (before.owner !== 2 && before.owner !== active) continue;
            const version = versions.memoVersions.get(memo.id) ?? 1;
            let updated: ApiMemo;
            try {
              updated = await this.api.patchMemo(spaceId, memo.id, { ...memoToApiInput(memo), version });
            } catch (err) {
              const serverCurrent = extractConflictMemo(err);
              if (!serverCurrent) throw err;
              const merged = mergeMemoConflict(before, memo, serverCurrent);
              updated = await this.api.patchMemo(spaceId, memo.id, { ...merged, version: serverCurrent.version });
            }
            versions.memoVersions.set(updated.id, updated.version);
            if (!apiMemoMatchesLocal(updated, memo)) {
              ensureMemos()[i] = apiMemoToLocal(updated, memo);
            }
            remoteMutated = true;
          }
        }
      }

      // 6. Schedules
      const currentSchedules = nextSchedules ?? next.schedules;
      if (prev.schedules !== currentSchedules) {
        const prevSchedules = new Map(prev.schedules.map((s) => [s.id, s]));
        const nextScheduleIds = new Set(currentSchedules.map((s) => s.id));
        for (const prevItem of prev.schedules) {
          if (!nextScheduleIds.has(prevItem.id)) {
            await this.api.deleteSchedule(spaceId, prevItem.id);
            versions.scheduleVersions.delete(prevItem.id);
            remoteMutated = true;
          }
        }
        for (let i = 0; i < currentSchedules.length; i++) {
          const item = currentSchedules[i];
          const before = prevSchedules.get(item.id);
          if (!before) {
            const created = await this.api.createSchedule(spaceId, { ...optionalUuid(item.id), ...scheduleToApiInput(item) });
            versions.scheduleVersions.set(created.id, created.version);
            if (created.id !== item.id) {
              ensureSchedules()[i] = { ...item, id: created.id };
            }
            remoteMutated = true;
          } else if (!scheduleSyncEqual(before, item)) {
            const version = versions.scheduleVersions.get(item.id) ?? 1;
            const updated = await this.api.patchSchedule(spaceId, item.id, { ...scheduleToApiInput(item), version });
            versions.scheduleVersions.set(updated.id, updated.version);
            remoteMutated = true;
          }
        }
      }

      // 6b. Calendar Stickers
      if (prev.stickers !== next.stickers) {
        const prevStickers = prev.stickers ?? {};
        const nextStickers = next.stickers ?? {};
        const stickerDates = new Set([...Object.keys(prevStickers), ...Object.keys(nextStickers)]);
        for (const date of stickerDates) {
          if (prevStickers[date] !== nextStickers[date]) {
            await this.api.putSticker(spaceId, date, nextStickers[date] ?? null);
            remoteMutated = true;
          }
        }
      }

      // 7. Daylogs
      const recordIdMap = new Map<string, string>();
      const currentRecords = nextRecords ?? next.records;
      if (prev.records !== currentRecords) {
        const prevRecords = new Map(prev.records.map((r) => [r.id, r]));
        const nextRecordIds = new Set(currentRecords.map((r) => r.id));
        for (const prevRec of prev.records) {
          if (!nextRecordIds.has(prevRec.id)) {
            await this.api.deleteDaylog(spaceId, prevRec.id);
            versions.daylogVersions.delete(prevRec.id);
            remoteMutated = true;
          }
        }
        for (let i = 0; i < currentRecords.length; i++) {
          const rec = currentRecords[i];
          const before = prevRecords.get(rec.id);
          if (!before) {
            const created = await this.api.createDaylog(spaceId, {
              ...optionalUuid(rec.id),
              title: '',
              date: rec.date,
              note: rec.note,
              location: rec.location,
              mood: null,
              mediaIds: rec.media,
            });
            versions.daylogVersions.set(created.id, created.version);
            if (created.id !== rec.id) {
              recordIdMap.set(rec.id, created.id);
              const authorsMap = ensureAuthors();
              authorsMap[created.id] = authorsMap[rec.id] ?? active;
              delete authorsMap[rec.id];
              const commentsMap = nextComments ?? next.comments;
              if (commentsMap[rec.id]) {
                const writableComments = ensureComments();
                writableComments[created.id] = writableComments[rec.id];
                delete writableComments[rec.id];
              }
            }
            if (created.id !== rec.id || created.version !== rec.version) {
              ensureRecords()[i] = { ...rec, id: created.id, version: created.version };
            }
            remoteMutated = true;
          } else if (!daylogSyncEqual(before, rec)) {
            const version = versions.daylogVersions.get(rec.id) ?? before.version;
            const updated = await this.api.patchDaylog(spaceId, rec.id, {
              version,
              title: '',
              date: rec.date,
              note: rec.note,
              location: rec.location,
              mood: null,
              mediaIds: rec.media,
            });
            versions.daylogVersions.set(updated.id, updated.version);
            if (updated.version !== rec.version) {
              ensureRecords()[i] = { ...rec, version: updated.version };
            }
            remoteMutated = true;
          }
        }
      }

      // 8. Comments
      const activeRecords = nextRecords ?? next.records;
      const activeComments = nextComments ?? next.comments;
      if (prev.comments !== activeComments || recordIdMap.size > 0) {
        const reverseRecordMap = new Map<string, string>();
        for (const [oldId, newId] of recordIdMap) reverseRecordMap.set(newId, oldId);
        for (const rec of activeRecords) {
          const prevKey = reverseRecordMap.get(rec.id) ?? rec.id;
          const prevList = prev.comments[prevKey] ?? [];
          const nextRawList = activeComments[rec.id] ?? [];
          if (prevList === nextRawList && prevKey === rec.id) continue;
          const nextList = [...nextRawList];
          const prevById = new Map(prevList.map((c) => [c.id, c]));
          const nextById = new Set(nextList.map((c) => c.id));
          for (const oldComment of prevList) {
            if (!nextById.has(oldComment.id)) {
              await this.api.deleteComment(spaceId, rec.id, oldComment.id);
              remoteMutated = true;
            }
          }
          let commentsChanged = false;
          for (let i = 0; i < nextList.length; i++) {
            const comment = nextList[i];
            const before = prevById.get(comment.id);
            if (!before) {
              const created = await this.api.createComment(spaceId, rec.id, comment.note, UUID_RE.test(comment.id) ? comment.id : undefined);
              if (created.id !== comment.id) {
                nextList[i] = { ...comment, id: created.id };
                commentsChanged = true;
              }
              remoteMutated = true;
            } else if (before.note !== comment.note) {
              await this.api.patchComment(spaceId, rec.id, comment.id, comment.note);
              remoteMutated = true;
            }
          }
          if (commentsChanged) ensureComments()[rec.id] = nextList;
        }
      }

      if (nextMemos || nextSchedules || nextRecords || nextAuthors || nextComments || nextMedia) {
        next = {
          ...next,
          ...(nextMemos ? { memos: nextMemos } : {}),
          ...(nextSchedules ? { schedules: nextSchedules } : {}),
          ...(nextRecords ? { records: nextRecords } : {}),
          ...(nextAuthors ? { authors: nextAuthors } : {}),
          ...(nextComments ? { comments: nextComments } : {}),
          ...(nextMedia ? { media: nextMedia } : {}),
        };
      }
    } catch (err) {
      if (remoteMutated) {
        // Force clean snapshot reload before next write so partially committed server state never drifts
        this.lastEtag = undefined;
        this.lastJournal = undefined;
        this.versions = undefined;
      }
      if (err instanceof ApiError && err.status === 409) {
        this.lastEtag = undefined;
        throw new ApiError(409, err.code, '파트너가 먼저 수정했어요. 화면을 당겨 최신 내용을 불러와 주세요.', err.details);
      }
      throw err;
    }

    const nextPrefs = extractLocalPrefs(next);
    const nextPrefsJson = JSON.stringify(nextPrefs);
    if (nextPrefsJson !== this.lastSavedPrefsJson) {
      await this.savePrefs(nextPrefs);
      this.lastSavedPrefsJson = nextPrefsJson;
    }
    if (remoteMutated) {
      const serverSpaceVersion = this.api.consumeLastSpaceVersion?.();
      if (serverSpaceVersion !== undefined) {
        versions.spaceVersion = serverSpaceVersion;
        this.lastEtag = `W/"space-${spaceId}-v${serverSpaceVersion}"`;
      } else {
        this.lastEtag = undefined;
      }
    }
    this.lastJournal = next;
    this.versions = versions;
    this.persistSnapshotCache(next, versions, this.lastEtag);
    // Keep original draft files available until the record and its attachments are saved.
    await Promise.allSettled(
      [...mediaIdMap]
        .filter(([localId, serverId]) => localId !== serverId)
        .map(([localId]) => this.mediaAdapter.removeAsset(localId, nextInput.media[localId])),
    );
    return next;
  }

  createInvite(): Promise<ApiInvite> {
    return this.api.createInvite();
  }

  async acceptInvite(code: string): Promise<CoupleJournal> {
    await this.api.acceptInvite(code);
    this.lastEtag = undefined;
    this.clearMediaRequests();
    await this.clearSnapshotCache();
    return this.load();
  }

  resolveMediaSource(mediaId: string): Promise<RemoteMediaSource | null> {
    const spaceId = this.versions?.spaceId;
    if (!spaceId) return Promise.resolve(null);

    const cache = this.urlCache;
    const cached = cache.get(mediaId);
    if (cached && cached.expiresAt > Date.now()) {
      return this.api.authenticatedSource(cached.url).then((source) => this.urlCache === cache ? source : null);
    }

    return new Promise<RemoteMediaSource | null>((resolve, reject) => {
      const listeners = this.pendingUrlBatch.get(mediaId) ?? [];
      listeners.push({ resolve, reject });
      this.pendingUrlBatch.set(mediaId, listeners);

      if (!this.batchTimer) {
        this.batchTimer = setTimeout(() => void this.flushMediaBatch(), 35);
      }
    });
  }

  private async flushMediaBatch() {
    this.batchTimer = undefined;
    const batch = this.pendingUrlBatch;
    this.pendingUrlBatch = new Map();
    const spaceId = this.versions?.spaceId;
    const ids = [...batch.keys()];
    if (!spaceId || !ids.length) {
      for (const listeners of batch.values()) listeners.forEach((l) => l.resolve(null));
      return;
    }

    this.activeUrlBatches.add(batch);
    try {
      // OpenAPI allows up to 50 mediaIds per batch call; isolate single-ID failures if a multi-ID batch rejects
      for (let offset = 0; offset < ids.length; offset += 50) {
        const slice = ids.slice(offset, offset + 50);
        let urls: Record<string, { url: string; expiresIn: number }> = {};
        try {
          const res = await this.api.getMediaUrls(spaceId, slice);
          urls = res.urls;
        } catch (batchErr) {
          if (!this.activeUrlBatches.has(batch)) return;
          if (slice.length === 1) throw batchErr;
          const settled = await Promise.allSettled(
            slice.map(async (singleId) => {
              const single = await this.api.getMediaUrls(spaceId, [singleId]);
              return single.urls[singleId] ? ([singleId, single.urls[singleId]] as const) : null;
            }),
          );
          for (const item of settled) {
            if (item.status === 'fulfilled' && item.value) {
              urls[item.value[0]] = item.value[1];
            }
          }
        }
        if (!this.activeUrlBatches.has(batch)) return;
        const resolvedSlice = await Promise.all(
          slice.map(async (id) => {
            const entry = urls[id];
            if (!entry) return { id, source: null as RemoteMediaSource | null };
            const ttlMs = Math.max(30_000, (entry.expiresIn - 60) * 1000);
            this.urlCache.set(id, { url: entry.url, expiresAt: Date.now() + ttlMs });
            const source = await this.api.authenticatedSource(entry.url);
            return { id, source };
          }),
        );
        if (!this.activeUrlBatches.has(batch)) return;
        for (const { id, source } of resolvedSlice) {
          const listeners = batch.get(id) ?? [];
          listeners.forEach((l) => l.resolve(source));
        }
      }
    } catch (err) {
      for (const listeners of batch.values()) listeners.forEach((l) => l.reject(err));
    } finally {
      this.activeUrlBatches.delete(batch);
    }
  }
}

export const remoteJournalRepository = new RemoteJournalRepository();
