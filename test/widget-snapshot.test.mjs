import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const tsResolveHook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && !/\.[a-z0-9]+$/i.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

test('buildWidgetSnapshot resolves couple metadata, schedule colors, stickers, and Korean holidays cleanly', async () => {
  const { seedCoupleJournal } = await import('../src/features/couple-journal/coupleJournal.ts');
  const { buildWidgetSnapshot, parseWidgetDeepLink } = await import('../src/services/widgets/widgetSnapshot.ts');

  const journal = seedCoupleJournal('2026-12-10');
  const snapshot = buildWidgetSnapshot(journal, '2026-12-10');

  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.coupleName, journal.name);
  assert.equal(snapshot.firstDay, journal.firstDay);
  assert.equal(snapshot.includeFirstDay, true);
  assert.ok(snapshot.schedules.length > 0);
  for (const item of snapshot.schedules) {
    assert.match(item.fill, /^#[0-9A-Fa-f]{6}$/);
    assert.match(item.ink, /^#[0-9A-Fa-f]{6}$/);
    assert.ok(item.endDate >= item.date);
  }
  assert.equal(snapshot.stickers['2026-12-06'], 'flower');
  assert.equal(snapshot.stickers['2026-12-10'], 'heart');
  assert.equal(snapshot.holidays['2026-12-25'], '성탄절');
  assert.equal(snapshot.holidays['2027-01-01'], '신정');

  // Deep link parser handles both production and demo schemes + optional date query
  assert.deepEqual(parseWidgetDeepLink('hyday://home'), { tab: 'home' });
  assert.deepEqual(parseWidgetDeepLink('hyday-demo://widget/home'), { tab: 'home' });
  assert.deepEqual(parseWidgetDeepLink('hyday://calendar'), { tab: 'calendar' });
  assert.deepEqual(parseWidgetDeepLink('hyday://calendar?date=2026-12-25'), { tab: 'calendar', date: '2026-12-25' });
  assert.deepEqual(parseWidgetDeepLink('hyday://calendar?date=bad'), { tab: 'calendar' });
  assert.equal(parseWidgetDeepLink('https://example.com'), null);
  assert.equal(parseWidgetDeepLink(''), null);
  assert.equal(parseWidgetDeepLink(null), null);
});

test.after(() => {
  tsResolveHook.deregister();
});
