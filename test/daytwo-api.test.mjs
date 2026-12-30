import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, next) {
    if (
      context.parentURL?.includes('/src/') &&
      specifier.startsWith('.') &&
      !specifier.endsWith('.ts') &&
      !specifier.endsWith('.tsx') &&
      !specifier.endsWith('.js')
    ) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

test('DayTwoApiClient sends X-Dev-Key, signs in with Google, refreshes 401 once, and clears session on failure', async (t) => {
  const memStore = new Map();
  t.mock.module('@react-native-async-storage/async-storage', {
    exports: {
      default: {
        getItem: async (k) => memStore.get(k) ?? null,
        setItem: async (k, v) => { memStore.set(k, v); },
        removeItem: async (k) => { memStore.delete(k); },
      },
    },
  });

  const { DayTwoApiClient } = await import('../src/services/api/daytwoApi.ts');

  let savedSession = null;
  const tokenStore = {
    async load() { return savedSession; },
    async save(s) { savedSession = s; },
    async clear() { savedSession = null; },
  };

  const calls = [];
  let refreshCount = 0;
  let unauthorizedCount = 0;
  let failRefresh = false;

  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    const method = init.method ?? 'GET';
    const headers = init.headers ?? {};
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    calls.push({ url: u, method, headers, body });

    if (u.endsWith('/v1/auth/google')) {
      assert.equal(headers['X-Dev-Key'], 'dev-key-123');
      assert.equal(body.idToken, 'google-id-token-xyz');
      return new Response(JSON.stringify({
        accessToken: 'acc-1',
        refreshToken: 'ref-1',
        user: { id: 'u1', displayName: '기연', email: 'ki@example.com' },
      }), { status: 200 });
    }

    if (u.endsWith('/v1/auth/refresh')) {
      refreshCount += 1;
      assert.equal(headers['X-Dev-Key'], 'dev-key-123');
      if (failRefresh) return new Response(JSON.stringify({ code: 'INVALID_REFRESH_TOKEN' }), { status: 401 });
      return new Response(JSON.stringify({ accessToken: 'acc-2', refreshToken: 'ref-2' }), { status: 200 });
    }

    if (u.endsWith('/v1/space')) {
      assert.equal(headers['X-Dev-Key'], 'dev-key-123');
      if (headers.Authorization === 'Bearer acc-1') {
        return new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Expired' }), { status: 401 });
      }
      if (headers.Authorization === 'Bearer acc-2') {
        return new Response(JSON.stringify({
          id: 'sp1', name: '우리', firstDay: '2026-01-01', includeFirstDay: true,
          symbolColors: [1, 0, 2], version: 1, mySlot: 1, members: [],
        }), { status: 200 });
      }
      return new Response(JSON.stringify({ code: 'UNAUTHORIZED' }), { status: 401 });
    }

    if (u.endsWith('/v1/auth/logout')) {
      return new Response(null, { status: 204 });
    }

    return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 });
  };

  const api = new DayTwoApiClient({
    baseUrl: 'https://api.example.test',
    devKey: 'dev-key-123',
    tokenStore,
    fetchImpl,
    onUnauthorized: () => { unauthorizedCount += 1; },
  });

  const session = await api.loginWithGoogle('google-id-token-xyz');
  assert.equal(session.user.displayName, '기연');
  assert.equal(savedSession?.accessToken, 'acc-1');

  // Two concurrent 401 requests coalesce into a single refresh call
  const [s1, s2] = await Promise.all([api.getSpace(), api.getSpace()]);
  assert.equal(s1.id, 'sp1');
  assert.equal(s2.id, 'sp1');
  assert.equal(refreshCount, 1);
  assert.equal(savedSession?.accessToken, 'acc-2');
  assert.equal(savedSession?.refreshToken, 'ref-2');

  // Logout revokes and clears session
  await api.logout();
  assert.equal(savedSession, null);

  // When refresh fails, onUnauthorized fires and session clears
  await api.setSession({ accessToken: 'acc-1', refreshToken: 'ref-bad', user: { id: 'u1', displayName: '', email: null } });
  failRefresh = true;
  await assert.rejects(api.getSpace(), /Expired/);
  assert.equal(unauthorizedCount, 1);
  assert.equal(savedSession, null);
});

test('snapshotMapper round-trips outfitSet and merges local prefs onto server snapshot', async () => {
  const { fromApiOutfitSet, snapshotToJournal, toApiOutfitSet } = await import(
    '../src/services/repository/snapshotMapper.ts'
  );

  const outfit = {
    male: {
      kit: 'male',
      studio: {
        bang: 'male-bang-01',
        side: 'male-side-02',
        eye: 'male-eye-03',
        brow: null,
        mouth: 'male-mouth-04',
        top: 'male-top-05',
        bottom: 'male-bottom-06',
        accessory: 'male-acc-01',
      },
    },
    background: 'space',
  };
  const encoded = toApiOutfitSet(outfit);
  assert.equal(encoded.male?.brow, '');
  assert.equal(encoded.background, 'space');
  const decoded = fromApiOutfitSet(encoded);
  assert.equal(decoded?.male?.studio.brow, null);
  assert.equal(decoded?.male?.studio.accessory, 'male-acc-01');
  assert.equal(decoded?.background, 'space');

  const { journal, versions } = snapshotToJournal(
    {
      space: {
        id: 'sp-1',
        name: '현산 ❤️ 기연',
        firstDay: '2026-06-13',
        includeFirstDay: true,
        symbolColors: [1, 0, 2],
        bubble: '같이 저녁 먹자',
        bubbleAuthorSlot: 0,
        maleSlot: 1,
        version: 4,
        mySlot: 1,
      },
      members: [
        { slot: 0, displayName: '현산', bubble: '안녕', outfitSet: {}, profileMediaId: null },
        { slot: 1, displayName: '기연', bubble: '반가워', outfitSet: encoded, profileMediaId: null },
      ],
      memoCategories: ['요리'],
      memos: [
        {
          id: 'm1', title: '레시피', body: '내용', owner: 2, category: '요리', pinned: true, size: 'md',
          order: 0, background: '#FFFFFF', textColor: '#000000', checklist: false, items: [], images: [],
          bold: false, underline: false, italic: false, fontSize: 15, version: 2,
        },
      ],
      schedules: [
        {
          id: 's1', title: '데이트', date: '2026-12-12', endDate: '2026-12-13', start: '18:00', end: '21:00',
          allDay: false, note: '메모', location: '신촌', owner: 3, color: 5,
          items: [{ id: 'si-1', text: '예약 확인', done: true }], version: 3,
        },
      ],
      stickers: { '2026-12-12': 'cake' },
      daylogs: [
        {
          id: 'd1', authorSlot: 1, title: '구제목', date: '2026-12-11', note: '본문', location: '서울',
          mood: null, mediaIds: ['media-1'], version: 5,
        },
      ],
      comments: {
        d1: [{ id: 'c1', authorSlot: 0, note: '좋아요!' }],
      },
      media: { 'media-1': 'image/jpeg' },
    },
    {
      homeLayout: { showFeed: false },
      memoHomeOrders: { m1: 3 },
      memoCollapsed: { m1: true },
      scheduleReminders: { s1: true },
    },
  );

  assert.equal(journal.active, 1);
  assert.equal(journal.partnerConnected, true);
  assert.equal(journal.sharedBubble, '같이 저녁 먹자');
  assert.equal(journal.bubbleAuthor, 0);
  assert.equal(journal.maleSlot, 1);
  // Single shared couple outfit synced across both member slots
  assert.equal(journal.outfitSets[0]?.background, 'space');
  assert.equal(journal.outfitSets[1]?.background, 'space');
  assert.equal(journal.homeLayout.showFeed, false);
  assert.equal(journal.memos[0].homeOrder, 3);
  assert.equal(journal.memos[0].collapsed, true);
  assert.equal(journal.schedules[0].reminder, true);
  assert.equal(journal.schedules[0].owner, 3);
  assert.equal(journal.schedules[0].color, 5);
  assert.equal(journal.schedules[0].items?.[0].text, '예약 확인');
  assert.deepEqual(journal.stickers, { '2026-12-12': 'cake' });
  assert.equal(journal.records[0].note, '구제목\n본문');
  assert.deepEqual(journal.records[0].media, ['media-1']);
  assert.equal(journal.authors.d1, 1);
  assert.equal(journal.comments.d1[0].author, 0);
  assert.equal(versions.spaceVersion, 4);
  assert.equal(versions.memoVersions.get('m1'), 2);
});

test('RemoteJournalRepository auto-creates space, syncs diffs + media upload, batches media URLs, and handles invites', async () => {
  const { DayTwoApiClient } = await import('../src/services/api/daytwoApi.ts');
  const { RemoteJournalRepository } = await import('../src/services/repository/remoteJournalRepository.ts');

  const initialPrefs = Promise.withResolvers();
  const prefsStore = new Map([['daytwo.remote.prefs.v1:u1', JSON.stringify({ homeLayout: { showFeed: false } })]]);
  const storage = {
    getItem: async (k) => {
      await initialPrefs.promise;
      return prefsStore.get(k) ?? null;
    },
    setItem: async (k, v) => { prefsStore.set(k, v); },
  };
  const localAssets = new Map([['temp-img', Uint8Array.of(1, 2, 3, 4).buffer]]);
  const mediaAdapter = {
    readAsset: async (id) => {
      const buf = localAssets.get(id);
      if (!buf) throw new Error('missing');
      return buf;
    },
    writeAsset: async (bytes, id) => { localAssets.set(id, bytes); },
    removeAsset: async (id) => { localAssets.delete(id); },
  };

  let hasSpace = false;
  let spaceVersion = 1;
  let mediaBatchCalls = 0;
  const routesHit = [];

  const snapshot = () => ({
    space: {
      id: 'sp-99', name: '우리', firstDay: '2026-01-01', includeFirstDay: true,
      symbolColors: [1, 0, 2], version: spaceVersion, mySlot: 1,
    },
    members: [{ slot: 1, displayName: '기연', bubble: '', outfitSet: {}, profileMediaId: null }],
    memoCategories: [],
    memos: [],
    schedules: [],
    daylogs: [],
    comments: {},
    media: {},
  });

  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    const path = u.replace('https://api.example.test', '');
    const method = init.method ?? 'GET';
    const headers = init.headers ?? {};
    routesHit.push(`${method} ${path}`);

    if (method === 'GET' && path === '/v1/space/snapshot') {
      if (!hasSpace) return new Response(JSON.stringify({ code: 'NOT_IN_SPACE' }), { status: 404 });
      if (headers['If-None-Match'] === `W/"sp-99-v${spaceVersion}"`) {
        return new Response(null, { status: 304 });
      }
      return new Response(JSON.stringify(snapshot()), {
        status: 200,
        headers: { ETag: `W/"sp-99-v${spaceVersion}"` },
      });
    }
    if (method === 'POST' && path === '/v1/space') {
      hasSpace = true;
      return new Response(JSON.stringify(snapshot().space), { status: 201 });
    }
    if (method === 'PATCH' && path === '/v1/space') {
      spaceVersion += 1;
      return new Response(JSON.stringify({ ...snapshot().space, version: spaceVersion }), { status: 200 });
    }
    if (method === 'PATCH' && path === '/v1/space/member/me') {
      return new Response(JSON.stringify({ slot: 1, displayName: '기연', bubble: '안녕', outfitSet: {}, profileMediaId: null }), { status: 200 });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/memo-categories') {
      return new Response(JSON.stringify({ id: 'cat-1', name: '요리' }), { status: 201 });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/memos') {
      const body = JSON.parse(init.body);
      return new Response(JSON.stringify({ ...body, id: 'srv-memo-1', version: 1 }), { status: 201 });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/schedules') {
      const body = JSON.parse(init.body);
      return new Response(JSON.stringify({ ...body, id: 'srv-sched-1', version: 1 }), { status: 201 });
    }
    if (method === 'PUT' && path.startsWith('/v1/spaces/sp-99/stickers/')) {
      const date = path.split('/').pop();
      const body = JSON.parse(init.body);
      return new Response(JSON.stringify({ date, stickerId: body.stickerId }), { status: 200 });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/media/direct') {
      assert.equal(headers['X-Dev-Key'], 'dk');
      assert.equal(headers.Authorization, 'Bearer tok');
      spaceVersion += 1;
      return new Response(JSON.stringify({ mediaId: 'srv-media-1', status: 'ready' }), {
        status: 201,
        headers: { 'X-Space-Version': String(spaceVersion) },
      });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/media/upload-url') {
      return new Response(JSON.stringify({
        mediaId: 'srv-media-1', uploadUrl: '/v1/spaces/sp-99/media/srv-media-1/upload', expiresIn: 300,
      }), { status: 201 });
    }
    if (method === 'PUT' && path === '/v1/spaces/sp-99/media/srv-media-1/upload') {
      assert.equal(headers['X-Dev-Key'], 'dk');
      assert.equal(headers.Authorization, 'Bearer tok');
      return new Response(null, { status: 204 });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/media/srv-media-1/complete') {
      return new Response(JSON.stringify({ mediaId: 'srv-media-1', status: 'ready' }), { status: 200 });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/daylogs') {
      const body = JSON.parse(init.body);
      assert.deepEqual(body.mediaIds, ['srv-media-1']);
      return new Response(JSON.stringify({ ...body, id: 'srv-log-1', authorSlot: 1, version: 1 }), { status: 201 });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/daylogs/srv-log-1/comments') {
      const body = JSON.parse(init.body);
      return new Response(JSON.stringify({ id: 'srv-c-1', authorSlot: 1, note: body.note }), { status: 201 });
    }
    if (method === 'POST' && path === '/v1/spaces/sp-99/media/urls') {
      mediaBatchCalls += 1;
      const { mediaIds } = JSON.parse(init.body);
      const urls = Object.fromEntries(mediaIds.map((id) => [id, { url: `/v1/spaces/sp-99/media/${id}/file`, expiresIn: 900 }]));
      return new Response(JSON.stringify({ urls }), { status: 200 });
    }
    if (method === 'POST' && path === '/v1/invites') {
      return new Response(JSON.stringify({ code: 'ABCD1234', expiresAt: '2026-12-13T00:00:00Z' }), { status: 201 });
    }
    if (method === 'POST' && path === '/v1/invites/accept') {
      spaceVersion += 1;
      return new Response(JSON.stringify(snapshot().space), { status: 200 });
    }
    throw new Error(`Unhandled ${method} ${path}`);
  };

  const api = new DayTwoApiClient({
    baseUrl: 'https://api.example.test',
    devKey: 'dk',
    tokenStore: {
      load: async () => ({ accessToken: 'tok', refreshToken: 'ref', user: { id: 'u1', displayName: '기연', email: null } }),
      save: async () => {},
      clear: async () => {},
    },
    fetchImpl,
  });

  const repo = new RemoteJournalRepository({ api, mediaAdapter, storage });

  // Auto-creates space on initial 404, then uses ETag 304 on second load
  const loading = repo.load();
  try {
    await new Promise(setImmediate);
    assert.ok(routesHit.includes('GET /v1/space/snapshot'), 'Snapshot request starts while preferences are pending');
  } finally {
    initialPrefs.resolve();
  }
  const initial = await loading;
  assert.equal(initial.name, '우리');
  assert.equal(initial.partnerConnected, false);
  assert.equal(initial.homeLayout.showFeed, false);
  const cached = await repo.load();
  assert.equal(cached, initial);
  assert.ok(routesHit.includes('POST /v1/space'));

  // Save diffs across space, member, category, memo, schedule, media+daylog, comment
  const saved = await repo.save({
    ...initial,
    name: '현산 ❤️ 기연',
    bubbles: ['', '안녕'],
    sharedBubble: '안녕',
    bubbleAuthor: 1,
    maleSlot: 1,
    memoCategories: ['요리'],
    memos: [
      {
        id: 'local-memo', title: '장보기', body: '', owner: 2, category: '요리', pinned: true, collapsed: false,
        size: 'md', order: 0, homeOrder: 0, background: '#FFFFFF', textColor: '#000000',
        checklist: false, items: [], images: [], fontSize: 15,
      },
    ],
    schedules: [
      {
        id: 'local-sched', title: '데이트', date: '2026-12-12', endDate: '2026-12-12',
        start: '18:00', end: '20:00', allDay: false, note: '', location: '', reminder: true, owner: 3, color: 4,
        items: [{ id: 'si-1', text: '꽃다발', done: false }],
      },
    ],
    stickers: { '2026-12-12': 'heart' },
    records: [
      { id: 'local-log', version: 1, date: '2026-12-12', note: '첫 기록', location: '서울', media: ['temp-img'] },
    ],
    authors: { 'local-log': 1 },
    comments: { 'local-log': [{ id: 'local-c', author: 1, note: '첫 댓글' }] },
    media: { 'temp-img': 'image/jpeg' },
  });

  // Reconciled server IDs replace temporary local IDs
  assert.equal(saved.memos[0].id, 'srv-memo-1');
  assert.equal(saved.schedules[0].id, 'srv-sched-1');
  assert.ok(routesHit.includes('PUT /v1/spaces/sp-99/stickers/2026-12-12'));
  assert.equal(saved.records[0].id, 'srv-log-1');
  assert.deepEqual(saved.records[0].media, ['srv-media-1']);
  assert.equal(saved.comments['srv-log-1'][0].id, 'srv-c-1');
  assert.ok(localAssets.has('srv-media-1'));
  assert.equal(localAssets.has('temp-img'), false);

  // Batch media URL resolution coalesces concurrent calls into 1 HTTP request
  const [srcA, srcB] = await Promise.all([
    repo.resolveMediaSource('srv-media-1'),
    repo.resolveMediaSource('srv-media-2'),
  ]);
  assert.equal(mediaBatchCalls, 1);
  assert.equal(srcA?.uri, 'https://api.example.test/v1/spaces/sp-99/media/srv-media-1/file');
  assert.equal(srcA?.headers['X-Dev-Key'], 'dk');
  assert.equal(srcB?.headers.Authorization, 'Bearer tok');

  // Cached hit avoids another network call
  await repo.resolveMediaSource('srv-media-1');
  assert.equal(mediaBatchCalls, 1);

  // Invite create & accept
  const inv = await repo.createInvite();
  assert.equal(inv.code, 'ABCD1234');
  const joined = await repo.acceptInvite('ABCD1234');
  assert.equal(joined.name, '우리');

  // Switching to a different signed-in account isolates device prefs (searchHistory, homeLayout)
  prefsStore.set('daytwo.remote.prefs.v1:u1', JSON.stringify({
    homeLayout: { showFeed: false, widgetFontOffset: 2 },
    searchHistory: { calendar: ['오사카'] },
  }));
  const apiUser2 = new DayTwoApiClient({
    baseUrl: 'https://api.example.test',
    devKey: 'dk',
    tokenStore: {
      load: async () => ({ accessToken: 'tok2', refreshToken: 'ref2', user: { id: 'u2', displayName: '현산', email: null } }),
      save: async () => {},
      clear: async () => {},
    },
    fetchImpl,
  });
  const repoUser2 = new RemoteJournalRepository({ api: apiUser2, mediaAdapter, storage });
  const loadedUser2 = await repoUser2.load();
  assert.equal(loadedUser2.homeLayout.showFeed, true);
  assert.equal(loadedUser2.homeLayout.widgetFontOffset, 0);
  assert.deepEqual(loadedUser2.searchHistory, {});
});

test('RemoteJournalRepository settles media requests when the session changes and discards old batch results', async () => {
  const { RemoteJournalRepository } = await import('../src/services/repository/remoteJournalRepository.ts');
  const firstBatchStarted = Promise.withResolvers();
  const firstBatchResponse = Promise.withResolvers();
  let calls = 0;
  const repo = new RemoteJournalRepository({
    api: {
      getSnapshot: async () => ({
        data: {
          space: { id: 'space', name: '우리', version: 1, mySlot: 0 },
          members: [{ slot: 0, displayName: '나' }],
          memoCategories: [], memos: [], schedules: [], daylogs: [], comments: {}, media: {},
        },
      }),
      getMediaUrls: async () => {
        calls += 1;
        if (calls === 1) {
          firstBatchStarted.resolve();
          return firstBatchResponse.promise;
        }
        return { urls: { photo: { url: 'https://api.example.test/new', expiresIn: 900 } } };
      },
      authenticatedSource: async (uri) => ({ uri, headers: {} }),
    },
    storage: { getItem: async () => null, setItem: async () => {} },
  });

  await repo.load();
  let queuedResult;
  void repo.resolveMediaSource('queued').then((result) => { queuedResult = result; });
  repo.reset();
  await new Promise(setImmediate);
  assert.equal(queuedResult, null, 'Reset must settle requests still waiting for the batch timer');

  await repo.load();
  const inFlight = repo.resolveMediaSource('photo');
  await firstBatchStarted.promise;
  let inFlightResult;
  void inFlight.then((result) => { inFlightResult = result; });
  repo.reset();
  await new Promise(setImmediate);
  assert.equal(inFlightResult, null, 'Reset must settle requests already sent to the API');

  firstBatchResponse.resolve({ urls: { photo: { url: 'https://api.example.test/old', expiresIn: 900 } } });
  await new Promise(setImmediate);
  await repo.load();
  const fresh = await repo.resolveMediaSource('photo');
  assert.equal(fresh?.uri, 'https://api.example.test/new');
  assert.equal(calls, 2);
});

test('RemoteJournalRepository keeps draft files until all uploads and the record save succeed', async () => {
  const { RemoteJournalRepository } = await import('../src/services/repository/remoteJournalRepository.ts');
  const localAssets = new Map([
    ['draft-one', Uint8Array.of(1).buffer],
    ['draft-two', Uint8Array.of(2, 3).buffer],
  ]);
  const firstCached = Promise.withResolvers();
  const posted = [];
  let failUpload = true;
  let failRecord = true;
  const repo = new RemoteJournalRepository({
    api: {
      getSnapshot: async () => ({
        data: {
          space: { id: 'space', name: '우리', version: 1, mySlot: 0 },
          members: [{ slot: 0, displayName: '나' }],
          memoCategories: [], memos: [], schedules: [], daylogs: [], comments: {}, media: {},
        },
      }),
      requestMediaUploadUrl: async (_spaceId, _mime, byteSize) => ({ mediaId: `media-${byteSize}`, uploadUrl: `upload-${byteSize}` }),
      uploadMediaBinary: async (path) => {
        if (path === 'upload-2' && failUpload) {
          await firstCached.promise;
          throw new Error('second upload interrupted');
        }
      },
      completeMediaUpload: async () => {},
      createDaylog: async (_spaceId, record) => {
        if (failRecord) throw new Error('record save interrupted');
        posted.push(record);
        return { id: 'record', version: 1 };
      },
    },
    mediaAdapter: {
      readAsset: async (id) => {
        assert.ok(localAssets.has(id), `Missing draft attachment ${id}`);
        return localAssets.get(id);
      },
      writeAsset: async (bytes, id) => {
        localAssets.set(id, bytes);
        if (id === 'media-1') firstCached.resolve();
      },
      removeAsset: async (id) => { localAssets.delete(id); },
    },
    storage: { getItem: async () => null, setItem: async () => {} },
  });

  const initial = await repo.load();
  const draft = {
    ...initial,
    records: [{ id: 'draft-record', version: 1, date: '2026-12-17', note: '', location: '', media: ['draft-one', 'draft-two'] }],
    media: { 'draft-one': 'image/jpeg', 'draft-two': 'image/jpeg' },
  };
  await assert.rejects(repo.save(draft), /second upload interrupted/);
  assert.ok(localAssets.has('draft-one') && localAssets.has('draft-two'));
  failUpload = false;
  await assert.rejects(repo.save(draft), /record save interrupted/);
  assert.ok(localAssets.has('draft-one') && localAssets.has('draft-two'));
  assert.equal(posted.length, 0);

  failRecord = false;
  const saved = await repo.save(draft);
  assert.deepEqual(saved.records[0].media, ['media-1', 'media-2']);
  assert.deepEqual(posted.map((record) => record.mediaIds), [['media-1', 'media-2']]);
  assert.ok(!localAssets.has('draft-one') && !localAssets.has('draft-two'));
});

test('RemoteJournalRepository skips redundant order-shift PATCHes on memo create, auto-merges 409 memo conflicts, and recovers after partial failure', async () => {
  const { ApiError } = await import('../src/services/api/daytwoApi.ts');
  const { RemoteJournalRepository } = await import('../src/services/repository/remoteJournalRepository.ts');

  const calls = [];
  let serverMemos = [
    {
      id: 'm-1', title: '장보기', body: '우유', owner: 2, category: null, pinned: true, size: 'md',
      order: 0, background: '#FFFFFF', textColor: '#000000', checklist: true,
      items: [{ id: 'i-1', text: '우유', done: false }, { id: 'i-2', text: '계란', done: false }],
      images: [], bold: false, underline: false, italic: false, fontSize: 15, version: 1,
    },
    {
      id: 'm-2', title: '여행', body: '오사카', owner: 2, category: null, pinned: false, size: 'md',
      order: 1, background: '#FFFFFF', textColor: '#000000', checklist: false,
      items: [], images: [], bold: false, underline: false, italic: false, fontSize: 15, version: 1,
    },
  ];
  let failPatchId = '';
  let createdSeq = 0;

  const repo = new RemoteJournalRepository({
    api: {
      getSnapshot: async () => {
        calls.push('GET /snapshot');
        return {
          notModified: false,
          etag: `W/"v-${serverMemos.length}"`,
          data: {
            space: { id: 'sp-1', name: '우리', firstDay: '2026-01-01', includeFirstDay: true, symbolColors: [1, 0, 2], version: 1, mySlot: 1 },
            members: [{ slot: 0, displayName: '현산', bubble: '', outfitSet: {}, profileMediaId: null }, { slot: 1, displayName: '기연', bubble: '', outfitSet: {}, profileMediaId: null }],
            memoCategories: [],
            memos: serverMemos.map((m) => ({ ...m, items: m.items.map((it) => ({ ...it })) })),
            schedules: [], daylogs: [], comments: {}, media: {},
          },
        };
      },
      createMemoCategory: async (_sp, name) => {
        calls.push(`POST /memo-categories:${name}`);
        throw new ApiError(409, 'DUPLICATE_CATEGORY', 'Memo category already exists');
      },
      createMemo: async (_sp, body) => {
        calls.push(`POST /memos:${body.title}`);
        createdSeq += 1;
        serverMemos = serverMemos.map((m) => (m.order >= body.order ? { ...m, order: m.order + 1 } : m));
        const created = { ...body, id: `srv-m-${createdSeq}`, version: 1 };
        serverMemos = [created, ...serverMemos];
        return created;
      },
      patchMemo: async (_sp, id, body) => {
        calls.push(`PATCH /memos/${id}:v${body.version}`);
        if (failPatchId && id === failPatchId) {
          failPatchId = '';
          throw new ApiError(500, 'INTERNAL', 'transient error');
        }
        const idx = serverMemos.findIndex((m) => m.id === id);
        const current = serverMemos[idx];
        if (current.version !== body.version) {
          throw new ApiError(409, 'VERSION_CONFLICT', 'Memo was modified by another request', { current });
        }
        const updated = { ...current, ...body, version: current.version + 1 };
        serverMemos[idx] = updated;
        return updated;
      },
      deleteMemo: async (_sp, id) => {
        calls.push(`DELETE /memos/${id}`);
        if (!serverMemos.some((m) => m.id === id)) {
          throw new ApiError(404, 'MEMO_NOT_FOUND', 'Memo not found');
        }
        serverMemos = serverMemos.filter((m) => m.id !== id);
      },
    },
    storage: { getItem: async () => null, setItem: async () => {} },
  });

  const initial = await repo.load();

  // 1. Creating a memo at order 0 with existing memos shifted +1 sends ONLY 1 POST and 0 PATCHes
  calls.length = 0;
  const afterCreate = await repo.save({
    ...initial,
    memoCategories: ['요리'],
    memos: [
      {
        id: 'local-new', title: '새 메모', body: '내용', owner: 2, category: '요리', pinned: true, collapsed: false,
        size: 'md', order: 0, homeOrder: 0, background: '#FFFFFF', textColor: '#000000',
        checklist: false, items: [], images: [], fontSize: 15,
      },
      ...initial.memos.map((m) => ({ ...m, order: m.order + 1, homeOrder: m.homeOrder + 1 })),
    ],
  });
  assert.deepEqual(calls, ['POST /memo-categories:요리', 'POST /memos:새 메모']);
  assert.equal(afterCreate.memos[0].id, 'srv-m-1');

  // 2. Partner modifies m-1 on server (checks i-1, edits title, adds i-3 -> version 2)
  //    While client toggles i-2 with stale version 1 -> auto-merges onto server version 2!
  serverMemos = serverMemos.map((m) =>
    m.id === 'm-1'
      ? {
          ...m,
          title: '장보기(파트너 수정)',
          items: [
            { id: 'i-1', text: '우유', done: true },
            { id: 'i-2', text: '계란', done: false },
            { id: 'i-3', text: '빵', done: false },
          ],
          version: 2,
        }
      : m,
  );
  calls.length = 0;
  const afterToggle = await repo.save({
    ...afterCreate,
    memos: afterCreate.memos.map((m) =>
      m.id === 'm-1'
        ? { ...m, items: m.items.map((it) => (it.id === 'i-2' ? { ...it, done: true } : it)) }
        : m,
    ),
  });
  assert.deepEqual(calls, ['PATCH /memos/m-1:v1', 'PATCH /memos/m-1:v2']);
  const mergedM1 = afterToggle.memos.find((m) => m.id === 'm-1');
  assert.equal(mergedM1?.title, '장보기(파트너 수정)');
  assert.deepEqual(mergedM1?.items, [
    { id: 'i-1', text: '우유', done: true },
    { id: 'i-2', text: '계란', done: true },
    { id: 'i-3', text: '빵', done: false },
  ]);

  // 3. Partial save failure (1st PATCH commits, 2nd PATCH fails) invalidates cached snapshot so next save reloads clean server versions
  failPatchId = 'm-2';
  await assert.rejects(
    repo.save({
      ...afterToggle,
      memos: afterToggle.memos.map((m) =>
        m.id === 'srv-m-1' ? { ...m, title: '바뀐 제목' } : m.id === 'm-2' ? { ...m, body: '교토' } : m,
      ),
    }),
    /transient error/,
  );

  // Next save after partial failure reloads fresh snapshot (including srv-m-1 v2) and saves m-2 cleanly
  calls.length = 0;
  const recovered = await repo.save({
    ...afterToggle,
    memos: afterToggle.memos.map((m) =>
      m.id === 'srv-m-1' ? { ...m, title: '바뀐 제목' } : m.id === 'm-2' ? { ...m, body: '교토' } : m,
    ),
  });
  assert.equal(calls[0], 'GET /snapshot');
  assert.equal(recovered.memos.find((m) => m.id === 'm-2')?.body, '교토');

  // 4. Deleting a memo already deleted by partner succeeds idempotently (404 ignored)
  serverMemos = serverMemos.filter((m) => m.id !== 'm-2');
  const afterDelete = await repo.save({
    ...recovered,
    memos: recovered.memos.filter((m) => m.id !== 'm-2'),
  });
  assert.equal(afterDelete.memos.some((m) => m.id === 'm-2'), false);
});

test('RemoteJournalRepository hydrates cold-start snapshot cache, preserves ETag via X-Space-Version, and passes client UUIDs', async () => {
  const { DayTwoApiClient } = await import('../src/services/api/daytwoApi.ts');
  const { RemoteJournalRepository } = await import('../src/services/repository/remoteJournalRepository.ts');

  const store = new Map();
  const storage = {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => { store.set(k, v); },
    removeItem: async (k) => { store.delete(k); },
  };
  let spaceVersion = 3;
  let snapshotHits = 0;
  let lastMemoPostBody;

  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('https://api.example.test', '');
    const method = init.method ?? 'GET';
    const headers = init.headers ?? {};
    if (method === 'GET' && path === '/v1/space/snapshot') {
      snapshotHits += 1;
      const etag = `W/"space-sp-cache-v${spaceVersion}"`;
      if (headers['If-None-Match'] === etag) {
        return new Response(null, { status: 304 });
      }
      return new Response(
        JSON.stringify({
          space: {
            id: 'sp-cache', name: '캐시 커플', firstDay: '2026-06-13', includeFirstDay: true,
            symbolColors: [1, 0, 2], version: spaceVersion, mySlot: 1,
          },
          members: [{ slot: 1, displayName: '현산', bubble: '안녕', outfitSet: {}, profileMediaId: null }],
          memoCategories: [], memos: [], schedules: [], stickers: {}, daylogs: [], comments: {}, media: {},
        }),
        { status: 200, headers: { ETag: etag } },
      );
    }
    if (method === 'POST' && path === '/v1/spaces/sp-cache/memos') {
      lastMemoPostBody = JSON.parse(init.body);
      spaceVersion += 1;
      return new Response(JSON.stringify({ ...lastMemoPostBody, id: lastMemoPostBody.id, version: 1 }), {
        status: 201,
        headers: { 'X-Space-Version': String(spaceVersion) },
      });
    }
    throw new Error(`Unhandled ${method} ${path}`);
  };

  const makeRepo = () =>
    new RemoteJournalRepository({
      api: new DayTwoApiClient({
        baseUrl: 'https://api.example.test',
        devKey: 'dk',
        tokenStore: {
          load: async () => ({ accessToken: 'tok', refreshToken: 'ref', user: { id: 'u-cache', displayName: '현산', email: null } }),
          save: async () => {},
          clear: async () => {},
        },
        fetchImpl,
      }),
      storage,
    });

  const repo1 = makeRepo();
  assert.equal(await repo1.loadCached(), null);
  const loaded = await repo1.load();
  assert.equal(loaded.name, '캐시 커플');
  await new Promise(setImmediate);

  // Client UUID is forwarded on memo create, and X-Space-Version updates ETag in-place so next load hits 304
  const clientUuid = '11111111-2222-4333-8444-555555555555';
  const nextInput = {
    ...loaded,
    memos: [
      {
        id: clientUuid, title: '즉시 저장', body: '빠름', owner: 2, pinned: true, collapsed: false,
        size: 'md', order: 0, homeOrder: 0, background: '#FFFFFF', textColor: '#000000',
        checklist: false, items: [], images: [], fontSize: 15,
      },
    ],
  };
  const saved = await repo1.save(nextInput);
  assert.equal(lastMemoPostBody?.id, clientUuid);
  assert.equal(saved.memos[0]?.id, clientUuid);
  // Copy-on-write: unchanged collections and reconciled input preserve exact references to avoid redundant re-renders
  assert.equal(saved, nextInput);
  assert.equal(saved.schedules, loaded.schedules);
  assert.equal(saved.records, loaded.records);
  await new Promise(setImmediate);

  // Fresh repository instance (simulated cold app restart) hydrates cached journal immediately without network, then gets 304 on load()
  const repo2 = makeRepo();
  const cached = await repo2.loadCached();
  assert.equal(cached?.name, '캐시 커플');
  assert.equal(cached?.memos[0]?.id, clientUuid);
  const revalidated = await repo2.load();
  assert.equal(revalidated, cached, 'Cached ETag from X-Space-Version should hit 304 Not Modified');
  assert.equal(snapshotHits, 2);
});
