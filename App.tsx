import { useFonts } from 'expo-font';
import { ArrowLeft, Calendar, CircleUserRound, Home, Image as ImageIcon, List, Search, Settings } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, InteractionManager, Linking, Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { isRemoteEnabled } from './src/config/appVariant';
import { AuthScreen } from './src/features/auth/AuthScreen';
import { CalendarSettingsPopover, CoupleCalendar } from './src/features/couple-journal/calendar/CoupleCalendar';
import { CouplePair } from './src/features/couple-journal/home/CouplePair';
import { HomeSortPopover, type PopoverAnchorRect } from './src/features/couple-journal/home/HomeFeed';
import { HomeProfilePopover, HomeScreen, HomeSettingsPopover } from './src/features/couple-journal/home/HomeScreen';
import { JournalModalHost, type Panel } from './src/features/couple-journal/JournalModalHost';
import { MemoBoard, MemoSettingsPopover, type WidgetEditMode } from './src/features/couple-journal/memos/MemoBoard';
import { PhotoGallery } from './src/features/couple-journal/daylog/PhotoGallery';
import {
  defaultHomeLayout, defaultSymbolColors, getSharedOutfitSet, makeSchedule,
  type MemoNote, type PersonIndex, type Schedule, type SearchScope,
} from './src/features/couple-journal/coupleJournal';
import { useCoupleJournal } from './src/features/couple-journal/useCoupleJournal';
import { useJournalActions } from './src/features/couple-journal/useJournalActions';
import { StartupScreen } from './src/features/startup/StartupScreen';
import { daytwoApi, type AuthSession } from './src/services/api/daytwoApi';
import { signOutGoogle } from './src/services/auth/googleAuth';
import { setRemoteMediaResolver } from './src/services/media/remoteMediaResolver';
import { obtainDevicePushToken, subscribePushResponses, type PushRoute } from './src/services/push/pushNotifications';
import { scheduleReminders } from './src/services/reminders/reminders';
import { clearHomeWidgets, syncHomeWidgets } from './src/services/widgets/widgetBridge';
import { buildWidgetSnapshot, parseWidgetDeepLink } from './src/services/widgets/widgetSnapshot';
import { defaultJournalRepository } from './src/services/repository/localJournalRepository';
import { remoteJournalRepository } from './src/services/repository/remoteJournalRepository';
import { daysBetween, localDate, upcoming, type DaylogEntry } from './src/shared/domain/model';
import { Button, colors, fonts, IconButton, Notice, touchTarget, ui, useLayout } from './src/shared/ui/ui';
import { appFontAssets } from './src/shared/ui/fontAssets';

const tabs = [
  ['home', '홈', Home],
  ['calendar', '캘린더', Calendar],
  ['memo', '메모', List],
  ['photos', '데이로그', ImageIcon],
] as const;
type Tab = typeof tabs[number][0];
const tabTouchHeight = 50;
const tabBarPadding = 6;
const tabBarBottomGap = 12;
const tabBarRadius = (tabTouchHeight + tabBarPadding * 2) / 2;
const indexName = (index: PersonIndex) => (index === 0 ? '파트너' : '나');

function AppContent({ fontsReady }: { fontsReady: boolean }) {
  const { columns, height, shortScreen, width } = useLayout();
  const insets = useSafeAreaInsets();
  const lowLandscape = columns && height < 500;
  const [authReady, setAuthReady] = useState(!isRemoteEnabled);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [startupFinished, setStartupFinished] = useState(false);
  const pushTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isRemoteEnabled) return;
    let alive = true;
    daytwoApi.setUnauthorizedHandler(() => {
      pushTokenRef.current = null;
      void remoteJournalRepository.clearCache();
      remoteJournalRepository.reset();
      void clearHomeWidgets();
      setSession(null);
    });
    setRemoteMediaResolver((mediaId) => remoteJournalRepository.resolveMediaSource(mediaId));
    void daytwoApi
      .getSession()
      .catch(() => null)
      .then((stored) => {
        if (alive) setSession(stored);
      })
      .finally(() => {
        if (alive) setAuthReady(true);
      });
    return () => {
      alive = false;
      daytwoApi.setUnauthorizedHandler(undefined);
      setRemoteMediaResolver(null);
    };
  }, []);

  const repository = isRemoteEnabled ? remoteJournalRepository : defaultJournalRepository;
  const journalEnabled = !isRemoteEnabled || Boolean(session);
  const { data, loading, initialLoadComplete, refreshing, failed, load, refresh, sync, replace, update } = useCoupleJournal(repository, journalEnabled);
  const startupReady = fontsReady && authReady && (!journalEnabled || initialLoadComplete);
  const startupPending = !startupFinished && !startupReady;
  useEffect(() => {
    if (startupReady) setStartupFinished(true);
  }, [startupReady]);
  const [today, setToday] = useState(localDate);
  const [tab, setTab] = useState<Tab>('home');
  const keepAliveTabs = Platform.OS !== 'web';
  const [visitedTabs, setVisitedTabs] = useState<Record<Tab, boolean>>({
    home: true,
    calendar: false,
    memo: false,
    photos: false,
  });
  useEffect(() => {
    if (!keepAliveTabs) return;
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, [keepAliveTabs, tab]);
  const [panel, setPanel] = useState<Panel>();
  const [schedule, setSchedule] = useState<Schedule>();
  const [viewing, setViewing] = useState<{ id: string; index: number; reply?: boolean }>();
  const [composing, setComposing] = useState<{ entry?: DaylogEntry }>();
  const [problem, setProblem] = useState('');
  const [sortMenu, setSortMenu] = useState(false);
  const [sortMenuPos, setSortMenuPos] = useState<{ top: number; left: number }>({ top: 12, left: 20 });
  const [homeMenu, setHomeMenu] = useState(false);
  const [profileMenu, setProfileMenu] = useState(false);
  const [calendarMenu, setCalendarMenu] = useState(false);
  const [memoMenu, setMemoMenu] = useState(false);
  const [bodyTop, setBodyTop] = useState(touchTarget);
  const appRef = useRef<View>(null);
  const [homeEditMode, setHomeEditMode] = useState<WidgetEditMode>(null);
  const [memoEditMode, setMemoEditMode] = useState<WidgetEditMode>(null);
  const [scrollTopTick, setScrollTopTick] = useState(0);
  const [homeDragging, setHomeDragging] = useState(false);
  const [randomOrder, setRandomOrder] = useState<string[]>();
  const [searchScope, setSearchScope] = useState<SearchScope>();
  const [calendarFocus, setCalendarFocus] = useState<{ date: string; revision: number }>();
  const [photoTab, setPhotoTab] = useState<'single' | 'together'>('single');
  const [memoCategory, setMemoCategory] = useState<string>('전체');
  const [memoEditor, setMemoEditor] = useState<{ memo?: MemoNote; category?: string; pinned?: boolean }>({});

  const handleAfterErasePhoto = useCallback(() => setViewing(undefined), []);

  const actions = useJournalActions({
    data,
    update,
    onError: setProblem,
    onAfterErasePhoto: handleAfterErasePhoto,
  });

  const handleRefresh = useCallback(() => {
    setToday(localDate());
    void refresh();
  }, [refresh]);

  const lastForegroundSyncRef = useRef(0);
  useEffect(() => {
    const tick = () => setToday(localDate());
    const timer = setInterval(tick, 30_000);
    const state = AppState.addEventListener('change', (value) => {
      if (value === 'active') {
        tick();
        if (isRemoteEnabled && session && Date.now() - lastForegroundSyncRef.current >= 5_000) {
          lastForegroundSyncRef.current = Date.now();
          void sync();
        }
      }
    });
    return () => {
      clearInterval(timer);
      state.remove();
    };
  }, [session, sync]);

  const lastPushSyncRef = useRef(0);
  useEffect(() => {
    if (!isRemoteEnabled || !session) return;
    let alive = true;
    const syncPushToken = async (force = false) => {
      if (!force && pushTokenRef.current && Date.now() - lastPushSyncRef.current < 6 * 60 * 60 * 1000) return;
      const deviceToken = await obtainDevicePushToken();
      if (!alive || !deviceToken) return;
      lastPushSyncRef.current = Date.now();
      if (pushTokenRef.current === deviceToken.token) return;
      try {
        await daytwoApi.registerPushToken(deviceToken.token, deviceToken.platform);
        if (alive) pushTokenRef.current = deviceToken.token;
      } catch {
        // Retry automatically on next launch or foreground resume.
      }
    };
    void syncPushToken(true);
    const stateSub = AppState.addEventListener('change', (value) => {
      if (value === 'active') void syncPushToken(false);
    });
    const unsubscribePush = subscribePushResponses((route: PushRoute) => {
      void refresh();
      if (route.type === 'daylog' || route.type === 'comment') {
        setPanel(undefined);
        setSchedule(undefined);
        setPhotoTab('together');
        setTab('photos');
        setViewing({ id: route.daylogId, index: 0, reply: route.type === 'comment' });
      } else if (route.type === 'schedule') {
        setPanel(undefined);
        setViewing(undefined);
        setTab('calendar');
        if (route.date) {
          setCalendarFocus({ date: route.date, revision: Date.now() });
        }
      } else if (route.type === 'memo') {
        setPanel(undefined);
        setViewing(undefined);
        setMemoCategory('전체');
        setTab('memo');
      }
    });
    return () => {
      alive = false;
      stateSub.remove();
      unsubscribePush();
    };
  }, [session, refresh]);

  const lastReminderKeyRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (startupPending || loading || failed) return;
    const events = data.anniversaryReminder ? upcoming(data.firstDay, today) : [];
    const plans = data.schedules
      .filter((item) => item.reminder && item.date >= today)
      .map((item) => ({ id: item.id, title: item.title, date: item.date, time: item.allDay ? '09:00' : item.start }));
    const reminderKey = JSON.stringify({ events, plans });
    if (lastReminderKeyRef.current === reminderKey) return;
    let interactionTask: ReturnType<typeof InteractionManager.runAfterInteractions> | undefined;
    const timer = setTimeout(() => {
      const run = () => {
        lastReminderKeyRef.current = reminderKey;
        void scheduleReminders({ events, plans, dailyDiary: false }).catch(() => {
          lastReminderKeyRef.current = undefined;
          setProblem('알림을 설정할 수 없어요.');
        });
      };
      if (Platform.OS === 'web') run();
      else interactionTask = InteractionManager.runAfterInteractions(run);
    }, 320);
    return () => {
      clearTimeout(timer);
      interactionTask?.cancel();
    };
  }, [data.schedules, data.firstDay, data.anniversaryReminder, today, startupPending, loading, failed]);

  useEffect(() => {
    if (startupPending || loading || failed || !journalEnabled) return;
    let interactionTask: ReturnType<typeof InteractionManager.runAfterInteractions> | undefined;
    const timer = setTimeout(() => {
      const run = () => {
        const snapshot = buildWidgetSnapshot(data, today);
        void syncHomeWidgets(snapshot);
      };
      if (Platform.OS === 'web') run();
      else interactionTask = InteractionManager.runAfterInteractions(run);
    }, 400);
    return () => {
      clearTimeout(timer);
      interactionTask?.cancel();
    };
  }, [
    data.name,
    data.firstDay,
    data.includeFirstDay,
    data.sharedBubble,
    data.schedules,
    data.stickers,
    data.symbolColors,
    today,
    startupPending,
    loading,
    failed,
    journalEnabled,
  ]);

  useEffect(() => {
    const handleWidgetUrl = (url: string | null | undefined) => {
      const route = parseWidgetDeepLink(url);
      if (!route) return;
      setHomeMenu(false);
      setProfileMenu(false);
      setSortMenu(false);
      setCalendarMenu(false);
      setMemoMenu(false);
      setPanel(undefined);
      setSchedule(undefined);
      setViewing(undefined);
      setComposing(undefined);
      setTab(route.tab);
      if (route.tab === 'calendar' && route.date) {
        setCalendarFocus({ date: route.date, revision: Date.now() });
      }
    };

    void Linking.getInitialURL()
      .then(handleWidgetUrl)
      .catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => handleWidgetUrl(url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (homeMenu || profileMenu || sortMenu || calendarMenu || memoMenu) {
        setHomeMenu(false);
        setProfileMenu(false);
        setSortMenu(false);
        setCalendarMenu(false);
        setMemoMenu(false);
        return true;
      }
      if (tab === 'home' && homeEditMode) {
        setHomeEditMode(null);
        return true;
      }
      if (tab === 'memo' && memoEditMode) {
        setMemoEditMode(null);
        return true;
      }
      if (tab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [homeMenu, profileMenu, sortMenu, calendarMenu, memoMenu, tab, homeEditMode, memoEditMode]);

  const elapsed = data.firstDay ? daysBetween(data.firstDay, today) : 0;
  const records = useMemo(
    () => [...data.records].sort((a, b) => b.date.localeCompare(a.date)),
    [data.records],
  );
  const feed = useMemo(() => {
    if (!randomOrder) return records;
    const feedRanks = new Map(randomOrder.map((id, index) => [id, index]));
    return [...records].sort((a, b) => (feedRanks.get(a.id) ?? randomOrder.length) - (feedRanks.get(b.id) ?? randomOrder.length));
  }, [records, randomOrder]);
  const partner: PersonIndex = data.active === 0 ? 1 : 0;
  const currentName = data.names[data.active] || indexName(data.active);
  const symbolColors = data.symbolColors ?? defaultSymbolColors;
  const homeLayout = data.homeLayout ?? defaultHomeLayout;
  const activeBubble = data.sharedBubble.trim() || '글자수는 최대 20자가 좋을 것 같아요!';
  const bubbleTailSide: 'left' | 'right' = data.bubbleAuthor === data.maleSlot ? 'left' : 'right';

  const pinnedMemos = useMemo(
    () => [...data.memos].filter((memo) => memo.pinned).sort((a, b) => a.homeOrder - b.homeOrder),
    [data.memos],
  );

  const photoRecords = useMemo(
    () =>
      photoTab === 'together'
        ? records
        : records.filter((record) => (data.authors[record.id] ?? 0) === data.active),
    [photoTab, records, data.authors, data.active],
  );

  const relativeOwner = useCallback(
    (owner: Schedule['owner']): Schedule['owner'] =>
      owner === 2 || owner === 3 || data.active === 0 ? owner : owner === 0 ? 1 : 0,
    [data.active],
  );

  const openMemoEditor = useCallback((memo?: MemoNote, defaults?: { category?: string; pinned?: boolean }) => {
    setMemoEditor({ memo, ...defaults });
    setPanel('memo');
  }, []);

  const openRelationshipPanel = useCallback(() => setPanel('relationship'), []);
  const openBubblePanel = useCallback(() => setPanel('bubble'), []);
  const openWardrobePanel = useCallback(() => setPanel('wardrobe'), []);
  const openMemoBoardTab = useCallback(() => setTab('memo'), []);
  const handleCreateHomeMemo = useCallback(() => openMemoEditor(undefined, { pinned: true }), [openMemoEditor]);
  const handleCreateBoardMemo = useCallback(
    (category?: string) => openMemoEditor(undefined, { category }),
    [openMemoEditor],
  );
  const handleDropReorderHomeMemo = useCallback(
    (draggedId: string, targetId: string) =>
      actions.dropReorderMemo(draggedId, targetId, (m) => m.pinned, 'homeOrder'),
    [actions],
  );
  const handleDropReorderBoardMemo = useCallback(
    (draggedId: string, targetId: string, category: string) =>
      actions.dropReorderMemo(
        draggedId,
        targetId,
        (m) => category === '전체' || m.category === category,
        'order',
      ),
    [actions],
  );
  const handleResizeBoardMemo = useCallback(
    (memoId: string, size: MemoNote['size']) => actions.setMemoSize(memoId, size, true),
    [actions],
  );
  const handleDeleteBoardMemo = useCallback(
    (memoId: string) => void actions.deleteMemo(memoId).catch(() => setProblem('메모를 삭제할 수 없어요.')),
    [actions],
  );
  const handleAddRecord = useCallback(() => setComposing({}), []);
  const handleEditRecord = useCallback((entry: DaylogEntry) => setComposing({ entry }), []);
  const handleOpenPhoto = useCallback((entry: DaylogEntry, index: number) => setViewing({ id: entry.id, index }), []);
  const handleAddSchedule = useCallback((date: string, endDate?: string) => {
    setSchedule({
      ...makeSchedule(date),
      ...(endDate && endDate >= date ? { endDate } : {}),
    });
  }, []);
  const handleSetSticker = useCallback(
    (date: string, stickerId: string | null) => {
      void update((old) => {
        const nextStickers = { ...(old.stickers ?? {}) };
        if (stickerId) nextStickers[date] = stickerId;
        else delete nextStickers[date];
        return { ...old, stickers: nextStickers };
      }).catch(() => setProblem('스티커를 저장할 수 없어요.'));
    },
    [update],
  );

  const sharedOutfitSet = getSharedOutfitSet(data);
  const galleryPair = useMemo(
    () => <CouplePair data={data} fullBleed />,
    // Only recreate the pair element when shared outfit fields actually change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sharedOutfitSet?.male, sharedOutfitSet?.female, sharedOutfitSet?.background],
  );

  const handleToggleSortMenu = useCallback((anchor?: PopoverAnchorRect) => {
    setHomeMenu(false);
    setProfileMenu(false);
    if (sortMenu) {
      setSortMenu(false);
      return;
    }
    const openAt = (top: number, left: number) => {
      setSortMenuPos({ top, left });
      setSortMenu(true);
    };
    const appNode = appRef.current;
    if (anchor && appNode && typeof appNode.measureInWindow === 'function') {
      appNode.measureInWindow((appX, appY, appW, appH) => {
        const layerTop = appY + bodyTop;
        const layerHeight = Math.max(200, appH - bodyTop);
        const menuHeight = 132;
        const left = Math.max(12, Math.min(Math.max(12, appW - 188), anchor.x - appX));
        const belowTop = anchor.y + anchor.height - layerTop + 4;
        const top =
          belowTop + menuHeight <= layerHeight - 12
            ? Math.max(4, belowTop)
            : Math.max(4, anchor.y - layerTop - menuHeight - 4);
        openAt(top, left);
      });
    } else {
      openAt(12, 20);
    }
  }, [sortMenu, bodyTop]);

  const sortFeed = useCallback((shuffle: boolean) => {
    setSortMenu(false);
    if (!shuffle) {
      setRandomOrder(undefined);
      return;
    }
    const order = records.map(({ id }) => id);
    for (let index = order.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [order[index], order[other]] = [order[other], order[index]];
    }
    setRandomOrder(order);
  }, [records]);

  const handleLogout = useCallback(() => {
    setProfileMenu(false);
    const activeToken = pushTokenRef.current;
    pushTokenRef.current = null;
    const cleanupPush = activeToken ? daytwoApi.unregisterPushToken(activeToken).catch(() => {}) : Promise.resolve();
    void cleanupPush
      .then(() => daytwoApi.logout())
      .catch(() => {})
      .finally(() => {
        void signOutGoogle();
        void clearHomeWidgets();
        void remoteJournalRepository.clearCache();
        remoteJournalRepository.reset();
        lastReminderKeyRef.current = undefined;
        setSession(null);
        setTab('home');
        setVisitedTabs({ home: true, calendar: false, memo: false, photos: false });
      });
  }, []);

  const handleCreateInvite = useCallback(() => remoteJournalRepository.createInvite(), []);
  const handleAcceptInvite = useCallback(
    async (code: string) => {
      const joined = await remoteJournalRepository.acceptInvite(code);
      replace(joined);
    },
    [replace],
  );

  if (startupPending) {
    return <StartupScreen />;
  }

  if (isRemoteEnabled && !session) {
    return (
      <AuthScreen
        onSignedIn={(nextSession) => {
          remoteJournalRepository.reset();
          setSession(nextSession);
        }}
      />
    );
  }

  const headerColor = tab === 'home' ? colors.hero : colors.header;
  const compactDock = shortScreen && !columns;
  const activeTabTouchHeight = compactDock ? 42 : tabTouchHeight;
  const activeTabPadding = compactDock ? 4 : tabBarPadding;
  const activeTabBottomGap = compactDock ? 6 : tabBarBottomGap;
  const activeTabRadius = (activeTabTouchHeight + activeTabPadding * 2) / 2;
  const tabBarBottom = insets.bottom + activeTabBottomGap;
  const bottomOverlayInset = tabBarBottom + activeTabTouchHeight + activeTabPadding * 2;
  const tabPillWidth = compactDock ? (width < 350 ? 54 : 62) : (width < 350 ? 60 : 70);
  const tabPillHeight = compactDock ? 36 : (width < 350 ? 46 : 48);
  const tabPillRadius = tabPillHeight / 2;
  const tabIconSize = compactDock ? 21 : 25;
  const hasActivePopover =
    (tab === 'home' && (homeMenu || profileMenu || (sortMenu && feed.length > 0))) ||
    (tab === 'calendar' && calendarMenu) ||
    (tab === 'memo' && memoMenu);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />
      <View
        pointerEvents="none"
        style={[styles.statusBarBackdrop, { height: insets.top, backgroundColor: headerColor }]}
      />
      <View ref={appRef} collapsable={false} style={styles.app}>
        <View
          pointerEvents="none"
          style={[styles.gradient, { height: Math.max(touchTarget, (tab === 'home' ? 161 : 95) - insets.top) }]}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="daylogHeader" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor={headerColor} />
                <Stop offset="100%" stopColor={colors.white} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#daylogHeader)" />
          </Svg>
        </View>

        <View style={[styles.top, shortScreen && styles.shortTop, tab === 'home' ? styles.homeTop : shortScreen ? styles.shortSubTop : height >= 700 ? styles.roomyTop : styles.compactTop]}>
          {tab === 'home' ? (
            <>
              <IconButton
                label="내 프로필"
                icon={CircleUserRound}
                onPress={() => {
                  setProfileMenu((prev) => !prev);
                  setHomeMenu(false);
                  setSortMenu(false);
                }}
              />
              <IconButton
                label="홈 설정"
                icon={Settings}
                onPress={() => {
                  setHomeMenu((prev) => !prev);
                  setProfileMenu(false);
                  setSortMenu(false);
                }}
              />
            </>
          ) : (
            <>
              <IconButton
                label="홈으로 돌아가기"
                icon={ArrowLeft}
                onPress={() => {
                  setMemoMenu(false);
                  setCalendarMenu(false);
                  setTab('home');
                }}
              />
              <View style={ui.grow} />
              {(tab === 'calendar' || tab === 'photos') && (
                <View pointerEvents="none" style={styles.topCenterTitleWrap}>
                  <Text accessibilityRole="header" numberOfLines={1} ellipsizeMode="tail" style={styles.topCenterTitle}>
                    {tab === 'calendar'
                      ? '캘린더'
                      : photoTab === 'together'
                        ? '함께'
                        : data.names[data.active] || '나'}
                  </Text>
                </View>
              )}
              {(tab === 'calendar' || tab === 'photos') && (
                <IconButton
                  label={tab === 'calendar' ? '일정 검색' : '데이로그 검색'}
                  icon={Search}
                  onPress={() => setSearchScope(tab)}
                />
              )}
              {tab === 'calendar' && (
                <IconButton label="설정" icon={Settings} onPress={() => setCalendarMenu((prev) => !prev)} />
              )}
              {tab === 'memo' && (
                <IconButton
                  label="메모 위젯 설정"
                  icon={Settings}
                  onPress={() => setMemoMenu((prev) => !prev)}
                />
              )}
            </>
          )}
        </View>

        {!!problem && (
          <Pressable accessibilityRole="button" accessibilityLabel="오류 메시지 닫기" onPress={() => setProblem('')}>
            <Notice text={problem} error />
          </Pressable>
        )}

        <View
          testID="tab-content-area"
          onLayout={({ nativeEvent }) => setBodyTop(nativeEvent.layout.y)}
          style={styles.body}
        >
          {loading ? (
            <ActivityIndicator color={colors.primary} style={styles.loading} />
          ) : failed ? (
            <View style={styles.page}>
              <Notice text="저장한 기록을 불러올 수 없어요." error />
              <Button title="다시 불러오기" onPress={() => void load()} />
            </View>
          ) : (
            <>
              {(tab === 'home' || (keepAliveTabs && visitedTabs.home)) && (
                <View
                  style={[styles.tabPane, tab !== 'home' && styles.tabPaneHidden]}
                  pointerEvents={tab === 'home' ? 'auto' : 'none'}
                  accessibilityElementsHidden={tab !== 'home'}
                  importantForAccessibility={tab === 'home' ? 'auto' : 'no-hide-descendants'}
                >
                  <HomeScreen
                    data={data}
                    elapsed={elapsed}
                    activeBubble={activeBubble}
                    bubbleTailSide={bubbleTailSide}
                    pinnedMemos={pinnedMemos}
                    feed={feed}
                    symbolColors={symbolColors}
                    showFeed={homeLayout.showFeed}
                    widgetFontOffset={homeLayout.widgetFontOffset}
                    columns={columns}
                    lowLandscape={lowLandscape}
                    shortScreen={shortScreen}
                    width={width}
                    bottomOverlayInset={bottomOverlayInset}
                    homeEditMode={homeEditMode}
                    homeDragging={homeDragging}
                    randomOrder={randomOrder}
                    sortMenu={sortMenu}
                    scrollTopTick={tab === 'home' ? scrollTopTick : 0}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    onSetHomeEditMode={setHomeEditMode}
                    onSetHomeDragging={setHomeDragging}
                    onOpenRelationship={openRelationshipPanel}
                    onOpenBubble={openBubblePanel}
                    onOpenWardrobe={openWardrobePanel}
                    onOpenMemoBoard={openMemoBoardTab}
                    onOpenMemoEditor={openMemoEditor}
                    onCreateMemo={handleCreateHomeMemo}
                    onToggleMemoItem={actions.toggleMemoItem}
                    onSetMemoSize={actions.setMemoSize}
                    onToggleMemoPin={actions.toggleMemoPin}
                    onDropReorderMemo={handleDropReorderHomeMemo}
                    onToggleSortMenu={handleToggleSortMenu}
                    onAddRecord={handleAddRecord}
                    onEditRecord={handleEditRecord}
                    onEraseRecord={actions.erasePhoto}
                    onSaveComment={actions.saveComment}
                    onDeleteComment={actions.deleteComment}
                  />
                </View>
              )}
              {(tab === 'calendar' || (keepAliveTabs && visitedTabs.calendar)) && (
                <View
                  style={[styles.tabPane, tab !== 'calendar' && styles.tabPaneHidden]}
                  pointerEvents={tab === 'calendar' ? 'auto' : 'none'}
                  accessibilityElementsHidden={tab !== 'calendar'}
                  importantForAccessibility={tab === 'calendar' ? 'auto' : 'no-hide-descendants'}
                >
                  <CoupleCalendar
                    key={calendarFocus?.revision ?? 0}
                    today={today}
                    initialDate={calendarFocus?.date}
                    firstDay={data.firstDay}
                    includeFirstDay={data.includeFirstDay}
                    schedules={data.schedules}
                    stickers={data.stickers}
                    palette={symbolColors}
                    bottomOverlayInset={bottomOverlayInset}
                    edit={setSchedule}
                    add={handleAddSchedule}
                    onSetSticker={handleSetSticker}
                  />
                </View>
              )}
              {(tab === 'photos' || (keepAliveTabs && visitedTabs.photos)) && (
                <View
                  style={[styles.tabPane, tab !== 'photos' && styles.tabPaneHidden]}
                  pointerEvents={tab === 'photos' ? 'auto' : 'none'}
                  accessibilityElementsHidden={tab !== 'photos'}
                  importantForAccessibility={tab === 'photos' ? 'auto' : 'no-hide-descendants'}
                >
                  <PhotoGallery
                    records={photoRecords}
                    media={data.media}
                    pair={galleryPair}
                    tab={photoTab}
                    setTab={setPhotoTab}
                    bottomOverlayInset={bottomOverlayInset}
                    dress={openWardrobePanel}
                    open={handleOpenPhoto}
                    add={handleAddRecord}
                    scrollTopTick={tab === 'photos' ? scrollTopTick : 0}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                </View>
              )}
              {(tab === 'memo' || (keepAliveTabs && visitedTabs.memo)) && (
                <View
                  style={[styles.tabPane, tab !== 'memo' && styles.tabPaneHidden]}
                  pointerEvents={tab === 'memo' ? 'auto' : 'none'}
                  accessibilityElementsHidden={tab !== 'memo'}
                  importantForAccessibility={tab === 'memo' ? 'auto' : 'no-hide-descendants'}
                >
                  <MemoBoard
                    memos={data.memos}
                    categories={data.memoCategories ?? []}
                    selectedCategory={memoCategory}
                    setSelectedCategory={setMemoCategory}
                    editMode={memoEditMode}
                    setEditMode={setMemoEditMode}
                    widgetFontOffset={homeLayout.widgetFontOffset}
                    bottomOverlayInset={bottomOverlayInset}
                    scrollTopTick={tab === 'memo' ? scrollTopTick : 0}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    onAddCategory={actions.addMemoCategory}
                    onDeleteCategory={actions.deleteMemoCategory}
                    onOpenMemo={openMemoEditor}
                    onCreateMemo={handleCreateBoardMemo}
                    onToggleItem={actions.toggleMemoItem}
                    onToggleCollapse={actions.toggleMemoCollapse}
                    onDropReorder={handleDropReorderBoardMemo}
                    onResize={handleResizeBoardMemo}
                    onTogglePin={actions.toggleMemoPin}
                    onDeleteMemo={handleDeleteBoardMemo}
                  />
                </View>
              )}
            </>
          )}
        </View>

        <View pointerEvents="box-none" style={[styles.tabDock, { bottom: tabBarBottom }]}>
          <View
            testID="bottom-navigation"
            accessibilityRole="tablist"
            style={[styles.tabs, { paddingVertical: activeTabPadding, borderRadius: activeTabRadius }]}
          >
            {tabs.map(([value, title, Icon]) => {
              const active = value === tab;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="tab"
                  accessibilityLabel={title}
                  accessibilityState={{ selected: active }}
                  aria-selected={active}
                  onPress={() => {
                    if (value === tab) {
                      if (value === 'calendar') {
                        setCalendarFocus((previous) => ({ date: today, revision: (previous?.revision ?? 0) + 1 }));
                      } else {
                        setScrollTopTick((n) => n + 1);
                      }
                      return;
                    }
                    if (value === 'photos') {
                      setPhotoTab('single');
                    }
                    setTab(value);
                    setSortMenu(false);
                    setHomeMenu(false);
                    setProfileMenu(false);
                    setCalendarMenu(false);
                    setMemoMenu(false);
                  }}
                  style={[styles.tab, { minHeight: activeTabTouchHeight }]}
                >
                  {({ pressed }) => (
                    <View
                      testID={active ? 'active-tab-icon' : undefined}
                      style={[styles.tabIcon, { width: tabPillWidth, height: tabPillHeight }]}
                    >
                      {(active || pressed) && (
                        <Svg
                          accessible={false}
                          pointerEvents="none"
                          width={tabPillWidth}
                          height={tabPillHeight}
                          viewBox={`0 0 ${tabPillWidth} ${tabPillHeight}`}
                          style={styles.tabHighlight}
                        >
                          <Rect
                            x={0}
                            y={0}
                            width={tabPillWidth}
                            height={tabPillHeight}
                            rx={tabPillRadius}
                            ry={tabPillRadius}
                            fill={pressed ? colors.pressed : colors.tabs}
                          />
                        </Svg>
                      )}
                      <View pointerEvents="none" style={styles.tabIconGlyph}>
                        <Icon size={tabIconSize} color={active ? colors.active : colors.ink} strokeWidth={active ? 2.2 : 1.8} />
                      </View>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        {hasActivePopover && (
          <View testID="popover-overlay-layer" pointerEvents="box-none" style={[styles.popoverLayer, { top: bodyTop }]}>
            {homeMenu && tab === 'home' && (
              <HomeSettingsPopover
                homeEditMode={homeEditMode}
                showFeed={homeLayout.showFeed}
                widgetFontOffset={homeLayout.widgetFontOffset}
                onClose={() => setHomeMenu(false)}
                onToggleEditMode={(mode) => {
                  setHomeMenu(false);
                  setHomeEditMode((prev) => (prev === mode ? null : mode));
                }}
                onToggleFeed={() => {
                  setHomeMenu(false);
                  void update((old) => ({
                    ...old,
                    homeLayout: { ...old.homeLayout, showFeed: !old.homeLayout.showFeed },
                  })).catch(() => setProblem('홈 설정을 저장할 수 없어요.'));
                }}
                onChangeWidgetFontOffset={(widgetFontOffset) => {
                  void update((old) => ({
                    ...old,
                    homeLayout: { ...old.homeLayout, widgetFontOffset },
                  })).catch(() => setProblem('홈 설정을 저장할 수 없어요.'));
                }}
                onOpenMemoBoard={() => {
                  setHomeMenu(false);
                  setTab('memo');
                }}
                onOpenRelationship={() => {
                  setHomeMenu(false);
                  setPanel('relationship');
                }}
              />
            )}

            {profileMenu && tab === 'home' && (
              <HomeProfilePopover
                active={data.active}
                partnerConnected={data.partnerConnected}
                onClose={() => setProfileMenu(false)}
                onEditName={() => {
                  setProfileMenu(false);
                  setPanel('profile');
                }}
                onOpenColors={() => {
                  setProfileMenu(false);
                  setPanel('colors');
                }}
                onOpenPartnerInvite={() => {
                  setProfileMenu(false);
                  setPanel('partnerInvite');
                }}
                onOpenHelp={() => {
                  setProfileMenu(false);
                  setPanel('help');
                }}
                onSwitchProfile={
                  isRemoteEnabled
                    ? undefined
                    : () => {
                        setProfileMenu(false);
                        void update((old) => ({ ...old, active: old.active === 0 ? 1 : 0 })).catch(() =>
                          setProblem('프로필을 전환할 수 없어요.'),
                        );
                      }
                }
                onLogout={isRemoteEnabled ? handleLogout : undefined}
              />
            )}

            {sortMenu && tab === 'home' && feed.length > 0 && (
              <HomeSortPopover
                randomOrder={randomOrder}
                top={sortMenuPos.top}
                left={sortMenuPos.left}
                onClose={() => setSortMenu(false)}
                onSortFeed={sortFeed}
              />
            )}

            {calendarMenu && tab === 'calendar' && (
              <CalendarSettingsPopover
                active={data.active}
                onClose={() => setCalendarMenu(false)}
                onOpenRelationship={() => {
                  setCalendarMenu(false);
                  setPanel('relationship');
                }}
                onOpenColors={() => {
                  setCalendarMenu(false);
                  setPanel('colors');
                }}
                onSwitchProfile={
                  isRemoteEnabled
                    ? undefined
                    : () => {
                        setCalendarMenu(false);
                        void update((old) => ({ ...old, active: old.active === 0 ? 1 : 0 })).catch(() =>
                          setProblem('프로필을 전환할 수 없어요.'),
                        );
                      }
                }
              />
            )}

            {memoMenu && tab === 'memo' && (
              <MemoSettingsPopover
                editMode={memoEditMode}
                onClose={() => setMemoMenu(false)}
                onSelectMode={(mode) => {
                  setMemoMenu(false);
                  setMemoEditMode((prev) => (prev === mode ? null : mode));
                }}
              />
            )}
          </View>
        )}
      </View>

      <JournalModalHost
        data={data}
        today={today}
        panel={panel}
        setPanel={setPanel}
        schedule={schedule}
        setSchedule={setSchedule}
        viewing={viewing}
        setViewing={setViewing}
        composing={composing}
        setComposing={setComposing}
        searchScope={searchScope}
        setSearchScope={setSearchScope}
        memoDraft={memoEditor.memo}
        memoCreateCategory={memoEditor.category}
        memoCreatePinned={memoEditor.pinned}
        partner={partner}
        currentName={currentName}
        symbolColors={symbolColors}
        records={records}
        detailEntries={tab === 'photos' ? photoRecords : feed}
        relativeOwner={relativeOwner}
        update={update}
        onError={setProblem}
        onFocusCalendarDate={(date) =>
          setCalendarFocus((previous) => ({ date, revision: (previous?.revision ?? 0) + 1 }))
        }
        onAddMemoCategory={actions.addMemoCategory}
        onSaveMemo={actions.saveMemo}
        onDeleteMemo={actions.deleteMemo}
        onSaveComment={actions.saveComment}
        onDeleteComment={actions.deleteComment}
        onSavePhoto={actions.savePhoto}
        onErasePhoto={actions.erasePhoto}
        onCreateInvite={isRemoteEnabled ? handleCreateInvite : undefined}
        onAcceptInvite={isRemoteEnabled ? handleAcceptInvite : undefined}
        refreshing={refreshing}
        onRefresh={handleRefresh}
      />
    </SafeAreaView>
  );
}

export default function App() {
  const [ready, error] = useFonts(appFontAssets);
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppContent fontsReady={ready || Boolean(error)} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.white },
  statusBarBackdrop: { position: 'absolute', top: 0, left: 0, right: 0 },
  app: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', backgroundColor: colors.white },
  gradient: { position: 'absolute', top: 0, left: 0, right: 0 },
  top: { minHeight: touchTarget, paddingHorizontal: 14, alignItems: 'center', flexDirection: 'row', position: 'relative', zIndex: 5 },
  topCenterTitleWrap: {
    position: 'absolute',
    left: 96,
    right: 96,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCenterTitle: {
    fontFamily: fonts.strong,
    fontSize: 17,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  homeTop: { justifyContent: 'flex-end', alignItems: 'center', paddingEnd: 8 },
  shortTop: { minHeight: 40 },
  shortSubTop: { paddingVertical: 2 },
  roomyTop: { paddingVertical: 12 },
  compactTop: { paddingVertical: 6 },
  body: { flex: 1, minHeight: 0, zIndex: 0 },
  tabPane: { flex: 1, minHeight: 0 },
  tabPaneHidden: { display: 'none' },
  popoverLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    elevation: 20,
  },
  loading: { flex: 1, backgroundColor: colors.header, justifyContent: 'center' },
  page: { paddingHorizontal: 20, paddingBottom: 20 },
  tabDock: { position: 'absolute', left: 0, right: 0, zIndex: 10, alignItems: 'center', paddingHorizontal: 18 },
  tabs: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 354,
    paddingHorizontal: 8,
    paddingVertical: tabBarPadding,
    borderRadius: tabBarRadius,
    backgroundColor: colors.white,
    boxShadow: '2px 2px 6px rgba(0, 0, 0, 0.18), -1px -1px 4px rgba(0, 0, 0, 0.08)',
    elevation: 6,
  },
  tab: { flex: 1, minHeight: tabTouchHeight, alignItems: 'center', justifyContent: 'center' },
  tabIcon: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  tabHighlight: { position: 'absolute', top: 0, left: 0, zIndex: 0 },
  tabIconGlyph: { position: 'relative', zIndex: 1 },
});
