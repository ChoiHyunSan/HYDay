import {
  defaultSymbolColors,
  scheduleTone,
  type CoupleJournal,
} from '../../features/couple-journal/coupleJournal';
import { koreanHolidays } from '../../shared/domain/holidays';
import { plusDays, validDate } from '../../shared/domain/model';
import {
  WIDGET_SCHEMA_VERSION,
  type WidgetRoute,
  type WidgetScheduleItem,
  type WidgetSnapshot,
} from './widgetTypes';

const MAX_WIDGET_SCHEDULES = 180;
const MAX_WIDGET_STICKERS = 180;

export function buildWidgetSnapshot(journal: CoupleJournal, today: string): WidgetSnapshot {
  const safeToday = validDate(today) ? today : '2026-01-01';
  const windowStart = plusDays(safeToday, -120);
  const windowEnd = plusDays(safeToday, 240);
  const palette = journal.symbolColors ?? defaultSymbolColors;

  const schedules: WidgetScheduleItem[] = journal.schedules
    .filter((item) => {
      if (!validDate(item.date)) return false;
      const end = validDate(item.endDate) && item.endDate >= item.date ? item.endDate : item.date;
      return end >= windowStart && item.date <= windowEnd;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .slice(0, MAX_WIDGET_SCHEDULES)
    .map((item) => {
      const tone = scheduleTone(item, palette);
      const endDate = validDate(item.endDate) && item.endDate >= item.date ? item.endDate : item.date;
      return {
        id: item.id,
        title: item.title.trim(),
        date: item.date,
        endDate,
        fill: tone.fill,
        ink: tone.ink,
      };
    });

  const stickers: Record<string, string> = {};
  const stickerEntries = Object.entries(journal.stickers ?? {})
    .filter(([date, id]) => validDate(date) && typeof id === 'string' && id.trim().length > 0 && date >= windowStart && date <= windowEnd)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, MAX_WIDGET_STICKERS);
  for (const [date, id] of stickerEntries) {
    stickers[date] = id.trim();
  }

  const baseYear = Number(safeToday.slice(0, 4));
  const holidays: Record<string, string> = {};
  for (const year of [baseYear - 1, baseYear, baseYear + 1]) {
    for (const [date, label] of koreanHolidays(year).entries()) {
      holidays[date] = label;
    }
  }

  return {
    schemaVersion: WIDGET_SCHEMA_VERSION,
    coupleName: journal.name.trim() || '우리의 디데이',
    firstDay: validDate(journal.firstDay) ? journal.firstDay : '',
    includeFirstDay: journal.includeFirstDay !== false,
    sharedBubble: journal.sharedBubble.trim(),
    schedules,
    stickers,
    holidays,
  };
}

export function parseWidgetDeepLink(url: string | null | undefined): WidgetRoute | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const match = /^(?:hyday|hyday-demo):\/\/([^/?#]+)(?:\/([^?#]*))?(?:\?([^#]*))?/i.exec(trimmed);
  if (!match) return null;
  const host = match[1].toLowerCase();
  const pathSegment = (match[2] ?? '').trim().toLowerCase();
  const query = match[3] ?? '';

  if (host === 'home' || (host === 'widget' && pathSegment === 'home')) {
    return { tab: 'home' };
  }
  if (host === 'calendar' || (host === 'widget' && pathSegment === 'calendar')) {
    const params = new URLSearchParams(query);
    const dateParam = params.get('date') ?? '';
    return validDate(dateParam) ? { tab: 'calendar', date: dateParam } : { tab: 'calendar' };
  }
  return null;
}
