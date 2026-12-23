import { useFonts } from 'expo-font';
import { ArrowLeft, Calendar, CircleUserRound, Home, Image as ImageIcon, List, Search, Settings } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { isRemoteEnabled } from './src/config/appVariant';
import { AuthScreen } from './src/features/auth/AuthScreen';
import { CalendarSettingsPopover, CoupleCalendar } from './src/features/couple-journal/calendar/CoupleCalendar';
import { CouplePair } from './src/features/couple-journal/home/CouplePair';
import { HomeProfilePopover, HomeScreen, HomeSettingsPopover } from './src/features/couple-journal/home/HomeScreen';
import { JournalModalHost, type Panel } from './src/features/couple-journal/JournalModalHost';
import { MemoBoard, type WidgetEditMode } from './src/features/couple-journal/memos/MemoBoard';
import { PhotoGallery } from './src/features/couple-journal/daylog/PhotoGallery';
import {
  defaultHomeLayout, defaultSymbolColors, makeSchedule,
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
import { defaultJournalRepository } from './src/services/repository/localJournalRepository';
import { remoteJournalRepository } from './src/services/repository/remoteJournalRepository';
import { daysBetween, localDate, upcoming, type DaylogEntry } from './src/shared/domain/model';
import { Button, colors, fonts, IconButton, Notice, touchTarget, ui, useLayout } from './src/shared/ui/ui';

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
  const { columns, height, width } = useLayout();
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
      remoteJournalRepository.reset();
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
  const [panel, setPanel] = useState<Panel>();
  const [schedule, setSchedule] = useState<Schedule>();
  const [viewing, setViewing] = useState<{ id: string; index: number; reply?: boolean }>();
  const [composing, setComposing] = useState<{ entry?: DaylogEntry }>();
  const [problem, setProblem] = useState('');
  const [sortMenu, setSortMenu] = useState(false);
  const [homeMenu, setHomeMenu] = useState(false);
  const [profileMenu, setProfileMenu] = useState(false);
  const [calendarMenu, setCalendarMenu] = useState(false);
  const [memoMenu, setMemoMenu] = useState(false);
  const [homeEditMode, setHomeEditMode] = useState<WidgetEditMode>(null);
  const [memoEditMode, setMemoEditMode] = useState<WidgetEditMode>(null);
  const [scrollTopTick, setScrollTopTick] = useState(0);
  const [homeDragging, setHomeDragging] = useState(false);
  const [randomOrder, setRandomOrder] = useState<string[]>();
  const [searchScope, setSearchScope] = useState<SearchScope>();
  const [calendarFocus, setCalendarFocus] = useState<{ date: string; revision: number }>();
  const [photoOwner, setPhotoOwner] = useState<'mine' | 'partner'>('mine');
  const [photoTab, setPhotoTab] = useState<'single' | 'together'>('single');
  const [partnerReturnTab, setPartnerReturnTab] = useState<Tab>('home');
  const [memoCategory, setMemoCategory] = useState<string>('전체');
  const [memoEditor, setMemoEditor] = useState<{ memo?: MemoNote; category?: string; pinned?: boolean }>({});

  const actions = useJournalActions({
    data,
    update,
    onError: setProblem,
    onAfterErasePhoto: () => setViewing(undefined),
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

  useEffect(() => {
    if (!isRemoteEnabled || !session) return;
    let alive = true;
    const syncPushToken = async () => {
      const deviceToken = await obtainDevicePushToken();
      if (!alive || !deviceToken || pushTokenRef.current === deviceToken.token) return;
      try {
        await daytwoApi.registerPushToken(deviceToken.token, deviceToken.platform);
        if (alive) pushTokenRef.current = deviceToken.token;
      } catch {
        // Retry automatically on next launch or foreground resume.
      }
    };
    void syncPushToken();
    const stateSub = AppState.addEventListener('change', (value) => {
      if (value === 'active') void syncPushToken();
    });
    const unsubscribePush = subscribePushResponses((route: PushRoute) => {
      void refresh();
      if (route.type === 'daylog' || route.type === 'comment') {
        setPanel(undefined);
        setSchedule(undefined);
        setPhotoOwner('mine');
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

  useEffect(() => {
    if (startupPending || loading || failed) return;
    const events = data.anniversaryReminder ? upcoming(data.firstDay, today) : [];
    const plans = data.schedules
      .filter((item) => item.reminder && item.date >= today)
      .map((item) => ({ id: item.id, title: item.title, date: item.date, time: item.allDay ? '09:00' : item.start }));
    void scheduleReminders({ events, plans, dailyDiary: false }).catch(() => setProblem('알림을 설정할 수 없어요.'));
  }, [data.schedules, data.firstDay, data.anniversaryReminder, today, startupPending, loading, failed]);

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
      if (tab === 'photos' && photoOwner === 'partner') {
        setPhotoOwner('mine');
        setPhotoTab('single');
        if (partnerReturnTab !== 'photos') setTab(partnerReturnTab);
        return true;
      }
      if (tab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [homeMenu, profileMenu, sortMenu, calendarMenu, memoMenu, tab, homeEditMode, memoEditMode, photoOwner, partnerReturnTab]);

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

  const photoOwnerIndex: PersonIndex = photoOwner === 'partner' ? partner : data.active;
  const photoRecords = useMemo(
    () =>
      photoTab === 'together'
        ? records
        : records.filter((record) => (data.authors[record.id] ?? 0) === photoOwnerIndex),
    [photoTab, records, data.authors, photoOwnerIndex],
  );

  const relativeOwner = useCallback(
    (owner: Schedule['owner']): Schedule['owner'] =>
      owner === 2 || data.active === 0 ? owner : owner === 0 ? 1 : 0,
    [data.active],
  );

  const openMemoEditor = useCallback((memo?: MemoNote, defaults?: { category?: string; pinned?: boolean }) => {
    setMemoEditor({ memo, ...defaults });
    setPanel('memo');
  }, []);

  const openAuthorGallery = useCallback((authorIndex: PersonIndex, fromTab: Tab = tab) => {
    const nextOwner = authorIndex === data.active ? 'mine' : 'partner';
    if (nextOwner === 'partner') setPartnerReturnTab(fromTab);
    setViewing(undefined);
    setPhotoOwner(nextOwner);
    setPhotoTab('single');
    setTab('photos');
  }, [data.active, tab]);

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
        remoteJournalRepository.reset();
        setSession(null);
        setTab('home');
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
  const tabBarBottom = insets.bottom + tabBarBottomGap;
  const bottomOverlayInset = tabBarBottom + tabTouchHeight + tabBarPadding * 2;
  const tabPillWidth = width < 350 ? 60 : 70;
  const tabPillHeight = width < 350 ? 46 : 48;
  const tabPillRadius = tabPillHeight / 2;
  const popoverOpen =
    (tab === 'home' && (homeMenu || profileMenu)) ||
    (tab === 'calendar' && calendarMenu) ||
    (tab === 'memo' && memoMenu);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />
      <View
        pointerEvents="none"
        style={[styles.statusBarBackdrop, { height: insets.top, backgroundColor: headerColor }]}
      />
      <View style={styles.app}>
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

        <View style={[styles.top, tab === 'home' ? styles.homeTop : height >= 700 ? styles.roomyTop : styles.compactTop]}>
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
                label={tab === 'photos' && photoOwner === 'partner' ? '이전 화면으로 돌아가기' : '홈으로 돌아가기'}
                icon={ArrowLeft}
                onPress={() => {
                  setMemoMenu(false);
                  setCalendarMenu(false);
                  if (tab === 'photos' && photoOwner === 'partner') {
                    setPhotoOwner('mine');
                    setPhotoTab('single');
                    if (partnerReturnTab !== 'photos') setTab(partnerReturnTab);
                  } else {
                    setTab('home');
                  }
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
                        : photoOwner === 'partner'
                          ? data.names[partner] || '파트너'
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

        <View testID="tab-content-area" style={[styles.body, popoverOpen && styles.bodyAboveDock]}>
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
              onOpenPartnerGallery={() => {
                setProfileMenu(false);
                openAuthorGallery(partner, 'home');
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

          {loading ? (
            <ActivityIndicator color={colors.primary} style={styles.loading} />
          ) : failed ? (
            <View style={styles.page}>
              <Notice text="저장한 기록을 불러올 수 없어요." error />
              <Button title="다시 불러오기" onPress={() => void load()} />
            </View>
          ) : tab === 'home' ? (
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
              onOpenRelationship={() => setPanel('relationship')}
              onOpenBubble={() => setPanel('bubble')}
              onOpenWardrobe={() => setPanel('wardrobe')}
              onOpenMemoBoard={() => setTab('memo')}
              onOpenMemoEditor={openMemoEditor}
              onCreateMemo={() => openMemoEditor(undefined, { pinned: true })}
              onToggleMemoItem={actions.toggleMemoItem}
              onSetMemoSize={actions.setMemoSize}
              onToggleMemoPin={actions.toggleMemoPin}
              onDropReorderMemo={(draggedId, targetId) =>
                actions.dropReorderMemo(draggedId, targetId, (m) => m.pinned, 'homeOrder')
              }
              onToggleSortMenu={() => {
                setSortMenu((prev) => !prev);
                setHomeMenu(false);
                setProfileMenu(false);
              }}
              onSortFeed={sortFeed}
              onAddRecord={() => setComposing({})}
              onOpenAuthor={(authorIndex) => openAuthorGallery(authorIndex)}
              onEditRecord={(entry) => setComposing({ entry })}
              onEraseRecord={actions.erasePhoto}
              onSaveComment={actions.saveComment}
              onDeleteComment={actions.deleteComment}
            />
          ) : tab === 'calendar' ? (
            <CoupleCalendar
              key={calendarFocus?.revision ?? 0}
              today={today}
              initialDate={calendarFocus?.date}
              schedules={data.schedules}
              palette={symbolColors}
              bottomOverlayInset={bottomOverlayInset}
              edit={setSchedule}
              add={(date) => setSchedule(makeSchedule(date))}
            />
          ) : tab === 'photos' ? (
            <PhotoGallery
              records={photoRecords}
              media={data.media}
              pair={<CouplePair data={data} owner={photoTab === 'together' ? data.active : photoOwnerIndex} fullBleed />}
              owner={photoOwner}
              tab={photoTab}
              setTab={setPhotoTab}
              bottomOverlayInset={bottomOverlayInset}
              dress={photoOwner === 'mine' || photoTab === 'together' ? () => setPanel('wardrobe') : undefined}
              open={(entry, index) => setViewing({ id: entry.id, index })}
              add={() => setComposing({})}
              scrollTopTick={tab === 'photos' ? scrollTopTick : 0}
              refreshing={refreshing}
              onRefresh={handleRefresh}
            />
          ) : (
            <MemoBoard
              memos={data.memos}
              categories={data.memoCategories ?? []}
              selectedCategory={memoCategory}
              setSelectedCategory={setMemoCategory}
              menuOpen={memoMenu}
              setMenuOpen={setMemoMenu}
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
              onCreateMemo={(category) => openMemoEditor(undefined, { category })}
              onToggleItem={actions.toggleMemoItem}
              onToggleCollapse={actions.toggleMemoCollapse}
              onDropReorder={(draggedId, targetId, category) =>
                actions.dropReorderMemo(
                  draggedId,
                  targetId,
                  (m) => category === '전체' || m.category === category,
                  'order',
                )
              }
              onResize={(memoId, size) => actions.setMemoSize(memoId, size, true)}
              onTogglePin={actions.toggleMemoPin}
              onDeleteMemo={(memoId) => void actions.deleteMemo(memoId).catch(() => setProblem('메모를 삭제할 수 없어요.'))}
            />
          )}
        </View>

        <View pointerEvents="box-none" style={[styles.tabDock, { bottom: tabBarBottom }]}>
          <View testID="bottom-navigation" accessibilityRole="tablist" style={styles.tabs}>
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
                      setPhotoOwner('mine');
                      setPhotoTab('single');
                    }
                    setTab(value);
                    setSortMenu(false);
                    setHomeMenu(false);
                    setProfileMenu(false);
                    setCalendarMenu(false);
                    setMemoMenu(false);
                  }}
                  style={styles.tab}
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
                        <Icon size={25} color={active ? colors.active : colors.ink} strokeWidth={active ? 2.2 : 1.8} />
                      </View>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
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
        onOpenAuthor={(authorIndex) => openAuthorGallery(authorIndex, tab)}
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
  const [ready, error] = useFonts({
    Pretendard: require('./assets/fonts/Pretendard-Regular.otf'),
    PretendardBold: require('./assets/fonts/Pretendard-Bold.otf'),
    PlexMono: require('./assets/fonts/IBMPlexMono-SemiBold.otf'),
  });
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
  top: { minHeight: touchTarget, paddingHorizontal: 14, alignItems: 'center', flexDirection: 'row', position: 'relative' },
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
  roomyTop: { paddingVertical: 12 },
  compactTop: { paddingVertical: 6 },
  body: { flex: 1, minHeight: 0, zIndex: 0 },
  bodyAboveDock: { zIndex: 2 },
  loading: { flex: 1, backgroundColor: colors.header, justifyContent: 'center' },
  page: { paddingHorizontal: 20, paddingBottom: 20 },
  tabDock: { position: 'absolute', left: 0, right: 0, zIndex: 1, alignItems: 'center', paddingHorizontal: 18 },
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
