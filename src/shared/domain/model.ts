export type DaylogEntry = {
  id: string;
  version: number;
  date: string;
  note: string;
  location: string;
  media: string[];
};

export type AvatarKit = 'female' | 'male';
export type StudioAvatarLook = {
  kit?: AvatarKit;
  studio: {
    bang?: string | null;
    side?: string | null;
    hat?: string | null;
    eye: string;
    brow?: string | null;
    mouth: string;
    blush?: string | null;
    top?: string | null;
    bottom?: string | null;
    outfit?: string | null;
    shoe?: string | null;
    accessory?: string | null;
  };
};
export type AvatarLook = StudioAvatarLook;

export const dayMs = 86_400_000;

export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dateTime(value: string) {
  return Date.parse(value + 'T00:00:00.000Z');
}

export function validDate(value: string) {
  const time = dateTime(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === value;
}

export function dateLabel(date: string) {
  return date.replace(/-/g, '. ');
}

export function shortDateLabel(date: string) {
  const [year, month, day] = date.split('-');
  return `${year.slice(2)}.${Number(month)}.${Number(day)}`;
}

export function timeLabel(time: string) {
  const [rawHour, minute] = time.split(':').map(Number);
  if (!Number.isFinite(rawHour) || !Number.isFinite(minute)) return time;
  const period = rawHour < 12 ? '오전' : '오후';
  const hour = rawHour % 12 || 12;
  return `${period} ${hour}:${String(minute).padStart(2, '0')}`;
}

export function dateInput(value: string) {
  const full = value.trim().match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/);
  if (full && /[^0-9-]/.test(value.trim())) {
    return [full[1], full[2].padStart(2, '0'), full[3].padStart(2, '0')].join('-');
  }
  const digits = value.replace(/[^0-9]/g, '').slice(0, 8);
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)].filter(Boolean).join('-');
}

export function daysBetween(from: string, to: string) {
  return Math.round((dateTime(to) - dateTime(from)) / dayMs);
}

export function plusDays(date: string, days: number) {
  return new Date(dateTime(date) + days * dayMs).toISOString().slice(0, 10);
}

export function anniversaryIn(date: string, year: number) {
  const candidate = String(year) + date.slice(4);
  return validDate(candidate) ? candidate : String(year) + '-02-28';
}

export type Occasion = { id: string; title: string; date: string };

export function upcoming(start: string, today: string, includeFirstDay = true) {
  const year = Number(today.slice(0, 4));
  const entries: Occasion[] = [];
  if (start && validDate(start)) {
    const offset = includeFirstDay ? 1 : 0;
    const elapsed = Math.max(1, daysBetween(start, today) + offset);
    if (elapsed <= 50) {
      entries.push({ id: 'days-50', title: '함께한 지 50일', date: plusDays(start, 50 - offset) });
    }
    const firstHundred = Math.ceil(elapsed / 100) * 100;
    for (let i = 0; i < 10; i++) {
      const days = firstHundred + i * 100;
      entries.push({ id: `days-${days}`, title: `함께한 지 ${days}일`, date: plusDays(start, days - offset) });
    }
    let anniversaryYear = Math.max(year, Number(start.slice(0, 4)) + 1);
    if (anniversaryIn(start, anniversaryYear) < today) anniversaryYear++;
    for (let i = 0; i < 5; i++) {
      const targetYear = anniversaryYear + i;
      entries.push({
        id: `year-${targetYear}`,
        title: `${targetYear - Number(start.slice(0, 4))}주년`,
        date: anniversaryIn(start, targetYear),
      });
    }
  }
  return entries
    .filter(({ date }) => date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function milestonesForRange(
  start: string,
  rangeStart: string,
  rangeEnd: string,
  includeFirstDay = true,
): Occasion[] {
  if (!start || !validDate(start) || !validDate(rangeStart) || !validDate(rangeEnd) || rangeEnd < rangeStart) {
    return [];
  }
  const offset = includeFirstDay ? 1 : 0;
  const entries: Occasion[] = [];

  if (start >= rangeStart && start <= rangeEnd) {
    entries.push({ id: 'first-day', title: '처음 만난 날', date: start });
  }

  const day50 = plusDays(start, 50 - offset);
  if (day50 >= rangeStart && day50 <= rangeEnd) {
    entries.push({ id: 'days-50', title: '50일', date: day50 });
  }

  const minCount = daysBetween(start, rangeStart) + offset;
  const maxCount = daysBetween(start, rangeEnd) + offset;
  const firstK = Math.max(1, Math.ceil(minCount / 100));
  const lastK = Math.floor(maxCount / 100);
  for (let k = firstK; k <= lastK; k++) {
    const days = k * 100;
    const date = plusDays(start, days - offset);
    if (date >= rangeStart && date <= rangeEnd) {
      entries.push({ id: `days-${days}`, title: `${days}일`, date });
    }
  }

  const startYear = Number(start.slice(0, 4));
  const yStart = Math.max(startYear + 1, Number(rangeStart.slice(0, 4)));
  const yEnd = Number(rangeEnd.slice(0, 4));
  for (let y = yStart; y <= yEnd; y++) {
    const date = anniversaryIn(start, y);
    if (date >= rangeStart && date <= rangeEnd) {
      entries.push({ id: `year-${y}`, title: `${y - startYear}주년`, date });
    }
  }

  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function makeDaylogDraft(today: string): Omit<DaylogEntry, 'id' | 'version'> {
  return { date: today, note: '', location: '', media: [] };
}

export function calendarMonth(first: string) {
  const month = new Date(dateTime(first));
  const start = plusDays(first, -month.getUTCDay());
  return Array.from({ length: 42 }, (_, index) => plusDays(start, index));
}

export function shiftMonth(first: string, offset: number) {
  const month = new Date(dateTime(first));
  month.setUTCMonth(month.getUTCMonth() + offset, 1);
  return month.toISOString().slice(0, 10);
}
