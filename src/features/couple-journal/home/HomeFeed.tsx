import { ChevronDown, Clock, Plus, Shuffle } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DaylogEntry } from '../../../shared/domain/model';
import { colors, fonts, IconButton, Notice, touchTarget, ui } from '../../../shared/ui/ui';
import { symbolPalette, type CoupleJournal, type PersonIndex, type SymbolColors } from '../coupleJournal';
import { DaylogFeedCard } from '../daylog/DaylogFeedCard';
import { CommentsSheet, DeleteEntryModal } from '../daylog/PhotoDetail';
import { MenuOption, popoverStyles } from '../shared/MenuOption';

const indexName = (index: PersonIndex) => (index === 0 ? '파트너' : '나');

export function HomeFeed({
  data,
  feed,
  symbolColors,
  columns,
  randomOrder,
  sortMenu,
  onToggleSortMenu,
  onSortFeed,
  onAddRecord,
  onOpenAuthor,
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
  onToggleSortMenu: () => void;
  onSortFeed: (shuffle: boolean) => void;
  onAddRecord: () => void;
  onOpenAuthor: (authorIndex: PersonIndex) => void;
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="데이로그 정렬"
            accessibilityState={{ expanded: sortMenu }}
            onPress={onToggleSortMenu}
            style={styles.sortButton}
          >
            <View style={styles.sortIcon}>
              <ChevronDown size={14} color={colors.active} />
            </View>
            <Text style={styles.sortLabel}>{randomOrder ? '랜덤순' : '최신순'}</Text>
          </Pressable>
          <View style={ui.grow} />
          <IconButton label="기록 추가" icon={Plus} onPress={onAddRecord} />
        </View>
      )}

      {sortMenu && !!feed.length && (
        <View style={styles.sortMenu}>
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
        {feed.map((recent) => {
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
                comments={data.comments[recent.id] ?? []}
                names={data.names}
                active={data.active}
                initialIndex={0}
                onOpenComments={setCommentsEntryId}
                onEditEntry={(target) => onEditEntry(target)}
                onDeleteEntry={setDeletingEntry}
                onOpenAuthor={onOpenAuthor}
                onFeedback={setFeedback}
              />
            </View>
          );
        })}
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
          onOpenAuthor={onOpenAuthor}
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
}

const styles = StyleSheet.create({
  feed: { borderTopWidth: 1, borderColor: colors.line, marginTop: 22, paddingTop: 6 },
  feedColumn: { flex: 1, minWidth: 0, marginTop: 4, borderTopWidth: 0, paddingTop: 0 },
  fullBleedFeed: { marginHorizontal: -20 },
  noticeWrap: { marginBottom: 8 },
  link: { flexDirection: 'row', alignItems: 'center', minHeight: touchTarget, gap: 10 },
  sortButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touchTarget, paddingHorizontal: 4 },
  sortIcon: { borderRadius: 12, backgroundColor: colors.tabs, padding: 4 },
  sortLabel: { fontFamily: fonts.strong, fontSize: 14, color: colors.active, letterSpacing: -0.2 },
  sortMenu: {
    alignSelf: 'flex-start',
    width: 176,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#AE2B6C',
    paddingVertical: 6,
    paddingHorizontal: 6,
    gap: 2,
    marginBottom: 8,
    boxShadow: '0px 4px 12px rgba(92, 48, 66, 0.14)',
  },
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
});
