import { Check, Crop, LayoutGrid, Plus, SquarePen, Star, Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PullToRefresh } from '../../../shared/ui/PullToRefresh';
import { Button, colors, fonts, ui, useLayout } from '../../../shared/ui/ui';
import { widgetVerticalGap, type MemoNote, type WidgetFontSizeOffset, type WidgetSize } from '../coupleJournal';
import { DraggableWidgetGrid } from './DraggableWidgetGrid';
import { MemoCard, type WidgetEditMode } from './MemoCard';
import { MenuOption, popoverStyles } from '../shared/MenuOption';

export type { WidgetEditMode };

export function MemoBoard({
  memos,
  categories,
  selectedCategory,
  setSelectedCategory,
  menuOpen,
  setMenuOpen,
  editMode,
  setEditMode,
  widgetFontOffset = 0,
  bottomOverlayInset,
  scrollTopTick = 0,
  refreshing = false,
  onRefresh,
  onAddCategory,
  onDeleteCategory,
  onOpenMemo,
  onCreateMemo,
  onToggleItem,
  onToggleCollapse,
  onDropReorder,
  onResize,
  onTogglePin,
  onDeleteMemo,
}: {
  memos: MemoNote[];
  categories: string[];
  selectedCategory: string;
  setSelectedCategory: (category: string) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  editMode: WidgetEditMode;
  setEditMode: (mode: WidgetEditMode | ((prev: WidgetEditMode) => WidgetEditMode)) => void;
  widgetFontOffset?: WidgetFontSizeOffset;
  bottomOverlayInset: number;
  scrollTopTick?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  onAddCategory: (name: string) => void;
  onDeleteCategory: (name: string) => void;
  onOpenMemo: (memo: MemoNote) => void;
  onCreateMemo: (category?: string) => void;
  onToggleItem: (memoId: string, itemId: string) => void;
  onToggleCollapse: (memoId: string) => void;
  onDropReorder: (draggedId: string, targetId: string, category: string) => void;
  onResize: (memoId: string, size: WidgetSize) => void;
  onTogglePin: (memoId: string) => void;
  onDeleteMemo: (memoId: string) => void;
}) {
  const { width } = useLayout();
  const scrollRef = useRef<ScrollView>(null);
  const lastDragEndRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<MemoNote>();
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  useEffect(() => {
    if (scrollTopTick > 0) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [scrollTopTick]);

  function handleDragState(active: boolean) {
    if (!active) lastDragEndRef.current = Date.now();
    setDragging(active);
  }

  function handleBackgroundDismiss() {
    if (editMode && !dragging && Date.now() - lastDragEndRef.current > 220) {
      setEditMode(null);
    }
  }

  const activeCategory = selectedCategory !== '전체' && categories.includes(selectedCategory) ? selectedCategory : '전체';
  const filtered = [...memos]
    .filter((memo) => activeCategory === '전체' || memo.category === activeCategory)
    .sort((a, b) => a.order - b.order);
  const twoColumns = width >= 340;
  const leftColumn = twoColumns ? filtered.filter((_, index) => index % 2 === 0) : filtered;
  const rightColumn = twoColumns ? filtered.filter((_, index) => index % 2 === 1) : [];

  function selectMenuMode(next: Exclude<WidgetEditMode, null>) {
    setMenuOpen(false);
    setEditMode((current) => (current === next ? null : next));
  }

  function submitCategory() {
    const clean = newCategoryName.trim().slice(0, 20);
    if (!clean || clean === '전체') {
      setAddingCategory(false);
      setNewCategoryName('');
      return;
    }
    onAddCategory(clean);
    setSelectedCategory(clean);
    setNewCategoryName('');
    setAddingCategory(false);
  }

  function renderCard(memo: MemoNote) {
    return (
      <MemoCard
        key={`${memo.id}-${memo.size}-${editMode ?? 'view'}`}
        memo={memo}
        context="board"
        editMode={editMode}
        fontOffset={widgetFontOffset}
        onOpen={() => onOpenMemo(memo)}
        onToggleItem={(itemId) => onToggleItem(memo.id, itemId)}
        onToggleCollapse={() => onToggleCollapse(memo.id)}
        onResize={(size) => onResize(memo.id, size)}
        onResizeStateChange={handleDragState}
        onTogglePin={() => onTogglePin(memo.id)}
        onDelete={() => setConfirmDelete(memo)}
        onLongPress={() => setEditMode('reorder')}
      />
    );
  }

  return (
    <View style={styles.root}>
      {menuOpen && (
        <>
          <Pressable accessible={false} onPress={() => setMenuOpen(false)} style={popoverStyles.backdrop} />
          <View style={popoverStyles.overlay}>
            <View style={popoverStyles.card}>
              <Text style={popoverStyles.title}>설정</Text>
              <MenuOption
                icon={LayoutGrid}
                title="순서 변경"
                detail="위젯 순서를 바꿔보세요."
                active={editMode === 'reorder'}
                onPress={() => selectMenuMode('reorder')}
              />
              <MenuOption
                icon={Trash2}
                title="위젯 삭제"
                detail="원하지 않는 위젯을 삭제하세요."
                active={editMode === 'delete'}
                onPress={() => selectMenuMode('delete')}
              />
              <MenuOption
                icon={Crop}
                title="크기 변경"
                detail="위젯 크기를 조절해요."
                active={editMode === 'resize'}
                onPress={() => selectMenuMode('resize')}
              />
              <MenuOption
                icon={Star}
                title="홈탭 설정"
                detail="홈 화면에 표시할 메모를 별표로 선택해요."
                active={editMode === 'pin'}
                onPress={() => selectMenuMode('pin')}
              />
            </View>
          </View>
        </>
      )}

      <PullToRefresh
        refreshing={refreshing}
        onRefresh={onRefresh}
        enabled={Boolean(onRefresh) && !editMode && !dragging}
      >
        {({ onScroll, scrollProps }) => (
      <ScrollView
        ref={scrollRef}
        scrollEnabled={!dragging}
        {...scrollProps}
        onScroll={onScroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomOverlayInset + 92 }]}
      >
        <View style={styles.boardTapArea}>
        {!!editMode && (
          <Pressable
            accessible={false}
            onPress={handleBackgroundDismiss}
            style={StyleSheet.absoluteFill}
          />
        )}
        <Text accessibilityRole="header" style={styles.screenTitle}>
          메모
        </Text>

        <View style={styles.categoryWrap}>
          <Text style={styles.categoryHeading}>카테고리</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryList}>
            {(['전체', ...categories]).map((name) => {
              const selected = activeCategory === name;
              const isCustom = name !== '전체';
              return (
                <View
                  key={name}
                  style={[
                    styles.categoryChip,
                    selected && styles.categoryChipActive,
                    isCustom && selected && styles.categoryChipWithRemove,
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${name} 카테고리`}
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedCategory(name)}
                    style={styles.categoryChipPress}
                  >
                    <Text style={[styles.categoryText, selected && styles.categoryTextActive]}>{name}</Text>
                  </Pressable>
                  {isCustom && selected && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${name} 카테고리 삭제`}
                      onPress={() => {
                        onDeleteCategory(name);
                        setSelectedCategory('전체');
                      }}
                      style={styles.categoryRemoveBtn}
                    >
                      <X size={11} color={colors.primary} strokeWidth={2.2} />
                    </Pressable>
                  )}
                </View>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="카테고리 추가"
              hitSlop={6}
              onPress={() => setAddingCategory((prev) => !prev)}
              style={({ pressed }) => [styles.addCategoryBtn, pressed && ui.pressed]}
            >
              <Plus size={12} color={colors.primary} strokeWidth={2.2} />
            </Pressable>
          </ScrollView>
        </View>

        {addingCategory && (
          <View style={styles.addCategoryBar}>
            <TextInput
              accessibilityLabel="새 카테고리 이름"
              placeholder="카테고리 이름 (예: 여행, 데이트)"
              placeholderTextColor={colors.muted}
              value={newCategoryName}
              maxLength={20}
              autoFocus
              onChangeText={setNewCategoryName}
              onSubmitEditing={submitCategory}
              returnKeyType="done"
              style={styles.addCategoryInput}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="카테고리 저장"
              onPress={submitCategory}
              style={({ pressed }) => [styles.donePill, pressed && ui.primaryPressed]}
            >
              <Text style={styles.donePillText}>추가</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="카테고리 추가 취소"
              onPress={() => {
                setAddingCategory(false);
                setNewCategoryName('');
              }}
              style={styles.cancelChip}
            >
              <X size={15} color={colors.muted} />
            </Pressable>
          </View>
        )}

        {confirmDelete && (
          <View style={styles.deleteConfirm}>
            <Text style={ui.label} numberOfLines={1} ellipsizeMode="tail">
              ‘{confirmDelete.title || '제목 없는 메모'}’를 삭제할까요?
            </Text>
            <View style={styles.deleteConfirmActions}>
              <Button title="취소" variant="outline" onPress={() => setConfirmDelete(undefined)} />
              <Button
                title="삭제"
                variant="danger"
                onPress={() => {
                  onDeleteMemo(confirmDelete.id);
                  setConfirmDelete(undefined);
                }}
              />
            </View>
          </View>
        )}

        {filtered.length === 0 ? (
          <View style={styles.emptyBoard}>
            <Text style={ui.muted}>
              {activeCategory === '전체' ? '아직 등록된 메모가 없어요.' : `‘${activeCategory}’ 카테고리에 메모가 없어요.`}
            </Text>
            <Button
              title="첫 메모 작성하기"
              icon={SquarePen}
              onPress={() => onCreateMemo(activeCategory === '전체' ? undefined : activeCategory)}
            />
          </View>
        ) : editMode === 'reorder' ? (
          <DraggableWidgetGrid
            items={filtered}
            twoColumns={twoColumns}
            renderCard={(memo) => renderCard(memo)}
            onDrop={(draggedId, targetId) => onDropReorder(draggedId, targetId, activeCategory)}
            onDragStateChange={handleDragState}
          />
        ) : twoColumns ? (
          <View style={styles.masonry}>
            <View style={styles.column}>{leftColumn.map(renderCard)}</View>
            <View style={styles.column}>{rightColumn.map(renderCard)}</View>
          </View>
        ) : (
          <View style={styles.column}>{filtered.map(renderCard)}</View>
        )}
        </View>
      </ScrollView>
        )}
      </PullToRefresh>

      {editMode ? (
        <Pressable
          testID="edit-mode-confirm"
          accessibilityRole="button"
          accessibilityLabel="완료"
          onPress={() => setEditMode(null)}
          style={({ pressed }) => [styles.editConfirmFab, { bottom: bottomOverlayInset + 20 }, pressed && ui.primaryPressed]}
        >
          <Check size={24} color={colors.white} strokeWidth={2.4} />
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="메모 추가"
          onPress={() => onCreateMemo(activeCategory === '전체' ? undefined : activeCategory)}
          style={({ pressed }) => [styles.fab, { bottom: bottomOverlayInset + 20 }, pressed && ui.primaryPressed]}
        >
          <SquarePen size={24} color={colors.white} strokeWidth={1.9} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 2,
  },
  boardTapArea: {
    flexGrow: 1,
    gap: 12,
    position: 'relative',
  },
  screenTitle: {
    fontFamily: fonts.strong,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
    color: '#3A3939',
  },
  categoryWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryHeading: {
    fontFamily: fonts.strong,
    fontSize: 13,
    color: '#B75E7D',
    flexShrink: 0,
  },
  categoryList: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#C89EB1',
    backgroundColor: colors.white,
    paddingLeft: 12,
    paddingRight: 12,
  },
  categoryChipActive: {
    borderColor: colors.primary,
    backgroundColor: '#FFF3F8',
  },
  categoryChipWithRemove: {
    paddingRight: 8,
  },
  categoryChipPress: {
    justifyContent: 'center',
    height: '100%',
  },
  categoryRemoveBtn: {
    marginLeft: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryText: {
    fontFamily: fonts.strong,
    fontSize: 13,
    color: '#B38C9D',
  },
  categoryTextActive: {
    color: colors.primary,
  },
  addCategoryBtn: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#B75E7D',
    backgroundColor: '#FFF3F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCategoryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  addCategoryInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cancelChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: colors.primary,
  },
  donePillText: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: colors.white,
  },
  deleteConfirm: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F0C0C6',
    backgroundColor: '#FFF7F8',
    gap: 10,
  },
  deleteConfirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  masonry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  column: {
    flex: 1,
    minWidth: 0,
    gap: widgetVerticalGap,
  },
  emptyBoard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 42,
    gap: 12,
  },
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
  fab: {
    position: 'absolute',
    right: 22,
    width: 57,
    height: 57,
    borderRadius: 29,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 12px rgba(179, 40, 89, 0.30)',
    elevation: 6,
  },
});
