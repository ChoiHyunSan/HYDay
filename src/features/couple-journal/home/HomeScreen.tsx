import {
  ArrowLeftRight, Calendar, Check, ChevronRight, Crop, EyeOff, Heart, HelpCircle, LayoutGrid, List, LogOut, PenTool, Share2, SquarePen, Trash2, User,
} from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { DaylogEntry } from '../../../shared/domain/model';
import { PullToRefresh } from '../../../shared/ui/PullToRefresh';
import { colors, fonts, touchTarget, ui } from '../../../shared/ui/ui';
import {
  widgetHeights, widgetVerticalGap,
  type CoupleJournal, type MemoNote, type PersonIndex, type SymbolColors, type WidgetSize,
} from '../coupleJournal';
import { CouplePair } from './CouplePair';
import { DraggableWidgetGrid } from '../memos/DraggableWidgetGrid';
import { HomeFeed } from './HomeFeed';
import { MemoCard, type WidgetEditMode } from '../memos/MemoCard';
import { MenuOption, popoverStyles } from '../shared/MenuOption';

export function HomeSettingsPopover({
  homeEditMode,
  showFeed,
  onClose,
  onToggleEditMode,
  onToggleFeed,
  onOpenMemoBoard,
  onOpenRelationship,
}: {
  homeEditMode: WidgetEditMode;
  showFeed: boolean;
  onClose: () => void;
  onToggleEditMode: (mode: Exclude<WidgetEditMode, null | 'pin'>) => void;
  onToggleFeed: () => void;
  onOpenMemoBoard: () => void;
  onOpenRelationship: () => void;
}) {
  return (
    <>
      <Pressable accessible={false} onPress={onClose} style={popoverStyles.backdrop} />
      <View style={popoverStyles.overlay}>
        <View style={popoverStyles.card}>
          <Text style={popoverStyles.title}>설정</Text>
          <MenuOption
            icon={LayoutGrid}
            title="순서 변경"
            detail="메모 위젯의 순서를 변경해요."
            active={homeEditMode === 'reorder'}
            onPress={() => onToggleEditMode('reorder')}
          />
          <MenuOption
            icon={Trash2}
            title="위젯 삭제"
            detail="선택한 위젯을 삭제해요."
            active={homeEditMode === 'delete'}
            onPress={() => onToggleEditMode('delete')}
          />
          <MenuOption
            icon={Crop}
            title="크기 변경"
            detail="위젯 크기를 원하는 대로 조절해요."
            active={homeEditMode === 'resize'}
            onPress={() => onToggleEditMode('resize')}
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
        </View>
      </View>
    </>
  );
}

export function HomeProfilePopover({
  active,
  partnerConnected = false,
  onClose,
  onEditName,
  onOpenPartnerGallery,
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
  onOpenPartnerGallery: () => void;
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
        <View style={popoverStyles.card}>
          <Text style={popoverStyles.title}>내 프로필</Text>
          <MenuOption
            icon={User}
            title="프로필 설정"
            detail="이름과 내 캐릭터(남자·여자)를 설정해요."
            onPress={onEditName}
          />
          <MenuOption
            icon={Heart}
            title="파트너 데이로그"
            detail="파트너와 함께한 기록을 확인해요."
            onPress={onOpenPartnerGallery}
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
        </View>
      </View>
    </>
  );
}

export function HomeScreen({
  data,
  elapsed,
  activeBubble,
  bubbleTailSide,
  pinnedMemos,
  feed,
  symbolColors,
  showFeed,
  columns,
  lowLandscape,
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
  onSortFeed,
  onAddRecord,
  onOpenAuthor,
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
  columns: boolean;
  lowLandscape: boolean;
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
  onToggleSortMenu: () => void;
  onSortFeed: (shuffle: boolean) => void;
  onAddRecord: () => void;
  onOpenAuthor: (authorIndex: PersonIndex) => void;
  onEditRecord: (entry: DaylogEntry) => void;
  onEraseRecord: (entry: DaylogEntry) => Promise<void>;
  onSaveComment: (entryId: string, note: string, id?: string) => Promise<void>;
  onDeleteComment: (entryId: string, id: string) => Promise<void>;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const lastDragEndRef = useRef(0);

  useEffect(() => {
    if (scrollTopTick > 0) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [scrollTopTick]);

  function handleDragState(active: boolean) {
    if (!active) lastDragEndRef.current = Date.now();
    onSetHomeDragging(active);
  }

  function handleBackgroundDismiss() {
    if (homeEditMode && !homeDragging && Date.now() - lastDragEndRef.current > 220) {
      onSetHomeEditMode(null);
    }
  }

  const twoWidgetCols = pinnedMemos.length > 0 && width >= 330;
  const leftWidgets = twoWidgetCols ? pinnedMemos.filter((_, idx) => idx % 2 === 1) : [];
  const rightWidgets = twoWidgetCols ? pinnedMemos.filter((_, idx) => idx % 2 === 0) : pinnedMemos;

  const renderHomeWidget = (memo: MemoNote) => (
    <MemoCard
      key={`${memo.id}-${memo.size}-${homeEditMode ?? 'view'}`}
      memo={memo}
      context="home"
      editMode={homeEditMode}
      onOpen={() => onOpenMemoEditor(memo)}
      onOpenBoard={onOpenMemoBoard}
      onToggleItem={(itemId) => onToggleMemoItem(memo.id, itemId)}
      onResize={(nextSize) => onSetMemoSize(memo.id, nextSize)}
      onResizeStateChange={handleDragState}
      onDelete={() => onToggleMemoPin(memo.id)}
      onLongPress={() => onSetHomeEditMode('reorder')}
    />
  );

  const quickMemoButton = (
    <Pressable
      accessibilityRole="button"
      onPress={onCreateMemo}
      style={({ pressed }) => [styles.memoButton, pressed && ui.pressed]}
    >
      <SquarePen size={14} color={colors.ink} strokeWidth={1.8} />
      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.memoButtonText}>
        빠른 메모
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.root}>
    <PullToRefresh
      refreshing={refreshing}
      onRefresh={onRefresh}
      enabled={Boolean(onRefresh) && !homeEditMode && !homeDragging}
    >
      {({ onScroll, scrollProps }) => (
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="함께한 날 편집"
        onPress={homeEditMode ? handleBackgroundDismiss : onOpenRelationship}
        style={({ pressed }) => [styles.dday, lowLandscape && styles.ddayLandscape, pressed && ui.pressed]}
      >
        <Text numberOfLines={1} ellipsizeMode="tail" style={styles.coupleName}>
          {data.name || '우리의 디데이'}
        </Text>
        <Text style={[styles.count, lowLandscape && styles.countLandscape]}>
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

      <View style={[styles.page, columns && styles.homeColumns]}>
        <View style={columns ? ui.grow : undefined}>
          <View pointerEvents="box-none" style={styles.homeQuoteWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="말풍선 한마디 편집"
              onPress={homeEditMode ? handleBackgroundDismiss : onOpenBubble}
              style={({ pressed }) => [styles.homeQuote, pressed && ui.pressed]}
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

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="아바타 꾸미기"
            onPress={homeEditMode ? handleBackgroundDismiss : onOpenWardrobe}
            style={({ pressed }) => pressed && ui.dim}
          >
            <CouplePair data={data} owner={data.active} />
          </Pressable>

          {homeEditMode === 'reorder' && pinnedMemos.length > 0 ? (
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

        {showFeed && (
          <HomeFeed
            data={data}
            feed={feed}
            symbolColors={symbolColors}
            columns={columns}
            randomOrder={randomOrder}
            sortMenu={sortMenu}
            onToggleSortMenu={onToggleSortMenu}
            onSortFeed={onSortFeed}
            onAddRecord={onAddRecord}
            onOpenAuthor={onOpenAuthor}
            onEditEntry={onEditRecord}
            onEraseEntry={onEraseRecord}
            onSaveComment={onSaveComment}
            onDeleteComment={onDeleteComment}
          />
        )}
      </View>
    </ScrollView>
      )}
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, position: 'relative' },
  home: { flexGrow: 1, position: 'relative' },
  page: { paddingHorizontal: 20, paddingBottom: 20 },
  dday: { paddingHorizontal: 28, paddingTop: 4, paddingBottom: 20, gap: 2 },
  ddayLandscape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 8 },
  coupleName: { fontFamily: fonts.strong, fontSize: 15, lineHeight: 21, letterSpacing: -0.2, color: colors.ink },
  count: { color: colors.primary, fontFamily: fonts.strong, fontSize: 34, lineHeight: 42, letterSpacing: -0.4 },
  countLandscape: { fontSize: 28, lineHeight: 36 },
  numeral: { fontFamily: fonts.number, letterSpacing: 0 },
  firstDay: { fontFamily: fonts.number, fontSize: 13, color: '#333333', letterSpacing: 0.8, marginTop: 2 },
  homeColumns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  homeQuoteWrap: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 4,
    transform: [{ translateY: 12 }],
    zIndex: 1,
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
    borderRadius: 10,
    borderWidth: 1.3,
    borderColor: colors.ink,
    position: 'relative',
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
    borderRadius: 12,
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
});
