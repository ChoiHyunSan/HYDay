import type {
  CoupleJournal,
  CoupleOutfitSet,
  HomeLayout,
  MemoBackground,
  MemoNote,
  MemoTextColor,
  PersonIndex,
  PhotoComment,
  Schedule,
  SearchScope,
} from '../../features/couple-journal/coupleJournal';
import {
  defaultHomeLayout,
  normalizeJournal,
} from '../../features/couple-journal/coupleJournal';
import type { AvatarKit, AvatarLook, DaylogEntry } from '../../shared/domain/model';
import type { ApiOutfitSet, ApiSnapshot } from '../api/daytwoApi';

export type LocalDevicePrefs = {
  homeLayout: HomeLayout;
  anniversaryReminder: boolean;
  searchHistory: Partial<Record<SearchScope, string[]>>;
  memoHomeOrders: Record<string, number>;
  memoCollapsed: Record<string, boolean>;
  scheduleReminders: Record<string, boolean>;
};

export type SyncVersions = {
  spaceId: string;
  spaceVersion: number;
  memoVersions: Map<string, number>;
  scheduleVersions: Map<string, number>;
  daylogVersions: Map<string, number>;
};

const STUDIO_KEYS = [
  'bang',
  'side',
  'hat',
  'eye',
  'brow',
  'mouth',
  'blush',
  'top',
  'bottom',
  'outfit',
  'shoe',
  'accessory',
] as const;

const NULLABLE_STUDIO_KEYS = new Set<string>([
  'bang',
  'side',
  'hat',
  'brow',
  'blush',
  'top',
  'bottom',
  'outfit',
  'shoe',
  'accessory',
]);

function serializeLook(look?: AvatarLook): Record<string, string> | undefined {
  if (!look?.studio) return undefined;
  const out: Record<string, string> = {};
  for (const key of STUDIO_KEYS) {
    if (key === 'hat') continue;
    const val = look.studio[key];
    if (typeof val === 'string') out[key] = val;
    else if (val === null && NULLABLE_STUDIO_KEYS.has(key)) out[key] = '';
  }
  const legacyHat = typeof look.studio.hat === 'string' && look.studio.hat ? look.studio.hat : undefined;
  if (legacyHat && !out.accessory) {
    out.accessory = legacyHat;
  }
  return Object.keys(out).length ? out : undefined;
}

function deserializeLook(kit: AvatarKit, raw?: Record<string, string>): AvatarLook | undefined {
  if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) return undefined;
  if (!raw.eye || !raw.mouth) return undefined;
  const opt = (key: string) => (key in raw ? (raw[key] ? raw[key] : null) : undefined);
  const legacyHat = raw.hat ? raw.hat : undefined;
  const accessory = raw.accessory ? raw.accessory : legacyHat ?? (opt('accessory') ?? (legacyHat === undefined && 'hat' in raw ? null : undefined));
  return {
    kit,
    studio: {
      bang: opt('bang'),
      side: opt('side'),
      hat: null,
      eye: raw.eye,
      brow: opt('brow'),
      mouth: raw.mouth,
      blush: opt('blush'),
      top: opt('top'),
      bottom: opt('bottom'),
      outfit: opt('outfit'),
      shoe: opt('shoe'),
      accessory,
    },
  };
}

export function toApiOutfitSet(set?: CoupleOutfitSet): ApiOutfitSet {
  if (!set) return {};
  const male = serializeLook(set.male);
  const female = serializeLook(set.female);
  return {
    ...(male ? { male } : {}),
    ...(female ? { female } : {}),
    ...(set.background ? { background: set.background } : {}),
  };
}

export function fromApiOutfitSet(raw?: ApiOutfitSet): CoupleOutfitSet | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const male = deserializeLook('male', raw.male);
  const female = deserializeLook('female', raw.female);
  const background = typeof raw.background === 'string' && raw.background ? raw.background : undefined;
  if (!male && !female && !background) return undefined;
  return {
    ...(male ? { male } : {}),
    ...(female ? { female } : {}),
    ...(background ? { background } : {}),
  };
}

export function extractLocalPrefs(journal: CoupleJournal): LocalDevicePrefs {
  const memoHomeOrders: Record<string, number> = {};
  const memoCollapsed: Record<string, boolean> = {};
  for (const memo of journal.memos) {
    memoHomeOrders[memo.id] = memo.homeOrder;
    if (memo.collapsed) memoCollapsed[memo.id] = true;
  }
  const scheduleReminders: Record<string, boolean> = {};
  for (const item of journal.schedules) {
    if (item.reminder) scheduleReminders[item.id] = true;
  }
  return {
    homeLayout: journal.homeLayout ?? defaultHomeLayout,
    anniversaryReminder: Boolean(journal.anniversaryReminder),
    searchHistory: journal.searchHistory ?? {},
    memoHomeOrders,
    memoCollapsed,
    scheduleReminders,
  };
}

export function snapshotToJournal(
  snapshot: ApiSnapshot,
  prefs: Partial<LocalDevicePrefs> = {},
): { journal: CoupleJournal; versions: SyncVersions } {
  const names: [string, string] = ['', ''];
  const bubbles: [string, string] = ['', ''];
  const memberOutfits: Partial<Record<PersonIndex, CoupleOutfitSet>> = {};

  for (const member of snapshot.members) {
    const slot: PersonIndex = member.slot === 0 ? 0 : 1;
    names[slot] = member.displayName ?? '';
    bubbles[slot] = member.bubble ?? '';
    const mapped = fromApiOutfitSet(member.outfitSet);
    if (mapped) memberOutfits[slot] = mapped;
  }

  const memoVersions = new Map<string, number>();
  const memos: MemoNote[] = snapshot.memos.map((m) => {
    memoVersions.set(m.id, m.version);
    const homeOrder = prefs.memoHomeOrders?.[m.id] ?? m.order;
    return {
      id: m.id,
      title: m.title,
      body: m.body,
      owner: m.owner,
      category: m.category ?? undefined,
      pinned: m.pinned,
      collapsed: Boolean(prefs.memoCollapsed?.[m.id]),
      size: m.size,
      order: m.order,
      homeOrder,
      background: m.background as MemoBackground,
      textColor: (m.textColor ?? '#000000') as MemoTextColor,
      checklist: m.checklist,
      items: m.items,
      images: m.images,
      bold: m.bold,
      underline: m.underline,
      italic: m.italic,
      fontSize: m.fontSize ?? 15,
    };
  });

  const scheduleVersions = new Map<string, number>();
  const schedules: Schedule[] = snapshot.schedules.map((s) => {
    scheduleVersions.set(s.id, s.version);
    return {
      id: s.id,
      title: s.title,
      date: s.date,
      endDate: s.endDate,
      start: s.start,
      end: s.end,
      allDay: s.allDay,
      note: s.note,
      location: s.location,
      reminder: Boolean(prefs.scheduleReminders?.[s.id]),
      owner: s.owner,
      ...(typeof s.color === 'number' ? { color: s.color } : {}),
      items: s.items ?? [],
    };
  });

  const daylogVersions = new Map<string, number>();
  const authors: Record<string, PersonIndex> = {};
  const records: DaylogEntry[] = snapshot.daylogs.map((d) => {
    daylogVersions.set(d.id, d.version);
    authors[d.id] = d.authorSlot === 0 ? 0 : 1;
    const rawTitle = (d.title ?? '').trim();
    const rawNote = d.note ?? '';
    const note = !rawNote.trim()
      ? rawTitle
      : !rawTitle || rawNote.trim().startsWith(rawTitle)
        ? rawNote
        : `${rawTitle}\n${rawNote}`;
    return {
      id: d.id,
      version: d.version,
      date: d.date,
      note,
      location: d.location ?? '',
      media: d.mediaIds ?? [],
    };
  });

  const comments: Record<string, PhotoComment[]> = {};
  for (const [daylogId, list] of Object.entries(snapshot.comments ?? {})) {
    comments[daylogId] = list.map((c) => ({
      id: c.id,
      author: c.authorSlot === 0 ? 0 : 1,
      note: c.note,
    }));
  }

  const mySlot: PersonIndex = snapshot.space.mySlot === 0 ? 0 : 1;
  const partnerSlot: PersonIndex = mySlot === 0 ? 1 : 0;
  const sharedOutfit = memberOutfits[mySlot] ?? memberOutfits[partnerSlot];
  const outfitSets: Partial<Record<PersonIndex, CoupleOutfitSet>> = sharedOutfit
    ? { 0: sharedOutfit, 1: sharedOutfit }
    : {};
  const maleSlot: PersonIndex = snapshot.space.maleSlot === 1 ? 1 : 0;
  const hasSharedBubble = typeof snapshot.space.bubble === 'string';
  const sharedBubble = hasSharedBubble
    ? snapshot.space.bubble
    : (bubbles[mySlot] || bubbles[partnerSlot] || '');
  const bubbleAuthor: PersonIndex =
    snapshot.space.bubbleAuthorSlot === 0 || snapshot.space.bubbleAuthorSlot === 1
      ? snapshot.space.bubbleAuthorSlot
      : mySlot;

  const journal = normalizeJournal({
    name: snapshot.space.name,
    firstDay: snapshot.space.firstDay,
    includeFirstDay: snapshot.space.includeFirstDay,
    anniversaryReminder: Boolean(prefs.anniversaryReminder),
    names,
    bubbles,
    sharedBubble,
    bubbleAuthor,
    maleSlot,
    active: mySlot,
    partnerConnected: snapshot.members.length >= 2,
    outfitSets,
    records,
    authors,
    comments,
    media: snapshot.media ?? {},
    memos,
    memoCategories: snapshot.memoCategories ?? [],
    symbolColors: snapshot.space.symbolColors,
    searchHistory: prefs.searchHistory ?? {},
    homeLayout: prefs.homeLayout ?? defaultHomeLayout,
    schedules,
    stickers: snapshot.stickers ?? {},
  });

  return {
    journal,
    versions: {
      spaceId: snapshot.space.id,
      spaceVersion: snapshot.space.version,
      memoVersions,
      scheduleVersions,
      daylogVersions,
    },
  };
}
