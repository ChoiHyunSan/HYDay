import { ChevronDown, Clock, Plus, Shuffle } from 'lucide-react-native';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DaylogEntry } from '../../../shared/domain/model';
import { colors, fonts, IconButton, Notice, touchTarget, ui } from '../../../shared/ui/ui';
import { symbolPalette, type CoupleJournal, type PersonIndex, type PhotoComment, type SymbolColors } from '../coupleJournal';
import { DaylogFeedCard } from '../daylog/DaylogFeedCard';
import { CommentsSheet, DeleteEntryModal } from '../daylog/PhotoDetail';
import { MenuOption, popoverStyles } from '../shared/MenuOption';

const indexName = (index: PersonIndex) => (index === 0 ? '파트너' : '나');
const EMPTY_COMMENTS: PhotoComment[] = [];
const HOME_FEED_PAGE_SIZE = 8;

export function HomeFeedHeader({
  hasEntries,
  randomOrder,
  sortMenu,
  feedback,
  error,
  onClearFeedback,
  onClearError,
  onToggleSortMenu,
  onAddRecord,
}: {
  hasEntries: boolean;
  randomOrder?: string[];
  sortMenu: boolean;
  feedback: string;
  error: string;
  onClearFeedback: () => void;
  onClearError: () => void;
  onToggleSortMenu: (anchor?: PopoverAnchorRect) => void;
  onAddRecord: () => void;
}) {
  const sortTriggerRef = useRef<View>(null);

  function handleToggleSortMenu() {
    if (sortMenu) {
      onToggleSortMenu();
      return;
    }
    const node = sortTriggerRef.current;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((x, y, width, height) => {
        onToggleSortMenu(width > 0 || height > 0 ? { x, y, width, height } : undefined);
      });
    } else {
      onToggleSortMenu();
    }
  }

  return (
    <View style={styles.feed}>
      {hasEntries && (
        <View style={styles.link}>
          <View ref={sortTriggerRef} collapsable={false}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="데이로그 정렬"
              accessibilityState={{ expanded: sortMenu }}
              onPress={handleToggleSortMenu}
              style={styles.sortButton}
            >
              <View style={styles.sortIcon}>
                <ChevronDown size={14} color={colors.active} />
              </View>
              <Text style={styles.sortLabel}>{randomOrder ? '랜덤순' : '최신순'}</Text>
            </Pressable>
          </View>
          <View style={ui.grow} />
          <IconButton label="기록 추가" icon={Plus} onPress={onAddRecord} />
        </View>
      )}
      {!!feedback && (
        <Pressable accessibilityRole="button" onPress={onClearFeedback} style={styles.noticeWrap}>
          <Notice text={feedback} />
        </Pressable>
      )}
      {!!error && (
        <Pressable accessibilityRole="button" onPress={onClearError} style={styles.noticeWrap}>
          <Notice text={error} error />
        </Pressable>
      )}
    </View>
  );
}

export function HomeFeedEmpty({ onAddRecord }: { onAddRecord: () => void }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyHint}>오늘 함께한 순간을 사진으로 남겨요</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onAddRecord}
        style={({ pressed }) => [styles.firstRecordTarget, pressed && ui.dim]}
      >
        <Text style={styles.firstRecord}>첫 데이로그 남기기</Text>
      </Pressable>
    </View>
  );
}

export type PopoverAnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function HomeSortPopover({
  randomOrder,
  top,
  left,
  onClose,
  onSortFeed,
}: {
  randomOrder?: string[];
  top: number;
  left: number;
  onClose: () => void;
  onSortFeed: (shuffle: boolean) => void;
}) {
  return (
    <>
      <Pressable accessible={false} onPress={onClose} style={popoverStyles.backdrop} />
      <View testID="home-sort-popover" style={[popoverStyles.overlayAnchored, { top, left }]}>
        <View style={[popoverStyles.card, styles.sortCard]}>
          <Text style={popoverStyles.title}>정렬</Text>
          <MenuOption
            icon={Clock}
            title="최신순"
            detail="최근 로그부터"
            active={!randomOrder}
            onPress={() => onSortFeed(false)}
          />
          <MenuOption
            icon={Shuffle}
            title="랜덤순"
            detail="추억이 무작위로 섞여요"
            active={!!randomOrder}
            onPress={() => onSortFeed(true)}
          />
        </View>
      </View>
    </>
  );
}

export const HomeFeed = memo(function HomeFeed({
  data,
  feed,
  symbolColors,
  columns,
  randomOrder,
  sortMenu,
  loadMoreTick = 0,
  onToggleSortMenu,
  onAddRecord,
  onEditEntry,
  onEraseEntry,
  onSaveComment,
  onDeleteComment,
}: {
  data: CoupleJournal;
  feed: DaylogEntry[];
  symbolColors: SymbolColors;
  columns: boolean;
  randomOrder?: string[];
  sortMenu: boolean;
  loadMoreTick?: number;
  onToggleSortMenu: (anchor?: PopoverAnchorRect) => void;
  onAddRecord: () => void;
  onEditEntry: (entry: DaylogEntry) => void;
  onEraseEntry: (entry: DaylogEntry) => Promise<void>;
  onSaveComment: (entryId: string, note: string, id?: string) => Promise<void>;
  onDeleteComment: (entryId: string, id: string) => Promise<void>;
}) {
  const [commentsEntryId, setCommentsEntryId] = useState<string>();
  const [deletingEntry, setDeletingEntry] = useState<DaylogEntry>();
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visibleCount, setVisibleCount] = useState(HOME_FEED_PAGE_SIZE);
  const sortTriggerRef = useRef<View>(null);

  useEffect(() => {
    setVisibleCount(HOME_FEED_PAGE_SIZE);
  }, [randomOrder]);

  useEffect(() => {
    if (loadMoreTick > 0) {
      setVisibleCount((prev) => (prev >= feed.length ? prev : Math.min(feed.length, prev + HOME_FEED_PAGE_SIZE)));
    }
  }, [loadMoreTick, feed.length]);

  const visibleFeed = useMemo(
    () => (feed.length <= visibleCount ? feed : feed.slice(0, visibleCount)),
    [feed, visibleCount],
  );
  const remainingCount = Math.max(0, feed.length - visibleFeed.length);

  function handleToggleSortMenu() {
    if (sortMenu) {
      onToggleSortMenu();
      return;
    }
    const node = sortTriggerRef.current;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((x, y, width, height) => {
        onToggleSortMenu(width > 0 || height > 0 ? { x, y, width, height } : undefined);
      });
    } else {
      onToggleSortMenu();
    }
  }

  async function confirmEraseEntry() {
    if (!deletingEntry || busy) return;
    setBusy(true);
    setError('');
    try {
      await onEraseEntry(deletingEntry);
      setDeletingEntry(undefined);
    } catch {
      setError('게시물을 삭제할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.feed, columns && styles.feedColumn]}>
      {!!feed.length && (
        <View style={styles.link}>
          <View ref={sortTriggerRef} collapsable={false}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="데이로그 정렬"
              accessibilityState={{ expanded: sortMenu }}
              onPress={handleToggleSortMenu}
              style={styles.sortButton}
            >
              <View style={styles.sortIcon}>
                <ChevronDown size={14} color={colors.active} />
              </View>
              <Text style={styles.sortLabel}>{randomOrder ? '랜덤순' : '최신순'}</Text>
            </Pressable>
          </View>
          <View style={ui.grow} />
          <IconButton label="기록 추가" icon={Plus} onPress={onAddRecord} />
        </View>
      )}

      {!!feedback && (
        <Pressable accessibilityRole="button" onPress={() => setFeedback('')} style={styles.noticeWrap}>
          <Notice text={feedback} />
        </Pressable>
      )}
      {!!error && (
        <Pressable accessibilityRole="button" onPress={() => setError('')} style={styles.noticeWrap}>
          <Notice text={error} error />
        </Pressable>
      )}

      <View style={!columns && styles.fullBleedFeed}>
        {visibleFeed.map((recent) => {
          const authorIndex = data.authors[recent.id] ?? 0;
          const authorName = data.names[authorIndex] || indexName(authorIndex);
          const tone = symbolPalette[symbolColors[authorIndex]] ?? symbolPalette[0];
          return (
            <View key={recent.id} testID="home-daylog">
              <DaylogFeedCard
                entry={recent}
                media={data.media}
                authorIndex={authorIndex}
                authorName={authorName}
                tone={tone}
                symbolColors={symbolColors}
                comments={data.comments[recent.id] ?? EMPTY_COMMENTS}
                names={data.names}
                active={data.active}
                initialIndex={0}
                onOpenComments={setCommentsEntryId}
                onEditEntry={onEditEntry}
                onDeleteEntry={setDeletingEntry}
                onFeedback={setFeedback}
              />
            </View>
          );
        })}
        {remainingCount > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`데이로그 ${remainingCount}개 더 보기`}
            onPress={() => setVisibleCount((prev) => Math.min(feed.length, prev + HOME_FEED_PAGE_SIZE))}
            style={({ pressed }) => [styles.loadMoreBtn, pressed && ui.pressed]}
          >
            <Text style={styles.loadMoreText}>이전 기록 더 보기 ({remainingCount})</Text>
          </Pressable>
        )}
      </View>

      {!feed.length && (
        <View style={styles.empty}>
          <Text style={styles.emptyHint}>오늘 함께한 순간을 사진으로 남겨요</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onAddRecord}
            style={({ pressed }) => [styles.firstRecordTarget, pressed && ui.dim]}
          >
            <Text style={styles.firstRecord}>첫 데이로그 남기기</Text>
          </Pressable>
        </View>
      )}

      {!!commentsEntryId && (
        <CommentsSheet
          entryId={commentsEntryId}
          comments={data.comments[commentsEntryId] ?? []}
          symbolColors={symbolColors}
          names={data.names}
          active={data.active}
          saveComment={onSaveComment}
          deleteComment={onDeleteComment}
          close={() => setCommentsEntryId(undefined)}
        />
      )}

      {!!deletingEntry && (
        <DeleteEntryModal
          busy={busy}
          onConfirm={() => void confirmEraseEntry()}
          onCancel={() => setDeletingEntry(undefined)}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  feed: { borderTopWidth: 1, borderColor: colors.line, marginTop: 22, paddingTop: 6 },
  feedColumn: { flex: 1, minWidth: 0, marginTop: 4, borderTopWidth: 0, paddingTop: 0 },
  fullBleedFeed: { marginHorizontal: -20 },
  noticeWrap: { marginBottom: 8 },
  link: { flexDirection: 'row', alignItems: 'center', minHeight: touchTarget, gap: 10 },
  sortButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touchTarget, paddingHorizontal: 4 },
  sortIcon: { borderRadius: 12, backgroundColor: colors.tabs, padding: 4 },
  sortLabel: { fontFamily: fonts.strong, fontSize: 14, color: colors.active, letterSpacing: -0.2 },
  sortCard: { width: 176 },
  empty: { minHeight: 175, justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 20 },
  emptyHint: { fontFamily: fonts.body, color: colors.muted, textAlign: 'center', fontSize: 13 },
  firstRecordTarget: { minHeight: touchTarget, justifyContent: 'center' },
  firstRecord: {
    fontFamily: fonts.strong,
    fontSize: 14,
    color: colors.white,
    backgroundColor: colors.primary,
    textAlign: 'center',
    borderRadius: 10,
    overflow: 'hidden',
    paddingVertical: 9,
    paddingHorizontal: 24,
  },
  loadMoreBtn: {
    alignSelf: 'center',
    marginTop: 14,
    marginBottom: 4,
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: colors.tabs,
  },
  loadMoreText: {
    fontFamily: fonts.strong,
    fontSize: 13,
    color: colors.active,
  },
});
