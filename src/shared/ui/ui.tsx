import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type Ref } from 'react';
import { ArrowLeft, Save, X } from 'lucide-react-native';
import {
  AccessibilityInfo, Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Switch,
  Text, TextInput, View, useWindowDimensions, type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { PullToRefresh } from './PullToRefresh';

export type Icon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

export const colors = {
  hero: '#FFE8F1',
  header: '#FFF3F7',
  tabs: '#FFF0F6',
  paper: '#FFFBFD',
  white: '#FFFFFF',
  ink: '#2B2B2B',
  muted: '#6E666A',
  subInk: '#5C3042',
  headline: '#B32859',
  active: '#98234D',
  inactive: '#8A777E',
  completed: '#C93F41',
  primary: '#B32859',
  primaryPressed: '#8B1F46',
  pressed: '#F8DBE7',
  softPink: '#FFF0F6',
  cardBorder: '#E5DDE0',
  surface: '#FAFAFA',
  line: '#E6DFE2',
  danger: '#A33138',
};

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const safeWidth = Math.max(0, width - insets.left - insets.right);
  const safeHeight = Math.max(0, height - insets.top - insets.bottom);
  return {
    width: Math.min(safeWidth, 720),
    height: safeHeight,
    compact: safeHeight < 710,
    shortScreen: safeHeight < 480,
    columns: safeWidth >= 620 || (safeWidth >= 480 && safeWidth > safeHeight),
  };
}

export const fonts = { body: 'GiyeonLonglong', strong: 'GiyeonLonglongBold', number: 'GiyeonLonglongBold' };
export const touchTarget = Platform.OS === 'android' ? 48 : 44;

let cachedReducedMotion: boolean | undefined =
  Platform.OS === 'web'
    ? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    : undefined;
let reducedMotionInitialized = false;
const reducedMotionListeners = new Set<(value: boolean) => void>();

function ensureReducedMotionSubscription() {
  if (reducedMotionInitialized) return;
  reducedMotionInitialized = true;
  const broadcast = (value: boolean) => {
    cachedReducedMotion = value;
    reducedMotionListeners.forEach((listener) => listener(value));
  };
  void AccessibilityInfo.isReduceMotionEnabled()
    .then(broadcast)
    .catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', broadcast);
}

export function useReducedMotion(nativeInitialValue = false) {
  const [reduced, setReduced] = useState(() =>
    cachedReducedMotion !== undefined
      ? cachedReducedMotion
      : Platform.OS === 'web'
        ? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
        : nativeInitialValue,
  );
  useEffect(() => {
    ensureReducedMotionSubscription();
    if (cachedReducedMotion !== undefined && cachedReducedMotion !== reduced) {
      setReduced(cachedReducedMotion);
    }
    reducedMotionListeners.add(setReduced);
    return () => {
      reducedMotionListeners.delete(setReduced);
    };
  }, []);
  return reduced;
}

export function Button({
  title, label = title, onPress, icon: Icon, variant = 'primary', disabled = false,
}: { title: string; label?: string; onPress: () => void; icon?: Icon; variant?: 'primary' | 'outline' | 'quiet' | 'danger'; disabled?: boolean }) {
  const ink = variant === 'primary' ? colors.white : variant === 'danger' ? colors.danger : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[ui.buttonTarget, disabled && ui.disabled]}
    >
      {({ pressed }) => <View pointerEvents="none" style={[ui.button, variant === 'primary' && ui.primary,
        variant === 'outline' && ui.outline, pressed && (variant === 'primary' ? ui.primaryPressed : ui.pressed)]}>
        {Icon && <Icon size={16} color={ink} strokeWidth={1.8} />}
        {!!title && <Text numberOfLines={1} ellipsizeMode="tail" style={[ui.buttonText, { color: ink }]}>{title}</Text>}
      </View>}
    </Pressable>
  );
}

export function IconButton({ label, icon: Icon, onPress, filled = false, disabled = false, color }: {
  label: string; icon: Icon; onPress: () => void; filled?: boolean; disabled?: boolean; color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={[ui.iconTarget, disabled && ui.disabled]}
    >
      {({ pressed }) => <View pointerEvents="none" style={[ui.iconButton, filled && ui.primary,
        pressed && (filled ? ui.primaryPressed : ui.pressed)]}>
        <Icon size={21} color={color ?? (filled ? colors.white : colors.ink)} strokeWidth={1.75} />
      </View>}
    </Pressable>
  );
}

export function Field({ label, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={ui.field}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[ui.input, input.multiline && ui.multiline, input.style]}
      />
    </View>
  );
}

export function SwitchRow({ label, detail, enabled, onChange }: { label: string; detail?: string; enabled: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={ui.switchRow}>
      <View style={ui.grow}>
        <Text numberOfLines={2} style={ui.label}>{label}</Text>
        {detail && <Text style={ui.muted}>{detail}</Text>}
      </View>
      <Switch
        accessibilityLabel={label} value={enabled} onValueChange={onChange}
        trackColor={{ false: colors.line, true: colors.primary }}
        thumbColor={Platform.OS === 'android' ? colors.white : undefined}
      />
    </View>
  );
}

export function Notice({ text, error = false }: { text: string; error?: boolean }) {
  return <Text accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion={error ? 'assertive' : 'polite'}
    style={[ui.notice, error && ui.error]}>{text}</Text>;
}

export function Sheet({
  title, close, children, footer, overlay, locked = false, fullHeight = false, scroll = true, scrollEnabled = true, dirty = false,
  continueLabel = '계속 편집', unsavedMessage = '지금 닫으면 저장하지 않은 변경 사항이 사라져요.',
  alternateExit, scrollRef, refreshing = false, onRefresh, plainHeader = false, headerLeftIcon, headerRight, contentStyle,
}: {
  title: string; close: () => void; children: ReactNode; footer?: ReactNode; overlay?: ReactNode; locked?: boolean; fullHeight?: boolean;
  scroll?: boolean; scrollEnabled?: boolean; dirty?: boolean; continueLabel?: string; unsavedMessage?: string; scrollRef?: Ref<ScrollView>;
  refreshing?: boolean; onRefresh?: () => void;
  plainHeader?: boolean; headerLeftIcon?: Icon; headerRight?: ReactNode; contentStyle?: StyleProp<ViewStyle>;
  alternateExit?: { prompt: string; label: string; confirm: () => void; cancel: () => void };
}) {
  const { compact, height, shortScreen } = useLayout();
  const { bottom, top } = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const openedWithReducedMotion = useRef(reduced).current;
  const modalAnimation = (Platform.OS === 'web' ? openedWithReducedMotion : reduced) ? 'none' : 'fade';
  const offset = useRef(new Animated.Value(0)).current;
  const sheetHeight = useRef(height);
  const exiting = useRef(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const confirming = confirmClose || !!alternateExit;
  function cancelExit() {
    setConfirmClose(false);
    alternateExit?.cancel();
  }
  function requestClose() {
    if (locked || exiting.current) return;
    if (confirming) { cancelExit(); return; }
    if (dirty) { setConfirmClose(true); return; }
    close();
  }
  const swipe = useRef({ dirty, confirming, locked, requestClose });
  swipe.current = { dirty, confirming, locked, requestClose };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !locked && !exiting.current,
    onPanResponderGrant: () => offset.stopAnimation(),
    onPanResponderMove: (_, { dx, dy, numberActiveTouches }) =>
      offset.setValue(numberActiveTouches === 1 && dy > Math.abs(dx) * 1.25 ? Math.max(0, dy) : 0),
    onPanResponderRelease: (_, { dx, dy, vy }) => {
      const committed = dy > Math.abs(dx) * 1.25 && (dy >= 66 || (dy >= 24 && vy > 0.55));
      const { dirty, confirming, requestClose } = swipe.current;
      if (committed && !dirty && !confirming && Platform.OS !== 'web') {
        requestClose();
        return;
      }
      if (committed && !dirty && !confirming && !reduced) {
        exiting.current = true;
        Animated.timing(offset, {
          toValue: Math.max(sheetHeight.current, dy), duration: 175, easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }).start(({ finished }) => {
          exiting.current = false;
          if (!finished) return;
          const next = swipe.current;
          if (next.locked || next.dirty || next.confirming) offset.setValue(0);
          next.requestClose();
        });
        return;
      }
      if (reduced) offset.setValue(0);
      else Animated.spring(offset, { toValue: 0, speed: 22, bounciness: 0, useNativeDriver: true }).start();
      if (committed) requestClose();
    },
    onPanResponderTerminate: () => offset.setValue(0),
  }), [locked, reduced, offset]);

  const LeftIcon = headerLeftIcon ?? ArrowLeft;
  const hasLeftClose = plainHeader || !!headerLeftIcon;

  return (
    <Modal supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']} animationType={modalAnimation} transparent visible onRequestClose={requestClose}>
      <GestureHandlerRootView style={ui.grow}>
      <SafeAreaView style={[ui.backdrop, fullHeight && ui.opaqueBackdrop, Platform.OS === 'ios' && { paddingTop: top }]}
        edges={Platform.OS === 'ios' ? ['left', 'right'] : ['top', 'left', 'right']}>
        <Pressable accessible={false} importantForAccessibility="no" disabled={locked} testID="sheet-backdrop"
          onPress={requestClose} style={StyleSheet.absoluteFill} />
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'web' ? undefined : 'padding'} style={ui.sheetFrame}>
          <Animated.View style={[ui.sheet, compact && ui.sheetCompact, fullHeight && ui.fullSheet,
            { paddingBottom: bottom, transform: [{ translateY: offset }] }]} accessibilityViewIsModal
            accessibilityElementsHidden={confirming} aria-hidden={confirming || undefined}
            importantForAccessibility={confirming ? 'no-hide-descendants' : 'auto'}
            onLayout={({ nativeEvent }) => { sheetHeight.current = nativeEvent.layout.height; }}>
            <View style={plainHeader && ui.plainSheetHeader}>
              {!plainHeader && <View {...pan.panHandlers} testID="sheet-drag-header" accessible={false}
                style={[ui.dragTrack, webDrag]}>
                <View style={ui.dragHandle} />
              </View>}
              <View style={[ui.sheetHeader, fullHeight && ui.fullSheetHeader, plainHeader && ui.plainSheetToolbar, shortScreen && ui.sheetHeaderShort]}>
                {hasLeftClose && <IconButton label="닫기" icon={LeftIcon} disabled={locked} onPress={requestClose} />}
                <View {...pan.panHandlers} testID={plainHeader ? 'sheet-drag-header' : undefined}
                  collapsable={false} style={[ui.grow, ui.titleDrag, webDrag]}>
                  <Text accessibilityRole="header" numberOfLines={1} ellipsizeMode="tail"
                    style={[plainHeader ? ui.plainTitle : ui.sheetTitle, hasLeftClose && !!headerRight && ui.center]}>
                    {title}
                  </Text>
                </View>
                {headerRight ?? (!hasLeftClose && !locked ? <IconButton label="닫기" icon={X} onPress={requestClose} /> : hasLeftClose ? <View style={ui.headerSpacer} /> : null)}
              </View>
            </View>
            {(() => {
              const body = scroll ? (
                onRefresh ? (
                  <PullToRefresh refreshing={refreshing} onRefresh={onRefresh} enabled={scrollEnabled && !locked}>
                    {({ onScroll, scrollProps }) => (
                      <ScrollView
                        key={title}
                        ref={scrollRef}
                        scrollEnabled={scrollEnabled}
                        {...scrollProps}
                        onScroll={onScroll}
                        style={[ui.sheetScroll, fullHeight && ui.fullSheetScroll, scrollProps.style]}
                        keyboardShouldPersistTaps="always"
                        contentContainerStyle={[ui.sheetContent, compact && ui.sheetContentCompact, contentStyle]}
                      >
                        {children}
                      </ScrollView>
                    )}
                  </PullToRefresh>
                ) : (
                  <ScrollView
                    key={title}
                    ref={scrollRef}
                    scrollEnabled={scrollEnabled}
                    style={[ui.sheetScroll, fullHeight && ui.fullSheetScroll]}
                    keyboardShouldPersistTaps="always"
                    contentContainerStyle={[ui.sheetContent, compact && ui.sheetContentCompact, contentStyle]}
                  >
                    {children}
                  </ScrollView>
                )
              ) : (
                <View style={fullHeight ? ui.fullSheetScroll : ui.sheetStatic}>{children}</View>
              );
              return (
                <View style={fullHeight ? ui.fullSheetBody : ui.sheetBody}>
                  {body}
                  {overlay}
                </View>
              );
            })()}
            {footer && <View style={[ui.sheetFooter, plainHeader && ui.plainSheetFooter, shortScreen && ui.sheetFooterShort]}>{footer}</View>}
          </Animated.View>
        </KeyboardAvoidingView>
        {confirming && <View style={confirmation.scrim} accessibilityViewIsModal>
          <View style={confirmation.card}>
            <View style={confirmation.icon}><Save size={24} color={colors.primary} /></View>
            <Text accessibilityRole="alert" style={[ui.label, ui.center]}>
              {alternateExit?.prompt ?? '저장하지 않고 닫을까요?'}
            </Text>
            {!alternateExit && <Text style={[ui.muted, ui.center]}>{unsavedMessage}</Text>}
            <Button title={continueLabel} onPress={cancelExit} />
            <Button title={alternateExit?.label ?? '저장 없이 닫기'} onPress={() => {
              cancelExit();
              (alternateExit?.confirm ?? close)();
            }} variant="quiet" />
          </View>
        </View>}
      </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const webDrag = Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as ViewStyle) : undefined;
const confirmation = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#00000077',
    justifyContent: 'center', alignItems: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 286, padding: 18, borderRadius: 14, gap: 10, backgroundColor: colors.white },
  icon: { alignSelf: 'center', width: 50, height: 50, marginBottom: 4, borderRadius: 25,
    backgroundColor: colors.softPink, alignItems: 'center', justifyContent: 'center' },
});

export const ui = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  buttonTarget: { minWidth: touchTarget, minHeight: touchTarget, justifyContent: 'center' },
  button: {
    minHeight: 38, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14,
    gap: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
  },
  primary: { backgroundColor: colors.primary },
  primaryPressed: { backgroundColor: colors.primaryPressed },
  outline: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  pressed: { backgroundColor: colors.pressed },
  disabled: { opacity: 0.45 },
  buttonText: { fontSize: 14, lineHeight: 19, letterSpacing: -0.2, fontFamily: fonts.strong, textAlign: 'center', flexShrink: 1 },
  dim: { opacity: 0.65 },
  iconTarget: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  iconButton: {
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
  },
  headerSpacer: { width: touchTarget },
  title: { color: colors.ink, fontSize: 24, fontFamily: fonts.strong, letterSpacing: -0.4 },
  muted: { color: colors.muted, fontFamily: fonts.body, fontSize: 13, lineHeight: 19, letterSpacing: -0.15 },
  label: { color: colors.ink, fontSize: 14, fontFamily: fonts.strong, lineHeight: 20, letterSpacing: -0.2 },
  plainTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.strong, lineHeight: 22, letterSpacing: -0.2 },
  field: { gap: 6 },
  input: {
    color: colors.ink, backgroundColor: colors.paper, minHeight: 48,
    borderRadius: 10, borderColor: colors.line, borderWidth: 1, paddingHorizontal: 13,
    paddingVertical: 11, fontSize: 15, fontFamily: fonts.body, letterSpacing: -0.15,
  },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  notice: {
    padding: 12, borderRadius: 10, backgroundColor: colors.softPink, overflow: 'hidden',
    color: colors.subInk, fontFamily: fonts.body, fontSize: 13, lineHeight: 19, letterSpacing: -0.15,
  },
  error: { backgroundColor: '#FDE8EA', color: colors.danger },
  backdrop: { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  opaqueBackdrop: { backgroundColor: colors.white },
  sheetFrame: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', justifyContent: 'flex-end' },
  sheet: { maxHeight: '94%', backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  dragTrack: { paddingTop: 8, alignItems: 'center', justifyContent: 'center', height: 22 },
  dragHandle: { width: 34, height: 4, borderRadius: 2, backgroundColor: '#D8C8CF' },
  fullSheet: { flex: 1, maxHeight: '100%', borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  fullSheetHeader: { paddingVertical: 4 },
  plainSheetHeader: { backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  plainSheetToolbar: { paddingHorizontal: 8, paddingVertical: 2, gap: 4 },
  plainSheetFooter: { backgroundColor: colors.white, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  fullSheetScroll: { flexGrow: 1, flexShrink: 1, flexBasis: 0, backgroundColor: colors.white },
  sheetBody: { flexShrink: 1, minHeight: 0, position: 'relative' },
  fullSheetBody: { flex: 1, minHeight: 0, position: 'relative' },
  sheetStatic: { backgroundColor: colors.white },
  sheetCompact: { maxHeight: '100%' },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetFooter: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingHorizontal: 18, paddingVertical: 10 },
  sheetFooterShort: { paddingVertical: 6 },
  sheetContentCompact: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  sheetHeader: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between' },
  sheetHeaderShort: { paddingTop: 2, paddingBottom: 4 },
  titleDrag: { alignSelf: 'stretch', justifyContent: 'center' },
  sheetTitle: { color: colors.ink, fontSize: 19, fontFamily: fonts.strong, letterSpacing: -0.3 },
  sheetContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 14 },
});
