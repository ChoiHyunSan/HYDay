import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mediaMax } from '../src/services/media/media-types.ts';

test('native media keeps local files, rejects oversized picks, and forwards authenticated sources', async (t) => {
  const documents = mkdtempSync(join(tmpdir(), 'daytwo-media-test-'));
  t.after(() => rmSync(documents, { recursive: true, force: true }));
  let failCompressedCopy = false;

  class Directory {
    constructor(parent, name) { this.path = join(parent.path, name); }
    create({ idempotent, intermediates }) {
      assert.equal(idempotent, true);
      assert.equal(intermediates, true);
      mkdirSync(this.path, { recursive: true });
    }
    list() {
      if (!existsSync(this.path)) return [];
      return readdirSync(this.path).map((name) => new File(this, name));
    }
  }

  class File {
    constructor(parent, name) {
      this.path = typeof parent === 'string' ? fileURLToPath(parent) : join(parent.path, name);
    }
    get exists() { return existsSync(this.path); }
    get name() { return this.path.split('/').pop() ?? ''; }
    get size() { return statSync(this.path).size; }
    get uri() { return pathToFileURL(this.path).href; }
    async copy(target) {
      await new Promise(setImmediate);
      if (failCompressedCopy && this.path.includes('/manip-')) throw new Error('copy failed');
      copyFileSync(this.path, target.path);
    }
    delete() { rmSync(this.path); }
    write(bytes) { writeFileSync(this.path, bytes); }
    async arrayBuffer() { return Uint8Array.from(readFileSync(this.path)).buffer; }
  }

  const cacheDir = mkdtempSync(join(tmpdir(), 'daytwo-media-cache-'));
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }));

  const fileSystemModule = import.meta.resolve('expo-file-system');
  const manipulatorModule = import.meta.resolve('expo-image-manipulator');
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === './media-types' && context.parentURL?.endsWith('/src/services/media/media.native.ts')) {
        return next('./media-types.ts', context);
      }
      return next(specifier, context);
    },
    load(url, context, next) {
      if (
        url === fileSystemModule ||
        url.startsWith(fileSystemModule + '?') ||
        url === manipulatorModule ||
        url.startsWith(manipulatorModule + '?')
      ) {
        return { format: 'module', source: '', shortCircuit: true };
      }
      return next(url, context);
    },
  });
  t.after(() => hook.deregister());
  t.mock.module('expo-file-system', {
    exports: { Directory, File, Paths: { document: { path: documents }, cache: { path: cacheDir } } },
  });

  let failManipulate = false;
  const manipulateCalls = [];
  t.mock.module('expo-image-manipulator', {
    exports: {
      SaveFormat: { JPEG: 'jpeg' },
      manipulateAsync: async (uri, actions, opts) => {
        manipulateCalls.push({ uri, actions, opts });
        if (failManipulate) throw new Error('decode failed');
        const out = join(cacheDir, `manip-${manipulateCalls.length}.jpg`);
        writeFileSync(out, Uint8Array.of(9, 8, 7));
        return { uri: pathToFileURL(out).href };
      },
    },
  });

  const media = await import('../src/services/media/media.native.ts');
  const picked = join(documents, 'picked.png');
  const original = Uint8Array.of(1, 3, 5);
  writeFileSync(picked, original);

  // Landscape oversized image -> resized by width and converted to JPEG
  const compressedMime = await media.storeAsset({ uri: pathToFileURL(picked).href, width: 4000, height: 3000 }, 'photo-l', 'image/png');
  assert.equal(compressedMime, 'image/jpeg');
  assert.deepEqual(manipulateCalls[0].actions, [{ resize: { width: 1600 } }]);
  assert.deepEqual(new Uint8Array(await media.readAsset('photo-l', 'image/jpeg')), Uint8Array.of(9, 8, 7));

  // Portrait oversized image -> resized by height
  await media.storeAsset({ uri: pathToFileURL(picked).href, width: 2000, height: 3200 }, 'photo-p', 'image/png');
  assert.deepEqual(manipulateCalls[1].actions, [{ resize: { height: 1600 } }]);

  failCompressedCopy = true;
  const copyFallbackMime = await media.storeAsset({ uri: pathToFileURL(picked).href }, 'photo-copy-fallback', 'image/png');
  assert.equal(copyFallbackMime, 'image/png');
  assert.deepEqual(new Uint8Array(await media.readAsset('photo-copy-fallback', 'image/png')), original);
  assert.equal(existsSync(join(cacheDir, 'manip-3.jpg')), false);
  failCompressedCopy = false;

  // Small image -> fallback to original on manipulation error
  failManipulate = true;
  const fallbackMime = await media.storeAsset({ uri: pathToFileURL(picked).href, width: 800, height: 600 }, 'photo', 'image/png');
  assert.equal(fallbackMime, 'image/png');
  assert.equal(await media.localSource('photo', 'image/png'), pathToFileURL(join(documents, 'daytwo-media', 'photo.png')).href);
  assert.deepEqual(new Uint8Array(await media.readAsset('photo', 'image/png')), original);

  // Video bypasses image manipulator
  const videoMime = await media.storeAsset({ uri: pathToFileURL(picked).href }, 'clip', 'video/mp4');
  assert.equal(videoMime, 'video/mp4');

  await media.writeAsset(Uint8Array.of(2, 4).buffer, 'photo', 'image/png');
  assert.deepEqual(new Uint8Array(await media.readAsset('photo', 'image/png')), Uint8Array.of(2, 4));
  assert.deepEqual(readFileSync(picked), Buffer.from(original));

  truncateSync(picked, mediaMax + 1);
  await assert.rejects(media.storeAsset({ uri: pathToFileURL(picked).href }, 'big', 'image/png'), /25MB/);
  await assert.rejects(media.localSource('big', 'image/png'), /파일을 찾을 수 없어요/);
  await media.removeAsset('photo', 'image/png');
  await media.removeAsset('photo', 'image/png');
  await assert.rejects(media.localSource('photo', 'image/png'), /파일을 찾을 수 없어요/);

  // Remote image downloads once (deduped) into persistent disk cache, then localSource hits cache directly
  const source = { uri: 'https://example.test/photo', headers: { Authorization: 'Bearer test-token' } };
  assert.deepEqual(await media.remoteSource(source), source);
  let fetchCount = 0;
  let fetchMode = 'ok';
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    fetchCount++;
    if (fetchMode === 'fail') return new Response(null, { status: 500 });
    if (fetchMode === 'empty') return new Response(new Uint8Array(), { status: 200 });
    if (fetchMode === 'throw') throw new Error('network');
    return new Response(Uint8Array.of(7, 7, 7), { status: 200 });
  };
  t.after(() => { globalThis.fetch = origFetch; });

  // Seed >300 dummy cache files before first download so trimDiskCacheOnce exercises disk eviction
  mkdirSync(join(cacheDir, 'daytwo-media-cache'), { recursive: true });
  for (let i = 0; i < 305; i += 1) {
    writeFileSync(join(cacheDir, 'daytwo-media-cache', `old-${String(i).padStart(3, '0')}.jpg`), Uint8Array.of(1));
  }

  const [r1, r2] = await Promise.all([
    media.remoteSource(source, 'remote-1', 'image/jpeg'),
    media.remoteSource(source, 'remote-1', 'image/jpeg'),
  ]);
  assert.equal(fetchCount, 1);
  assert.ok(readdirSync(join(cacheDir, 'daytwo-media-cache')).length <= 261, 'Disk cache should trim excess old files');
  assert.equal(r1.uri, pathToFileURL(join(cacheDir, 'daytwo-media-cache', 'remote-1.jpg')).href);
  assert.deepEqual(r1, r2);
  assert.equal(await media.localSource('remote-1', 'image/jpeg'), r1.uri);
  assert.deepEqual(new Uint8Array(await new File(r1.uri).arrayBuffer()), Uint8Array.of(7, 7, 7));
  // Subsequent remoteSource call hits disk cache immediately without fetch
  const r3 = await media.remoteSource(source, 'remote-1', 'image/jpeg');
  assert.equal(fetchCount, 1);
  assert.equal(r3.uri, r1.uri);
  assert.deepEqual(await media.remoteSource(source, 'remote-video', 'video/mp4'), source);
  assert.equal(fetchCount, 1);
  await media.removeAsset('remote-1', 'image/jpeg');

  // Error/empty/throw fall back cleanly to returning original remote source
  fetchMode = 'fail';
  assert.deepEqual(await media.remoteSource(source, 'remote-fail', 'image/jpeg'), source);
  fetchMode = 'empty';
  assert.deepEqual(await media.remoteSource(source, 'remote-empty', 'image/jpeg'), source);
  fetchMode = 'throw';
  assert.deepEqual(await media.remoteSource(source, 'remote-throw', 'image/jpeg'), source);

  // Native File.downloadFileAsync streaming path + concurrency queueing + error/empty cleanup
  let downloadCalls = 0;
  let downloadMode = 'ok';
  File.downloadFileAsync = async (_url, dest) => {
    downloadCalls += 1;
    if (downloadMode === 'throw') throw new Error('stream failed');
    if (downloadMode === 'empty') {
      writeFileSync(dest.path, new Uint8Array());
      return dest;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
    writeFileSync(dest.path, Uint8Array.of(4, 5, 6));
    return dest;
  };
  const concurrent = await Promise.all([
    media.remoteSource(source, 'stream-1', 'image/jpeg'),
    media.remoteSource(source, 'stream-2', 'image/jpeg'),
    media.remoteSource(source, 'stream-3', 'image/jpeg'),
    media.remoteSource(source, 'stream-4', 'image/jpeg'),
  ]);
  assert.equal(downloadCalls, 4);
  assert.equal(concurrent[0].uri, pathToFileURL(join(cacheDir, 'daytwo-media-cache', 'stream-1.jpg')).href);
  // Cached hit via in-memory localUriCache requires zero extra downloads
  const cachedHit = await media.remoteSource(source, 'stream-1', 'image/jpeg');
  assert.equal(downloadCalls, 4);
  assert.equal(cachedHit.uri, concurrent[0].uri);
  // OS cache eviction recovery via invalidateLocalSource evicts memory + disk cache and re-downloads cleanly
  media.invalidateLocalSource('stream-1', 'image/jpeg');
  await assert.rejects(media.localSource('stream-1', 'image/jpeg'), /파일을 찾을 수 없어요/);
  const recovered = await media.remoteSource(source, 'stream-1', 'image/jpeg');
  assert.equal(downloadCalls, 5);
  assert.equal(recovered.uri, concurrent[0].uri);
  downloadMode = 'empty';
  assert.deepEqual(await media.remoteSource(source, 'stream-empty', 'image/jpeg'), source);
  downloadMode = 'throw';
  assert.deepEqual(await media.remoteSource(source, 'stream-err', 'image/jpeg'), source);
  delete File.downloadFileAsync;

  media.releaseSource(source.uri);
});

test('native reminders honor permissions, reconcile the local schedule, and recover after a bridge failure', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 6, 10, 0) });
  const platform = { OS: 'android' };
  const stored = new Map([['unrelated', { title: 'Other app reminder' }]]);
  const cancellations = [];
  const schedules = [];
  const channels = [];
  let granted = false;
  let grantedOnRequest = true;
  let requests = 0;
  let failNextSchedule = false;
  let handler;

  t.mock.module('react-native', { exports: { Platform: platform } });
  t.mock.module('expo-notifications', {
    exports: {
      setNotificationHandler: (value) => { handler = value; },
      AndroidImportance: { DEFAULT: 'default' },
      SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
      setNotificationChannelAsync: async (name, settings) => { channels.push({ name, ...settings }); },
      getPermissionsAsync: async () => ({ granted }),
      requestPermissionsAsync: async () => { requests++; granted = grantedOnRequest; return { granted }; },
      getAllScheduledNotificationsAsync: async () => [...stored].map(([identifier, content]) => ({ identifier, content })),
      cancelScheduledNotificationAsync: async (identifier) => {
        cancellations.push(identifier);
        stored.delete(identifier);
      },
      scheduleNotificationAsync: async (request) => {
        if (failNextSchedule) {
          failNextSchedule = false;
          throw new Error('bridge scheduling failed');
        }
        schedules.push(request);
        stored.set(request.identifier, request.content);
        return request.identifier;
      },
    },
  });

  const native = await import('../src/services/reminders/reminders.native.ts');
  assert.equal(native.reminderSupported, true);
  assert.deepEqual(await handler.handleNotification(), {
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  });
  assert.equal(await native.requestReminders(), true);
  assert.equal(await native.requestReminders(), true);
  assert.equal(requests, 1);
  assert.deepEqual(channels[0], { name: '기념일 알림', importance: 'default' });

  const empty = { dailyDiary: false, events: [], plans: [] };
  const anniversary = { id: 'anniversary', date: '2026-12-08', title: '기념일' };
  const datePlan = { id: 'date-plan', date: '2026-12-07', title: '데이트' };
  const plan = {
    dailyDiary: true,
    events: [anniversary, { id: 'past', date: '2026-12-06', title: '지난 알림' }],
    plans: [datePlan],
  };
  await native.scheduleReminders(plan);
  assert.deepEqual(schedules.map(({ content }) => [content.title, content.body]), [
    ['오늘의 데이로그', '오늘 함께한 순간을 데이로그로 남겨요.'],
    ['데이트', '오늘이 등록한 일정 날이에요.'],
    ['기념일', '내일이 기념일이에요.'],
    ['기념일', '오늘이 기념일이에요.'],
  ]);
  assert.deepEqual(schedules[0].trigger, { type: 'daily', hour: 21, minute: 0, channelId: 'anniversaries' });
  assert.deepEqual(schedules[1].trigger, { type: 'date', date: new Date(2026, 11, 7, 9), channelId: 'anniversaries' });
  await native.scheduleReminders(plan);
  assert.equal(schedules.length, 4);
  assert.deepEqual(cancellations, []);

  const changed = { ...plan, plans: [{ ...datePlan, title: '데이트 수정' }] };
  await native.scheduleReminders(changed);
  assert.deepEqual(cancellations, [schedules[1].identifier]);
  assert.equal(schedules.length, 5);
  assert.equal(schedules[4].content.title, '데이트 수정');

  platform.OS = 'ios';
  const previousChannelCount = channels.length;
  granted = false;
  grantedOnRequest = false;
  assert.equal(await native.requestReminders(), false);
  assert.equal(channels.length, previousChannelCount);
  await native.scheduleReminders(plan);
  assert.deepEqual([...stored.keys()], ['unrelated']);

  granted = true;
  failNextSchedule = true;
  const failed = native.scheduleReminders(plan);
  const retry = native.scheduleReminders(changed);
  await assert.rejects(failed, /bridge scheduling failed/);
  await retry;
  assert.equal(channels.length, previousChannelCount);
  assert.equal(stored.size, 5);
  assert.equal(stored.get(schedules[1].identifier).title, '데이트 수정');

  await native.scheduleReminders(empty);
  assert.deepEqual([...stored.keys()], ['unrelated']);
});

test('native SecureStore tokenStore persists, validates, and clears auth sessions', async (t) => {
  const vault = new Map();
  t.mock.module('expo-secure-store', {
    exports: {
      getItemAsync: async (key) => vault.get(key) ?? null,
      setItemAsync: async (key, value) => { vault.set(key, value); },
      deleteItemAsync: async (key) => { vault.delete(key); },
    },
  });

  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === './types' && context.parentURL?.endsWith('/src/services/auth/tokenStore.native.ts')) {
        return next('./types.ts', context);
      }
      return next(specifier, context);
    },
  });
  t.after(() => hook.deregister());

  const { tokenStore } = await import('../src/services/auth/tokenStore.native.ts');
  assert.equal(await tokenStore.load(), null);
  const session = {
    accessToken: 'acc',
    refreshToken: 'ref',
    user: { id: 'u1', displayName: '기연', email: 'ki@example.com' },
  };
  await tokenStore.save(session);
  assert.deepEqual(await tokenStore.load(), session);
  vault.set('daytwo.auth.session.v1', '{broken json');
  assert.equal(await tokenStore.load(), null);
  await tokenStore.clear();
  assert.equal(vault.size, 0);
});

test('native Google Sign-In adapter configures webClientId, returns idToken, and handles cancellation', async (t) => {
  let configured = null;
  let mode = 'success';
  let signedOut = 0;

  t.mock.module('@react-native-google-signin/google-signin', {
    exports: {
      statusCodes: { SIGN_IN_CANCELLED: 'CANCELLED' },
      isErrorWithCode: (err) => Boolean(err && typeof err === 'object' && 'code' in err),
      GoogleSignin: {
        configure: (opts) => { configured = opts; },
        hasPlayServices: async () => true,
        signIn: async () => {
          if (mode === 'cancelled-result') return { type: 'cancelled', data: null };
          if (mode === 'cancelled-error') throw Object.assign(new Error('cancel'), { code: 'CANCELLED' });
          if (mode === 'no-token') return { type: 'success', data: {} };
          if (mode === 'boom') throw new Error('network');
          return { type: 'success', data: { idToken: 'tok-google-1' } };
        },
        signOut: async () => {
          signedOut += 1;
          if (mode === 'signout-err') throw new Error('not signed in');
        },
      },
    },
  });

  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === '../../config/appVariant' && context.parentURL?.endsWith('/src/services/auth/googleAuth.native.ts')) {
        return next('../../config/appVariant.ts', context);
      }
      return next(specifier, context);
    },
  });
  t.after(() => hook.deregister());

  const auth = await import('../src/services/auth/googleAuth.native.ts');
  await assert.rejects(auth.signInWithGoogleIdToken(''), /EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID/);
  const result = await auth.signInWithGoogleIdToken('client-123.apps.googleusercontent.com');
  assert.deepEqual(result, { idToken: 'tok-google-1' });
  assert.deepEqual(configured, { webClientId: 'client-123.apps.googleusercontent.com' });

  mode = 'cancelled-result';
  await assert.rejects(auth.signInWithGoogleIdToken('client-123.apps.googleusercontent.com'), auth.GoogleSignInCancelledError);
  mode = 'cancelled-error';
  await assert.rejects(auth.signInWithGoogleIdToken('client-123.apps.googleusercontent.com'), auth.GoogleSignInCancelledError);
  mode = 'no-token';
  await assert.rejects(auth.signInWithGoogleIdToken('client-123.apps.googleusercontent.com'), /ID 토큰/);
  mode = 'boom';
  await assert.rejects(auth.signInWithGoogleIdToken('client-123.apps.googleusercontent.com'), /network/);

  mode = 'success';
  await auth.signOutGoogle();
  mode = 'signout-err';
  await auth.signOutGoogle();
  assert.equal(signedOut, 2);
});

test('native push notifications register channel, fetch device token, and dispatch deduplicated routes', async (t) => {
  const platform = { OS: 'android' };
  const channels = [];
  let granted = false;
  let grantedOnRequest = true;
  let tokenData = 'fcm-device-token-abc123';
  let throwToken = false;
  let lastResponse = {
    notification: {
      request: {
        identifier: 'cold-1',
        content: { data: { type: 'daylog', daylogId: 'dl-1', date: '2026-12-22' } },
      },
    },
  };
  let listener;
  let removed = 0;

  t.mock.module('react-native', { exports: { Platform: platform } });
  t.mock.module('expo-notifications', {
    exports: {
      AndroidImportance: { HIGH: 'high' },
      setNotificationChannelAsync: async (id, cfg) => { channels.push({ id, ...cfg }); },
      getPermissionsAsync: async () => ({ granted }),
      requestPermissionsAsync: async () => { granted = grantedOnRequest; return { granted }; },
      getDevicePushTokenAsync: async () => {
        if (throwToken) throw new Error('play services unavailable');
        return { data: tokenData };
      },
      getLastNotificationResponseAsync: async () => lastResponse,
      addNotificationResponseReceivedListener: (cb) => {
        listener = cb;
        return { remove: () => { removed += 1; } };
      },
    },
  });

  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === './pushTypes' && context.parentURL?.endsWith('/src/services/push/pushNotifications.native.ts')) {
        return next('./pushTypes.ts', context);
      }
      return next(specifier, context);
    },
  });
  t.after(() => hook.deregister());

  const push = await import('../src/services/push/pushNotifications.native.ts');
  assert.equal(push.PARTNER_PUSH_CHANNEL_ID, 'hyday-partner-activity');
  assert.deepEqual(await push.obtainDevicePushToken(), { token: 'fcm-device-token-abc123', platform: 'android' });
  assert.deepEqual(channels[0], {
    id: push.PARTNER_PUSH_CHANNEL_ID,
    name: '파트너 활동 알림',
    importance: 'high',
    sound: 'default',
  });

  // Already granted + iOS skips Android channel creation
  platform.OS = 'ios';
  assert.deepEqual(await push.obtainDevicePushToken(), { token: 'fcm-device-token-abc123', platform: 'ios' });
  assert.equal(channels.length, 1);

  // Empty token, denied permission, and bridge error all resolve cleanly to null
  tokenData = '   ';
  assert.equal(await push.obtainDevicePushToken(), null);
  tokenData = 123;
  assert.equal(await push.obtainDevicePushToken(), null);
  tokenData = 'ok-token';
  granted = false;
  grantedOnRequest = false;
  assert.equal(await push.obtainDevicePushToken(), null);
  granted = true;
  throwToken = true;
  assert.equal(await push.obtainDevicePushToken(), null);

  // Response routing + cold-start deduplication
  const received = [];
  const unsub = push.subscribePushResponses((route) => received.push(route));
  await new Promise(setImmediate);
  assert.deepEqual(received, [{ type: 'daylog', daylogId: 'dl-1', date: '2026-12-22' }]);

  // Duplicate identifier is ignored
  listener(lastResponse);
  assert.equal(received.length, 1);

  // Valid routes for comment, schedule, memo, plus invalid/empty payloads
  listener({ notification: { request: { identifier: 'r-2', content: { data: { type: 'comment', daylogId: 'dl-1', commentId: 'c-1' } } } } });
  listener({ notification: { request: { identifier: 'r-3', content: { data: { type: 'schedule', scheduleId: 's-1', date: '2026-12-25' } } } } });
  listener({ notification: { request: { content: { data: { type: 'memo', memoId: 'm-1' } } } } });
  listener({ notification: { request: { identifier: 'r-bad', content: { data: { type: 'unknown' } } } } });
  listener({ notification: { request: { identifier: 'r-empty', content: { data: { type: 'daylog' } } } } });
  listener(null);

  assert.deepEqual(received, [
    { type: 'daylog', daylogId: 'dl-1', date: '2026-12-22' },
    { type: 'comment', daylogId: 'dl-1', commentId: 'c-1' },
    { type: 'schedule', scheduleId: 's-1', date: '2026-12-25' },
    { type: 'memo', memoId: 'm-1' },
  ]);

  unsub();
  assert.equal(removed, 1);

  // Unsubscribing before cold-start getLastNotificationResponseAsync resolves ignores stale callback
  const staleReceived = [];
  const unsubEarly = push.subscribePushResponses((route) => staleReceived.push(route));
  unsubEarly();
  await new Promise(setImmediate);
  assert.deepEqual(staleReceived, []);
});

test('native platform files never runtime-import their own extensionless stem (Metro cycle guard)', () => {
  const srcRoot = fileURLToPath(new URL('../src', import.meta.url));
  const violations = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const match = /^(.+)\.native\.tsx?$/.exec(entry.name);
      if (!match) continue;
      const stem = match[1];
      const source = readFileSync(full, 'utf8');
      // Strip pure type-only imports (`import type { ... } from '...'`) which are erased at compile time
      const runtimeOnly = source.replace(/import\s+type\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '');
      const selfImport = new RegExp(`from\\s+['"]\\.\\/${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`);
      if (selfImport.test(runtimeOnly)) {
        violations.push(`${full} runtime-imports './${stem}'`);
      }
    }
  };
  walk(srcRoot);
  assert.deepEqual(violations, []);
});

test('native widgetBridge deduplicates snapshot writes, tolerates missing/failing native module, and clears on logout', async (t) => {
  const sent = [];
  let cleared = 0;
  let mode = 'ok';
  globalThis.__hydayWidgetMock = (name) => {
    assert.equal(name, 'HydayWidgets');
    if (mode === 'missing') return null;
    if (mode === 'throwLoad') throw new Error('native unavailable');
    return {
      setSnapshot: async (json) => {
        if (mode === 'throwWrite') throw new Error('write failed');
        sent.push(json);
      },
      clearSnapshot: async () => {
        if (mode === 'throwClear') throw new Error('clear failed');
        cleared += 1;
      },
    };
  };
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'expo') {
        return { shortCircuit: true, url: 'mock://expo' };
      }
      return next(specifier, context);
    },
    load(url, context, next) {
      if (url === 'mock://expo') {
        return {
          shortCircuit: true,
          format: 'module',
          source: 'export const requireOptionalNativeModule = (name) => globalThis.__hydayWidgetMock(name);',
        };
      }
      return next(url, context);
    },
  });
  t.after(() => {
    hook.deregister();
    delete globalThis.__hydayWidgetMock;
  });

  const bridge = await import('../src/services/widgets/widgetBridge.native.ts');
  bridge.resetWidgetBridgeCache();

  const sample = {
    schemaVersion: 1,
    coupleName: '우리의 디데이',
    firstDay: '2025-06-13',
    includeFirstDay: true,
    sharedBubble: '오늘도 화이팅',
    schedules: [],
    stickers: { '2026-12-05': 'flower' },
    holidays: { '2026-12-25': '성탄절' },
  };

  await bridge.syncHomeWidgets(sample);
  await bridge.syncHomeWidgets(sample); // identical payload deduplicated
  assert.equal(sent.length, 1);
  assert.equal(JSON.parse(sent[0]).coupleName, '우리의 디데이');

  // Native write error is swallowed and does not cache the failed snapshot
  mode = 'throwWrite';
  await bridge.syncHomeWidgets({ ...sample, coupleName: '새 이름' });
  mode = 'ok';
  await bridge.syncHomeWidgets({ ...sample, coupleName: '새 이름' });
  assert.equal(sent.length, 2);

  // Clear resets dedup cache and clears native store
  await bridge.clearHomeWidgets();
  assert.equal(cleared, 1);

  mode = 'throwClear';
  await bridge.clearHomeWidgets();

  mode = 'missing';
  await bridge.syncHomeWidgets(sample);
  await bridge.clearHomeWidgets();

  mode = 'throwLoad';
  await bridge.syncHomeWidgets(sample);
  assert.equal(sent.length, 2);
});
