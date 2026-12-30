import {
  ArrowLeftRight, Calendar, ChevronDown, ChevronLeft, ChevronRight, Heart, PenTool, Plus, SmilePlus, X,
} from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { defaultSymbolColors, scheduleTone, type PersonIndex, type Schedule, type SymbolColors } from '../coupleJournal';
import { MenuOption, PopoverCard, popoverStyles } from '../shared/MenuOption';
import { koreanHolidays, weekdayOf } from '../../../shared/domain/holidays';
import { calendarMonth, daysBetween, milestonesForRange, shiftMonth, shortDateLabel, timeLabel, type Occasion } from '../../../shared/domain/model';
import { hapticLight, hapticMedium, hapticSelection } from '../../../shared/ui/haptics';
import { Button, colors, fonts, IconButton, Sheet, touchTarget, ui, useLayout } from '../../../shared/ui/ui';
import { calendarStickers, stickerById } from './calendarStickers';
import { CoupleDatePicker, firstCalendarDate as firstDate, lastCalendarDate as lastDate } from './CoupleDatePicker';

const week = ['일', '월', '화', '수', '목', '금', '토'];
const fullWeek = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const tapeHeight = 14;

function fullDateHeader(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일 ${fullWeek[weekdayOf(date)]}`;
}

function weekTapes(days: string[], schedules: Schedule[]) {
  const first = days[0];
  const last = days[days.length - 1];
  const schedulesInWeek = schedules
    .filter((item) => item.date <= last && item.endDate >= first)
    .sort((a, b) => a.date.localeCompare(b.date) || b.endDate.localeCompare(a.endDate) || a.id.localeCompare(b.id));
  const laneEnds: number[] = [];
  return schedulesInWeek.map((item) => {
    const start = item.date <= first ? 0 : days.indexOf(item.date);
    const end = item.endDate >= last ? days.length - 1 : days.indexOf(item.endDate);
    const availableLane = laneEnds.findIndex((previousEnd) => previousEnd < start);
    const lane = availableLane < 0 ? laneEnds.length : availableLane;
    laneEnds[lane] = end;
    return { item, start, end, lane, fromPrevious: item.date < first, toNext: item.endDate > last };
  });
}

type WeekTape = ReturnType<typeof weekTapes>[number];

const CalendarWeekRow = memo(function CalendarWeekRow({
  dates,
  tapes,
  monthPrefix,
  today,
  dayHeight,
  compressed,
  shortScreen,
  visibleLanes,
  palette,
  selectedDateInWeek,
  dragStart,
  dragEnd,
  hasActiveDrag,
  holidaysByDate,
  schedulesByDate,
  milestonesByDate,
  stickers,
  onPressDay,
  onLongPressDay,
  onEditSchedule,
}: {
  dates: string[];
  tapes: WeekTape[];
  monthPrefix: string;
  today: string;
  dayHeight: number;
  compressed: boolean;
  shortScreen: boolean;
  visibleLanes: number;
  palette: SymbolColors;
  selectedDateInWeek: string | null;
  dragStart: string | null;
  dragEnd: string | null;
  hasActiveDrag: boolean;
  holidaysByDate: Map<string, string>;
  schedulesByDate: Map<string, Schedule[]>;
  milestonesByDate: Map<string, Occasion[]>;
  stickers: Record<string, string>;
  onPressDay: (date: string, hasItems: boolean, isActive: boolean) => void;
  onLongPressDay: (date: string) => void;
  onEditSchedule: (item: Schedule) => void;
}) {
  const overflow = tapes.filter(({ lane }) => lane >= visibleLanes);
  const dayDotsByCol = compressed
    ? dates.map((d, col) => ({
        tapes: tapes.filter(({ start, end }) => col >= start && col <= end),
        hasMilestone: (milestonesByDate.get(d)?.length ?? 0) > 0,
      }))
    : [];

  return (
    <View style={[styles.week, !compressed && styles.weekLine]}>
      {dates.map((date, weekday) => {
        const holiday = holidaysByDate.get(date);
        const disabled = date < firstDate || date > lastDate;
        const inDragRange = Boolean(dragStart && dragEnd && date >= dragStart && date <= dragEnd);
        const isDragStart = Boolean(dragStart && date === dragStart);
        const isDragEnd = Boolean(dragEnd && date === dragEnd);
        const active = (selectedDateInWeek === date && !hasActiveDrag) || isDragStart || isDragEnd;
        const isToday = date === today;
        const items = schedulesByDate.get(date) ?? [];
        const dayMilestones = milestonesByDate.get(date) ?? [];
        const hasItems = items.length > 0 || dayMilestones.length > 0;
        const sticker = stickerById(stickers[date]);
        return (
          <Pressable
            key={date}
            accessibilityRole="button"
            accessibilityLabel={date}
            accessibilityHint={[holiday, ...dayMilestones.map((m) => m.title), ...items.map((item) => item.title)].filter(Boolean).join(', ')}
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => onPressDay(date, hasItems, active)}
            onLongPress={() => onLongPressDay(date)}
            delayLongPress={450}
            style={({ pressed }) => [
              styles.day,
              { minHeight: dayHeight },
              inDragRange && styles.dayInDragRange,
              isDragStart && styles.dayDragStart,
              isDragEnd && styles.dayDragEnd,
              pressed && !hasActiveDrag && ui.pressed,
            ]}
          >
            <View style={styles.dayTopRow}>
              <View
                style={[
                  styles.dayNumber,
                  compressed && shortScreen && styles.dayNumberCompact,
                  isToday && !active && styles.dayToday,
                  active && styles.daySelected,
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    !date.startsWith(monthPrefix) && styles.outside,
                    (holiday || weekday === 0) && styles.holiday,
                    !holiday && weekday === 6 && styles.saturday,
                    active && styles.daySelectedText,
                  ]}
                >
                  {Number(date.slice(8))}
                </Text>
              </View>
              {sticker && (
                <Image
                  testID={`calendar-sticker-${date}`}
                  source={sticker.source}
                  resizeMode="contain"
                  style={styles.cellSticker}
                />
              )}
            </View>
            {!compressed && dayMilestones.length > 0 && (
              <View pointerEvents="none" testID={`calendar-milestone-${date}`} style={styles.milestonePill}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.milestonePillText}>
                  ♥ {dayMilestones[0].title}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
      {compressed ? (
        <View
          pointerEvents="none"
          style={[styles.compactMarkers, shortScreen && styles.compactMarkersShort]}
          testID="calendar-compact-markers"
        >
          {dayDotsByCol.map(({ tapes: colItems, hasMilestone }, col) => {
            if (!colItems.length && !hasMilestone) return null;
            return (
              <View
                key={col}
                style={[
                  styles.compactDotSlot,
                  {
                    left: `${(col * 100) / 7}%`,
                    width: `${100 / 7}%`,
                  },
                ]}
              >
                {hasMilestone && (
                  <View style={[styles.compactDot, styles.milestoneDot]} />
                )}
                {colItems.slice(0, hasMilestone ? 2 : 3).map(({ item }) => {
                  const tone = scheduleTone(item, palette);
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.compactDot,
                        { backgroundColor: tone.fill, borderColor: tone.ink },
                      ]}
                    />
                  );
                })}
              </View>
            );
          })}
        </View>
      ) : (
        <View pointerEvents="box-none" style={styles.tapes}>
          {tapes
            .filter(({ lane }) => lane < visibleLanes)
            .map(({ item, start, end, lane }) => {
              const tone = scheduleTone(item, palette);
              return (
                <View
                  key={item.id}
                  pointerEvents="box-none"
                  style={[
                    styles.tapeSlot,
                    {
                      left: `${(start * 100) / 7}%`,
                      width: `${((end - start + 1) * 100) / 7}%`,
                      top: lane * tapeHeight,
                      paddingLeft: 1.5,
                      paddingRight: 1.5,
                    },
                  ]}
                >
                  <Pressable
                    testID="schedule-tape"
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title} 일정 열기`}
                    onPress={() => onEditSchedule(item)}
                    style={({ pressed }) => [
                      styles.tape,
                      { backgroundColor: tone.fill },
                      pressed && ui.dim,
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={[styles.mark, { color: tone.ink }]}
                    >
                      {item.title}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          {overflow.length > 0 && dayHeight >= 29 + visibleLanes * tapeHeight + 12 && (
            <Text pointerEvents="none" style={[styles.overflow, { top: visibleLanes * tapeHeight }]}>
              +{overflow.length}
            </Text>
          )}
        </View>
      )}
    </View>
  );
});

export function CalendarSettingsPopover({
  active,
  onClose,
  onOpenRelationship,
  onOpenColors,
  onSwitchProfile,
}: {
  active: PersonIndex;
  onClose: () => void;
  onOpenRelationship: () => void;
  onOpenColors: () => void;
  onSwitchProfile?: () => void;
}) {
  return (
    <>
      <Pressable accessible={false} onPress={onClose} style={popoverStyles.backdrop} />
      <View style={popoverStyles.overlay}>
        <PopoverCard>
          <Text style={popoverStyles.title}>설정</Text>
          <MenuOption
            icon={Calendar}
            title="디데이 설정"
            detail="우리 이름과 처음 만난 날을 변경해요."
            onPress={onOpenRelationship}
          />
          <MenuOption
            icon={PenTool}
            title="상징 색상 변경"
            detail="우리만의 상징 색상을 정해요."
            onPress={onOpenColors}
          />
          {onSwitchProfile && (
            <>
              <View style={popoverStyles.divider} />
              <MenuOption
                icon={ArrowLeftRight}
                title={active === 1 ? '파트너 프로필로 전환' : '내 프로필로 전환'}
                detail="다른 프로필 화면으로 전환해요."
                onPress={onSwitchProfile}
              />
            </>
          )}
        </PopoverCard>
      </View>
    </>
  );
}

export const CoupleCalendar = memo(function CoupleCalendar({
  today,
  initialDate,
  firstDay = '',
  includeFirstDay = true,
  schedules,
  stickers = {},
  palette = defaultSymbolColors,
  bottomOverlayInset,
  add,
  edit,
  onSetSticker,
}: {
  today: string;
  initialDate?: string;
  firstDay?: string;
  includeFirstDay?: boolean;
  schedules: Schedule[];
  stickers?: Record<string, string>;
  palette?: SymbolColors;
  bottomOverlayInset: number;
  add: (date: string, endDate?: string) => void;
  edit: (item: Schedule) => void;
  onSetSticker?: (date: string, stickerId: string | null) => void;
}) {
  const { columns, height, shortScreen, width } = useLayout();
  const [selected, setSelected] = useState(initialDate ?? today);
  const [highlighted, setHighlighted] = useState(Boolean(initialDate));
  const [showAgenda, setShowAgenda] = useState(() =>
    Boolean(
      initialDate &&
        (schedules.some((item) => item.date <= initialDate && initialDate <= item.endDate) ||
          milestonesForRange(firstDay, initialDate, initialDate, includeFirstDay).length > 0),
    ),
  );
  const [picking, setPicking] = useState(false);
  const [pickingSticker, setPickingSticker] = useState(false);
  const [dragRange, setDragRange] = useState<{ start: string; end: string } | null>(null);
  const sheetDragY = useRef(new Animated.Value(0)).current;
  const weeksBoxRef = useRef<View>(null);
  const weeksRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const dragAnchorRef = useRef<string | null>(null);
  const dragCurrentRef = useRef<string | null>(null);
  const current = selected.slice(0, 7) + '-01';
  const year = Number(current.slice(0, 4));
  const month = Number(current.slice(5, 7));
  const days = useMemo(() => calendarMonth(current), [current]);
  const weeks = Math.ceil((weekdayOf(current) + new Date(Date.UTC(year, month, 0)).getUTCDate()) / 7);
  const visibleDays = useMemo(() => days.slice(0, weeks * 7), [days, weeks]);
  const milestonesByDate = useMemo(() => {
    const map = new Map<string, Occasion[]>();
    if (!visibleDays.length) return map;
    const list = milestonesForRange(firstDay, visibleDays[0], visibleDays[visibleDays.length - 1], includeFirstDay);
    for (const m of list) {
      const existing = map.get(m.date) ?? [];
      existing.push(m);
      map.set(m.date, existing);
    }
    return map;
  }, [firstDay, visibleDays, includeFirstDay]);
  const referenceScale = Math.min(1.05, width / 412);
  const titleInset = height >= 700 ? 12 : shortScreen ? 2 : 6;
  const compressed = showAgenda && !columns;
  const fullDayHeight = Math.max(
    touchTarget,
    Math.min((columns ? 72 : 124) * referenceScale, (height - (columns ? 128 : 284) * referenceScale - titleInset) / weeks),
  );
  const compactDayHeight = shortScreen
    ? 34
    : Math.max(46, Math.min(54, Math.floor((height * 0.44 - 102) / weeks)));
  const dayHeight = compressed ? compactDayHeight : fullDayHeight;
  const previous = shiftMonth(current, -1);
  const next = shiftMonth(current, 1);
  const entries = useMemo(
    () =>
      schedules
        .filter((item) => item.date <= selected && selected <= item.endDate)
        .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start)),
    [schedules, selected],
  );
  const holidaysByDate = useMemo(() => {
    const map = new Map<string, string>();
    const years = new Set<number>();
    for (const date of visibleDays) years.add(Number(date.slice(0, 4)));
    for (const y of years) {
      for (const [k, v] of koreanHolidays(y)) map.set(k, v);
    }
    return map;
  }, [visibleDays]);

  const schedulesByDate = useMemo(() => {
    const map = new Map<string, Schedule[]>();
    if (!visibleDays.length) return map;
    const first = visibleDays[0];
    const last = visibleDays[visibleDays.length - 1];
    const monthSchedules = schedules.filter((item) => item.date <= last && item.endDate >= first);
    for (const date of visibleDays) {
      const items = monthSchedules.filter((item) => item.date <= date && date <= item.endDate);
      if (items.length) map.set(date, items);
    }
    return map;
  }, [schedules, visibleDays]);

  const weekRows = useMemo(
    () =>
      Array.from({ length: weeks }, (_, index) => {
        const dates = days.slice(index * 7, index * 7 + 7);
        return { dates, tapes: weekTapes(dates, schedules) };
      }),
    [days, weeks, schedules],
  );

  const selectedMilestones = useMemo(() => milestonesByDate.get(selected) ?? [], [milestonesByDate, selected]);
  const selectedSticker = stickerById(stickers[selected]);
  const holidayName = (date: string) => holidaysByDate.get(date);

  useEffect(() => {
    if (showAgenda && entries.length === 0 && selectedMilestones.length === 0) {
      setShowAgenda(false);
    }
  }, [showAgenda, entries.length, selectedMilestones.length]);

  useEffect(() => {
    if (showAgenda) sheetDragY.setValue(0);
  }, [showAgenda, sheetDragY]);

  function showMonth(date: string) {
    if (date >= firstDate && date <= lastDate) {
      setSelected(date.slice(0, 7) === today.slice(0, 7) ? today : date);
      setHighlighted(false);
      setShowAgenda(false);
    }
  }

  const measureWeeksBox = useCallback(() => {
    const node = weeksBoxRef.current;
    if (!node || typeof node.measureInWindow !== 'function') return;
    node.measureInWindow((left, top, w, h) => {
      if (w > 0 && h > 0) {
        weeksRectRef.current = { left, top, width: w, height: h };
      }
    });
  }, []);

  const dragContextRef = useRef({ compressed, visibleDays, weeks, add });
  dragContextRef.current = { compressed, visibleDays, weeks, add };

  const dateAtPoint = (clientX: number, clientY: number): string | null => {
    const rect = weeksRectRef.current;
    const { visibleDays: curDays, weeks: curWeeks } = dragContextRef.current;
    if (!rect || rect.width <= 0 || rect.height <= 0 || curWeeks <= 0) return null;
    const relX = Math.max(0, Math.min(rect.width - 0.01, clientX - rect.left));
    const relY = Math.max(0, Math.min(rect.height - 0.01, clientY - rect.top));
    const col = Math.floor((relX / rect.width) * 7);
    const row = Math.floor((relY / rect.height) * curWeeks);
    const date = curDays[row * 7 + col];
    if (!date || date < firstDate || date > lastDate) return null;
    return date;
  };

  const clearDragState = () => {
    dragAnchorRef.current = null;
    dragCurrentRef.current = null;
    setDragRange(null);
  };

  const rangeDrag = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: () => {
          measureWeeksBox();
          return false;
        },
        onMoveShouldSetPanResponderCapture: (_, gesture) => {
          if (dragContextRef.current.compressed || gesture.numberActiveTouches > 1) return false;
          if (Math.hypot(gesture.dx, gesture.dy) < 10) return false;
          const startX = gesture.moveX - gesture.dx;
          const startY = gesture.moveY - gesture.dy;
          const anchor = dateAtPoint(startX, startY);
          const currentDate = dateAtPoint(gesture.moveX, gesture.moveY);
          if (!anchor || !currentDate || currentDate === anchor) return false;
          dragAnchorRef.current = anchor;
          dragCurrentRef.current = currentDate;
          return true;
        },
        onPanResponderGrant: (_, gesture) => {
          const anchor = dragAnchorRef.current ?? dateAtPoint(gesture.moveX - gesture.dx, gesture.moveY - gesture.dy);
          const currentDate = dragCurrentRef.current ?? dateAtPoint(gesture.moveX, gesture.moveY) ?? anchor;
          if (!anchor || !currentDate) return;
          dragAnchorRef.current = anchor;
          dragCurrentRef.current = currentDate;
          setDragRange({ start: anchor, end: currentDate });
          hapticSelection();
        },
        onPanResponderMove: (_, gesture) => {
          const anchor = dragAnchorRef.current;
          if (!anchor) return;
          const currentDate = dateAtPoint(gesture.moveX, gesture.moveY);
          if (currentDate && currentDate !== dragCurrentRef.current) {
            dragCurrentRef.current = currentDate;
            setDragRange({ start: anchor, end: currentDate });
            hapticSelection();
          }
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: () => {
          const anchor = dragAnchorRef.current;
          const end = dragCurrentRef.current;
          clearDragState();
          if (anchor && end && anchor !== end) {
            const [rangeStart, rangeEnd] = anchor <= end ? [anchor, end] : [end, anchor];
            hapticMedium();
            setSelected(rangeStart);
            setHighlighted(true);
            setShowAgenda(false);
            dragContextRef.current.add(rangeStart, rangeEnd);
          }
        },
        onPanResponderTerminate: () => {
          clearDragState();
        },
      }),
    [],
  );

  const orderedDragRange = dragRange
    ? dragRange.start <= dragRange.end
      ? { start: dragRange.start, end: dragRange.end }
      : { start: dragRange.end, end: dragRange.start }
    : null;
  const dragDayCount = orderedDragRange ? daysBetween(orderedDragRange.start, orderedDragRange.end) + 1 : 0;

  const dismissAgenda = () => {
    setShowAgenda(false);
    sheetDragY.setValue(0);
  };

  const sheetPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, { dy, dx }) => dy > 6 && dy > Math.abs(dx),
        onPanResponderMove: (_, { dy }) => {
          sheetDragY.setValue(Math.max(0, dy));
        },
        onPanResponderRelease: (_, { dy, vy }) => {
          if (dy >= 42 || (dy >= 18 && vy > 0.45)) {
            dismissAgenda();
          } else {
            Animated.spring(sheetDragY, {
              toValue: 0,
              speed: 24,
              bounciness: 0,
              useNativeDriver: Platform.OS !== 'web',
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(sheetDragY, {
            toValue: 0,
            speed: 24,
            bounciness: 0,
            useNativeDriver: Platform.OS !== 'web',
          }).start();
        },
      }),
    [sheetDragY],
  );

  const showAgendaRef = useRef(showAgenda);
  showAgendaRef.current = showAgenda;

  const handlePressDay = useCallback(
    (date: string, hasItems: boolean, isActive: boolean) => {
      if (hasItems) {
        setSelected(date);
        setHighlighted(true);
        setShowAgenda(true);
      } else if (isActive && !showAgendaRef.current) {
        hapticLight();
        add(date);
      } else {
        setSelected(date);
        setHighlighted(true);
        setShowAgenda(false);
      }
    },
    [add],
  );

  const handleLongPressDay = useCallback(
    (date: string) => {
      hapticMedium();
      setSelected(date);
      setHighlighted(true);
      add(date);
    },
    [add],
  );

  const visibleLanes = Math.max(1, Math.min(4, Math.floor((dayHeight - 32) / tapeHeight)));
  const monthPrefix = current.slice(0, 7);

  const grid = (
    <View style={[columns && ui.grow, compressed && styles.compressedGrid]}>
      <View style={[styles.monthLine, compressed ? styles.monthHeaderCompact : styles.monthHeader, { paddingTop: compressed ? 2 : titleInset }]} testID="calendar-month-header">
        <IconButton icon={ChevronLeft} label="이전 달" disabled={previous < firstDate} onPress={() => showMonth(previous)} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="연도와 월 선택"
          onPress={() => setPicking(true)}
          style={({ pressed }) => [styles.monthTrigger, pressed && ui.pressed]}
        >
          <View style={styles.monthTitle} testID="calendar-month-title">
            <View style={styles.monthValue}>
              <Text style={[styles.month, styles.number]}>{year}</Text>
              <Text style={styles.month}>년 </Text>
              <Text style={[styles.month, styles.number]}>{month}</Text>
              <Text style={styles.month}>월</Text>
            </View>
          </View>
          <ChevronDown size={15} color={colors.ink} />
        </Pressable>
        <IconButton icon={ChevronRight} label="다음 달" disabled={next > lastDate} onPress={() => showMonth(next)} />
      </View>

      <View style={[styles.week, styles.weekBanner]}>
        {week.map((name, index) => (
          <Text key={name} style={[styles.weekday, index === 0 && styles.holiday, index === 6 && styles.saturday]}>
            {name}
          </Text>
        ))}
      </View>

      <View
        ref={weeksBoxRef}
        testID="calendar-weeks-grid"
        onLayout={measureWeeksBox}
        style={!compressed ? webGridDragStyle : undefined}
        {...(!compressed ? rangeDrag.panHandlers : undefined)}
      >
      {weekRows.map(({ dates, tapes }) => {
        const weekFirst = dates[0];
        const weekLast = dates[dates.length - 1];
        const selectedDateInWeek =
          highlighted && !orderedDragRange && selected >= weekFirst && selected <= weekLast ? selected : null;
        const intersectsDrag = Boolean(
          orderedDragRange && orderedDragRange.start <= weekLast && orderedDragRange.end >= weekFirst,
        );
        return (
          <CalendarWeekRow
            key={weekFirst}
            dates={dates}
            tapes={tapes}
            monthPrefix={monthPrefix}
            today={today}
            dayHeight={dayHeight}
            compressed={compressed}
            shortScreen={shortScreen}
            visibleLanes={visibleLanes}
            palette={palette}
            selectedDateInWeek={selectedDateInWeek}
            dragStart={intersectsDrag ? orderedDragRange!.start : null}
            dragEnd={intersectsDrag ? orderedDragRange!.end : null}
            hasActiveDrag={Boolean(orderedDragRange)}
            holidaysByDate={holidaysByDate}
            schedulesByDate={schedulesByDate}
            milestonesByDate={milestonesByDate}
            stickers={stickers}
            onPressDay={handlePressDay}
            onLongPressDay={handleLongPressDay}
            onEditSchedule={edit}
          />
        );
      })}
      </View>
    </View>
  );

  const agendaItems = (
    <>
      <View style={[styles.agendaHeaderRow, shortScreen && styles.agendaHeaderRowShort]}>
        <View style={ui.grow}>
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.agendaDateTitle}>
            {fullDateHeader(selected)}
          </Text>
          {holidayName(selected) && (
            <Text numberOfLines={1} style={[ui.muted, styles.holiday]}>
              {holidayName(selected)}
            </Text>
          )}
        </View>
        <View style={styles.agendaHeaderActions}>
          {onSetSticker && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="날짜 스티커 선택"
              onPress={() => setPickingSticker(true)}
              style={({ pressed }) => [styles.agendaStickerBtn, shortScreen && styles.agendaStickerBtnShort, pressed && ui.pressed]}
            >
              {selectedSticker ? (
                <Image source={selectedSticker.source} resizeMode="contain" style={styles.agendaStickerIcon} />
              ) : (
                <SmilePlus size={16} color={colors.primary} strokeWidth={1.9} />
              )}
              <Text style={styles.agendaStickerText}>스티커</Text>
            </Pressable>
          )}
          {compressed && shortScreen && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="일정 추가"
              onPress={() => add(selected)}
              style={({ pressed }) => [styles.agendaAddBtn, pressed && ui.primaryPressed]}
            >
              <Plus size={16} color={colors.white} strokeWidth={2.2} />
            </Pressable>
          )}
          {columns && <IconButton label="선택일 일정 닫기" icon={X} onPress={dismissAgenda} />}
        </View>
      </View>
      {selectedMilestones.map((milestone) => (
        <View key={milestone.id} testID={`agenda-milestone-${milestone.id}`} style={styles.agendaRow}>
          <View style={styles.milestoneAgendaBadge}>
            <Heart size={11} color={colors.primary} fill={colors.primary} />
          </View>
          <View style={ui.grow}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.agendaTitle, styles.milestoneAgendaTitle]}>
              {milestone.title}
            </Text>
            <Text numberOfLines={1} style={styles.agendaSub}>
              자동 기념일
            </Text>
          </View>
        </View>
      ))}
      {entries.map((item) => {
        const tone = scheduleTone(item, palette);
        const subtitle = !item.allDay
          ? `${timeLabel(item.start)} – ${timeLabel(item.end)}${item.location ? ` · ${item.location}` : ''}`
          : item.location || '';
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={item.title}
            onPress={() => edit(item)}
            style={({ pressed }) => [styles.agendaRow, shortScreen && styles.agendaRowShort, pressed && ui.pressed]}
          >
            <View style={[styles.dot, { backgroundColor: tone.fill, borderColor: tone.ink }]} />
            <View style={ui.grow}>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.agendaTitle}>
                {item.title}
              </Text>
              {!!subtitle && (
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.agendaSub}>
                  {subtitle}
                </Text>
              )}
            </View>
            <ChevronRight size={20} color="#C4C4C4" strokeWidth={1.8} />
          </Pressable>
        );
      })}
    </>
  );

  return (
    <View style={styles.root}>
      {orderedDragRange && (
        <View pointerEvents="none" testID="calendar-drag-range-badge" style={styles.dragRangePill}>
          <Text style={styles.dragRangePillText}>
            {shortDateLabel(orderedDragRange.start).slice(3)} ~ {shortDateLabel(orderedDragRange.end).slice(3)} · {dragDayCount}일
          </Text>
        </View>
      )}
      {compressed ? (
        <View style={styles.compressedLayout}>
          {shortScreen ? (
            <ScrollView
              style={[styles.compressedTop, { maxHeight: Math.floor(Math.max(118, height * 0.42)) }]}
              showsVerticalScrollIndicator={false}
            >
              {grid}
            </ScrollView>
          ) : (
            <View style={styles.compressedTop}>{grid}</View>
          )}
          <Animated.View
            testID="calendar-agenda-sheet"
            style={[
              styles.agendaSheet,
              shortScreen && styles.agendaSheetShort,
              { transform: [{ translateY: sheetDragY }] },
            ]}
          >
            <View
              {...sheetPan.panHandlers}
              testID="calendar-agenda-handle"
              style={[styles.agendaHandleZone, shortScreen && styles.agendaHandleZoneShort, webDragStyle]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="선택일 일정 닫기"
                onPress={dismissAgenda}
                style={[styles.agendaHandleTap, shortScreen && styles.agendaHandleTapShort]}
              >
                <View style={styles.agendaHandleBar} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={[styles.agendaSheetContent, shortScreen && styles.agendaSheetContentShort, { paddingBottom: bottomOverlayInset + (shortScreen ? 16 : 80) }]}>
              {agendaItems}
            </ScrollView>
          </Animated.View>
        </View>
      ) : (
        <ScrollView
          scrollEnabled={!dragRange}
          onScrollEndDrag={measureWeeksBox}
          onMomentumScrollEnd={measureWeeksBox}
          contentContainerStyle={[styles.page, columns && showAgenda && styles.columns, { paddingBottom: bottomOverlayInset + 80 }]}
        >
          {grid}
          {showAgenda && columns && (
            <View style={[styles.agendaColumn, ui.grow]}>{agendaItems}</View>
          )}
        </ScrollView>
      )}
      {onSetSticker && !(compressed && shortScreen) && (
        <Pressable
          testID="calendar-sticker-fab"
          accessibilityRole="button"
          accessibilityLabel="스티커 추가"
          onPress={() => setPickingSticker(true)}
          style={({ pressed }) => [
            styles.stickerFab,
            shortScreen && styles.stickerFabShort,
            { bottom: bottomOverlayInset + (shortScreen ? 8 : 74) },
            pressed && ui.pressed,
          ]}
        >
          {selectedSticker ? (
            <Image source={selectedSticker.source} resizeMode="contain" style={shortScreen ? styles.stickerFabImgShort : styles.stickerFabImg} />
          ) : (
            <SmilePlus size={shortScreen ? 17 : 20} color={colors.primary} strokeWidth={1.9} />
          )}
        </Pressable>
      )}
      {!(compressed && shortScreen) && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="일정 추가"
          onPress={() => add(selected)}
          style={({ pressed }) => [
            styles.add,
            shortScreen && styles.addShort,
            { bottom: bottomOverlayInset + (shortScreen ? 8 : 16) },
            pressed && ui.primaryPressed,
          ]}
        >
          <Plus size={shortScreen ? 19 : 22} color={colors.white} strokeWidth={2} />
        </Pressable>
      )}
      {picking && (
        <CoupleDatePicker
          title="연도와 월 선택"
          date={selected}
          monthOnly
          close={() => setPicking(false)}
          choose={(value) => {
            showMonth(value);
            setPicking(false);
          }}
        />
      )}
      {pickingSticker && onSetSticker && (
        <Sheet
          title={`${shortDateLabel(selected)} 스티커`}
          close={() => setPickingSticker(false)}
          headerLeftIcon={X}
          footer={
            selectedSticker ? (
              <Button
                title="스티커 지우기"
                variant="outline"
                onPress={() => {
                  onSetSticker(selected, null);
                  setPickingSticker(false);
                }}
              />
            ) : undefined
          }
        >
          <View style={styles.stickerGrid} testID="calendar-sticker-picker">
            {calendarStickers.map((item) => {
              const active = stickers[selected] === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityLabel={`${item.label} 스티커`}
                  accessibilityState={{ checked: active }}
                  aria-checked={active}
                  onPress={() => {
                    hapticLight();
                    onSetSticker(selected, item.id);
                    setPickingSticker(false);
                  }}
                  style={({ pressed }) => [
                    styles.stickerChoice,
                    active && styles.stickerChoiceActive,
                    pressed && ui.pressed,
                  ]}
                >
                  <Image source={item.source} resizeMode="contain" style={styles.stickerChoiceImg} />
                  <Text style={[styles.stickerChoiceLabel, active && styles.stickerChoiceLabelActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Sheet>
      )}
    </View>
  );
});

const webDragStyle = Platform.OS === 'web'
  ? ({ touchAction: 'none', userSelect: 'none', cursor: 'ns-resize' } as unknown as ViewStyle)
  : undefined;

const webGridDragStyle = Platform.OS === 'web'
  ? ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle)
  : undefined;

const styles = StyleSheet.create({
  root: { flex: 1, position: 'relative' },
  page: { paddingHorizontal: 14 },
  columns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  compressedLayout: { flex: 1 },
  compressedTop: { paddingHorizontal: 14, paddingBottom: 6 },
  compressedGrid: { paddingBottom: 2 },
  monthLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, position: 'relative' },
  dragRangePill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 8,
    alignItems: 'center',
    zIndex: 25,
  },
  dragRangePillText: {
    fontFamily: fonts.strong,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.white,
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  monthHeader: { paddingBottom: 8, minHeight: 60 },
  monthHeaderCompact: { paddingBottom: 4, minHeight: 46 },
  monthTrigger: { flexShrink: 1, minHeight: touchTarget, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  monthTitle: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
  monthValue: { flexDirection: 'row', alignItems: 'center' },
  year: { ...ui.label, fontSize: 15, lineHeight: 22, marginLeft: 14 },
  month: { color: colors.headline, fontFamily: fonts.strong, fontSize: 28, lineHeight: 40, letterSpacing: -0.3 },
  number: { fontFamily: fonts.number, letterSpacing: 0 },
  week: { flexDirection: 'row', position: 'relative' },
  weekBanner: { borderRadius: 999, backgroundColor: '#FFE5F0', marginHorizontal: 4, marginBottom: 4 },
  weekLine: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  weekday: { ...ui.muted, flex: 1, textAlign: 'center', paddingVertical: 6, fontFamily: fonts.strong },
  holiday: { color: colors.danger },
  saturday: { color: '#145FBE' },
  outside: { color: '#B8B0B4' },
  day: { flex: 1, minHeight: touchTarget, minWidth: 0, paddingVertical: 2, alignItems: 'center' },
  dayInDragRange: { backgroundColor: '#FFE8F2' },
  dayDragStart: { borderTopLeftRadius: 10, borderBottomLeftRadius: 10 },
  dayDragEnd: { borderTopRightRadius: 10, borderBottomRightRadius: 10 },
  dayTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 1 },
  cellSticker: { width: 15, height: 15 },
  milestonePill: {
    marginTop: 1,
    maxWidth: '94%',
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: '#FFE5F0',
  },
  milestonePillText: {
    fontFamily: fonts.strong,
    fontSize: 8.5,
    lineHeight: 11,
    color: colors.primary,
    textAlign: 'center',
  },
  milestoneDot: {
    backgroundColor: '#FFDFED',
    borderColor: colors.primary,
  },
  dayText: { fontFamily: fonts.strong, fontSize: 13, lineHeight: 18, color: colors.ink },
  stickerFab: {
    position: 'absolute',
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: '#E9B7C9',
    justifyContent: 'center',
    alignItems: 'center',
    boxShadow: '0px 3px 10px rgba(179, 40, 89, 0.16)',
    elevation: 5,
    zIndex: 20,
  },
  stickerFabImg: { width: 24, height: 24 },
  stickerFabShort: { right: 62, width: 38, height: 38, borderRadius: 19 },
  stickerFabImgShort: { width: 20, height: 20 },
  add: {
    position: 'absolute', right: 18, width: 48, height: 48, borderRadius: 24,
    backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center',
    boxShadow: '0px 3px 10px rgba(179, 40, 89, 0.28)',
    elevation: 6,
    zIndex: 20,
  },
  addShort: { right: 14, width: 40, height: 40, borderRadius: 20 },
  dayNumber: { minWidth: 26, minHeight: 26, justifyContent: 'center', alignItems: 'center', borderRadius: 13 },
  dayNumberCompact: { minWidth: 22, minHeight: 22, borderRadius: 11 },
  dayToday: { backgroundColor: '#FFF0F6', borderWidth: 1, borderColor: '#E9B7C9' },
  daySelected: { backgroundColor: '#AD2B59' },
  daySelectedText: { color: colors.white },
  tapes: { position: 'absolute', left: 0, right: 0, top: 29, bottom: 0 },
  tapeSlot: { position: 'absolute', height: tapeHeight - 2 },
  tape: { flex: 1, justifyContent: 'center', paddingHorizontal: 3, borderRadius: 0 },
  mark: { fontSize: 9.5, fontFamily: fonts.strong, lineHeight: 11.5, letterSpacing: -0.25, includeFontPadding: false, textAlign: 'center' },
  overflow: { position: 'absolute', right: 4, ...ui.muted, fontSize: 10, lineHeight: 13 },
  compactMarkers: { position: 'absolute', left: 0, right: 0, top: 32, bottom: 0 },
  compactMarkersShort: { top: 24 },
  compactDotSlot: { position: 'absolute', top: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 3, height: 10 },
  compactDot: { width: 7, height: 7, borderRadius: 3.5, borderWidth: 1 },
  agendaSheet: {
    flex: 1,
    minHeight: 150,
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: '#DADADA',
    boxShadow: '0px -3px 12px rgba(80, 54, 64, 0.08)',
    elevation: 8,
  },
  agendaSheetShort: {
    minHeight: 104,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  agendaHandleZone: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  agendaHandleZoneShort: {
    paddingTop: 5,
    paddingBottom: 2,
  },
  agendaHandleTap: {
    paddingHorizontal: 32,
    paddingVertical: 6,
  },
  agendaHandleTapShort: {
    paddingVertical: 3,
  },
  agendaHandleBar: {
    width: 58,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E0E0E0',
  },
  agendaSheetContent: {
    paddingHorizontal: 22,
  },
  agendaSheetContentShort: {
    paddingHorizontal: 16,
  },
  agendaColumn: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingTop: 8,
    marginTop: 10,
    backgroundColor: colors.white,
  },
  agendaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 8,
    gap: 6,
  },
  agendaHeaderRowShort: {
    paddingTop: 2,
    paddingBottom: 4,
  },
  agendaHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  agendaDateTitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: '#9A9A9A',
    letterSpacing: -0.2,
  },
  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#EAEAEA',
  },
  agendaRowShort: {
    minHeight: 42,
    paddingVertical: 6,
  },
  dot: { width: 15, height: 15, borderRadius: 7.5, borderWidth: 1.2, flexShrink: 0 },
  agendaTitle: {
    fontFamily: fonts.strong,
    fontSize: 17,
    lineHeight: 23,
    color: '#2F2F2F',
    letterSpacing: -0.25,
  },
  agendaSub: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  agendaStickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E9C4D5',
    backgroundColor: '#FFF5F9',
    marginRight: 4,
  },
  agendaStickerBtnShort: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginRight: 0,
  },
  agendaAddBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agendaStickerIcon: { width: 16, height: 16 },
  agendaStickerText: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: colors.primary,
  },
  milestoneAgendaBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFE6F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  milestoneAgendaTitle: {
    color: colors.primary,
  },
  stickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  stickerChoice: {
    width: '22%',
    minWidth: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  stickerChoiceActive: {
    borderColor: colors.primary,
    backgroundColor: '#FFF0F6',
    borderWidth: 1.5,
  },
  stickerChoiceImg: { width: 36, height: 36 },
  stickerChoiceLabel: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    color: colors.subInk,
  },
  stickerChoiceLabelActive: {
    fontFamily: fonts.strong,
    color: colors.primary,
  },
});
