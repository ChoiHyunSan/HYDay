import {
  ArrowLeftRight, Calendar, Check, ChevronRight, EyeOff, HelpCircle, LayoutGrid, List, LogOut, Minus, PenTool, Plus, Share2, SquarePen, Type, User,
} from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { DaylogEntry } from '../../../shared/domain/model';
import { PullToRefresh } from '../../../shared/ui/PullToRefresh';
import { colors, fonts, touchTarget, ui } from '../../../shared/ui/ui';
import {
  symbolPalette, widgetFontSizeSteps, widgetHeights, widgetVerticalGap,
  type CoupleJournal, type MemoNote, type PersonIndex, type PhotoComment, type SymbolColors, type WidgetFontSizeOffset, type WidgetSize,
} from '../coupleJournal';
import { CouplePair } from './CouplePair';
import { DaylogFeedCard } from '../daylog/DaylogFeedCard';
import { CommentsSheet, DeleteEntryModal } from '../daylog/PhotoDetail';
import { DraggableWidgetGrid } from '../memos/DraggableWidgetGrid';
import { HomeFeed, HomeFeedEmpty, HomeFeedHeader, type PopoverAnchorRect } from './HomeFeed';
import { MemoCard, type WidgetEditMode } from '../memos/MemoCard';
import { MenuOption, PopoverCard, popoverStyles } from '../shared/MenuOption';

const EMPTY_FEED: DaylogEntry[] = [];
const EMPTY_COMMENTS: PhotoComment[] = [];
const homeFeedKeyExtractor = (item: DaylogEntry) => item.id;
const personFallbackName = (index: PersonIndex) => (index === 0 ? '파트너' : '나');

const widgetFontLabels: Record<WidgetFontSizeOffset, string> = {
  [-2]: '아주 작게 (-2)',
  [-1]: '작게 (-1)',
  0: '기본 (0)',
  1: '크게 (+1)',
  2: '아주 크게 (+2)',
};

export function HomeSettingsPopover({
  homeEditMode,
  showFeed,
  widgetFontOffset,
  onClose,
  onToggleEditMode,
  onToggleFeed,
  onChangeWidgetFontOffset,
  onOpenMemoBoard,
  onOpenRelationship,
}: {
  homeEditMode: WidgetEditMode;
  showFeed: boolean;
  widgetFontOffset: WidgetFontSizeOffset;
  onClose: () => void;
  onToggleEditMode: (mode: Exclude<WidgetEditMode, null | 'pin'>) => void;
  onToggleFeed: () => void;
  onChangeWidgetFontOffset: (offset: WidgetFontSizeOffset) => void;
  onOpenMemoBoard: () => void;
  onOpenRelationship: () => void;
}) {
  const stepIndex = widgetFontSizeSteps.indexOf(widgetFontOffset);
  const canDecrease = stepIndex > 0;
  const canIncrease = stepIndex < widgetFontSizeSteps.length - 1;

  return (
    <>
      <Pressable accessible={false} onPress={onClose} style={popoverStyles.backdrop} />
      <View style={popoverStyles.overlay}>
        <PopoverCard>
          <Text style={popoverStyles.title}>설정</Text>
          <MenuOption
            icon={LayoutGrid}
            title="위젯 편집"
            detail="순서·크기 조절 및 위젯을 삭제해요."
            active={homeEditMode === 'edit'}
            onPress={() => onToggleEditMode('edit')}
          />
          <MenuOption
            icon={EyeOff}
            title={showFeed ? '데이로그 숨기기' : '데이로그 표시하기'}
            detail="홈 화면에서 데이로그를 숨겨요."
            active={!showFeed}
            onPress={onToggleFeed}
          />
          <View style={popoverStyles.divider} />
          <MenuOption
            icon={List}
            title="메모 전체 보기"
            detail="모든 메모와 체크리스트를 관리해요."
            onPress={onOpenMemoBoard}
          />
          <MenuOption
            icon={Calendar}
            title="디데이 설정"
            detail="우리 이름과 처음 만난 날을 변경해요."
            onPress={onOpenRelationship}
          />
          <View style={popoverStyles.divider} />
          <View style={styles.fontTestSection}>
            <View style={styles.fontTestHeader}>
              <Type size={12} color="#5B3A47" strokeWidth={1.9} />
              <Text numberOfLines={1} style={styles.fontTestTitle}>
                위젯 글자 크기 (테스트)
              </Text>
            </View>
            <View style={styles.fontStepperRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="위젯 글자 작게"
                disabled={!canDecrease}
                onPress={() => {
                  if (canDecrease) onChangeWidgetFontOffset(widgetFontSizeSteps[stepIndex - 1]);
                }}
                style={({ pressed }) => [
                  styles.fontStepBtn,
                  !canDecrease && styles.fontStepBtnDisabled,
                  pressed && canDecrease && ui.pressed,
                ]}
              >
                <Minus size={13} color={canDecrease ? colors.active : colors.muted} strokeWidth={2.2} />
              </Pressable>
              <Pressable
                testID="widget-font-size-value"
                accessibilityRole="button"
                accessibilityLabel="위젯 글자 크기 기본값으로 초기화"
                onPress={() => onChangeWidgetFontOffset(0)}
                style={({ pressed }) => [
                  styles.fontValuePill,
                  widgetFontOffset !== 0 && styles.fontValuePillActive,
                  pressed && ui.pressed,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.fontValueText, widgetFontOffset !== 0 && styles.fontValueTextActive]}
                >
                  {widgetFontLabels[widgetFontOffset]}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="위젯 글자 크게"
                disabled={!canIncrease}
                onPress={() => {
                  if (canIncrease) onChangeWidgetFontOffset(widgetFontSizeSteps[stepIndex + 1]);
                }}
                style={({ pressed }) => [
                  styles.fontStepBtn,
                  !canIncrease && styles.fontStepBtnDisabled,
                  pressed && canIncrease && ui.pressed,
                ]}
              >
                <Plus size={13} color={canIncrease ? colors.active : colors.muted} strokeWidth={2.2} />
              </Pressable>
            </View>
          </View>
        </PopoverCard>
      </View>
    </>
  );
}

export function HomeProfilePopover({
  active,
  partnerConnected = false,
  onClose,
  onEditName,
  onOpenColors,
  onOpenPartnerInvite,
  onOpenHelp,
  onSwitchProfile,
  onLogout,
}: {
  active: PersonIndex;
  partnerConnected?: boolean;
  onClose: () => void;
  onEditName: () => void;
  onOpenColors: () => void;
  onOpenPartnerInvite: () => void;
  onOpenHelp: () => void;
  onSwitchProfile?: () => void;
  onLogout?: () => void;
}) {
  return (
    <>
      <Pressable accessible={false} onPress={onClose} style={popoverStyles.backdrop} />
      <View style={[popoverStyles.overlay, popoverStyles.overlayLeftOfGear]}>
        <PopoverCard>
          <Text style={popoverStyles.title}>내 프로필</Text>
          <MenuOption
            icon={User}
            title="프로필 설정"
            detail="이름과 내 캐릭터(남자·여자)를 설정해요."
            onPress={onEditName}
          />
          <MenuOption
            icon={PenTool}
            title="상징 색상 변경"
            detail="우리만의 상징 색상을 정해요."
            onPress={onOpenColors}
          />
          {!partnerConnected && (
            <MenuOption
              icon={Share2}
              title="파트너 초대"
              detail="함께할 사람을 초대해 보세요."
              onPress={onOpenPartnerInvite}
            />
          )}
          <View style={popoverStyles.divider} />
          <MenuOption
            icon={HelpCircle}
            title="문의하기"
            detail="궁금한 점이나 의견을 남겨요."
            onPress={onOpenHelp}
          />
          {onLogout ? (
            <MenuOption
              icon={LogOut}
              title="로그아웃"
              detail="현재 계정에서 로그아웃해요."
              onPress={onLogout}
            />
          ) : onSwitchProfile ? (
            <MenuOption
              icon={ArrowLeftRight}
              title={active === 1 ? '파트너 프로필로 전환' : '내 프로필로 전환'}
              detail="다른 프로필 화면으로 전환해요."
              onPress={onSwitchProfile}
            />
          ) : null}
        </PopoverCard>
      </View>
    </>
  );
}

export const HomeScreen = memo(function HomeScreen({
  data,
  elapsed,
  activeBubble,
  bubbleTailSide,
  pinnedMemos,
  feed,
  symbolColors,
  showFeed,
  widgetFontOffset = 0,
  columns,
  lowLandscape,
  shortScreen = false,
  width,
  bottomOverlayInset,
  homeEditMode,
  homeDragging,
  randomOrder,
  sortMenu,
  scrollTopTick = 0,
  refreshing = false,
  onRefresh,
  onSetHomeEditMode,
  onSetHomeDragging,
  onOpenRelationship,
  onOpenBubble,
  onOpenWardrobe,
  onOpenMemoBoard,
  onOpenMemoEditor,
  onCreateMemo,
  onToggleMemoItem,
  onSetMemoSize,
  onToggleMemoPin,
  onDropReorderMemo,
  onToggleSortMenu,
  onAddRecord,
  onEditRecord,
  onEraseRecord,
  onSaveComment,
  onDeleteComment,
}: {
  data: CoupleJournal;
  elapsed: number;
  activeBubble: string;
  bubbleTailSide: 'left' | 'right';
  pinnedMemos: MemoNote[];
  feed: DaylogEntry[];
  symbolColors: SymbolColors;
  showFeed: boolean;
  widgetFontOffset?: WidgetFontSizeOffset;
  columns: boolean;
  lowLandscape: boolean;
  shortScreen?: boolean;
  width: number;
  bottomOverlayInset: number;
  homeEditMode: WidgetEditMode;
  homeDragging: boolean;
  randomOrder?: string[];
  sortMenu: boolean;
  scrollTopTick?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  onSetHomeEditMode: (mode: WidgetEditMode) => void;
  onSetHomeDragging: (dragging: boolean) => void;
  onOpenRelationship: () => void;
  onOpenBubble: () => void;
  onOpenWardrobe: () => void;
  onOpenMemoBoard: () => void;
  onOpenMemoEditor: (memo: MemoNote) => void;
  onCreateMemo: () => void;
  onToggleMemoItem: (memoId: string, itemId: string) => void;
  onSetMemoSize: (memoId: string, size: WidgetSize) => void;
  onToggleMemoPin: (memoId: string) => void;
  onDropReorderMemo: (draggedId: string, targetId: string) => void;
  onToggleSortMenu: (anchor?: PopoverAnchorRect) => void;
  onAddRecord: () => void;
  onEditRecord: (entry: DaylogEntry) => void;
  onEraseRecord: (entry: DaylogEntry) => Promise<void>;
  onSaveComment: (entryId: string, note: string, id?: string) => Promise<void>;
  onDeleteComment: (entryId: string, id: string) => Promise<void>;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const listRef = useRef<FlatList<DaylogEntry>>(null);
  const lastDragEndRef = useRef(0);
  const [commentsEntryId, setCommentsEntryId] = useState<string>();
  const [deletingEntry, setDeletingEntry] = useState<DaylogEntry>();
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (scrollTopTick > 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
  }, [scrollTopTick]);

  const handleDragState = useCallback(
    (active: boolean) => {
      if (!active) lastDragEndRef.current = Date.now();
      onSetHomeDragging(active);
    },
    [onSetHomeDragging],
  );

  const handleBackgroundDismiss = useCallback(() => {
    if (homeEditMode && !homeDragging && Date.now() - lastDragEndRef.current > 220) {
      onSetHomeEditMode(null);
    }
  }, [homeEditMode, homeDragging, onSetHomeEditMode]);

  const confirmEraseEntry = useCallback(() => {
    if (!deletingEntry) return;
    const target = deletingEntry;
    setDeletingEntry(undefined);
    setError('');
    void onEraseRecord(target).catch(() => {
      setError('게시물을 삭제할 수 없어요.');
    });
  }, [deletingEntry, onEraseRecord]);

  const clearFeedback = useCallback(() => setFeedback(''), []);
  const clearError = useCallback(() => setError(''), []);

  const twoWidgetCols = pinnedMemos.length > 0 && width >= 330;
  const { leftWidgets, rightWidgets } = useMemo(
    () => ({
      leftWidgets: twoWidgetCols ? pinnedMemos.filter((_, idx) => idx % 2 === 1) : [],
      rightWidgets: twoWidgetCols ? pinnedMemos.filter((_, idx) => idx % 2 === 0) : pinnedMemos,
    }),
    [pinnedMemos, twoWidgetCols],
  );

  const renderHomeWidget = useCallback(
    (memo: MemoNote) => (
      <MemoCard
        key={`${memo.id}-${memo.size}-${homeEditMode ?? 'view'}`}
        memo={memo}
        context="home"
        editMode={homeEditMode}
        fontOffset={widgetFontOffset}
        onOpen={() => onOpenMemoEditor(memo)}
        onToggleItem={(itemId) => onToggleMemoItem(memo.id, itemId)}
        onResize={(nextSize) => onSetMemoSize(memo.id, nextSize)}
        onResizeStateChange={handleDragState}
        onDelete={() => onToggleMemoPin(memo.id)}
        onLongPress={() => onSetHomeEditMode('edit')}
      />
    ),
    [homeEditMode, widgetFontOffset, onOpenMemoEditor, onToggleMemoItem, onSetMemoSize, handleDragState, onToggleMemoPin, onSetHomeEditMode],
  );

  const quickMemoButton = useMemo(
    () => (
      <Pressable
        accessibilityRole="button"
        onPress={onCreateMemo}
        style={({ pressed }) => [styles.memoButton, pressed && ui.pressed]}
      >
        <SquarePen size={14} color={colors.ink} strokeWidth={1.8} />
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[styles.memoButtonText, { fontSize: Math.min(17.5, Math.max(12, 14.5 + widgetFontOffset)) }]}
        >
          빠른 메모
        </Text>
      </Pressable>
    ),
    [onCreateMemo, widgetFontOffset],
  );

  const compactHero = lowLandscape || shortScreen;
  const ddaySection = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="함께한 날 편집"
      onPress={homeEditMode ? handleBackgroundDismiss : onOpenRelationship}
      style={({ pressed }) => [
        styles.dday,
        lowLandscape && styles.ddayLandscape,
        shortScreen && !lowLandscape && styles.ddayShort,
        pressed && ui.pressed,
      ]}
    >
      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.coupleName}>
        {data.name || '우리의 디데이'}
      </Text>
      <Text style={[styles.count, compactHero && styles.countLandscape]}>
        {data.firstDay ? (
          elapsed >= 0 ? (
            <>
              <Text style={styles.numeral}>{elapsed + Number(data.includeFirstDay)}</Text>일째
            </>
          ) : (
            `D−${Math.abs(elapsed)}`
          )
        ) : (
          '만난 날 정하기'
        )}
      </Text>
      {!!data.firstDay && <Text style={styles.firstDay}>{data.firstDay.replaceAll('-', '.')}</Text>}
    </Pressable>
  );

  const heroAndWidgets = (
    <View style={columns ? ui.grow : undefined}>
      <View style={[styles.heroStageSection, !columns && styles.heroStageFullBleed]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="아바타 꾸미기"
          onPress={homeEditMode ? handleBackgroundDismiss : onOpenWardrobe}
          style={({ pressed }) => pressed && ui.dim}
        >
          <CouplePair data={data} fullBleed inColumn={columns} />
        </Pressable>

        <View pointerEvents="box-none" style={[styles.homeQuoteWrap, compactHero && styles.homeQuoteWrapCompact]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="말풍선 한마디 편집"
            onPress={homeEditMode ? handleBackgroundDismiss : onOpenBubble}
            style={({ pressed }) => [styles.homeQuote, compactHero && styles.homeQuoteCompact, pressed && ui.pressed]}
          >
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.quoteText}>
              {activeBubble}
            </Text>
            <View
              pointerEvents="none"
              testID={`quote-tail-${bubbleTailSide}`}
              style={[styles.quoteTailWrap, bubbleTailSide === 'left' ? styles.quoteTailLeft : styles.quoteTailRight]}
            >
              <Svg width={14} height={8} viewBox="0 0 14 8" accessible={false}>
                <Path d="M 1 0 L 7 7 L 13 0 Z" fill={colors.white} />
                <Path d="M 1 0 L 7 7 L 13 0" stroke={colors.ink} strokeWidth={1.3} fill="none" strokeLinejoin="round" />
              </Svg>
            </View>
          </Pressable>
        </View>
      </View>

      {homeEditMode === 'edit' && pinnedMemos.length > 0 ? (
        <View style={styles.widgetWrap}>
          <DraggableWidgetGrid
            items={pinnedMemos}
            twoColumns={twoWidgetCols}
            topLeftSlot={quickMemoButton}
            renderCard={(memo) => renderHomeWidget(memo)}
            onDrop={onDropReorderMemo}
            onDragStateChange={handleDragState}
          />
        </View>
      ) : twoWidgetCols ? (
        <View style={styles.widgetGrid}>
          <View style={styles.widgetCol}>
            {quickMemoButton}
            {leftWidgets.map(renderHomeWidget)}
          </View>
          <View style={styles.widgetCol}>{rightWidgets.map(renderHomeWidget)}</View>
        </View>
      ) : (
        <View style={styles.widgetSingle}>
          {quickMemoButton}
          {pinnedMemos.map(renderHomeWidget)}
        </View>
      )}

      {!pinnedMemos.length && (
        <Pressable
          accessibilityRole="button"
          onPress={onOpenMemoBoard}
          style={({ pressed }) => [styles.openBoardLink, pressed && ui.pressed]}
        >
          <Text style={styles.openBoardLinkText}>메모 · 체크리스트 전체 보기</Text>
          <ChevronRight size={15} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );

  const portraitListHeader = useMemo(
    () => (
      <View style={styles.portraitHeaderWrap}>
        {!!homeEditMode && (
          <Pressable
            accessible={false}
            onPress={handleBackgroundDismiss}
            style={StyleSheet.absoluteFill}
          />
        )}
        {ddaySection}
        <View style={styles.portraitPageHeader}>
          {heroAndWidgets}
          {showFeed && (
            <HomeFeedHeader
              hasEntries={feed.length > 0}
              randomOrder={randomOrder}
              sortMenu={sortMenu}
              feedback={feedback}
              error={error}
              onClearFeedback={clearFeedback}
              onClearError={clearError}
              onToggleSortMenu={onToggleSortMenu}
              onAddRecord={onAddRecord}
            />
          )}
        </View>
      </View>
    ),
    // Keep header element identity stable unless actual header content changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      homeEditMode, handleBackgroundDismiss, data.name, data.firstDay, data.includeFirstDay, elapsed, lowLandscape, shortScreen,
      onOpenRelationship, data.outfitSets, columns, onOpenWardrobe, activeBubble, bubbleTailSide,
      onOpenBubble, pinnedMemos, twoWidgetCols, quickMemoButton, renderHomeWidget, onDropReorderMemo, handleDragState,
      leftWidgets, rightWidgets, onOpenMemoBoard, showFeed, feed.length, randomOrder, sortMenu, feedback, error,
      clearFeedback, clearError, onToggleSortMenu, onAddRecord,
    ],
  );

  const portraitListEmpty = useMemo(
    () => (showFeed ? <HomeFeedEmpty onAddRecord={onAddRecord} /> : null),
    [showFeed, onAddRecord],
  );

  const renderPortraitFeedItem = useCallback(
    ({ item: recent }: { item: DaylogEntry }) => {
      const authorIndex = data.authors[recent.id] ?? 0;
      const authorName = data.names[authorIndex] || personFallbackName(authorIndex);
      const tone = symbolPalette[symbolColors[authorIndex]] ?? symbolPalette[0];
      return (
        <View testID="home-daylog">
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
            onEditEntry={onEditRecord}
            onDeleteEntry={setDeletingEntry}
            onFeedback={setFeedback}
          />
        </View>
      );
    },
    [data.authors, data.names, data.media, data.comments, data.active, symbolColors, onEditRecord],
  );

  return (
    <View style={styles.root}>
    <PullToRefresh
      refreshing={refreshing}
      onRefresh={onRefresh}
      enabled={Boolean(onRefresh) && !homeEditMode && !homeDragging}
    >
      {({ onScroll, scrollProps }) =>
        !columns ? (
          <FlatList
            ref={listRef}
            data={showFeed ? feed : EMPTY_FEED}
            keyExtractor={homeFeedKeyExtractor}
            renderItem={renderPortraitFeedItem}
            ListHeaderComponent={portraitListHeader}
            ListEmptyComponent={portraitListEmpty}
            scrollEnabled={!homeDragging}
            initialNumToRender={3}
            maxToRenderPerBatch={2}
            windowSize={5}
            keyboardShouldPersistTaps="handled"
            {...scrollProps}
            onScroll={onScroll}
            contentContainerStyle={[styles.home, { paddingBottom: bottomOverlayInset + (homeEditMode ? 86 : 24) }]}
          />
        ) : (
          <ScrollView
            ref={scrollRef}
            scrollEnabled={!homeDragging}
            {...scrollProps}
            onScroll={onScroll}
            contentContainerStyle={[styles.home, { paddingBottom: bottomOverlayInset + (homeEditMode ? 86 : 24) }]}
          >
            {!!homeEditMode && (
              <Pressable
                accessible={false}
                onPress={handleBackgroundDismiss}
                style={StyleSheet.absoluteFill}
              />
            )}
            {ddaySection}
            <View style={[styles.page, styles.homeColumns]}>
              {heroAndWidgets}
              {showFeed && (
                <HomeFeed
                  data={data}
                  feed={feed}
                  symbolColors={symbolColors}
                  columns={columns}
                  randomOrder={randomOrder}
                  sortMenu={sortMenu}
                  onToggleSortMenu={onToggleSortMenu}
                  onAddRecord={onAddRecord}
                  onEditEntry={onEditRecord}
                  onEraseEntry={onEraseRecord}
                  onSaveComment={onSaveComment}
                  onDeleteComment={onDeleteComment}
                />
              )}
            </View>
          </ScrollView>
        )
      }
    </PullToRefresh>
      {!!homeEditMode && (
        <Pressable
          testID="edit-mode-confirm"
          accessibilityRole="button"
          accessibilityLabel="완료"
          onPress={() => onSetHomeEditMode(null)}
          style={({ pressed }) => [styles.editConfirmFab, { bottom: bottomOverlayInset + 18 }, pressed && ui.primaryPressed]}
        >
          <Check size={24} color={colors.white} strokeWidth={2.4} />
        </Pressable>
      )}
      {!columns && !!commentsEntryId && (
        <CommentsSheet
          entryId={commentsEntryId}
          comments={data.comments[commentsEntryId] ?? EMPTY_COMMENTS}
          symbolColors={symbolColors}
          names={data.names}
          active={data.active}
          saveComment={onSaveComment}
          deleteComment={onDeleteComment}
          close={() => setCommentsEntryId(undefined)}
        />
      )}
      {!columns && !!deletingEntry && (
        <DeleteEntryModal
          onConfirm={confirmEraseEntry}
          onCancel={() => setDeletingEntry(undefined)}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, position: 'relative' },
  home: { flexGrow: 1, position: 'relative' },
  portraitHeaderWrap: { position: 'relative' },
  portraitPageHeader: { paddingHorizontal: 20 },
  page: { paddingHorizontal: 20, paddingBottom: 20 },
  dday: { paddingHorizontal: 28, paddingTop: 4, paddingBottom: 14, gap: 2 },
  ddayShort: { paddingHorizontal: 20, paddingTop: 0, paddingBottom: 4, gap: 0 },
  ddayLandscape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 8 },
  coupleName: { fontFamily: fonts.strong, fontSize: 15, lineHeight: 21, letterSpacing: -0.2, color: colors.ink },
  count: { color: colors.primary, fontFamily: fonts.strong, fontSize: 34, lineHeight: 42, letterSpacing: -0.4 },
  countLandscape: { fontSize: 28, lineHeight: 36 },
  numeral: { fontFamily: fonts.number, letterSpacing: 0 },
  firstDay: { fontFamily: fonts.number, fontSize: 13, color: '#333333', letterSpacing: 0.8, marginTop: 2 },
  homeColumns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  heroStageSection: {
    position: 'relative',
    marginTop: 4,
    marginBottom: 8,
    overflow: 'visible',
  },
  heroStageFullBleed: {
    marginHorizontal: -20,
  },
  homeQuoteWrap: {
    position: 'absolute',
    top: -8,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 2,
  },
  homeQuoteWrapCompact: {
    top: -10,
  },
  homeQuote: {
    alignSelf: 'center',
    justifyContent: 'center',
    minWidth: 96,
    maxWidth: '88%',
    minHeight: 38,
    backgroundColor: colors.white,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1.4,
    borderColor: colors.ink,
    position: 'relative',
  },
  homeQuoteCompact: {
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  quoteText: { fontFamily: fonts.strong, fontSize: 13, lineHeight: 18, letterSpacing: -0.2, color: colors.ink, textAlign: 'center' },
  quoteTailWrap: {
    position: 'absolute',
    bottom: -7.5,
    width: 14,
    height: 8,
  },
  quoteTailLeft: { left: 22 },
  quoteTailRight: { right: 22 },
  editConfirmFab: {
    position: 'absolute',
    alignSelf: 'center',
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 14px rgba(179, 40, 89, 0.32)',
    elevation: 6,
    zIndex: 30,
  },
  widgetGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 6,
  },
  widgetCol: {
    flex: 1,
    minWidth: 0,
    gap: widgetVerticalGap,
  },
  widgetSingle: {
    gap: widgetVerticalGap,
    marginTop: 6,
  },
  widgetWrap: {
    marginTop: 6,
  },
  memoButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    height: widgetHeights.sm,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.white,
    boxShadow: '0px 1px 3px rgba(80, 54, 64, 0.08)',
  },
  memoButtonText: {
    fontFamily: fonts.strong,
    fontSize: 12.5,
    letterSpacing: -0.2,
    color: '#3A3939',
  },
  openBoardLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: touchTarget,
    marginTop: 4,
    borderRadius: 8,
  },
  openBoardLinkText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  fontTestSection: {
    paddingHorizontal: 5,
    paddingTop: 3,
    paddingBottom: 2,
    gap: 5,
  },
  fontTestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  fontTestTitle: {
    fontFamily: fonts.strong,
    fontSize: 10.5,
    color: '#5B3A47',
    letterSpacing: -0.2,
  },
  fontStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  fontStepBtn: {
    width: 28,
    height: 26,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E9C4D5',
    backgroundColor: '#FFF5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontStepBtnDisabled: {
    backgroundColor: '#F7F4F6',
    borderColor: '#E5DEE2',
    opacity: 0.55,
  },
  fontValuePill: {
    flex: 1,
    minWidth: 0,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#F8F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  fontValuePillActive: {
    backgroundColor: '#FFDBED',
  },
  fontValueText: {
    fontFamily: fonts.strong,
    fontSize: 10.5,
    color: '#4E3942',
    letterSpacing: -0.2,
  },
  fontValueTextActive: {
    color: colors.active,
  },
});
