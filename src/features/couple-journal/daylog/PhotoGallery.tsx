import { Copy, Plus, UserRound, UsersRound } from 'lucide-react-native';
import { useEffect, useMemo, useRef, type ReactElement } from 'react';
import { Animated, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import type { DaylogEntry } from '../../../shared/domain/model';
import { PullToRefresh } from '../../../shared/ui/PullToRefresh';
import { colors, touchTarget, ui, useLayout, useReducedMotion } from '../../../shared/ui/ui';
import { PhotoMedia } from './PhotoMedia';

export function PhotoGallery({
  records,
  media,
  pair,
  owner,
  tab,
  setTab,
  bottomOverlayInset,
  dress,
  open,
  add,
  scrollTopTick = 0,
  refreshing = false,
  onRefresh,
}: {
  records: DaylogEntry[];
  media: Record<string, string>;
  pair: ReactElement;
  open: (entry: DaylogEntry, index: number) => void;
  add: () => void;
  owner: 'mine' | 'partner';
  tab: 'single' | 'together';
  setTab: (tab: 'single' | 'together') => void;
  bottomOverlayInset: number;
  dress?: () => void;
  scrollTopTick?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const { width } = useLayout();
  const reducedMotion = useReducedMotion();
  const useNative = Platform.OS !== 'web';
  const listRef = useRef<FlatList<DaylogEntry | null>>(null);
  const tabState = useRef({ tab, setTab, width, reducedMotion });
  tabState.current = { tab, setTab, width, reducedMotion };

  const indicatorProgress = useRef(new Animated.Value(tab === 'together' ? 1 : 0)).current;
  const gridSlideX = useRef(new Animated.Value(0)).current;
  const prevTabRef = useRef(tab);
  const prevOwnerRef = useRef(owner);
  const committedViaSwipeRef = useRef(false);
  const lastSwipeEndRef = useRef(0);

  const shouldIgnoreTap = () => Date.now() - lastSwipeEndRef.current < 260;

  useEffect(() => {
    if (scrollTopTick > 0) listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [scrollTopTick]);

  useEffect(() => {
    const target = tab === 'together' ? 1 : 0;
    const ownerChanged = prevOwnerRef.current !== owner;
    const changed = prevTabRef.current !== tab;
    const direction = tab === 'together' ? 1 : -1;
    prevOwnerRef.current = owner;
    prevTabRef.current = tab;

    if (reducedMotion || ownerChanged) {
      indicatorProgress.setValue(target);
      gridSlideX.setValue(0);
      committedViaSwipeRef.current = false;
      return;
    }

    Animated.spring(indicatorProgress, {
      toValue: target,
      speed: 22,
      bounciness: 0,
      useNativeDriver: useNative,
    }).start();

    if (changed) {
      const startOffset = committedViaSwipeRef.current ? direction * 34 : direction * 20;
      committedViaSwipeRef.current = false;
      gridSlideX.setValue(startOffset);
      Animated.spring(gridSlideX, {
        toValue: 0,
        speed: 22,
        bounciness: 0,
        useNativeDriver: useNative,
      }).start();
    }
  }, [owner, tab, reducedMotion, indicatorProgress, gridSlideX, useNative]);

  const tabSwipe = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-14, 14])
        .failOffsetY([-12, 12])
        .onUpdate((event) => {
          const { tab: currentTab, width: w, reducedMotion: reduced } = tabState.current;
          if (reduced) return;
          const base = currentTab === 'together' ? 1 : 0;
          const rawDelta = -event.translationX / Math.max(w, 280);
          // Smooth live feedback on underline & subtle rubber-band at edges
          const isValidDir = (currentTab === 'single' && event.translationX < 0) || (currentTab === 'together' && event.translationX > 0);
          const damp = isValidDir ? 0.55 : 0.14;
          const nextIndicator = Math.max(-0.08, Math.min(1.08, base + rawDelta * damp));
          indicatorProgress.setValue(nextIndicator);
          const clampedSlide = Math.max(-44, Math.min(44, event.translationX * (isValidDir ? 0.28 : 0.1)));
          gridSlideX.setValue(clampedSlide);
        })
        .onEnd((event) => {
          if (Math.abs(event.translationX) > 12) lastSwipeEndRef.current = Date.now();
          const { tab: currentTab, setTab: changeTab, reducedMotion: reduced } = tabState.current;
          const movedEnough = Math.abs(event.translationX) >= 42 || Math.abs(event.velocityX) >= 400;
          if (movedEnough && event.translationX < 0 && currentTab === 'single') {
            committedViaSwipeRef.current = true;
            changeTab('together');
            return;
          }
          if (movedEnough && event.translationX > 0 && currentTab === 'together') {
            committedViaSwipeRef.current = true;
            changeTab('single');
            return;
          }
          const base = currentTab === 'together' ? 1 : 0;
          if (reduced) {
            indicatorProgress.setValue(base);
            gridSlideX.setValue(0);
          } else {
            Animated.parallel([
              Animated.spring(indicatorProgress, { toValue: base, speed: 24, bounciness: 0, useNativeDriver: useNative }),
              Animated.spring(gridSlideX, { toValue: 0, speed: 24, bounciness: 0, useNativeDriver: useNative }),
            ]).start();
          }
        })
        .onFinalize((_, success) => {
          if (success) return;
          const base = tabState.current.tab === 'together' ? 1 : 0;
          Animated.parallel([
            Animated.spring(indicatorProgress, { toValue: base, speed: 24, bounciness: 0, useNativeDriver: useNative }),
            Animated.spring(gridSlideX, { toValue: 0, speed: 24, bounciness: 0, useNativeDriver: useNative }),
          ]).start();
        }),
    [indicatorProgress, gridSlideX, useNative],
  );

  const columns = width >= 620 ? 4 : 3;
  const tileWidth = (width - 2 * (columns - 1)) / columns;
  const modes = [
    ['single', owner === 'partner' ? '파트너 데이로그' : '내 데이로그', UserRound],
    ['together', '함께 데이로그', UsersRound],
  ] as const;
  const showAddTile = !(owner === 'partner' && tab === 'single');
  const gridData: (DaylogEntry | null)[] = showAddTile ? [...records, null] : records;
  const indicatorTranslateX = indicatorProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, width / 2],
  });

  return (
    <GestureDetector gesture={tabSwipe}>
      <View style={ui.grow}>
      <PullToRefresh refreshing={refreshing} onRefresh={onRefresh} enabled={Boolean(onRefresh)}>
        {({ onScroll, scrollProps }) => (
      <FlatList
        ref={listRef}
        key={columns}
        data={gridData}
        keyExtractor={(item) => item?.id ?? 'add'}
        numColumns={columns}
        columnWrapperStyle={styles.galleryRow}
        contentContainerStyle={[styles.gallery, { paddingBottom: bottomOverlayInset + 24 }]}
        initialNumToRender={12}
        maxToRenderPerBatch={9}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        {...scrollProps}
        onScroll={onScroll}
        ListHeaderComponent={
          <>
            {dress ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="데이로그 아바타 꾸미기"
                onPress={() => {
                  if (!shouldIgnoreTap()) dress();
                }}
              >
                {pair}
              </Pressable>
            ) : (
              <View accessibilityLabel="파트너 코디 세트">{pair}</View>
            )}
            <View style={styles.galleryModes}>
              {modes.map(([mode, label, Icon]) => {
                const selected = tab === mode;
                return (
                  <Pressable
                    key={mode}
                    accessibilityRole="tab"
                    accessibilityLabel={label}
                    accessibilityState={{ selected }}
                    aria-selected={selected}
                    onPress={() => setTab(mode)}
                    style={styles.galleryMode}
                  >
                    <Icon size={20} color={selected ? colors.primary : colors.muted} />
                  </Pressable>
                );
              })}
              <Animated.View
                pointerEvents="none"
                testID="gallery-tab-indicator"
                style={[
                  styles.galleryIndicator,
                  { width: width / 2, transform: [{ translateX: indicatorTranslateX }] },
                ]}
              />
            </View>
          </>
        }
        ListEmptyComponent={
          <Animated.View style={[styles.emptyGallery, { transform: [{ translateX: gridSlideX }] }]}>
            <Text style={ui.muted}>아직 등록된 데이로그가 없어요.</Text>
          </Animated.View>
        }
        renderItem={({ item }) => {
          if (!item) {
            return (
              <Animated.View style={{ transform: [{ translateX: gridSlideX }] }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="기록 추가"
                  onPress={add}
                  style={({ pressed }) => [styles.addTile, { width: tileWidth }, pressed && ui.pressed]}
                >
                  <Plus size={26} color={colors.ink} />
                </Pressable>
              </Animated.View>
            );
          }
          const id = item.media[0];
          const label = item.note.split('\n')[0]?.trim() || '사진 기록';
          return (
            <Animated.View style={{ transform: [{ translateX: gridSlideX }] }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => {
                  if (!shouldIgnoreTap()) open(item, 0);
                }}
                style={{ width: tileWidth }}
              >
                <PhotoMedia id={id} mime={id ? media[id] : undefined} portrait />
                {item.media.length > 1 && (
                  <View style={styles.multiplePhotos}>
                    <Copy size={15} color={colors.white} />
                  </View>
                )}
                {!id && (
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.tileTitle}>
                    {label}
                  </Text>
                )}
              </Pressable>
            </Animated.View>
          );
        }}
      />
        )}
      </PullToRefresh>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  gallery: { flexGrow: 1, gap: 2, overflow: 'hidden' },
  galleryRow: { gap: 2 },
  galleryModes: {
    flexDirection: 'row',
    position: 'relative',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  galleryMode: {
    flex: 1,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryIndicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 2,
    backgroundColor: '#D86C93',
  },
  emptyGallery: { alignItems: 'center', paddingVertical: 48 },
  multiplePhotos: {
    position: 'absolute',
    top: 7,
    right: 7,
    borderRadius: 6,
    padding: 3,
    backgroundColor: 'rgba(20, 14, 18, 0.26)',
  },
  tileTitle: { ...ui.muted, paddingHorizontal: 4, paddingVertical: 2 },
  addTile: { aspectRatio: 4 / 5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAEAEA' },
});
