import { Asset } from 'expo-asset';
import { setStringAsync } from 'expo-clipboard';
import { Directory, File } from 'expo-file-system';
import { Download, MapPin, MessageCircle, MoreHorizontal, Share2, SquarePen, Trash2 } from 'lucide-react-native';
import { memo, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { isDemo } from '../../../config/appVariant';
import { localSource, releaseSource, remoteSource } from '../../../services/media/media';
import { resolveRemoteMedia } from '../../../services/media/remoteMediaResolver';
import { weekdayOf } from '../../../shared/domain/holidays';
import { dateLabel, type DaylogEntry } from '../../../shared/domain/model';
import { colors, fonts, IconButton, touchTarget, ui, useLayout } from '../../../shared/ui/ui';
import { coupleDemoMedia } from '../coupleDemoMedia';
import { symbolPalette, type PersonIndex, type PhotoComment, type SymbolColors } from '../coupleJournal';
import { ZoomablePhoto } from './PhotoMedia';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

function PhotoArrow({ next = false, onPress }: { next?: boolean; onPress: () => void }) {
  return (
    <View pointerEvents="box-none" style={[styles.arrowRail, next ? styles.arrowRight : styles.arrowLeft]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={next ? '다음 사진' : '이전 사진'}
        onPress={onPress}
        style={({ pressed }) => [styles.arrowTarget, pressed && ui.dim]}
      >
        <Svg width={12} height={14} viewBox="0 0 12 14" accessible={false}>
          <Polygon points={next ? '2,0 12,7 2,14' : '10,0 0,7 10,14'} fill={colors.white} fillOpacity={0.34} />
        </Svg>
      </Pressable>
    </View>
  );
}

function NativePhotoPager({
  ids,
  media,
  width,
  position,
  onPage,
  scrollRef,
}: {
  ids: string[];
  media: Record<string, string>;
  width: number;
  position: number;
  onPage: (index: number) => void;
  scrollRef: RefObject<ScrollView | null>;
}) {
  const [initialOffset] = useState(() => ({ x: position * width, y: 0 }));
  const prevWidthRef = useRef(width);
  useEffect(() => {
    if (width > 0 && prevWidthRef.current !== width) {
      prevWidthRef.current = width;
      scrollRef.current?.scrollTo({ x: position * width, animated: false });
    }
  }, [width, position, scrollRef]);
  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      pagingEnabled
      nestedScrollEnabled
      directionalLockEnabled
      contentOffset={initialOffset}
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={64}
      onScroll={({ nativeEvent }) => {
        if (width <= 0) return;
        const next = Math.min(ids.length - 1, Math.max(0, Math.round(nativeEvent.contentOffset.x / width)));
        if (next !== position) onPage(next);
      }}
    >
      {ids.map((id, index) => (
        <View
          key={`${id}-${index}`}
          style={{ width, aspectRatio: 3 / 4 }}
          accessibilityElementsHidden={index !== position}
          importantForAccessibility={index === position ? 'auto' : 'no-hide-descendants'}
        >
          {(index === position || (Math.abs(index - position) <= 1 && !media[id]?.startsWith('video/'))) && (
            <ZoomablePhoto id={id} mime={media[id]} view frame3x4 />
          )}
        </View>
      ))}
    </ScrollView>
  );
}

export const DaylogFeedCard = memo(function DaylogFeedCard({
  entry,
  media,
  authorIndex,
  authorName,
  tone,
  symbolColors,
  comments,
  names,
  active,
  initialIndex,
  onOpenComments,
  onEditEntry,
  onDeleteEntry,
  onFeedback,
}: {
  entry: DaylogEntry;
  media: Record<string, string>;
  authorIndex: PersonIndex;
  authorName: string;
  tone: { fill: string; ink: string };
  symbolColors: SymbolColors;
  comments: PhotoComment[];
  names: [string, string];
  active: PersonIndex;
  initialIndex: number;
  onOpenComments: (entryId: string) => void;
  onEditEntry: (entry: DaylogEntry, index: number) => void;
  onDeleteEntry: (entry: DaylogEntry) => void;
  onFeedback: (text: string) => void;
}) {
  const { width: viewportWidth, height } = useLayout();
  const estimatedWidth =
    height < 700
      ? Math.min(viewportWidth, Math.max(110, Math.floor(((height - 160) * 3) / 4)))
      : Math.min(viewportWidth, 720);
  const [position, setPosition] = useState(Math.min(initialIndex, Math.max(0, entry.media.length - 1)));
  const [expanded, setExpanded] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [photoWidth, setPhotoWidth] = useState(() => (Platform.OS !== 'web' ? estimatedWidth : 0));
  const photoScroll = useRef<ScrollView>(null);

  const photoCount = entry.media.length;
  const safePosition = photoCount > 0 ? Math.min(position, photoCount - 1) : 0;
  const id = entry.media[safePosition];
  const nativePaging = Platform.OS !== 'web' && photoCount > 1;
  const isMine = authorIndex === active;

  function movePhoto(direction: number) {
    const next = Math.min(photoCount - 1, Math.max(0, safePosition + direction));
    if (nativePaging) photoScroll.current?.scrollTo({ x: next * photoWidth, animated: false });
    setPosition(next);
  }

  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, { dx, dy, numberActiveTouches }) =>
          numberActiveTouches === 1 && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4,
        onPanResponderRelease: (_, { dx, dy }) => {
          if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            setPosition((index) => Math.min(photoCount - 1, Math.max(0, index + (dx < 0 ? 1 : -1))));
          }
        },
      }),
    [photoCount],
  );

  async function shareRecord() {
    setMoreOpen(false);
    const message = [entry.note, dateLabel(entry.date)].filter(Boolean).join('\n');
    try {
      if (Platform.OS !== 'web') await Share.share({ message });
      else if (navigator.share) await navigator.share({ text: message });
      else if (await setStringAsync(message)) onFeedback('기록을 복사했어요.');
    } catch (err) {
      if (!(err instanceof Error) || err.name !== 'AbortError') onFeedback('기록을 공유할 수 없어요.');
    }
  }

  async function download() {
    setMoreOpen(false);
    if (!id || !media[id]) return;
    const sample = isDemo ? coupleDemoMedia[id] : undefined;
    let uri: string | undefined;
    try {
      const type = media[id];
      if (sample) {
        const asset = await Asset.fromModule(sample).downloadAsync();
        uri = asset.localUri ?? asset.uri;
      } else {
        try {
          uri = await localSource(id, type);
        } catch {
          const resolved = await resolveRemoteMedia(id);
          if (!resolved) throw new Error('missing');
          const fetched = await remoteSource(resolved, id, type);
          uri = fetched.uri;
          // A successful native image cache read already provides a file for the export below.
          if (Platform.OS !== 'web' && fetched.uri === resolved.uri) {
            const response = await fetch(resolved.uri, { headers: resolved.headers });
            if (!response.ok) throw new Error('download failed');
            const bytes = new Uint8Array(await response.arrayBuffer());
            const extension = (type.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '');
            const filename = `데이로그-${entry.date}-${safePosition + 1}.${extension}`;
            const directory = await Directory.pickDirectoryAsync();
            const destination = directory.createFile(filename, type);
            try {
              destination.write(bytes);
            } catch (err) {
              try { destination.delete(); } catch { /* Keep the original write error. */ }
              throw err;
            }
            onFeedback('파일을 저장했어요.');
            return;
          }
        }
      }
      const extension = (type.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '');
      const filename = `데이로그-${entry.date}-${safePosition + 1}.${extension}`;
      if (Platform.OS === 'web') {
        const link = document.createElement('a');
        link.href = uri;
        link.download = filename;
        link.click();
      } else {
        const directory = await Directory.pickDirectoryAsync();
        const contents = await new File(uri).bytes();
        const destination = directory.createFile(filename, type);
        try {
          destination.write(contents);
        } catch (err) {
          try { destination.delete(); } catch { /* Keep the original write error. */ }
          throw err;
        }
      }
      onFeedback('파일을 저장했어요.');
    } catch (err) {
      if (!/cancel/i.test(String(err))) onFeedback('파일을 저장할 수 없어요.');
    } finally {
      if (uri && !sample) releaseSource(uri);
    }
  }

  const displayBody = entry.note;
  const needsExpand = displayBody.length > 72 || displayBody.split('\n').length > 2;
  const previewComments = comments.slice(0, 2);
  const hasMoreComments = comments.length > 2;

  return (
    <View style={[styles.feedCard, moreOpen && styles.feedCardMenuOpen]}>
      <View style={styles.recordAuthorRow}>
        <View style={styles.recordAuthorMeta}>
          <View style={styles.detailActions}>
            <View style={[styles.authorCircle, { backgroundColor: tone.fill, borderColor: tone.ink }]} />
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.authorName}>
              {authorName}
            </Text>
          </View>
          <View style={styles.metaSubRow}>
            <Text style={styles.recordDate}>
              {dateLabel(entry.date)}({weekdays[weekdayOf(entry.date)]})
            </Text>
            {!!entry.location && (
              <View style={styles.inlinePlace}>
                <MapPin size={13} color={colors.muted} strokeWidth={1.8} />
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.placeText}>
                  {entry.location}
                </Text>
              </View>
            )}
          </View>
        </View>
        <IconButton
          label={`${authorName} 게시물 메뉴`}
          icon={MoreHorizontal}
          onPress={() => setMoreOpen((prev) => !prev)}
        />
      </View>

      {moreOpen && (
        <>
          <Pressable accessible={false} onPress={() => setMoreOpen(false)} style={styles.postPopoverBackdrop} />
          <View style={styles.postPopoverWrap}>
          <View style={styles.postPopover}>
            {isMine ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="게시물 삭제"
                  onPress={() => {
                    setMoreOpen(false);
                    onDeleteEntry(entry);
                  }}
                  style={({ pressed }) => [styles.postMenuRow, styles.postMenuRowHighlight, pressed && ui.dim]}
                >
                  <Trash2 size={14} color={colors.active} strokeWidth={1.8} />
                  <View style={ui.grow}>
                    <Text style={styles.postMenuDeleteTitle}>게시물 삭제</Text>
                    <Text style={styles.postMenuDetail}>이 데이로그를 삭제해요.</Text>
                  </View>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="게시물 편집"
                  onPress={() => {
                    setMoreOpen(false);
                    onEditEntry(entry, safePosition);
                  }}
                  style={({ pressed }) => [styles.postMenuRow, pressed && ui.pressed]}
                >
                  <SquarePen size={14} color={colors.ink} strokeWidth={1.8} />
                  <View style={ui.grow}>
                    <Text style={styles.postMenuTitle}>게시물 편집</Text>
                    <Text style={styles.postMenuDetail}>내용이나 사진을 수정해요.</Text>
                  </View>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="기록 공유"
                  onPress={() => void shareRecord()}
                  style={({ pressed }) => [styles.postMenuRow, pressed && ui.pressed]}
                >
                  <Share2 size={14} color={colors.ink} strokeWidth={1.8} />
                  <Text style={styles.postMenuTitle}>기록 공유</Text>
                </Pressable>
                {!!id && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="사진·영상 저장"
                    onPress={() => void download()}
                    style={({ pressed }) => [styles.postMenuRow, pressed && ui.pressed]}
                  >
                    <Download size={14} color={colors.ink} strokeWidth={1.8} />
                    <Text style={styles.postMenuTitle}>사진·영상 저장</Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
        </View>
        </>
      )}

      {!!id && (
        <View
          onLayout={
            nativePaging
              ? ({ nativeEvent }) => {
                  const measured = Math.round(nativeEvent.layout.width);
                  if (measured > 0) {
                    setPhotoWidth((prev) => (Math.abs(prev - measured) > 1 ? measured : prev));
                  }
                }
              : undefined
          }
          style={
            height < 700
              ? { width: '100%', maxWidth: Math.max(110, Math.floor(((height - 160) * 3) / 4)), alignSelf: 'center' }
              : undefined
          }
        >
          {nativePaging && photoWidth > 0 ? (
            <NativePhotoPager
              key={photoWidth}
              ids={entry.media}
              media={media}
              width={photoWidth}
              position={safePosition}
              onPage={setPosition}
              scrollRef={photoScroll}
            />
          ) : (
            <View
              {...(photoCount > 1 && !media[id]?.startsWith('video/') ? swipe.panHandlers : undefined)}
              style={Platform.OS === 'web' && photoCount > 1 ? styles.photoSwipe : undefined}
            >
              <ZoomablePhoto id={id} mime={media[id]} view frame3x4 />
            </View>
          )}
          {safePosition > 0 && <PhotoArrow onPress={() => movePhoto(-1)} />}
          {safePosition < photoCount - 1 && <PhotoArrow next onPress={() => movePhoto(1)} />}
        </View>
      )}

      <View style={[styles.detailActions, styles.recordActions]}>
        <IconButton label="코멘트 쓰기" icon={MessageCircle} onPress={() => onOpenComments(entry.id)} />
        {!!id && <IconButton label="사진·영상 저장" icon={Download} onPress={() => void download()} />}
      </View>

      <View style={styles.recordCopy}>
        <Text numberOfLines={expanded ? undefined : 2} ellipsizeMode="tail" style={styles.body}>
          <Text style={styles.inlineAuthor}>
            {authorName}  </Text>
          {displayBody}
        </Text>
        {needsExpand && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(!expanded)}
            style={styles.moreTarget}
          >
            <Text style={styles.moreLabel}>{expanded ? '접기' : '더보기'}</Text>
          </Pressable>
        )}
      </View>

      {!!previewComments.length && (
        <View style={styles.commentThread}>
          {previewComments.map((item) => {
            const commentTone = symbolPalette[symbolColors[item.author]] ?? symbolPalette[0];
            const commentAuthor = names[item.author] || (item.author === 0 ? '파트너' : '나');
            return (
              <View key={item.id} style={styles.commentRow}>
                <View style={styles.commentAuthorTrigger}>
                  <View style={[styles.commentDot, { backgroundColor: commentTone.fill, borderColor: commentTone.ink }]} />
                  <Text style={styles.commentAuthorName}>{commentAuthor}</Text>
                </View>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.commentText}>
                  ㅣ {item.note}
                </Text>
              </View>
            );
          })}
          {hasMoreComments && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`댓글 ${comments.length}개 전체 보기`}
              onPress={() => onOpenComments(entry.id)}
              style={styles.moreCommentsTarget}
            >
              <Text style={styles.moreCommentsText}>-더보기</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  photoSwipe: { touchAction: 'pan-y' } as ViewStyle & { touchAction: 'pan-y' },
  arrowRail: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  arrowLeft: { left: 0 },
  arrowRight: { right: 0 },
  arrowTarget: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  detailActions: { flexDirection: 'row', alignItems: 'center' },
  feedCard: { paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: colors.line, position: 'relative' },
  feedCardMenuOpen: { zIndex: 30 },
  recordAuthorRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, paddingTop: 12, paddingBottom: 8 },
  recordAuthorMeta: { flex: 1, minWidth: 0, gap: 2 },
  authorCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    marginRight: 6,
    flexShrink: 0,
  },
  authorName: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20, color: colors.ink, letterSpacing: -0.2, flexShrink: 1 },
  metaSubRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 1 },
  inlinePlace: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 },
  placeText: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, flexShrink: 1 },
  postPopoverBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 24,
  },
  postPopoverWrap: {
    position: 'absolute',
    top: 52,
    right: 12,
    zIndex: 30,
    elevation: 16,
  },
  postPopover: {
    width: 164,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#AE2B6C',
    padding: 5,
    gap: 3,
    boxShadow: '0px 4px 12px rgba(92, 48, 66, 0.16)',
    elevation: 16,
  },
  postMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 5,
  },
  postMenuRowHighlight: {
    backgroundColor: '#FFDBED',
  },
  postMenuDeleteTitle: {
    fontFamily: fonts.strong,
    fontSize: 12.5,
    color: colors.active,
    letterSpacing: -0.2,
  },
  postMenuTitle: {
    fontFamily: fonts.strong,
    fontSize: 12.5,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  postMenuDetail: {
    fontFamily: fonts.body,
    fontSize: 9,
    color: '#815B69',
    marginTop: 1,
  },
  recordActions: { paddingHorizontal: 12, paddingTop: 2 },
  recordCopy: { paddingHorizontal: 22, paddingTop: 2, gap: 2 },
  inlineAuthor: { fontFamily: fonts.strong, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, lineHeight: 21, letterSpacing: -0.15 },
  recordDate: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, lineHeight: 16 },
  moreTarget: { minHeight: 24, justifyContent: 'center', alignSelf: 'flex-end' },
  moreLabel: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  commentThread: { paddingLeft: 32, paddingRight: 18, marginTop: 8, gap: 5 },
  commentRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  commentAuthorTrigger: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  commentAuthorName: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.ink, letterSpacing: -0.15 },
  commentDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1,
    flexShrink: 0,
  },
  commentText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.ink, letterSpacing: -0.15 },
  moreCommentsTarget: { alignSelf: 'flex-start', paddingVertical: 2, paddingLeft: 17 },
  moreCommentsText: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
});
