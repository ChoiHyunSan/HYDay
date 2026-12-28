import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../../shared/domain/model' && context.parentURL?.endsWith('/coupleJournal.ts')) {
      return next('../../shared/domain/model.ts', context);
    }
    return next(specifier, context);
  },
});

import {
  anniversaryIn, calendarMonth, dateInput, dateLabel, dateTime,
  daysBetween, localDate, makeDaylogDraft, milestonesForRange, plusDays,
  shiftMonth, shortDateLabel, timeLabel, upcoming, validDate,
} from '../src/shared/domain/model.ts';
const {
  bubbleMaxLength, clampWidgetHeight, defaultHomeLayout, defaultOtherScheduleColor, defaultSymbolColors, emptyCoupleJournal,
  makeMemoDraft, makeSchedule, moveMemoToTarget, nextWidgetSize, normalizeJournal, normalizeWidgetFontOffset, reorderMemo,
  scheduleTone, seedCoupleJournal, snapWidgetSize, symbolPalette, widgetHeights, widgetMaxHeight, widgetMinHeight,
} = await import('../src/features/couple-journal/coupleJournal.ts');
import { assetMime, assetName, mediaMax } from '../src/services/media/media-types.ts';
import { koreanHolidays, weekdayOf } from '../src/shared/domain/holidays.ts';

test('Korean calendar marks observed holidays and retains their original dates', () => {
  const holidays2026 = koreanHolidays(2026);
  assert.equal(holidays2026.get('2026-02-17'), '설날');
  assert.equal(holidays2026.get('2026-03-02'), '대체공휴일');
  assert.equal(holidays2026.get('2026-05-01'), '노동절');
  assert.equal(holidays2026.get('2026-06-03'), '전국동시지방선거');
  assert.equal(holidays2026.get('2026-07-17'), '제헌절');
  assert.equal(holidays2026.get('2026-09-26'), '추석');
  assert.equal(holidays2026.has('2026-09-28'), false);
  const holidays2027 = koreanHolidays(2027);
  assert.equal(holidays2027.get('2027-02-09'), '대체공휴일');
  assert.equal(holidays2027.get('2027-07-19'), '대체공휴일');
  assert.equal(koreanHolidays(2025).get('2025-05-06'), '대체공휴일');
  assert.equal(weekdayOf('2027-02-06'), 6);
  assert.equal(weekdayOf('2027-02-07'), 0);
  assert.equal(koreanHolidays(1900).size, 0);
});

test('civil dates, short labels, time labels and month grids remain stable', () => {
  assert.equal(localDate(new Date(2026, 0, 2, 23, 59)), '2026-01-02');
  assert.match(localDate(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(dateTime('2026-01-01'), Date.UTC(2026, 0, 1));
  assert.equal(dateInput('2026년 8월 27일'), '2026-08-27');
  assert.equal(dateInput('20260827123'), '2026-08-27');
  assert.equal(dateInput('2026-08'), '2026-08');
  assert.equal(dateInput(''), '');
  assert.equal(dateLabel('2026-08-27'), '2026. 08. 27');
  assert.equal(shortDateLabel('2026-12-08'), '26.12.8');
  assert.equal(timeLabel('00:05'), '오전 12:05');
  assert.equal(timeLabel('09:30'), '오전 9:30');
  assert.equal(timeLabel('12:00'), '오후 12:00');
  assert.equal(timeLabel('18:15'), '오후 6:15');
  assert.equal(timeLabel('bad'), 'bad');
  assert.equal(validDate('2024-02-29'), true);
  assert.equal(validDate('2025-02-29'), false);
  assert.equal(validDate('2026-14-01'), false);
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2);
  assert.equal(daysBetween('2026-03-09', '2026-03-07'), -2);
  assert.equal(plusDays('2024-02-28', 1), '2024-02-29');
  assert.equal(anniversaryIn('2024-02-29', 2027), '2027-02-28');
  assert.equal(anniversaryIn('2024-02-29', 2028), '2028-02-29');
  assert.equal(shiftMonth('2026-12-01', 1), '2027-01-01');
  assert.equal(shiftMonth('2026-01-01', -1), '2025-12-01');
  assert.equal(calendarMonth('2026-12-01')[0], '2026-11-29');
  assert.equal(calendarMonth('2026-12-01').at(-1), '2027-01-09');
  assert.equal(makeDaylogDraft('2026-12-10').date, '2026-12-10');
  assert.equal('title' in makeDaylogDraft('2026-12-10'), false);
  assert.equal('mood' in makeDaylogDraft('2026-12-10'), false);
});

test('upcoming milestones calculate 100-day intervals and annual anniversaries', () => {
  const today = '2026-12-06';
  const result = upcoming('2026-04-03', today);
  assert.equal(result.length, 15);
  assert.equal(result.find(({ id }) => id === 'days-300')?.date, '2027-01-27');
  assert.equal(result.find(({ id }) => id === 'days-1200')?.date, '2029-07-15');
  assert.equal(result.find(({ id }) => id === 'year-2027')?.date, '2027-04-03');
  assert.equal(result.find(({ id }) => id === 'year-2031')?.date, '2031-04-03');
  // Early couples (<50 days) also receive 50일 milestone (16 items) and honor includeFirstDay=false
  const early = upcoming('2026-11-20', today, true);
  assert.equal(early.length, 16);
  assert.equal(early[0].id, 'days-50');
  assert.equal(early[0].date, '2027-01-08');
  const earlyZeroBased = upcoming('2026-11-20', today, false);
  assert.equal(earlyZeroBased[0].date, '2027-01-09');
  assert.deepEqual(upcoming('', today), []);
  assert.deepEqual(upcoming('bad date', today), []);
  assert.equal(upcoming('2024-12-03', today).find(({ id }) => id.startsWith('year'))?.date, '2027-12-03');

  // Calendar range milestone calculation (firstDay, 50일, 100일 multiples, annual anniversaries)
  const dec2026 = milestonesForRange('2026-06-13', '2026-11-29', '2027-01-09', true);
  assert.deepEqual(dec2026, [{ id: 'days-200', title: '200일', date: '2026-12-29' }]);
  const firstTwoMonths = milestonesForRange('2026-06-13', '2026-06-01', '2026-08-31', true);
  assert.deepEqual(firstTwoMonths, [
    { id: 'first-day', title: '처음 만난 날', date: '2026-06-13' },
    { id: 'days-50', title: '50일', date: '2026-08-01' },
  ]);
  const oneYear = milestonesForRange('2026-06-13', '2027-06-01', '2027-06-30', false);
  assert.equal(oneYear.some((m) => m.title === '1주년' && m.date === '2027-06-13'), true);
  assert.deepEqual(milestonesForRange('', '2026-12-01', '2026-12-31'), []);
  assert.deepEqual(milestonesForRange('2026-06-13', '2026-12-31', '2026-12-01'), []);
});

test('DayTwo journal normalization, widget ordering, sizing, and seeding stay consistent', () => {
  const seeded = seedCoupleJournal('2026-12-09');
  assert.equal(seeded.memos.filter((m) => m.pinned).length, 2);
  assert.equal(seeded.schedules.length, 5);
  assert.equal(seeded.records.length, 5);
  assert.deepEqual(seeded.memoCategories, ['요리']);
  assert.deepEqual(seeded.outfitSets, {});
  assert.deepEqual(seeded.homeLayout, defaultHomeLayout);
  assert.deepEqual(seeded.symbolColors, defaultSymbolColors);
  assert.deepEqual(defaultSymbolColors, [1, 0, 2]);

  assert.equal(nextWidgetSize('sm'), 'md');
  assert.equal(nextWidgetSize('md'), 'lg');
  assert.equal(nextWidgetSize('lg'), 'sm');

  const draft = makeMemoDraft(2, 0);
  assert.equal(draft.size, 'md');
  assert.equal(draft.background, '#FFFFFF');
  assert.equal(makeSchedule('2026-12-10').endDate, '2026-12-10');

  assert.equal(clampWidgetHeight(20), widgetMinHeight);
  assert.equal(clampWidgetHeight(999), widgetMaxHeight);
  assert.equal(clampWidgetHeight(120), 120);
  assert.equal(snapWidgetSize(46), 'sm');
  assert.equal(snapWidgetSize(100), 'md');
  assert.equal(snapWidgetSize(154), 'lg');
  assert.equal(widgetHeights.sm + 8 + widgetHeights.md, widgetHeights.lg);

  const reordered = reorderMemo(seeded.memos, 'memo-sauce', -1, (m) => m.pinned, 'homeOrder');
  assert.equal(reordered.find((m) => m.id === 'memo-sauce')?.homeOrder, 0);
  assert.equal(reordered.find((m) => m.id === 'memo-movies')?.homeOrder, 1);
  // Home sort must stay independent from Memo Board sort (`order`)
  assert.equal(reordered.find((m) => m.id === 'memo-movies')?.order, 0);
  assert.equal(reordered.find((m) => m.id === 'memo-sauce')?.order, 1);
  assert.equal(moveMemoToTarget(seeded.memos, 'memo-movies', 'memo-movies').length, seeded.memos.length);
  assert.equal(moveMemoToTarget(seeded.memos, 'missing', 'memo-movies').length, seeded.memos.length);
  const dragged = moveMemoToTarget(seeded.memos, 'memo-bucket', 'memo-movies', (m) => m.owner === 2, 'order');
  assert.equal(dragged[0].id, 'memo-bucket');
  assert.equal(dragged.find((m) => m.id === 'memo-movies')?.homeOrder, 0);
  assert.equal(reorderMemo(seeded.memos, 'missing', -1).length, seeded.memos.length);
  assert.equal(reorderMemo(seeded.memos, 'memo-movies', -1, (m) => m.pinned).find((m) => m.id === 'memo-movies')?.order, 0);

  const normalized = normalizeJournal({
    active: 0,
    names: ['A', 'B'],
    bubbles: ['a'.repeat(30), '안녕'],
    symbolColors: [2, 3, 4],
    homeLayout: { showFeed: false },
    looks: { 0: undefined },
    backgrounds: { 0: '#FFF0F6' },
    records: [
      { id: 'r1', version: 2, date: '2026-12-08', title: '이전 제목', note: '본문 내용', location: '서울', media: ['img1', 42] },
      { id: '', title: '제목만 있음', note: '', media: null },
      { id: 'r3', version: 1, date: '2026-12-09', title: '중복', note: '중복\n이어쓰기', location: '', media: [] },
    ],
    authors: { r1: 0 },
    comments: { r1: [] },
    media: { img1: 'image/png' },
    memoCategories: ['요리', ' 전체 ', '여행', '요리', ''],
    searchHistory: { calendar: ['여행'] },
    schedules: [
      { id: 's1', title: '기타 일정', date: '2026-12-10', endDate: '2026-12-10', start: '10:00', end: '11:00', allDay: false, note: '', reminder: false, owner: 3, color: 5, items: [{ id: 'i1', text: '준비물', done: true }] },
      { id: '', title: undefined, date: undefined, endDate: undefined, owner: 9, items: [{ id: '', text: undefined, done: false }] },
    ],
    stickers: { '2026-12-10': 'cake', 'bad-date': 'heart', '2026-12-11': '' },
    memos: [
      { id: 'm1', title: '제목', body: '내용', owner: 0, pinned: true, size: 'lg', order: 3, background: '#FFFBEE', textColor: '#AA4141', checklist: true, items: [{ id: 'i1', text: '할 일', done: true }], images: ['img1'], fontSize: 17 },
      { id: '', title: undefined, body: undefined, owner: 9, pinned: false, size: 'sm', order: undefined, background: '#000', textColor: '#123', checklist: false, items: undefined, images: [123] },
      { id: 'm3', title: '중간', body: '', owner: 1, pinned: false, size: 'md', order: 0, background: '#FFFFFF', checklist: false, items: [{ id: '', text: undefined, done: false }], images: [] },
    ],
  });
  assert.equal(normalized.bubbles[0].length, bubbleMaxLength);
  assert.equal(normalized.active, 0);
  assert.equal(normalized.outfitSets[0]?.background, '#FFF0F6');
  assert.equal(normalized.outfitSets[1]?.background, '#FFF0F6');
  const fromPartnerOnly = normalizeJournal({
    active: 1,
    outfitSets: { 0: { background: 'space' } },
  });
  assert.equal(fromPartnerOnly.outfitSets[0]?.background, 'space');
  assert.equal(fromPartnerOnly.outfitSets[1]?.background, 'space');
  assert.equal(normalized.names[0], 'A');
  assert.deepEqual(normalized.symbolColors, [2, 3, 4]);
  assert.equal(normalized.homeLayout.showFeed, false);
  assert.deepEqual(normalized.memoCategories, ['요리', '여행']);
  assert.equal(normalized.memos[0].id, 'm3');
  assert.equal(normalized.memos[1].id, 'memo-1');
  assert.equal(normalized.memos[1].background, '#FFFFFF');
  assert.equal(normalized.memos[2].size, 'lg');
  assert.equal(normalized.memos[2].fontSize, 17);
  assert.equal(normalized.records[0].note, '이전 제목\n본문 내용');
  assert.equal(normalized.records[1].note, '제목만 있음');
  assert.equal(normalized.records[2].note, '중복\n이어쓰기');
  assert.deepEqual(normalized.records[0].media, ['img1']);
  assert.equal('title' in normalized.records[0], false);
  assert.equal('mood' in normalized.records[0], false);
  assert.deepEqual(normalizeJournal(null), emptyCoupleJournal);
  // Duplicate symbol colors are automatically rebalanced to unique shared indices
  const deduped = normalizeJournal({ names: [undefined, undefined], bubbles: [undefined, undefined], symbolColors: [0, 0, 0] });
  assert.equal(new Set(deduped.symbolColors).size, 3);
  assert.equal(deduped.symbolColors[0], 0);
  assert.equal(normalizeWidgetFontOffset(undefined), 0);
  assert.equal(normalizeWidgetFontOffset(Number.NaN), 0);
  assert.equal(normalizeWidgetFontOffset(-5), -2);
  assert.equal(normalizeWidgetFontOffset(5), 2);
  assert.equal(normalizeWidgetFontOffset(1.4), 1);
  assert.equal(normalizeWidgetFontOffset(-0.6), -1);
  assert.deepEqual(normalizeJournal({}).symbolColors, defaultSymbolColors);
  assert.equal(normalizeJournal({ homeLayout: { showFeed: true, widgetFontOffset: 2 } }).homeLayout.widgetFontOffset, 2);
  assert.equal(normalized.schedules[0].owner, 3);
  assert.equal(normalized.schedules[0].color, 5);
  assert.equal(normalized.schedules[0].items?.[0].text, '준비물');
  assert.equal(normalized.schedules[1].owner, 2);
  assert.deepEqual(normalized.stickers, { '2026-12-10': 'cake' });
  assert.equal(scheduleTone({ owner: 3, color: 5 }), symbolPalette[5]);
  assert.equal(scheduleTone({ owner: 3 }), symbolPalette[defaultOtherScheduleColor]);
  assert.equal(scheduleTone({ owner: 2 }, [1, 0, 2]), symbolPalette[2]);
});

test('media type detection accepts library formats and rejects oversized or unknown files', () => {
  assert.equal(assetMime({ uri: 'file:///photo.HEIC', mimeType: 'image/heic', fileSize: 1024 }), 'image/heic');
  assert.equal(assetMime({ uri: 'file:///photo.heif', mimeType: 'image/heif', fileSize: 1024 }), 'image/heic');
  assert.equal(assetMime({ uri: 'file:///clip.mov', type: 'video', fileSize: 1024 }), 'video/quicktime');
  assert.equal(assetMime({ uri: 'file:///image.PNG', fileName: 'photo.png', type: 'image' }), 'image/png');
  assert.equal(assetMime({ uri: 'file:///image.webp', type: 'image' }), 'image/webp');
  assert.equal(assetMime({ uri: 'file:///video.mp4', type: 'video' }), 'video/mp4');
  assert.equal(assetName('id', 'image/jpeg'), 'id.jpg');
  assert.equal(assetName('id', 'video/quicktime'), 'id.mov');
  assert.throws(() => assetMime({ uri: 'file:///huge.jpg', mimeType: 'image/jpeg', fileSize: mediaMax + 1 }), /25MB/);
  assert.throws(() => assetMime({ uri: 'file:///doc.pdf', mimeType: 'application/pdf' }), /지원되는 사진/);
});
