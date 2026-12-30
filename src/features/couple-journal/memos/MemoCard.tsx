import {
  Check, ChevronDown, ChevronLeft, Image as ImageIcon, Star, X,
} from 'lucide-react-native';
import { memo, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { hapticLight, hapticMedium, hapticSelection } from '../../../shared/ui/haptics';
import { colors, fonts, ui } from '../../../shared/ui/ui';
import {
  clampWidgetHeight, nextWidgetSize, snapWidgetSize, widgetHeights,
  type MemoNote, type WidgetFontSizeOffset, type WidgetSize,
} from '../coupleJournal';

export type WidgetEditMode = 'edit' | 'pin' | null;

const sizeLabels: Record<WidgetSize, string> = { sm: '소', md: '중', lg: '대' };

export const MemoCard = memo(function MemoCard({
  memo,
  context,
  editMode = null,
  fontOffset = 0,
  onOpen,
  onToggleItem,
  onToggleCollapse,
  onResize,
  onResizeStateChange,
  onDelete,
  onTogglePin,
  onLongPress,
}: {
  memo: MemoNote;
  context: 'home' | 'board';
  editMode?: WidgetEditMode;
  fontOffset?: WidgetFontSizeOffset;
  onOpen: () => void;
  onToggleItem: (itemId: string) => void;
  onToggleCollapse?: () => void;
  onResize?: (size: WidgetSize) => void;
  onResizeStateChange?: (resizing: boolean) => void;
  onDelete?: () => void;
  onTogglePin?: () => void;
  onLongPress?: () => void;
}) {
  const isHome = context === 'home';
  const hasTitle = Boolean(memo.title.trim());
  const canCollapse = !isHome && hasTitle && Boolean(onToggleCollapse);
  const isCollapsed = canCollapse && Boolean(memo.collapsed);
  const isEditing = editMode === 'edit';
  const canResize = isEditing && Boolean(onResize);

  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const lastLiveHeight = useRef<number | null>(null);
  const dragStartHeight = useRef(widgetHeights[memo.size]);
  const lastSnapped = useRef<WidgetSize>(memo.size);
  const dragged = useRef(false);
  const collapsed = isCollapsed && liveHeight === null;
  const baseSize = isCollapsed ? 'sm' : memo.size;
  const baseHeight = widgetHeights[baseSize];
  const currentHeight = liveHeight ?? baseHeight;
  const previewSize = snapWidgetSize(currentHeight);
  const isCompact = currentHeight <= widgetHeights.sm + 12;
  const isSingleRow = collapsed || isCompact;

  const callbacks = useRef({ onResize, onResizeStateChange, baseHeight, size: baseSize });
  callbacks.current = { onResize, onResizeStateChange, baseHeight, size: baseSize };

  const resizePan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => {
          dragged.current = false;
          dragStartHeight.current = callbacks.current.baseHeight;
          lastSnapped.current = callbacks.current.size;
          lastLiveHeight.current = callbacks.current.baseHeight;
          setLiveHeight(callbacks.current.baseHeight);
          callbacks.current.onResizeStateChange?.(true);
        },
        onPanResponderMove: (_, { dy }) => {
          if (Math.abs(dy) > 4) dragged.current = true;
          const nextH = clampWidgetHeight(dragStartHeight.current + dy);
          const nextSnap = snapWidgetSize(nextH);
          if (nextSnap !== lastSnapped.current) {
            lastSnapped.current = nextSnap;
            hapticSelection();
          }
          const quantizedH = Math.round(nextH / 2) * 2;
          if (quantizedH !== lastLiveHeight.current) {
            lastLiveHeight.current = quantizedH;
            setLiveHeight(quantizedH);
          }
        },
        onPanResponderRelease: (_, { dy }) => {
          lastLiveHeight.current = null;
          setLiveHeight(null);
          callbacks.current.onResizeStateChange?.(false);
          if (!dragged.current) {
            hapticSelection();
            callbacks.current.onResize?.(nextWidgetSize(callbacks.current.size));
          } else {
            const snapped = snapWidgetSize(clampWidgetHeight(dragStartHeight.current + dy));
            callbacks.current.onResize?.(snapped);
          }
        },
        onPanResponderTerminate: () => {
          lastLiveHeight.current = null;
          setLiveHeight(null);
          callbacks.current.onResizeStateChange?.(false);
        },
      }),
    [],
  );

  // Checked checklist items automatically move to the bottom of the widget
  const sortedItems = useMemo(
    () => [...memo.items.filter((item) => !item.done), ...memo.items.filter((item) => item.done)],
    [memo.items],
  );

  const canShowStar = !isHome && editMode === 'pin' && Boolean(onTogglePin);
  const showCornerDelete = isEditing && Boolean(onDelete);
  const hasFooterControl = canShowStar;
  const showInlineControl = isSingleRow && hasFooterControl;
  const showFooterRow = !isSingleRow && (hasFooterControl || memo.images.length > 0);
  const showHeaderRow = hasTitle;

  const titleFontSize = Math.min(19, Math.max(11.5, (isHome ? 14.5 : 16) + fontOffset));
  const titleLineHeight = Math.round(titleFontSize * 1.36);
  const checkFontSize = Math.min(17, Math.max(11, 13.5 + fontOffset));
  const checkLineHeight = Math.round(checkFontSize * 1.32);
  const checklistRowPitch = Math.max(15.5, checkLineHeight + 3.5);
  const bodyFontSize = Math.min(18, Math.max(11, Math.min(15, Math.max(12.5, (memo.fontSize ?? 15) - 1.5)) + fontOffset));
  const bodyLineHeight = Math.round(bodyFontSize * 1.32);
  const titleColor = memo.textColor ?? '#000000';

  // Exact vertical budget so body/checklist NEVER overlaps the bottom star/footer controls
  const verticalPadding = isSingleRow ? 12 : showFooterRow ? 13 : 17;
  const headerOverhead = showHeaderRow ? Math.max(21, titleLineHeight + 6) : 0;
  const footerOverhead = showFooterRow ? 22 : 0;
  const availableBodyHeight = Math.max(15, currentHeight - 2 - verticalPadding - headerOverhead - footerOverhead);

  const maxItems = isSingleRow
    ? (sortedItems.length > 0 ? 1 : 0)
    : sortedItems.length > 0
      ? Math.max(1, Math.floor(availableBodyHeight / checklistRowPitch))
      : 0;
  const visibleItems = sortedItems.slice(0, maxItems);
  const usedByItems = visibleItems.length * checklistRowPitch;
  const remainingForBody = availableBodyHeight - usedByItems;
  const maxLines = !memo.body
    ? 0
    : isSingleRow
      ? (visibleItems.length === 0 ? 1 : 0)
      : visibleItems.length > 0
        ? Math.floor(remainingForBody / bodyLineHeight)
        : Math.max(1, Math.floor(availableBodyHeight / bodyLineHeight));

  const longPressHandler = editMode === null && onLongPress
    ? () => {
        hapticMedium();
        onLongPress();
      }
    : undefined;
  const longPressDelay = 450;

  function handlePinToggle() {
    if (!onTogglePin) return;
    hapticLight();
    onTogglePin();
  }

  const cardTapAction = canShowStar ? handlePinToggle : onOpen;
  const memoLabel = hasTitle ? memo.title : '제목 없는 메모';
  const cardActionLabel = canShowStar
    ? `${memoLabel} 즐겨찾기 전환`
    : hasTitle ? `${memoLabel} 메모 열기` : `${memoLabel} 열기`;

  const starButtonNode = canShowStar ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={memo.pinned ? `${memo.title || '메모'} 홈 표시 해제` : `${memo.title || '메모'} 홈에 표시`}
      accessibilityState={{ selected: memo.pinned }}
      hitSlop={isSingleRow ? { top: 6, bottom: 6, left: 4, right: 4 } : { top: 6, bottom: 8, left: 10, right: 8 }}
      onPress={handlePinToggle}
      style={({ pressed }) => [
        isSingleRow ? styles.starInlineButton : styles.starFooterButton,
        pressed && ui.pressed,
      ]}
    >
      <Star
        size={15}
        color={memo.pinned ? '#D8A71E' : '#B5ABB0'}
        fill={memo.pinned ? '#F0C825' : 'none'}
        strokeWidth={1.9}
      />
    </Pressable>
  ) : null;

  const inlineControlNode = showInlineControl ? starButtonNode : null;

  return (
    <View style={styles.cardOuter} collapsable={false} pointerEvents={isEditing ? 'box-none' : undefined}>
      <View
        collapsable={false}
        pointerEvents={isEditing ? 'none' : undefined}
        style={[
          styles.card,
          showFooterRow && styles.cardWithFooter,
          { backgroundColor: memo.background || colors.white, height: currentHeight },
          isSingleRow && styles.cardCompact,
          editMode && styles.cardEditing,
          liveHeight !== null && styles.cardResizing,
        ]}
      >
        {!isEditing && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cardActionLabel}
            onPress={cardTapAction}
            onLongPress={longPressHandler}
            delayLongPress={longPressDelay}
            style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.cardPressed]}
          />
        )}
        <View
          collapsable={false}
          pointerEvents="box-none"
          style={[styles.cardInner, isSingleRow && styles.cardInnerCompact]}
        >
          {showHeaderRow && (
            <View pointerEvents="box-none" style={styles.cardHeader}>
              {hasTitle ? (
                <View
                  testID={`memo-title-${memo.id}`}
                  pointerEvents="none"
                  style={styles.cardTitleTarget}
                >
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={[
                      isHome ? styles.cardTitleHome : styles.cardTitleBoard,
                      { color: titleColor, fontSize: titleFontSize, lineHeight: titleLineHeight },
                    ]}
                  >
                    {memo.title}
                  </Text>
                </View>
              ) : (
                <View pointerEvents="none" style={ui.grow} />
              )}

              {inlineControlNode}

              {canCollapse && !editMode && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={collapsed ? `${memo.title} 메모 펼치기` : `${memo.title} 메모 접기`}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  onPress={onToggleCollapse}
                  style={({ pressed }) => [styles.cardHeaderAction, pressed && ui.pressed]}
                >
                  {collapsed
                    ? <ChevronLeft size={15} color={colors.muted} strokeWidth={1.8} />
                    : <ChevronDown size={15} color={colors.muted} strokeWidth={1.8} />}
                </Pressable>
              )}
            </View>
          )}

          {!collapsed && !(isCompact && hasTitle) && (
            <View pointerEvents="box-none" style={isSingleRow ? styles.compactBodyRow : styles.cardBody}>
              <View pointerEvents="box-none" style={isSingleRow ? styles.compactBodyContent : styles.bodyFlow}>
                {visibleItems.map((item) => {
                  const circle = (
                    <View style={[styles.checkCircle, item.done && styles.checkCircleDone]}>
                      {item.done && <Check size={9.5} color={colors.completed} strokeWidth={2.5} />}
                    </View>
                  );
                  return (
                    <View key={item.id} pointerEvents="box-none" style={styles.checkRow}>
                      {editMode ? (
                        <View pointerEvents="none" style={styles.checkTarget}>{circle}</View>
                      ) : (
                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityLabel={item.text}
                          accessibilityState={{ checked: item.done }}
                          aria-checked={item.done}
                          hitSlop={{ left: 8, right: 4 }}
                          onPress={() => {
                            hapticLight();
                            onToggleItem(item.id);
                          }}
                          onLongPress={longPressHandler}
                          delayLongPress={longPressDelay}
                          style={({ pressed }) => [styles.checkTarget, pressed && ui.pressed]}
                        >
                          {circle}
                        </Pressable>
                      )}
                      <View pointerEvents="none" style={styles.checkLabel}>
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={[
                            styles.checkText,
                            { fontSize: checkFontSize, lineHeight: checkLineHeight },
                            item.done && styles.checkTextDone,
                          ]}
                        >
                          {item.text}
                        </Text>
                      </View>
                    </View>
                  );
                })}

                {maxLines >= 1 && !!memo.body && (
                  <View
                    testID={`memo-body-${memo.id}`}
                    pointerEvents="none"
                    style={styles.bodyContent}
                  >
                    <Text
                      numberOfLines={maxLines}
                      ellipsizeMode="tail"
                      style={[
                        styles.bodyText,
                        {
                          color: '#000000',
                          fontFamily: fonts.body,
                          fontSize: bodyFontSize,
                          lineHeight: bodyLineHeight,
                        },
                      ]}
                    >
                      {memo.body.replace(/\n\s*\n+/g, '\n')}
                    </Text>
                  </View>
                )}
              </View>

              {isSingleRow && !showHeaderRow && inlineControlNode}
            </View>
          )}

          {showFooterRow && (
            <View pointerEvents="box-none" style={styles.cardFooter}>
              {memo.images.length > 0 ? (
                <View pointerEvents="none" style={styles.imageMeta}>
                  <ImageIcon size={11} color={colors.muted} strokeWidth={1.8} />
                  <Text style={styles.imageMetaText}>사진 {memo.images.length}장</Text>
                </View>
              ) : (
                <View />
              )}
              {starButtonNode}
            </View>
          )}
        </View>

        {canResize && liveHeight !== null && (
          <View pointerEvents="none" style={[styles.sizeBadge, styles.sizeBadgeActive]}>
            <Text style={[styles.sizeBadgeText, styles.sizeBadgeTextActive]}>
              {sizeLabels[previewSize]}
            </Text>
          </View>
        )}
      </View>

      {showCornerDelete && (
        <Pressable
          testID={`delete-widget-${memo.id}`}
          accessibilityRole="button"
          accessibilityLabel={isHome ? `${memo.title || '메모'} 위젯 숨기기` : `${memo.title || '메모'} 삭제`}
          hitSlop={8}
          onPress={() => {
            hapticLight();
            onDelete?.();
          }}
          style={({ pressed }) => [styles.cornerDeleteBtn, pressed && ui.pressed]}
        >
          <X size={12} color={colors.white} strokeWidth={2.6} />
        </Pressable>
      )}

      {canResize && (
        <View
          testID={`resize-border-${memo.id}`}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${memo.title || '메모'} 크기 조절`}
          {...resizePan.panHandlers}
          style={[styles.cornerResizeZone, webResizeStyle]}
        >
          <View style={[styles.cornerResizeBadge, liveHeight !== null && styles.cornerResizeBadgeActive]}>
            <Svg width={14} height={14} viewBox="0 0 14 14" accessible={false}>
              <Path
                d="M11 4.5 C11 8.5 8.5 11 4.5 11"
                stroke={liveHeight !== null ? colors.white : colors.primary}
                strokeWidth={2.2}
                strokeLinecap="round"
                fill="none"
              />
            </Svg>
          </View>
        </View>
      )}
    </View>
  );
}, (prev, next) =>
  prev.memo === next.memo &&
  prev.context === next.context &&
  prev.editMode === next.editMode &&
  prev.fontOffset === next.fontOffset &&
  Boolean(prev.onToggleCollapse) === Boolean(next.onToggleCollapse) &&
  Boolean(prev.onResize) === Boolean(next.onResize) &&
  Boolean(prev.onDelete) === Boolean(next.onDelete) &&
  Boolean(prev.onTogglePin) === Boolean(next.onTogglePin),
);

const webResizeStyle = Platform.OS === 'web'
  ? ({ touchAction: 'none', userSelect: 'none', cursor: 'nwse-resize' } as unknown as ViewStyle)
  : undefined;

const styles = StyleSheet.create({
  cardOuter: {
    position: 'relative',
  },
  cardInner: {
    flex: 1,
    gap: 2,
    position: 'relative',
  },
  cardInnerCompact: {
    justifyContent: 'center',
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 12,
    paddingTop: 9,
    paddingBottom: 8,
    overflow: 'hidden',
    boxShadow: '0px 1px 3px rgba(80, 54, 64, 0.08)',
  },
  cardWithFooter: {
    paddingTop: 8,
    paddingBottom: 5,
  },
  cardCompact: {
    paddingTop: 6,
    paddingBottom: 6,
    justifyContent: 'center',
  },
  cardEditing: {
    borderColor: colors.primary,
  },
  cardPressed: { backgroundColor: 'rgba(179, 40, 89, 0.08)' },
  cardResizing: {
    borderColor: colors.primary,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 20,
  },
  cardTitleTarget: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    borderRadius: 6,
  },
  cardTitleHome: {
    fontFamily: fonts.strong,
    fontSize: 12.5,
    lineHeight: 17,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  cardTitleBoard: {
    fontFamily: fonts.strong,
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: -0.25,
    color: colors.ink,
  },
  cardHeaderAction: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardBody: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  bodyFlow: {
    flex: 1,
    gap: 1.5,
    overflow: 'hidden',
  },
  compactBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  compactBodyContent: {
    flex: 1,
    minWidth: 0,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 17,
    paddingVertical: 0.5,
    borderRadius: 4,
  },
  checkTarget: { width: 16, height: 17, justifyContent: 'center', borderRadius: 4 },
  checkLabel: { flex: 1, minWidth: 0 },
  checkCircle: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 1.1,
    borderColor: '#B5ABB0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkCircleDone: {
    borderColor: colors.completed,
    backgroundColor: '#FFF5F6',
  },
  checkText: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    lineHeight: 15,
    letterSpacing: -0.15,
    color: '#000000',
  },
  checkTextDone: {
    color: '#A59DA1',
    textDecorationLine: 'line-through',
  },
  bodyContent: {
    paddingVertical: 0.5,
  },
  bodyText: {
    color: '#000000',
    letterSpacing: -0.15,
  },
  cardFooter: {
    height: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexShrink: 0,
  },
  imageMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  imageMetaText: {
    fontFamily: fonts.body,
    fontSize: 10,
    color: colors.muted,
  },
  starInlineButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  starFooterButton: {
    width: 26,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -4,
    flexShrink: 0,
  },
  editChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FFFFFFEE',
    flexShrink: 0,
  },
  editChipActive: {
    borderColor: '#E3B93B',
    backgroundColor: '#FFFDF0F2',
  },
  editChipDanger: {
    borderColor: '#F1C1C6',
    backgroundColor: '#FFF5F6F2',
  },
  editChipText: {
    fontFamily: fonts.strong,
    fontSize: 10,
    color: colors.ink,
    letterSpacing: -0.15,
  },
  editChipDangerText: {
    color: colors.danger,
  },
  sizeBadge: {
    position: 'absolute',
    right: 30,
    bottom: 8,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 7,
    backgroundColor: '#FFE8F1',
  },
  sizeBadgeActive: {
    backgroundColor: colors.primary,
  },
  sizeBadgeText: {
    fontFamily: fonts.strong,
    fontSize: 10,
    color: colors.primary,
  },
  sizeBadgeTextActive: {
    color: colors.white,
  },
  cornerDeleteBtn: {
    position: 'absolute',
    top: -7,
    left: -7,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#D9436A',
    borderWidth: 1.5,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 35,
    elevation: 8,
    boxShadow: '0px 2px 6px rgba(130, 32, 62, 0.28)',
  },
  cornerResizeZone: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 34,
    height: 34,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    paddingRight: 4,
    paddingBottom: 4,
    zIndex: 35,
    elevation: 8,
  },
  cornerResizeBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFF0F6F2',
    borderWidth: 1,
    borderColor: '#E9B7C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerResizeBadgeActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    transform: [{ scale: 1.12 }],
  },
});
