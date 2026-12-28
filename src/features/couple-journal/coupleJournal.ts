import { localDate, makeDaylogDraft, plusDays, type AvatarLook, type DaylogEntry } from '../../shared/domain/model';

export type PersonIndex = 0 | 1;
export type MemoOwner = PersonIndex | 2;
export type WidgetSize = 'sm' | 'md' | 'lg';
export type SearchScope = 'calendar' | 'photos';

export const scheduleOwners = ['내 일정', '파트너 일정', '공통 일정', '기타'] as const;
export const defaultOtherScheduleColor = 3;

export const symbolPalette = [
  { label: '분홍색', fill: '#FFDFED', ink: '#AD2756' },
  { label: '보라색', fill: '#E0DFFF', ink: '#4C48AF' },
  { label: '초록색', fill: '#CFEFCE', ink: '#267422' },
  { label: '노란색', fill: '#FFF2C5', ink: '#775600' },
  { label: '빨간색', fill: '#FFBDBD', ink: '#923738' },
  { label: '하늘색', fill: '#CDFAFF', ink: '#146875' },
] as const;

// Figma v5 메모 3 배경 6색 (기본 흰색 '#FFFFFF' 포함)
export const memoBackgrounds = [
  { label: '화이트', value: '#FFFFFF' },
  { label: '크림', value: '#FFFBEE' },
  { label: '민트', value: '#F6FFF5' },
  { label: '하늘', value: '#EFF8FF' },
  { label: '라벤더', value: '#F6F3FF' },
  { label: '살구', value: '#FFF4EE' },
] as const;
export type MemoBackground = typeof memoBackgrounds[number]['value'];

// Figma v5 메모 4 글씨 6색 (기본 검정 '#000000' + 5색 톤 보정)
export const memoTextColors = [
  { label: '기본', value: '#000000' },
  { label: '골드', value: '#8C5600' },
  { label: '그린', value: '#35984F' },
  { label: '블루', value: '#3874CE' },
  { label: '퍼플', value: '#533B99' },
  { label: '레드', value: '#AA4141' },
] as const;
export type MemoTextColor = typeof memoTextColors[number]['value'];

export const memoFontSizes = [15, 16, 17, 18, 19] as const;

export const widgetFontSizeSteps = [-2, -1, 0, 1, 2] as const;
export type WidgetFontSizeOffset = typeof widgetFontSizeSteps[number];

export function normalizeWidgetFontOffset(value: unknown): WidgetFontSizeOffset {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  if (rounded <= -2) return -2;
  if (rounded >= 2) return 2;
  return rounded as WidgetFontSizeOffset;
}

export type SymbolColors = [number, number, number];
// 0: 현산(보라색), 1: 기연(분홍색), 2: 함께(초록색) — Figma 프로필 1·2 및 데이로그 4 기준
export const defaultSymbolColors: SymbolColors = [1, 0, 2];

export type HomeLayout = {
  showFeed: boolean;
  widgetFontOffset: WidgetFontSizeOffset;
};
export const defaultHomeLayout: HomeLayout = {
  showFeed: true,
  widgetFontOffset: 0,
};

export type MemoCheckItem = {
  id: string;
  text: string;
  done: boolean;
};

export type MemoNote = {
  id: string;
  title: string;
  body: string;
  owner: MemoOwner;
  category?: string;
  pinned: boolean;
  collapsed?: boolean;
  size: WidgetSize;
  height?: number;
  order: number;
  homeOrder: number;
  background: MemoBackground;
  textColor?: MemoTextColor;
  checklist: boolean;
  items: MemoCheckItem[];
  images: string[];
  bold?: boolean;
  underline?: boolean;
  italic?: boolean;
  fontSize?: number;
};

export type Schedule = {
  id: string;
  title: string;
  date: string;
  endDate: string;
  start: string;
  end: string;
  allDay: boolean;
  note: string;
  location?: string;
  reminder: boolean;
  owner: 0 | 1 | 2 | 3;
  color?: number;
  items?: MemoCheckItem[];
};

export function scheduleTone(
  schedule: Pick<Schedule, 'owner' | 'color'>,
  palette: SymbolColors = defaultSymbolColors,
) {
  if (schedule.owner === 3) {
    const idx =
      typeof schedule.color === 'number' && Number.isInteger(schedule.color) && schedule.color >= 0 && schedule.color < symbolPalette.length
        ? schedule.color
        : defaultOtherScheduleColor;
    return symbolPalette[idx] ?? symbolPalette[defaultOtherScheduleColor];
  }
  return symbolPalette[palette[schedule.owner]] ?? symbolPalette[0];
}

export type PhotoComment = {
  id: string;
  author: PersonIndex;
  note: string;
};

export type CoupleOutfitSet = {
  male?: AvatarLook;
  female?: AvatarLook;
  background?: string;
};

export function hasOutfitSetData(set?: CoupleOutfitSet | null): set is CoupleOutfitSet {
  return Boolean(set && (set.male || set.female || set.background));
}

export function getSharedOutfitSet(
  journal: Pick<CoupleJournal, 'outfitSets' | 'active'>,
): CoupleOutfitSet | undefined {
  const active = journal.outfitSets?.[journal.active];
  if (hasOutfitSetData(active)) return active;
  const other: PersonIndex = journal.active === 0 ? 1 : 0;
  const partner = journal.outfitSets?.[other];
  if (hasOutfitSetData(partner)) return partner;
  return undefined;
}

export type CoupleJournal = {
  name: string;
  firstDay: string;
  includeFirstDay: boolean;
  anniversaryReminder: boolean;
  names: [string, string];
  bubbles: [string, string];
  sharedBubble: string;
  bubbleAuthor: PersonIndex;
  maleSlot: PersonIndex;
  active: PersonIndex;
  partnerConnected?: boolean;
  outfitSets: Partial<Record<PersonIndex, CoupleOutfitSet>>;
  looks: Partial<Record<PersonIndex, AvatarLook>>;
  backgrounds: Partial<Record<PersonIndex, string>>;
  records: DaylogEntry[];
  authors: Record<string, PersonIndex>;
  comments: Record<string, PhotoComment[]>;
  media: Record<string, string>;
  memos: MemoNote[];
  memoCategories: string[];
  symbolColors: SymbolColors;
  searchHistory: Partial<Record<SearchScope, string[]>>;
  homeLayout: HomeLayout;
  schedules: Schedule[];
  stickers: Record<string, string>;
};

export const bubbleMaxLength = 20;
export const demoNames: readonly [string, string] = ['현산', '기연'];

export const emptyCoupleJournal: CoupleJournal = {
  name: '',
  firstDay: '',
  includeFirstDay: true,
  anniversaryReminder: false,
  names: ['', ''],
  bubbles: ['', ''],
  sharedBubble: '',
  bubbleAuthor: 1,
  maleSlot: 0,
  active: 1,
  outfitSets: {},
  looks: {},
  backgrounds: {},
  records: [],
  authors: {},
  comments: {},
  media: {},
  memos: [],
  memoCategories: [],
  symbolColors: [...defaultSymbolColors],
  searchHistory: {},
  homeLayout: { ...defaultHomeLayout },
  schedules: [],
  stickers: {},
};

export function makeSchedule(date: string): Schedule {
  return {
    id: '',
    title: '',
    date,
    endDate: date,
    start: '18:00',
    end: '19:00',
    allDay: false,
    note: '',
    location: '',
    reminder: false,
    owner: 2,
    color: defaultOtherScheduleColor,
    items: [],
  };
}

// Figma 154 : 100 : 46 위젯 세로 비율 (간격 8px 기준: 46 + 8 + 100 = 154, 46 + 8 + 46 = 100)
export const widgetHeights: Record<WidgetSize, number> = {
  sm: 46,
  md: 100,
  lg: 154,
};
export const widgetVerticalGap = 8;
export const widgetMinHeight = widgetHeights.sm;
export const widgetMaxHeight = widgetHeights.lg;

export function clampWidgetHeight(value: number): number {
  return Math.round(Math.min(widgetMaxHeight, Math.max(widgetMinHeight, value)));
}

export function snapWidgetSize(height: number): WidgetSize {
  if (height < (widgetHeights.sm + widgetHeights.md) / 2) return 'sm';
  if (height < (widgetHeights.md + widgetHeights.lg) / 2) return 'md';
  return 'lg';
}

export function makeMemoDraft(owner: MemoOwner, order: number, homeOrder = order, category?: string): MemoNote {
  return {
    id: '',
    title: '',
    body: '',
    owner,
    category,
    pinned: false,
    collapsed: false,
    size: 'md',
    order,
    homeOrder,
    background: '#FFFFFF',
    textColor: '#000000',
    checklist: false,
    items: [],
    images: [],
    bold: false,
    underline: false,
    italic: false,
    fontSize: 15,
  };
}

export function nextWidgetSize(size: WidgetSize): WidgetSize {
  return size === 'sm' ? 'md' : size === 'md' ? 'lg' : 'sm';
}

export function reorderMemo(
  memos: MemoNote[],
  id: string,
  direction: -1 | 1,
  filter?: (memo: MemoNote) => boolean,
  orderKey: 'order' | 'homeOrder' = 'order',
): MemoNote[] {
  const ordered = [...memos].sort((a, b) => a[orderKey] - b[orderKey]);
  const subset = filter ? ordered.filter(filter) : ordered;
  const index = subset.findIndex((item) => item.id === id);
  const targetIndex = index + direction;
  if (index < 0 || targetIndex < 0 || targetIndex >= subset.length) return memos;
  return moveMemoToTarget(memos, id, subset[targetIndex].id, filter, orderKey);
}

export function moveMemoToTarget(
  memos: MemoNote[],
  draggedId: string,
  targetId: string,
  filter?: (memo: MemoNote) => boolean,
  orderKey: 'order' | 'homeOrder' = 'order',
): MemoNote[] {
  if (draggedId === targetId) return memos;
  const ordered = [...memos].sort((a, b) => a[orderKey] - b[orderKey]);
  const subset = filter ? ordered.filter(filter) : ordered;
  const fromIdx = subset.findIndex((item) => item.id === draggedId);
  const toIdx = subset.findIndex((item) => item.id === targetId);
  if (fromIdx < 0 || toIdx < 0) return memos;
  const nextSubset = [...subset];
  const [moved] = nextSubset.splice(fromIdx, 1);
  nextSubset.splice(toIdx, 0, moved);
  const subsetSlotOrders = subset.map((item) => item[orderKey]);
  const updatedOrders = new Map<string, number>();
  nextSubset.forEach((item, idx) => updatedOrders.set(item.id, subsetSlotOrders[idx]));
  return ordered
    .map((item) => (updatedOrders.has(item.id) ? { ...item, [orderKey]: updatedOrders.get(item.id)! } : item))
    .sort((a, b) => a[orderKey] - b[orderKey])
    .map((item, idx) => ({ ...item, [orderKey]: idx }));
}

export function normalizeJournal(raw: Partial<CoupleJournal> | null | undefined): CoupleJournal {
  if (!raw || typeof raw !== 'object') return { ...emptyCoupleJournal };
  const names: [string, string] = Array.isArray(raw.names) && raw.names.length === 2
    ? [String(raw.names[0] ?? ''), String(raw.names[1] ?? '')]
    : [...emptyCoupleJournal.names];
  const bubbles: [string, string] = Array.isArray(raw.bubbles) && raw.bubbles.length === 2
    ? [String(raw.bubbles[0] ?? '').slice(0, bubbleMaxLength), String(raw.bubbles[1] ?? '').slice(0, bubbleMaxLength)]
    : [...emptyCoupleJournal.bubbles];
  const memos = Array.isArray(raw.memos)
    ? raw.memos.map((memo, index): MemoNote => ({
        id: String(memo.id || `memo-${index}`),
        title: String(memo.title ?? ''),
        body: String(memo.body ?? ''),
        owner: memo.owner === 0 || memo.owner === 1 || memo.owner === 2 ? memo.owner : 2,
        category: typeof memo.category === 'string' && memo.category.trim() ? memo.category.trim().slice(0, 20) : undefined,
        pinned: Boolean(memo.pinned),
        collapsed: Boolean(memo.collapsed),
        size: memo.size === 'sm' || memo.size === 'lg' ? memo.size : 'md',
        height: typeof memo.height === 'number' && Number.isFinite(memo.height) ? widgetHeights[snapWidgetSize(memo.height)] : undefined,
        order: typeof memo.order === 'number' ? memo.order : index,
        homeOrder: typeof memo.homeOrder === 'number' ? memo.homeOrder : (typeof memo.order === 'number' ? memo.order : index),
        background: memoBackgrounds.some((bg) => bg.value === memo.background)
          ? (memo.background as MemoBackground)
          : '#FFFFFF',
        textColor: (() => {
          const legacyMap: Record<string, MemoTextColor> = {
            '#2B2B2B': '#000000',
            '#C57D09': '#8C5600',
            '#2D6CB5': '#3874CE',
            '#6B4EAA': '#533B99',
          };
          const mapped = typeof memo.textColor === 'string' ? (legacyMap[memo.textColor] ?? memo.textColor) : '#000000';
          return memoTextColors.some((c) => c.value === mapped) ? (mapped as MemoTextColor) : '#000000';
        })(),
        checklist: Boolean(memo.checklist),
        items: Array.isArray(memo.items) ? memo.items.map((item, i) => ({
          id: String(item.id || `item-${i}`),
          text: String(item.text ?? ''),
          done: Boolean(item.done),
        })) : [],
        images: Array.isArray(memo.images) ? memo.images.filter((id): id is string => typeof id === 'string') : [],
        bold: Boolean(memo.bold),
        underline: Boolean(memo.underline),
        italic: Boolean(memo.italic),
        fontSize: typeof memo.fontSize === 'number' ? memo.fontSize : 15,
      })).sort((a, b) => a.order - b.order).map((memo, index) => ({ ...memo, order: index }))
    : [];
  const rawColors: SymbolColors = Array.isArray(raw.symbolColors) && raw.symbolColors.length === 3
    ? [
        Number.isInteger(raw.symbolColors[0]) ? raw.symbolColors[0] : defaultSymbolColors[0],
        Number.isInteger(raw.symbolColors[1]) ? raw.symbolColors[1] : defaultSymbolColors[1],
        Number.isInteger(raw.symbolColors[2]) ? raw.symbolColors[2] : defaultSymbolColors[2],
      ]
    : [...defaultSymbolColors];
  const usedColors = new Set<number>();
  const symbolColors = rawColors.map((color, idx) => {
    const valid = color >= 0 && color < symbolPalette.length && !usedColors.has(color);
    if (valid) {
      usedColors.add(color);
      return color;
    }
    const fallback = [defaultSymbolColors[idx], 0, 1, 2, 3, 4, 5].find((candidate) => !usedColors.has(candidate)) ?? idx;
    usedColors.add(fallback);
    return fallback;
  }) as SymbolColors;
  const active: PersonIndex = raw.active === 0 ? 0 : 1;
  const maleSlot: PersonIndex = raw.maleSlot === 1 ? 1 : 0;
  const bubbleAuthor: PersonIndex = raw.bubbleAuthor === 0 || raw.bubbleAuthor === 1 ? raw.bubbleAuthor : active;
  const sharedBubble =
    typeof raw.sharedBubble === 'string'
      ? raw.sharedBubble.slice(0, bubbleMaxLength)
      : (bubbles[bubbleAuthor] || bubbles[bubbleAuthor === 0 ? 1 : 0] || '');
  const legacyLooks = raw.looks ?? {};
  const legacyBackgrounds = raw.backgrounds ?? {};
  const other: PersonIndex = active === 0 ? 1 : 0;
  const rawActiveOutfit = raw.outfitSets?.[active];
  const rawPartnerOutfit = raw.outfitSets?.[other];
  const sharedOutfit: CoupleOutfitSet | undefined = hasOutfitSetData(rawActiveOutfit)
    ? rawActiveOutfit
    : hasOutfitSetData(rawPartnerOutfit)
      ? rawPartnerOutfit
      : legacyLooks[0] || legacyLooks[1] || legacyBackgrounds[active] || legacyBackgrounds[other]
        ? {
            male: legacyLooks[0],
            female: legacyLooks[1],
            background: legacyBackgrounds[active] ?? legacyBackgrounds[other],
          }
        : undefined;
  const outfitSets: Partial<Record<PersonIndex, CoupleOutfitSet>> = sharedOutfit
    ? { 0: sharedOutfit, 1: sharedOutfit }
    : {};
  const memoCategories = Array.isArray(raw.memoCategories)
    ? Array.from(
        new Set(
          raw.memoCategories
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim().slice(0, 20))
            .filter((item) => item.length > 0 && item !== '전체'),
        ),
      )
    : [];
  const records = Array.isArray(raw.records)
    ? raw.records.map((entry, index) => {
        const legacy = entry as Partial<DaylogEntry> & { title?: unknown };
        const rawNote = typeof legacy.note === 'string' ? legacy.note : '';
        const rawTitle = typeof legacy.title === 'string' ? legacy.title.trim() : '';
        const note = !rawNote.trim()
          ? rawTitle
          : !rawTitle || rawNote.trim().startsWith(rawTitle)
            ? rawNote
            : `${rawTitle}\n${rawNote}`;
        return {
          id: String(legacy.id || `record-${index}`),
          version: typeof legacy.version === 'number' ? legacy.version : 1,
          date: typeof legacy.date === 'string' ? legacy.date : localDate(),
          note,
          location: typeof legacy.location === 'string' ? legacy.location : '',
          media: Array.isArray(legacy.media) ? legacy.media.filter((id): id is string => typeof id === 'string') : [],
        };
      })
    : [];
  return {
    ...emptyCoupleJournal,
    ...raw,
    names,
    bubbles,
    sharedBubble,
    bubbleAuthor,
    maleSlot,
    active,
    partnerConnected: Boolean(raw.partnerConnected),
    outfitSets,
    looks: legacyLooks,
    backgrounds: legacyBackgrounds,
    records,
    authors: raw.authors ?? {},
    comments: raw.comments ?? {},
    media: raw.media ?? {},
    memos,
    memoCategories,
    symbolColors,
    searchHistory: raw.searchHistory ?? {},
    homeLayout: {
      showFeed: raw.homeLayout?.showFeed ?? true,
      widgetFontOffset: normalizeWidgetFontOffset(raw.homeLayout?.widgetFontOffset),
    },
    schedules: Array.isArray(raw.schedules)
      ? raw.schedules.map((item, index): Schedule => {
          const owner: Schedule['owner'] =
            item.owner === 0 || item.owner === 1 || item.owner === 2 || item.owner === 3 ? item.owner : 2;
          const color =
            typeof item.color === 'number' && Number.isInteger(item.color) && item.color >= 0 && item.color < symbolPalette.length
              ? item.color
              : owner === 3
                ? defaultOtherScheduleColor
                : undefined;
          const items = Array.isArray(item.items)
            ? item.items.map((check, i) => ({
                id: String(check.id || `sched-item-${i}`),
                text: String(check.text ?? ''),
                done: Boolean(check.done),
              }))
            : [];
          return {
            id: String(item.id || `schedule-${index}`),
            title: String(item.title ?? ''),
            date: String(item.date ?? localDate()),
            endDate: String(item.endDate || item.date || localDate()),
            start: String(item.start ?? '18:00'),
            end: String(item.end ?? '19:00'),
            allDay: Boolean(item.allDay),
            note: String(item.note ?? ''),
            location: typeof item.location === 'string' ? item.location : '',
            reminder: Boolean(item.reminder),
            owner,
            ...(color !== undefined ? { color } : {}),
            items,
          };
        })
      : [],
    stickers:
      raw.stickers && typeof raw.stickers === 'object'
        ? Object.fromEntries(
            Object.entries(raw.stickers).filter(
              ([date, stickerId]) =>
                /^\d{4}-\d{2}-\d{2}$/.test(date) && typeof stickerId === 'string' && stickerId.trim().length > 0,
            ),
          )
        : {},
  };
}

export function seedCoupleJournal(today = localDate()): CoupleJournal {
  return {
    ...emptyCoupleJournal,
    name: '현산 ❤️ 기연',
    firstDay: plusDays(today, -179),
    names: [...demoNames],
    bubbles: ['오늘 하루도 화이팅!', '글자수는 최대 20자가 좋을 것 같아요!'],
    sharedBubble: '글자수는 최대 20자가 좋을 것 같아요!',
    bubbleAuthor: 1,
    maleSlot: 0,
    active: 1,
    outfitSets: {},
    records: [
      {
        ...makeDaylogDraft(plusDays(today, -1)),
        id: 'demo-visit',
        version: 1,
        note: '즐거웠던 롯데월드 데이트! 💏 🎠\n눈치게임 성공해서 여유롭게 기구 탔음 야르~',
        location: '잠실 롯데월드',
        media: ['sample-carousel', 'sample-evening'],
      },
      {
        ...makeDaylogDraft(today),
        id: 'demo-climbing',
        version: 1,
        note: '깨굴 클라이밍 ㅎㅎ\n처음 해봤는데 생각보다 너무 재밌었다!',
        location: '더클라임',
        media: ['sample-climbing'],
      },
      {
        ...makeDaylogDraft(plusDays(today, -4)),
        id: 'demo-photo',
        version: 1,
        note: '우리 둘의 사진 한 장.',
        location: '익선동',
        media: ['sample-couple'],
      },
      {
        ...makeDaylogDraft(plusDays(today, -6)),
        id: 'demo-palace',
        version: 1,
        note: '비 오는 밤에 우산 쓰고 경복궁 구경!',
        location: '경복궁',
        media: ['sample-palace'],
      },
      {
        ...makeDaylogDraft(plusDays(today, -7)),
        id: 'demo-night-walk',
        version: 1,
        note: '강아지 인형이랑 같이 걸었던 밤 산책.',
        location: '한강공원',
        media: ['sample-night-walk'],
      },
    ],
    authors: {
      'demo-visit': 1,
      'demo-climbing': 0,
      'demo-photo': 1,
      'demo-palace': 1,
      'demo-night-walk': 1,
    },
    comments: {
      'demo-visit': [
        { id: 'demo-comment-1', author: 0, note: '오늘 너무 즐거웠어' },
        { id: 'demo-comment-2', author: 1, note: '다음에 날 좋을 때 또 가자요 >.<' },
        { id: 'demo-comment-3', author: 0, note: '회전목마 앞에서 찍은 사진 진짜 잘 나왔다!' },
      ],
    },
    media: {
      'sample-carousel': 'image/jpeg',
      'sample-couple': 'image/jpeg',
      'sample-evening': 'image/jpeg',
      'sample-climbing': 'image/jpeg',
      'sample-palace': 'image/jpeg',
      'sample-night-walk': 'image/jpeg',
    },
    memoCategories: ['요리'],
    memos: [
      {
        id: 'memo-movies',
        title: '🍿 보고싶은 영화',
        body: '',
        owner: 2,
        pinned: true,
        collapsed: false,
        size: 'lg',
        order: 0,
        homeOrder: 0,
        background: '#FFFFFF',
        textColor: '#AA4141',
        checklist: true,
        items: [
          { id: 'mv-1', text: '군체', done: false },
          { id: 'mv-2', text: '어벤져스 둠스데이', done: false },
          { id: 'mv-3', text: '해리포터 죽음의 성물', done: false },
          { id: 'mv-4', text: '반지의 제왕', done: true },
          { id: 'mv-5', text: '백룸', done: true },
        ],
        images: [],
        fontSize: 15,
      },
      {
        id: 'memo-sauce',
        title: '떡꼬치 소스 😋',
        body: '-케첩 2큰술, 고추장 1큰술, 설탕 1큰술, 올리고당 1큰술, 간장 0.5큰술\n\n레시피\n떡을 끓는 물에 살짝 데치기\n떡을 꼬치에 끼우기',
        owner: 2,
        category: '요리',
        pinned: true,
        collapsed: false,
        size: 'md',
        order: 1,
        homeOrder: 1,
        background: '#FFFFFF',
        checklist: false,
        items: [],
        images: [],
        fontSize: 15,
      },
      {
        id: 'memo-today',
        title: '✅ 오늘 할 일',
        body: '이불 빨래하는 거 잊지말기 !!',
        owner: 2,
        pinned: false,
        collapsed: false,
        size: 'md',
        order: 2,
        homeOrder: 2,
        background: '#FFFFFF',
        textColor: '#35984F',
        checklist: true,
        items: [
          { id: 'td-1', text: '마트가서 장보기', done: false },
          { id: 'td-2', text: '데이트 계획 세우기', done: false },
          { id: 'td-3', text: '이불 빨래 하기', done: false },
          { id: 'td-4', text: '헬스 PT', done: true },
        ],
        images: [],
        fontSize: 15,
      },
      {
        id: 'memo-shopping',
        title: '🛒 쇼핑 리스트',
        body: '',
        owner: 2,
        pinned: false,
        collapsed: false,
        size: 'md',
        order: 3,
        homeOrder: 3,
        background: '#FFFFFF',
        textColor: '#8C5600',
        checklist: true,
        items: [
          { id: 'sh-1', text: '커피머신', done: false },
          { id: 'sh-2', text: '겨울 아우터', done: false },
        ],
        images: [],
        fontSize: 15,
      },
      {
        id: 'memo-bucket',
        title: '💪 버킷리스트',
        body: '',
        owner: 2,
        pinned: false,
        collapsed: true,
        size: 'sm',
        order: 4,
        homeOrder: 4,
        background: '#FFFFFF',
        checklist: true,
        items: [
          { id: 'bk-1', text: '번지점프 하기', done: false },
          { id: 'bk-2', text: '유니버셜 스튜디오 가기', done: false },
        ],
        images: [],
        fontSize: 15,
      },
      {
        id: 'memo-routine',
        title: '헬스 루틴 🏋️',
        body: '러닝머신 5~10분\n가벼운 스트레칭\n레그프레스 – 15회 × 3세트\n스쿼트 – 12회 × 3세트',
        owner: 1,
        pinned: false,
        collapsed: false,
        size: 'md',
        order: 5,
        homeOrder: 5,
        background: '#FFFFFF',
        checklist: false,
        items: [],
        images: [],
        fontSize: 15,
      },
    ],
    schedules: [
      { ...makeSchedule(plusDays(today, -4)), id: 'schedule-ikseon', title: '익선동 데이트💗', owner: 2, allDay: true, location: '익선동', note: '우사기랑 같이 익선동 카페에 들르기' },
      { ...makeSchedule(today), id: 'schedule-sinchon', title: '신촌 데이트', owner: 2, allDay: false, start: '18:00', end: '21:00', location: '신촌' },
      { ...makeSchedule(plusDays(today, 1)), id: 'schedule-osaka', endDate: plusDays(today, 4), title: '일본 오사카 여행', owner: 2, allDay: true, location: '오사카', items: [{ id: 'os-1', text: '여권 챙기기', done: true }, { id: 'os-2', text: '유니버셜 티켓 출력', done: false }] },
      { ...makeSchedule(plusDays(today, 2)), id: 'schedule-dinner', title: '회식', owner: 0, allDay: false, start: '19:00', end: '21:30' },
      { ...makeSchedule(plusDays(today, 6)), id: 'schedule-party', title: '크리스마스 파티', owner: 1, allDay: true },
    ],
    stickers: {
      [today]: 'heart',
      [plusDays(today, -4)]: 'flower',
    },
  };
}
