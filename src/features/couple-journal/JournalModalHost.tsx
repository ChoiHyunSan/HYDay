import { memo, useCallback, useMemo } from 'react';
import { reminderSupported, requestReminders } from '../../services/reminders/reminders';
import type { DaylogEntry } from '../../shared/domain/model';
import { AvatarDressing } from '../avatar/AvatarDressing';
import { ScheduleEditor } from './calendar/ScheduleEditor';
import { JournalSearch, type SearchItem } from './shared/JournalSearch';
import {
  BubbleEditor, NameEditor, PartnerInviteSheet, RelationshipEditor, SupportDraft,
} from './shared/JournalSheets';
import { PhotoComposer } from './daylog/PhotoComposer';
import { PhotoDetail } from './daylog/PhotoDetail';
import { QuickMemoEditor } from './memos/QuickMemoEditor';
import { SymbolColorEditor } from './shared/SymbolColorEditor';
import {
  getSharedOutfitSet,
  type CoupleJournal,
  type MemoNote,
  type PersonIndex,
  type Schedule,
  type SearchScope,
  type SymbolColors,
} from './coupleJournal';

export type Panel =
  | 'relationship'
  | 'bubble'
  | 'profile'
  | 'wardrobe'
  | 'memo'
  | 'colors'
  | 'partnerInvite'
  | 'help';

const EMPTY_SEARCH_ITEMS: SearchItem[] = [];
const EMPTY_HISTORY: string[] = [];

export const JournalModalHost = memo(function JournalModalHost({
  data,
  today,
  panel,
  setPanel,
  schedule,
  setSchedule,
  viewing,
  setViewing,
  composing,
  setComposing,
  searchScope,
  setSearchScope,
  memoDraft,
  memoCreateCategory,
  memoCreatePinned,
  partner,
  currentName,
  symbolColors,
  records,
  detailEntries,
  relativeOwner,
  update,
  onError,
  onFocusCalendarDate,
  onAddMemoCategory,
  onSaveMemo,
  onDeleteMemo,
  onSaveComment,
  onDeleteComment,
  onSavePhoto,
  onErasePhoto,
  onCreateInvite,
  onAcceptInvite,
  refreshing = false,
  onRefresh,
}: {
  data: CoupleJournal;
  today: string;
  panel?: Panel;
  setPanel: (panel?: Panel) => void;
  schedule?: Schedule;
  setSchedule: (schedule?: Schedule) => void;
  viewing?: { id: string; index: number; reply?: boolean };
  setViewing: (viewing?: { id: string; index: number; reply?: boolean }) => void;
  composing?: { entry?: DaylogEntry };
  setComposing: (composing?: { entry?: DaylogEntry }) => void;
  searchScope?: SearchScope;
  setSearchScope: (scope?: SearchScope) => void;
  memoDraft?: MemoNote;
  memoCreateCategory?: string;
  memoCreatePinned?: boolean;
  partner: PersonIndex;
  currentName: string;
  symbolColors: SymbolColors;
  records: DaylogEntry[];
  detailEntries: DaylogEntry[];
  relativeOwner: (owner: Schedule['owner']) => Schedule['owner'];
  update: (transform: (current: CoupleJournal) => CoupleJournal) => Promise<void>;
  onError: (message: string) => void;
  onFocusCalendarDate: (date: string) => void;
  onAddMemoCategory: (name: string) => void;
  onSaveMemo: (memo: MemoNote, files: Record<string, string>) => Promise<void>;
  onDeleteMemo: (memoId: string) => Promise<void>;
  onSaveComment: (entryId: string, note: string, id?: string) => Promise<void>;
  onDeleteComment: (entryId: string, id: string) => Promise<void>;
  onSavePhoto: (entry: DaylogEntry, files: Record<string, string>) => Promise<void>;
  onErasePhoto: (entry: DaylogEntry) => Promise<void>;
  onCreateInvite?: () => Promise<{ code: string; expiresAt: string }>;
  onAcceptInvite?: (code: string) => Promise<void>;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const searchItems = useMemo<SearchItem[]>(() => {
    if (!searchScope) return EMPTY_SEARCH_ITEMS;
    if (searchScope === 'calendar') {
      return [...data.schedules]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((item) => ({
          ...item,
          category: relativeOwner(item.owner),
          color: item.owner === 3 ? (item.color ?? 3) : symbolColors[item.owner],
          open: () => {
            setSearchScope(undefined);
            onFocusCalendarDate(item.date);
          },
        }));
    }
    return records.map((entry) => {
      const author = data.authors[entry.id] ?? 0;
      return {
        id: entry.id,
        date: entry.date,
        note: entry.note,
        location: entry.location,
        category: relativeOwner(author),
        color: symbolColors[author],
        open: () => {
          setSearchScope(undefined);
          setViewing({ id: entry.id, index: 0 });
        },
      };
    });
  }, [
    searchScope,
    data.schedules,
    data.authors,
    records,
    relativeOwner,
    symbolColors,
    setSearchScope,
    onFocusCalendarDate,
    setViewing,
  ]);

  const closeSearch = useCallback(() => setSearchScope(undefined), [setSearchScope]);
  const saveSearchHistory = useCallback(
    (terms: string[]) => {
      if (!searchScope) return;
      void update((old) => ({ ...old, searchHistory: { ...old.searchHistory, [searchScope]: terms } })).catch(() =>
        onError('검색 기록을 저장할 수 없어요.'),
      );
    },
    [searchScope, update, onError],
  );

  if (!panel && !schedule && !viewing && !composing && !searchScope) {
    return null;
  }

  return (
    <>
      {panel === 'relationship' && (
        <RelationshipEditor
          data={data}
          today={today}
          close={() => setPanel(undefined)}
          save={(next) => {
            void update((old) => ({ ...old, ...next })).catch(() => {
              onError('디데이 설정을 저장할 수 없어요.');
            });
            return Promise.resolve();
          }}
        />
      )}

      {panel === 'bubble' && (
        <BubbleEditor
          value={data.sharedBubble ?? ''}
          close={() => setPanel(undefined)}
          save={(text) => {
            void update((old) => {
              const bubbles: [string, string] = [...(old.bubbles ?? ['', ''])];
              bubbles[old.active] = text;
              return { ...old, bubbles, sharedBubble: text, bubbleAuthor: old.active };
            }).catch(() => {
              onError('한마디를 저장할 수 없어요.');
            });
            return Promise.resolve();
          }}
        />
      )}

      {panel === 'partnerInvite' && (
        <PartnerInviteSheet
          coupleName={data.name}
          close={() => setPanel(undefined)}
          onMarkConnected={() => update((old) => ({ ...old, partnerConnected: true }))}
          onCreateInvite={onCreateInvite}
          onAcceptInvite={onAcceptInvite}
        />
      )}

      {panel === 'help' && <SupportDraft close={() => setPanel(undefined)} />}

      {panel === 'colors' && (
        <SymbolColorEditor
          value={symbolColors}
          active={data.active}
          close={() => setPanel(undefined)}
          save={(nextColors) => {
            void update((old) => ({ ...old, symbolColors: nextColors })).catch(() => {
              onError('색상을 저장할 수 없어요.');
            });
            return Promise.resolve();
          }}
        />
      )}

      {panel === 'profile' && (
        <NameEditor
          name={data.names[data.active]}
          character={data.active === data.maleSlot ? 'male' : 'female'}
          close={() => setPanel(undefined)}
          save={(name, character) => {
            void update((old) => {
              const names: [string, string] = [...old.names];
              names[old.active] = name;
              const maleSlot: PersonIndex = character === 'male' ? old.active : (old.active === 0 ? 1 : 0);
              return { ...old, names, maleSlot };
            }).catch(() => {
              onError('프로필을 저장할 수 없어요.');
            });
            return Promise.resolve();
          }}
        />
      )}

      {panel === 'memo' && (
        <QuickMemoEditor
          memo={memoDraft}
          defaultCategory={memoCreateCategory}
          defaultPinned={memoCreatePinned}
          categories={data.memoCategories ?? []}
          media={data.media}
          onAddCategory={onAddMemoCategory}
          close={() => setPanel(undefined)}
          save={onSaveMemo}
          erase={onDeleteMemo}
          onBackgroundError={onError}
        />
      )}

      {schedule && (
        <ScheduleEditor
          item={{ ...schedule, owner: relativeOwner(schedule.owner) }}
          palette={[symbolColors[data.active], symbolColors[partner], symbolColors[2]]}
          close={() => setSchedule(undefined)}
          save={async (item) => {
            if (item.reminder && reminderSupported && !(await requestReminders())) {
              throw new Error('기기의 알림 권한을 허용해 주세요.');
            }
            const write = update((old) => ({
              ...old,
              schedules: [...old.schedules.filter(({ id }) => id !== item.id), { ...item, owner: relativeOwner(item.owner) }],
            }));
            void write.catch(() => onError('일정을 저장할 수 없어요.'));
          }}
          erase={(id) => {
            const write = update((old) => ({ ...old, schedules: old.schedules.filter((item) => item.id !== id) }));
            void write.catch(() => onError('일정을 삭제할 수 없어요.'));
            return Promise.resolve();
          }}
        />
      )}

      {panel === 'wardrobe' && (
        <AvatarDressing
          name={currentName}
          initialSide={data.active === data.maleSlot ? 'male' : 'female'}
          outfitSet={getSharedOutfitSet(data)}
          close={() => setPanel(undefined)}
          save={(nextSet) => {
            const write = update((old) => ({
              ...old,
              outfitSets: { 0: nextSet, 1: nextSet },
            }));
            void write.catch(() => onError('코디를 저장할 수 없어요.'));
            return Promise.resolve();
          }}
        />
      )}

      {searchScope && (
        <JournalSearch
          scope={searchScope}
          history={data.searchHistory?.[searchScope] ?? EMPTY_HISTORY}
          saveHistory={saveSearchHistory}
          close={closeSearch}
          items={searchItems}
        />
      )}

      {viewing && !composing && records.some((r) => r.id === viewing.id) && (
        <PhotoDetail
          key={viewing.id}
          entries={detailEntries}
          initialId={viewing.id}
          initialIndex={viewing.index}
          media={data.media}
          authors={data.authors}
          symbolColors={symbolColors}
          commentsMap={data.comments}
          names={data.names}
          active={data.active}
          startReply={viewing.reply}
          close={() => setViewing(undefined)}
          edit={(entry, index) => {
            setViewing({ id: entry.id, index });
            setComposing({ entry });
          }}
          saveComment={onSaveComment}
          deleteComment={onDeleteComment}
          erase={onErasePhoto}
          refreshing={refreshing}
          onRefresh={onRefresh}
        />
      )}

      {composing && (
        <PhotoComposer
          entry={composing.entry}
          today={today}
          media={data.media}
          close={() => setComposing(undefined)}
          save={onSavePhoto}
          erase={() => (composing.entry ? onErasePhoto(composing.entry) : Promise.resolve())}
          onBackgroundError={onError}
        />
      )}
    </>
  );
});
