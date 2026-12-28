import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, View, type LayoutRectangle, type ViewStyle } from 'react-native';
import { colors, useReducedMotion } from '../../../shared/ui/ui';
import { widgetVerticalGap, type MemoNote } from '../coupleJournal';

type Rect = { x: number; y: number; width: number; height: number };

export function DraggableWidgetGrid({
  items,
  twoColumns,
  topLeftSlot,
  renderCard,
  onDrop,
  onDragStateChange,
}: {
  items: MemoNote[];
  twoColumns: boolean;
  topLeftSlot?: ReactNode;
  renderCard: (memo: MemoNote, isDragging: boolean) => ReactNode;
  onDrop: (draggedId: string, targetId: string) => void;
  onDragStateChange?: (dragging: boolean) => void;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const colOffsets = useRef<{ left: { x: number; y: number }; right: { x: number; y: number } }>({
    left: { x: 0, y: 0 },
    right: { x: 0, y: 0 },
  });
  const itemLayouts = useRef<Record<string, { col: 'left' | 'right'; rect: LayoutRectangle }>>({});
  const hoverRef = useRef<string | null>(null);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;
  const onDragStateRef = useRef(onDragStateChange);
  onDragStateRef.current = onDragStateChange;

  // Match the exact column assignment used in normal display mode so entering/exiting reorder never jumps cards!
  const leftItems = twoColumns
    ? topLeftSlot
      ? items.filter((_, idx) => idx % 2 === 1)
      : items.filter((_, idx) => idx % 2 === 0)
    : items;
  const rightItems = twoColumns
    ? topLeftSlot
      ? items.filter((_, idx) => idx % 2 === 0)
      : items.filter((_, idx) => idx % 2 === 1)
    : [];

  function absoluteRect(id: string): Rect | null {
    const entry = itemLayouts.current[id];
    if (!entry) return null;
    const offset = colOffsets.current[entry.col];
    return {
      x: offset.x + entry.rect.x,
      y: offset.y + entry.rect.y,
      width: entry.rect.width,
      height: entry.rect.height,
    };
  }

  function findDropTarget(id: string, dx: number, dy: number): string | null {
    const origin = absoluteRect(id);
    if (!origin) return null;
    const movedX = origin.x + dx;
    const movedY = origin.y + dy;
    const cx = movedX + origin.width / 2;
    const cy = movedY + origin.height / 2;
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const memo of items) {
      if (memo.id === id) continue;
      const rect = absoluteRect(memo.id);
      if (!rect) continue;
      const pad = 24;
      const inside =
        cx >= rect.x - pad &&
        cx <= rect.x + rect.width + pad &&
        cy >= rect.y - pad &&
        cy <= rect.y + rect.height + pad;
      const dist = Math.hypot(cx - (rect.x + rect.width / 2), cy - (rect.y + rect.height / 2));
      if (inside && dist < bestDist) {
        bestDist = dist;
        bestId = memo.id;
      }
    }
    if (bestId) return bestId;

    let bestOverlap = 0;
    for (const memo of items) {
      if (memo.id === id) continue;
      const rect = absoluteRect(memo.id);
      if (!rect) continue;
      const ox = Math.max(0, Math.min(movedX + origin.width, rect.x + rect.width) - Math.max(movedX, rect.x));
      const oy = Math.max(0, Math.min(movedY + origin.height, rect.y + rect.height) - Math.max(movedY, rect.y));
      const area = ox * oy;
      const minArea = Math.min(origin.width * origin.height, rect.width * rect.height);
      if (minArea > 0 && area / minArea >= 0.25 && area > bestOverlap) {
        bestOverlap = area;
        bestId = memo.id;
      }
    }
    return bestId;
  }

  function renderDraggable(memo: MemoNote, col: 'left' | 'right', orderIdx: number) {
    const isDragging = draggingId === memo.id;
    return (
      <DraggableItem
        key={memo.id}
        memo={memo}
        index={orderIdx}
        isDragging={isDragging}
        isDropTarget={hoverId === memo.id && draggingId !== memo.id}
        onMeasure={(rect) => {
          itemLayouts.current[memo.id] = { col, rect };
        }}
        onStart={() => {
          setDraggingId(memo.id);
          hoverRef.current = null;
          setHoverId(null);
          onDragStateRef.current?.(true);
        }}
        onMove={(dx, dy) => {
          const target = findDropTarget(memo.id, dx, dy);
          if (target !== hoverRef.current) {
            hoverRef.current = target;
            setHoverId(target);
          }
        }}
        onEnd={() => {
          const target = hoverRef.current;
          setDraggingId(null);
          setHoverId(null);
          hoverRef.current = null;
          onDragStateRef.current?.(false);
          if (target && target !== memo.id) onDropRef.current(memo.id, target);
        }}
      >
        {renderCard(memo, isDragging)}
      </DraggableItem>
    );
  }

  if (!twoColumns) {
    return (
      <View
        style={styles.singleCol}
        onLayout={({ nativeEvent }) => {
          colOffsets.current.left = { x: nativeEvent.layout.x, y: nativeEvent.layout.y };
        }}
      >
        {topLeftSlot}
        {leftItems.map((memo, idx) => renderDraggable(memo, 'left', idx))}
      </View>
    );
  }

  const leftHasDragging = leftItems.some((m) => m.id === draggingId);
  const rightHasDragging = rightItems.some((m) => m.id === draggingId);

  return (
    <View style={styles.masonry}>
      <View
        style={[styles.col, leftHasDragging && styles.colRaised]}
        onLayout={({ nativeEvent }) => {
          colOffsets.current.left = { x: nativeEvent.layout.x, y: nativeEvent.layout.y };
        }}
      >
        {topLeftSlot}
        {leftItems.map((memo, idx) => renderDraggable(memo, 'left', idx * 2))}
      </View>
      <View
        style={[styles.col, rightHasDragging && styles.colRaised]}
        onLayout={({ nativeEvent }) => {
          colOffsets.current.right = { x: nativeEvent.layout.x, y: nativeEvent.layout.y };
        }}
      >
        {rightItems.map((memo, idx) => renderDraggable(memo, 'right', idx * 2 + 1))}
      </View>
    </View>
  );
}

function DraggableItem({
  memo,
  index,
  isDragging,
  isDropTarget,
  onMeasure,
  onStart,
  onMove,
  onEnd,
  children,
}: {
  memo: MemoNote;
  index: number;
  isDragging: boolean;
  isDropTarget: boolean;
  onMeasure: (layout: LayoutRectangle) => void;
  onStart: () => void;
  onMove: (dx: number, dy: number) => void;
  onEnd: () => void;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const translate = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const scale = useRef(new Animated.Value(1)).current;
  const wobble = useRef(new Animated.Value(0)).current;
  const callbacks = useRef({ onStart, onMove, onEnd });
  callbacks.current = { onStart, onMove, onEnd };

  useEffect(() => {
    if (reducedMotion || isDragging) {
      wobble.stopAnimation();
      wobble.setValue(0);
      return;
    }
    const dir = index % 2 === 0 ? 1 : -1;
    const duration = 125 + (index % 3) * 14;
    const initialDelay = (index % 4) * 38;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wobble, {
          toValue: dir,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(wobble, {
          toValue: -dir,
          duration: duration * 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(wobble, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    const timer = setTimeout(() => loop.start(), initialDelay);
    return () => {
      clearTimeout(timer);
      loop.stop();
      wobble.setValue(0);
    };
  }, [index, isDragging, reducedMotion, wobble]);

  const wobbleRotate = wobble.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-1.15deg', '1.15deg'],
  });

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => {
          callbacks.current.onStart();
          Animated.spring(scale, { toValue: 1.03, speed: 32, bounciness: 0, useNativeDriver: false }).start();
        },
        onPanResponderMove: (_, { dx, dy }) => {
          translate.setValue({ x: dx, y: dy });
          callbacks.current.onMove(dx, dy);
        },
        onPanResponderRelease: () => {
          translate.stopAnimation();
          scale.stopAnimation();
          translate.setValue({ x: 0, y: 0 });
          scale.setValue(1);
          callbacks.current.onEnd();
        },
        onPanResponderTerminate: () => {
          translate.stopAnimation();
          scale.stopAnimation();
          translate.setValue({ x: 0, y: 0 });
          scale.setValue(1);
          callbacks.current.onEnd();
        },
      }),
    [scale, translate],
  );

  return (
    <Animated.View
      testID={`draggable-memo-${memo.id}`}
      onLayout={({ nativeEvent }) => onMeasure(nativeEvent.layout)}
      style={[
        styles.itemWrap,
        isDropTarget && styles.dropTarget,
        isDragging && styles.dragging,
        { transform: [...translate.getTranslateTransform(), { scale }] },
      ]}
    >
      <Animated.View style={[styles.jiggleWrap, { transform: [{ rotate: wobbleRotate }] }]}>
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${memo.title || '제목 없는 메모'} 드래그하여 순서 변경`}
          style={[StyleSheet.absoluteFill, webDragStyle]}
          {...pan.panHandlers}
        />
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const webDragStyle = Platform.OS === 'web'
  ? ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as unknown as ViewStyle)
  : undefined;

const styles = StyleSheet.create({
  masonry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  col: {
    flex: 1,
    minWidth: 0,
    gap: widgetVerticalGap,
    zIndex: 1,
  },
  colRaised: {
    zIndex: 30,
    elevation: 20,
  },
  singleCol: {
    gap: widgetVerticalGap,
  },
  itemWrap: {
    position: 'relative',
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: 'transparent',
    zIndex: 1,
  },
  jiggleWrap: {
    position: 'relative',
  },
  dragging: {
    zIndex: 50,
    elevation: 10,
    borderColor: colors.primary,
    boxShadow: '0px 10px 24px rgba(179, 40, 89, 0.24)',
  },
  dropTarget: {
    borderColor: colors.primary,
    borderStyle: 'dashed',
    backgroundColor: '#FFF3F8',
  },
});
