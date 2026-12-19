import { Check, Pencil, Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { DaylogEntry } from '../../../shared/domain/model';
import { Button, colors, fonts, IconButton, Notice, Sheet, ui } from '../../../shared/ui/ui';
import { symbolPalette, type PersonIndex, type PhotoComment, type SymbolColors } from '../coupleJournal';
import { DaylogFeedCard } from './DaylogFeedCard';

export function CommentsSheet({
  entryId,
  comments,
  symbolColors,
  names,
  active,
  autoFocus = false,
  saveComment,
  deleteComment,
  onOpenAuthor,
  close,
}: {
  entryId: string;
  comments: PhotoComment[];
  symbolColors: SymbolColors;
  names: [string, string];
  active: PersonIndex;
  autoFocus?: boolean;
  saveComment: (entryId: string, note: string, id?: string) => Promise<void>;
  deleteComment: (entryId: string, id: string) => Promise<void>;
  onOpenAuthor?: (authorIndex: PersonIndex) => void;
  close: () => void;
}) {
  const [editingComment, setEditingComment] = useState<PhotoComment>();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const commentInputRef = useRef<TextInput>(null);
  const autoFocusRef = useRef(autoFocus);

  useEffect(() => {
    if (autoFocusRef.current || editingComment) {
      autoFocusRef.current = false;
      requestAnimationFrame(() => commentInputRef.current?.focus());
    }
  }, [editingComment]);

  const myTone = symbolPalette[symbolColors[active]] ?? symbolPalette[0];
  const myName = names[active] || (active === 0 ? '파트너' : '나');

  function openProfile(authorIndex: PersonIndex) {
    if (!onOpenAuthor || busy) return;
    close();
    onOpenAuthor(authorIndex);
  }

  async function sendComment() {
    if (!note.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await saveComment(entryId, note.trim(), editingComment?.id);
      setEditingComment(undefined);
      setNote('');
    } catch {
      setError('댓글을 저장할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  async function removeComment(commentId: string) {
    if (busy) return;
    setBusy(true);
    try {
      await deleteComment(entryId, commentId);
      if (editingComment?.id === commentId) {
        setEditingComment(undefined);
        setNote('');
      }
    } catch {
      setError('댓글을 삭제할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="댓글"
      close={close}
      locked={busy}
      contentStyle={styles.commentListContent}
      headerLeftIcon={X}
      headerRight={
        <IconButton
          label={editingComment ? '댓글 수정 저장' : '댓글 남기기'}
          icon={Check}
          disabled={busy}
          color={colors.subInk}
          onPress={() => {
            if (note.trim()) void sendComment();
            else close();
          }}
        />
      }
      footer={
        <View style={styles.commentFooter}>
          {!!error && <Notice text={error} error />}
          <View style={styles.composerRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${myName} 데이로그 보기`}
              hitSlop={6}
              disabled={!onOpenAuthor || busy}
              onPress={() => openProfile(active)}
              style={styles.composerMe}
            >
              <View style={[styles.commentAvatar, { backgroundColor: myTone.fill, borderColor: myTone.ink }]} />
              <Text numberOfLines={1} style={styles.composerName}>{myName}</Text>
            </Pressable>
            <TextInput
              ref={commentInputRef}
              accessibilityLabel="코멘트"
              placeholder="답글 남기기..."
              placeholderTextColor={colors.muted}
              value={note}
              onChangeText={(value) => {
                setNote(value);
                setError('');
              }}
              onSubmitEditing={() => void sendComment()}
              returnKeyType="send"
              maxLength={400}
              style={styles.composerInput}
            />
            {!!note.trim() && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={editingComment ? '코멘트 수정 저장' : '코멘트 남기기'}
                disabled={busy}
                onPress={() => void sendComment()}
                style={({ pressed }) => [styles.sendPill, pressed && ui.primaryPressed]}
              >
                <Text style={styles.sendPillText}>{editingComment ? '수정' : '등록'}</Text>
              </Pressable>
            )}
          </View>
        </View>
      }
    >
      {comments.length === 0 ? (
        <Text style={[ui.muted, styles.emptyComments]}>아직 댓글이 없어요. 첫 답글을 남겨보세요.</Text>
      ) : (
        comments.map((item) => {
          const cTone = symbolPalette[symbolColors[item.author]] ?? symbolPalette[0];
          const cName = names[item.author] || (item.author === 0 ? '파트너' : '나');
          return (
            <View key={item.id} style={styles.sheetCommentRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${cName} 댓글 프로필 보기`}
                hitSlop={6}
                disabled={!onOpenAuthor || busy}
                onPress={() => openProfile(item.author)}
              >
                <View style={[styles.commentAvatar, { backgroundColor: cTone.fill, borderColor: cTone.ink }]} />
              </Pressable>
              <View style={styles.sheetCommentBody}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${cName} 데이로그 보기`}
                  hitSlop={4}
                  disabled={!onOpenAuthor || busy}
                  onPress={() => openProfile(item.author)}
                  style={styles.sheetCommentAuthorTrigger}
                >
                  <Text style={styles.sheetCommentAuthor}>{cName}</Text>
                </Pressable>
                <Text style={styles.sheetCommentNote}>{item.note}</Text>
              </View>
              {item.author === active && (
                <View style={styles.commentTools}>
                  <IconButton
                    label={`${item.note} 코멘트 수정`}
                    icon={Pencil}
                    onPress={() => {
                      setEditingComment(item);
                      setNote(item.note);
                    }}
                  />
                  <IconButton
                    label={`${item.note} 코멘트 삭제`}
                    icon={Trash2}
                    onPress={() => void removeComment(item.id)}
                  />
                </View>
              )}
            </View>
          );
        })
      )}
    </Sheet>
  );
}

export function DeleteEntryModal({
  busy = false,
  onConfirm,
  onCancel,
}: {
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onCancel}>
      <View style={styles.deleteScrim} accessibilityViewIsModal>
        <View style={styles.deleteDialog}>
          <View style={styles.deleteIconCircle}>
            <Trash2 size={26} color={colors.primary} strokeWidth={1.8} />
          </View>
          <Text style={styles.deletePrompt}>이 게시물을 삭제할까요?</Text>
          <View style={styles.deleteBtnRow}>
            <View style={ui.grow}>
              <Button title="삭제" disabled={busy} onPress={onConfirm} />
            </View>
            <View style={ui.grow}>
              <Button title="취소" variant="quiet" disabled={busy} onPress={onCancel} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function PhotoDetail({
  entries,
  initialId,
  initialIndex,
  media,
  authors,
  symbolColors,
  commentsMap,
  names,
  active,
  startReply,
  saveComment,
  deleteComment,
  edit,
  erase,
  openAuthor,
  close,
  refreshing = false,
  onRefresh,
}: {
  entries: DaylogEntry[];
  initialId: string;
  initialIndex: number;
  media: Record<string, string>;
  authors: Record<string, PersonIndex>;
  symbolColors: SymbolColors;
  commentsMap: Record<string, PhotoComment[]>;
  names: [string, string];
  active: PersonIndex;
  startReply?: boolean;
  saveComment: (entryId: string, note: string, id?: string) => Promise<void>;
  deleteComment: (entryId: string, id: string) => Promise<void>;
  edit: (entry: DaylogEntry, index: number) => void;
  erase: (entry: DaylogEntry) => Promise<void>;
  openAuthor: (authorIndex: PersonIndex) => void;
  close: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const startIndex = Math.max(0, entries.findIndex((item) => item.id === initialId));
  const orderedFeed = entries.slice(startIndex);
  const [commentsEntryId, setCommentsEntryId] = useState<string | undefined>(startReply ? initialId : undefined);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [deletingEntry, setDeletingEntry] = useState<DaylogEntry>();

  async function confirmEraseEntry() {
    if (!deletingEntry || busy) return;
    setBusy(true);
    try {
      await erase(deletingEntry);
      setDeletingEntry(undefined);
    } catch {
      setError('게시물을 삭제할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Sheet
        title="기록"
        close={close}
        fullHeight
        plainHeader
        refreshing={refreshing}
        onRefresh={onRefresh}
        contentStyle={styles.recordContent}
        locked={busy}
      >
        {!!feedback && (
          <View style={styles.feedbackWrap}>
            <Notice text={feedback} />
          </View>
        )}
        {!!error && !commentsEntryId && (
          <View style={styles.feedbackWrap}>
            <Notice text={error} error />
          </View>
        )}
        {orderedFeed.map((entry, idx) => {
          const authorIndex = authors[entry.id] ?? 0;
          const authorName = names[authorIndex] || (authorIndex === 0 ? '파트너' : '나');
          const tone = symbolPalette[symbolColors[authorIndex]] ?? symbolPalette[0];
          return (
            <DaylogFeedCard
              key={entry.id}
              entry={entry}
              media={media}
              authorIndex={authorIndex}
              authorName={authorName}
              tone={tone}
              symbolColors={symbolColors}
              comments={commentsMap[entry.id] ?? []}
              names={names}
              active={active}
              initialIndex={idx === 0 ? initialIndex : 0}
              onOpenComments={setCommentsEntryId}
              onEditEntry={(target, pos) => edit(target, pos)}
              onDeleteEntry={(target) => setDeletingEntry(target)}
              onOpenAuthor={openAuthor}
              onFeedback={setFeedback}
            />
          );
        })}
      </Sheet>

      {!!commentsEntryId && (
        <CommentsSheet
          entryId={commentsEntryId}
          comments={commentsMap[commentsEntryId] ?? []}
          symbolColors={symbolColors}
          names={names}
          active={active}
          autoFocus={Boolean(startReply)}
          saveComment={saveComment}
          deleteComment={deleteComment}
          onOpenAuthor={openAuthor}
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
    </>
  );
}

const styles = StyleSheet.create({
  recordContent: { flexGrow: 1, paddingHorizontal: 0, paddingTop: 0, gap: 0 },
  feedbackWrap: { paddingHorizontal: 18, paddingTop: 10 },
  commentListContent: { backgroundColor: '#FFF8FA', paddingHorizontal: 20, paddingVertical: 12, gap: 12 },
  emptyComments: { textAlign: 'center', paddingVertical: 24 },
  sheetCommentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  commentAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    marginTop: 2,
    flexShrink: 0,
  },
  sheetCommentBody: { flex: 1, minWidth: 0, gap: 2 },
  sheetCommentAuthorTrigger: { alignSelf: 'flex-start' },
  sheetCommentAuthor: { fontFamily: fonts.strong, fontSize: 13, color: colors.ink, letterSpacing: -0.2 },
  sheetCommentNote: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink, letterSpacing: -0.15 },
  commentTools: { flexDirection: 'row', alignItems: 'center' },
  commentFooter: { gap: 8, backgroundColor: '#FFF8FA', marginHorizontal: -18, marginVertical: -10, paddingHorizontal: 16, paddingVertical: 12 },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  composerMe: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  composerName: { fontFamily: fonts.strong, fontSize: 13, color: colors.ink, maxWidth: 52 },
  composerInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 36,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.subInk,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  sendPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: colors.primary,
  },
  sendPillText: { fontFamily: fonts.strong, fontSize: 12, color: colors.white },
  deleteScrim: {
    flex: 1,
    backgroundColor: '#00000077',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  deleteDialog: {
    width: '100%',
    maxWidth: 281,
    borderRadius: 14,
    backgroundColor: colors.white,
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 18,
    alignItems: 'center',
    gap: 14,
  },
  deleteIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFEFF7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePrompt: {
    fontFamily: fonts.strong,
    fontSize: 17,
    color: colors.ink,
    letterSpacing: -0.25,
    textAlign: 'center',
  },
  deleteBtnRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 8,
    marginTop: 4,
  },
});
