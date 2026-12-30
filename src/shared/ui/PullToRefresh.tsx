import { RefreshCw } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  RefreshControl,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

const primaryColor = '#B32859';
const dragDeadZone = 12;
const topTolerance = 6;
const horizontalTolerance = 24;
const pullResistance = 110;
const triggerThreshold = 46;
const holdHeight = 56;
const maxPull = 96;

export type PullToRefreshRenderProps = {
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollProps: {
    scrollEventThrottle?: number;
    bounces: boolean;
    overScrollMode: 'never';
    refreshControl?: ReactElement<RefreshControlProps>;
    style?: ViewStyle;
  };
};

const webStaticScrollProps = {
  scrollEventThrottle: 16,
  bounces: false,
  overScrollMode: 'never' as const,
};

function rubberBand(rawDy: number) {
  if (rawDy <= 0) return 0;
  return maxPull * (1 - Math.exp(-rawDy / pullResistance));
}

const isWeb = Platform.OS === 'web';
const webTopScrollStyle = { touchAction: 'pan-down pinch-zoom' } as ViewStyle;
const webScrollStyle = { touchAction: 'pan-y pinch-zoom' } as ViewStyle;

function NativePullToRefresh({
  refreshing,
  onRefresh,
  enabled = true,
  children,
}: {
  refreshing: boolean;
  onRefresh?: () => void;
  enabled?: boolean;
  children: (props: PullToRefreshRenderProps) => ReactElement;
}) {
  const isActive = enabled && Boolean(onRefresh);
  const refreshControl = useMemo(
    () =>
      isActive ? (
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          enabled={isActive}
          colors={[primaryColor]}
          tintColor={primaryColor}
          progressBackgroundColor="#FFFFFF"
        />
      ) : undefined,
    [isActive, refreshing, onRefresh],
  );

  // Do NOT attach onScroll/scrollEventThrottle on native: keeps scrolling 100% on the native UI thread with zero JS bridge traffic
  const scrollProps = useMemo(
    () => ({
      bounces: Platform.OS === 'ios',
      overScrollMode: 'never' as const,
      refreshControl,
    }),
    [refreshControl],
  );

  return children({ onScroll: undefined, scrollProps });
}

function WebPullToRefresh({
  refreshing,
  onRefresh,
  enabled = true,
  children,
}: {
  refreshing: boolean;
  onRefresh?: () => void;
  enabled?: boolean;
  children: (props: PullToRefreshRenderProps) => ReactElement;
}) {
  const [reduced, setReduced] = useState(
    () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
  );
  const [atTop, setAtTop] = useState(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub?.remove();
  }, []);

  const pullY = useRef(new Animated.Value(0)).current;
  const rootRef = useRef<View>(null);
  const scrollOffsetY = useRef(0);
  const startedAtTopRef = useRef(false);
  const pullingRef = useRef(false);
  const lastPullEndRef = useRef(0);
  const lastDyRef = useRef(0);

  useEffect(() => {
    const node = rootRef.current as unknown as HTMLElement | null;
    if (!node?.addEventListener) return;
    const blockClick = (event: MouseEvent) => {
      if (pullingRef.current || Date.now() - lastPullEndRef.current < 260) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    node.addEventListener('click', blockClick, true);
    return () => node.removeEventListener('click', blockClick, true);
  }, []);

  const isActive = enabled && Boolean(onRefresh);
  const stateRef = useRef({ enabled: isActive, refreshing, onRefresh, reduced });
  stateRef.current = { enabled: isActive, refreshing, onRefresh, reduced };

  useEffect(() => {
    if (refreshing) {
      if (reduced) {
        pullY.setValue(holdHeight);
      } else {
        Animated.spring(pullY, {
          toValue: holdHeight,
          speed: 20,
          bounciness: 0,
          useNativeDriver: true,
        }).start();
      }
    } else if (!pullingRef.current) {
      if (reduced) {
        pullY.setValue(0);
      } else {
        Animated.timing(pullY, {
          toValue: 0,
          duration: 210,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
    }
  }, [refreshing, reduced, pullY]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(isActive)
        .maxPointers(1)
        .shouldCancelWhenOutside(false)
        .activeOffsetY(dragDeadZone)
        .failOffsetY(-dragDeadZone)
        .failOffsetX([-horizontalTolerance, horizontalTolerance])
        .onBegin(() => {
          startedAtTopRef.current = scrollOffsetY.current <= topTolerance;
        })
        .onStart(() => {
          const { enabled: active, refreshing: busy } = stateRef.current;
          if (!active || busy || !startedAtTopRef.current || scrollOffsetY.current > topTolerance) {
            pullingRef.current = false;
            return;
          }
          pullY.stopAnimation();
          pullingRef.current = true;
          lastDyRef.current = 0;
        })
        .onUpdate((event) => {
          if (!pullingRef.current) return;
          if (scrollOffsetY.current > topTolerance || event.numberOfPointers > 1) {
            pullingRef.current = false;
            lastPullEndRef.current = Date.now();
            pullY.setValue(0);
            return;
          }
          lastDyRef.current = event.translationY;
          pullY.setValue(rubberBand(event.translationY));
        })
        .onEnd((event, success) => {
          if (!pullingRef.current) return;
          pullingRef.current = false;
          lastPullEndRef.current = Date.now();
          const next = rubberBand(Math.max(event.translationY, lastDyRef.current));
          const { enabled: active, refreshing: busy, onRefresh: trigger, reduced: reduceMotion } = stateRef.current;
          if (success && active && !busy && scrollOffsetY.current <= topTolerance && next >= triggerThreshold && trigger) {
            trigger();
            return;
          }
          if (reduceMotion) {
            pullY.setValue(0);
          } else {
            Animated.timing(pullY, {
              toValue: 0,
              duration: 200,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start();
          }
        })
        .onFinalize(() => {
          startedAtTopRef.current = false;
          if (!pullingRef.current) return;
          pullingRef.current = false;
          lastPullEndRef.current = Date.now();
          if (stateRef.current.reduced) {
            pullY.setValue(0);
          } else {
            Animated.timing(pullY, {
              toValue: 0,
              duration: 180,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start();
          }
        }),
    [isActive, pullY],
  );

  const handleScroll = useMemo(
    () => (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const wasAtTop = scrollOffsetY.current <= topTolerance;
      scrollOffsetY.current = event.nativeEvent.contentOffset.y;
      const isAtTop = scrollOffsetY.current <= topTolerance;
      if (isAtTop !== wasAtTop) setAtTop(isAtTop);
    },
    [],
  );

  const { loaderOpacity, loaderScale, loaderTranslateY, iconRotate } = useMemo(
    () => ({
      loaderOpacity: pullY.interpolate({
        inputRange: [0, 12, holdHeight],
        outputRange: [0, 0.55, 1],
        extrapolate: 'clamp',
      }),
      loaderScale: pullY.interpolate({
        inputRange: [0, triggerThreshold, maxPull],
        outputRange: [0.72, 1, 1.06],
        extrapolate: 'clamp',
      }),
      loaderTranslateY: pullY.interpolate({
        inputRange: [0, holdHeight, maxPull],
        outputRange: [-18, 0, 12],
        extrapolate: 'clamp',
      }),
      iconRotate: pullY.interpolate({
        inputRange: [0, triggerThreshold, maxPull],
        outputRange: ['0deg', '220deg', '320deg'],
        extrapolate: 'clamp',
      }),
    }),
    [pullY],
  );

  const scrollProps = useMemo(
    () =>
      isActive
        ? { ...webStaticScrollProps, style: atTop ? webTopScrollStyle : webScrollStyle }
        : webStaticScrollProps,
    [isActive, atTop],
  );

  return (
    <GestureDetector gesture={pan}>
      <View ref={rootRef} style={styles.root}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicatorWrap,
            {
              opacity: loaderOpacity,
              transform: [{ translateY: loaderTranslateY }, { scale: loaderScale }],
            },
          ]}
        >
          <View style={styles.indicatorBadge}>
            {refreshing ? (
              <ActivityIndicator testID="pull-to-refresh-loading" size="small" color={primaryColor} />
            ) : (
              <Animated.View style={{ transform: [{ rotate: iconRotate }] }}>
                <RefreshCw size={16} color={primaryColor} strokeWidth={2.2} />
              </Animated.View>
            )}
          </View>
        </Animated.View>

        <Animated.View style={[styles.content, { transform: [{ translateY: pullY }] }]}>
          {children({ onScroll: handleScroll, scrollProps })}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

export function PullToRefresh(props: {
  refreshing: boolean;
  onRefresh?: () => void;
  enabled?: boolean;
  children: (props: PullToRefreshRenderProps) => ReactElement;
}) {
  return isWeb ? <WebPullToRefresh {...props} /> : <NativePullToRefresh {...props} />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  indicatorWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: holdHeight,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
  },
  indicatorBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F3D6E2',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 2px 6px rgba(179, 40, 89, 0.14)',
    elevation: 2,
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
});
