import { apiBaseUrl, devApiKey } from '../../config/appVariant';
import { tokenStore as defaultTokenStore } from '../auth/tokenStore';
import type { AuthSession, AuthUser, TokenStore } from '../auth/types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type ApiOutfitSet = {
  male?: Record<string, string>;
  female?: Record<string, string>;
  background?: string;
};

export type ApiSavedOutfit = {
  id: string;
  outfitSet: ApiOutfitSet;
  createdAt: string;
};

export type ApiSpaceMember = {
  id?: string;
  userId?: string;
  slot: 0 | 1;
  displayName: string;
  bubble: string;
  outfitSet: ApiOutfitSet;
  profileMediaId: string | null;
};

export type ApiSpace = {
  id: string;
  name: string;
  firstDay: string;
  includeFirstDay: boolean;
  symbolColors: [number, number, number];
  bubble?: string;
  bubbleAuthorSlot?: 0 | 1 | null;
  maleSlot?: 0 | 1;
  version: number;
  mySlot: 0 | 1;
  members?: ApiSpaceMember[];
};

export type ApiMemoItem = {
  id: string;
  text: string;
  done: boolean;
};

export type ApiMemo = {
  id: string;
  title: string;
  body: string;
  owner: 0 | 1 | 2;
  category: string | null;
  pinned: boolean;
  size: 'sm' | 'md' | 'lg';
  order: number;
  background: string;
  textColor: string | null;
  checklist: boolean;
  items: ApiMemoItem[];
  images: string[];
  bold: boolean;
  underline: boolean;
  italic: boolean;
  fontSize: number | null;
  version: number;
};

export type ApiMemoInput = Omit<ApiMemo, 'id' | 'version'>;

export type ApiSchedule = {
  id: string;
  title: string;
  date: string;
  endDate: string;
  start: string;
  end: string;
  allDay: boolean;
  note: string;
  location: string;
  owner: 0 | 1 | 2 | 3;
  color?: number | null;
  items?: ApiMemoItem[];
  version: number;
};

export type ApiScheduleInput = Omit<ApiSchedule, 'id' | 'version'>;

export type ApiDaylog = {
  id: string;
  authorSlot: 0 | 1;
  authorDeleted?: boolean;
  authorName?: string;
  title?: string;
  date: string;
  note: string;
  location: string;
  mood?: string | null;
  mediaIds: string[];
  version: number;
  createdAt?: string;
};

export type ApiDaylogInput = {
  title?: string;
  date: string;
  note: string;
  location: string;
  mood?: null;
  mediaIds: string[];
};

export type ApiComment = {
  id: string;
  daylogId?: string;
  authorSlot: 0 | 1;
  authorDeleted?: boolean;
  authorName?: string;
  note: string;
  createdAt?: string;
};

export type ApiSnapshot = {
  space: Omit<ApiSpace, 'members'>;
  members: ApiSpaceMember[];
  memoCategories: string[];
  memos: ApiMemo[];
  schedules: ApiSchedule[];
  stickers?: Record<string, string>;
  daylogs: ApiDaylog[];
  comments: Record<string, ApiComment[]>;
  media: Record<string, string>;
};

export type ApiInvite = {
  code: string;
  expiresAt: string;
};

export type ApiUploadUrl = {
  mediaId: string;
  uploadUrl: string;
  expiresIn: number;
};

export type ApiMediaUrls = {
  urls: Record<string, { url: string; expiresIn: number }>;
};

export type DayTwoApiOptions = {
  baseUrl?: string;
  devKey?: string;
  tokenStore?: TokenStore;
  fetchImpl?: typeof fetch;
  onUnauthorized?: () => void;
  timeoutMs?: number;
};

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  headers?: Record<string, string>;
  timeoutMs?: number;
};

export class DayTwoApiClient {
  readonly baseUrl: string;
  readonly devKey: string;
  private readonly store: TokenStore;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private onUnauthorized?: () => void;
  private cachedSession: AuthSession | null | undefined = undefined;
  private refreshInFlight: Promise<AuthSession | null> | null = null;
  private latestSpaceVersion?: number;

  constructor(options: DayTwoApiOptions = {}) {
    this.baseUrl = (options.baseUrl ?? apiBaseUrl).replace(/\/+$/, '');
    this.devKey = options.devKey ?? devApiKey;
    this.store = options.tokenStore ?? defaultTokenStore;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.onUnauthorized = options.onUnauthorized;
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  setUnauthorizedHandler(handler?: () => void) {
    this.onUnauthorized = handler;
  }

  consumeLastSpaceVersion(): number | undefined {
    const version = this.latestSpaceVersion;
    this.latestSpaceVersion = undefined;
    return version;
  }

  private captureSpaceVersion(res: Response) {
    const raw = res.headers?.get?.('x-space-version');
    if (!raw) return;
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed > 0) {
      this.latestSpaceVersion = parsed;
    }
  }

  async getSession(): Promise<AuthSession | null> {
    if (this.cachedSession !== undefined) return this.cachedSession;
    this.cachedSession = await this.store.load();
    return this.cachedSession;
  }

  async setSession(session: AuthSession | null): Promise<void> {
    this.cachedSession = session;
    if (session) await this.store.save(session);
    else await this.store.clear();
  }

  buildHeaders(path: string, accessToken?: string, extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...(extra ?? {}) };
    if (this.devKey && path.startsWith('/v1/')) {
      headers['X-Dev-Key'] = this.devKey;
    }
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    return headers;
  }

  resolveUrl(urlOrPath: string): { url: string; isRelative: boolean } {
    if (/^https?:\/\//i.test(urlOrPath)) {
      return { url: urlOrPath, isRelative: false };
    }
    const normalized = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
    return { url: `${this.baseUrl}${normalized}`, isRelative: true };
  }

  private async fetchWithTimeout(url: string, init: RequestInit, timeoutMs = this.timeoutMs): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await this.fetchImpl(url, { ...init, signal: controller.signal });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(0, 'NETWORK_ERROR', '네트워크 연결을 확인해 주세요.');
    } finally {
      clearTimeout(timer);
    }
  }

  private async refreshSession(): Promise<AuthSession | null> {
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = (async () => {
      const current = await this.getSession();
      if (!current?.refreshToken) {
        await this.setSession(null);
        return null;
      }
      try {
        const res = await this.fetchWithTimeout(`${this.baseUrl}/v1/auth/refresh`, {
          method: 'POST',
          headers: this.buildHeaders('/v1/auth/refresh', undefined, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });
        if (!res.ok) {
          await this.setSession(null);
          return null;
        }
        const rotated = (await res.json()) as { accessToken: string; refreshToken: string };
        const next: AuthSession = {
          accessToken: rotated.accessToken,
          refreshToken: rotated.refreshToken,
          user: current.user,
        };
        await this.setSession(next);
        return next;
      } catch {
        return null;
      }
    })().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  private async requestRaw(path: string, options: RequestOptions = {}, retried = false): Promise<Response> {
    const auth = options.auth ?? true;
    const session = auth ? await this.getSession() : null;
    const headers = this.buildHeaders(path, auth ? session?.accessToken : undefined, {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers ?? {}),
    });

    const response = await this.fetchWithTimeout(
      `${this.baseUrl}${path}`,
      {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      },
      options.timeoutMs,
    );

    if (response.status === 401 && auth && !retried) {
      const refreshed = await this.refreshSession();
      if (refreshed) {
        return this.requestRaw(path, options, true);
      }
      this.onUnauthorized?.();
    }

    if (response.status !== 304 && !response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        code?: string;
        error?: { code?: string; message?: string; details?: unknown } | string;
        message?: string;
        details?: unknown;
      };
      const nested = typeof payload.error === 'object' && payload.error ? payload.error : undefined;
      const code = nested?.code ?? payload.code ?? `HTTP_${response.status}`;
      const message =
        nested?.message ??
        payload.message ??
        (typeof payload.error === 'string' ? payload.error : undefined) ??
        `요청에 실패했어요. (${response.status})`;
      throw new ApiError(response.status, code, message, nested?.details ?? payload.details);
    }

    this.captureSpaceVersion(response);
    return response;
  }

  private async requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const res = await this.requestRaw(path, options);
    return (await res.json()) as T;
  }

  private async requestVoid(path: string, options: RequestOptions = {}): Promise<void> {
    await this.requestRaw(path, options);
  }

  // --- Auth ---

  async loginWithGoogle(idToken: string, nonce?: string): Promise<AuthSession> {
    const session = await this.requestJson<AuthSession>('/v1/auth/google', {
      method: 'POST',
      auth: false,
      body: nonce ? { idToken, nonce } : { idToken },
    });
    await this.setSession(session);
    return session;
  }

  async devLogin(subject: string, displayName = '', email?: string): Promise<AuthSession> {
    const session = await this.requestJson<AuthSession>('/v1/auth/dev-login', {
      method: 'POST',
      auth: false,
      body: { subject, displayName, ...(email ? { email } : {}) },
    });
    await this.setSession(session);
    return session;
  }

  async logout(): Promise<void> {
    const current = await this.getSession();
    try {
      if (current?.refreshToken) {
        await this.requestVoid('/v1/auth/logout', {
          method: 'POST',
          auth: false,
          body: { refreshToken: current.refreshToken },
        });
      }
    } finally {
      await this.setSession(null);
    }
  }

  async deleteAccount(): Promise<void> {
    await this.requestVoid('/v1/account', { method: 'DELETE' });
    await this.setSession(null);
  }

  // --- Space & Invite ---

  getSpace(): Promise<ApiSpace> {
    return this.requestJson<ApiSpace>('/v1/space');
  }

  createSpace(body: { name?: string; firstDay?: string; includeFirstDay?: boolean; displayName?: string } = {}): Promise<ApiSpace> {
    return this.requestJson<ApiSpace>('/v1/space', { method: 'POST', body });
  }

  patchSpace(body: {
    version: number;
    name?: string;
    firstDay?: string;
    includeFirstDay?: boolean;
    symbolColors?: [number, number, number];
    maleSlot?: 0 | 1;
  }): Promise<ApiSpace> {
    return this.requestJson<ApiSpace>('/v1/space', { method: 'PATCH', body });
  }

  patchMyMember(body: {
    displayName?: string;
    bubble?: string;
    outfitSet?: ApiOutfitSet;
    profileMediaId?: string | null;
  }): Promise<ApiSpaceMember> {
    return this.requestJson<ApiSpaceMember>('/v1/space/member/me', { method: 'PATCH', body });
  }

  createInvite(): Promise<ApiInvite> {
    return this.requestJson<ApiInvite>('/v1/invites', { method: 'POST' });
  }

  acceptInvite(code: string): Promise<ApiSpace> {
    return this.requestJson<ApiSpace>('/v1/invites/accept', { method: 'POST', body: { code } });
  }

  leaveSpace(): Promise<void> {
    return this.requestVoid('/v1/space/membership', { method: 'DELETE' });
  }

  // --- Snapshot ---

  async getSnapshot(etag?: string): Promise<{ notModified: true } | { notModified: false; etag?: string; data: ApiSnapshot }> {
    const res = await this.requestRaw('/v1/space/snapshot', {
      headers: etag ? { 'If-None-Match': etag } : undefined,
    });
    if (res.status === 304) {
      return { notModified: true };
    }
    const nextEtag = res.headers.get('etag') ?? res.headers.get('ETag') ?? undefined;
    const data = (await res.json()) as ApiSnapshot;
    return { notModified: false, etag: nextEtag, data };
  }

  // --- Memos & Categories ---

  createMemoCategory(spaceId: string, name: string): Promise<{ id: string; name: string }> {
    return this.requestJson(`/v1/spaces/${encodeURIComponent(spaceId)}/memo-categories`, {
      method: 'POST',
      body: { name },
    });
  }

  deleteMemoCategory(spaceId: string, name: string): Promise<void> {
    return this.requestVoid(
      `/v1/spaces/${encodeURIComponent(spaceId)}/memo-categories/${encodeURIComponent(name)}`,
      { method: 'DELETE' },
    );
  }

  createMemo(spaceId: string, body: ApiMemoInput & { id?: string }): Promise<ApiMemo> {
    return this.requestJson(`/v1/spaces/${encodeURIComponent(spaceId)}/memos`, { method: 'POST', body });
  }

  patchMemo(spaceId: string, id: string, body: Partial<ApiMemoInput> & { version: number }): Promise<ApiMemo> {
    return this.requestJson(
      `/v1/spaces/${encodeURIComponent(spaceId)}/memos/${encodeURIComponent(id)}`,
      { method: 'PATCH', body },
    );
  }

  deleteMemo(spaceId: string, id: string): Promise<void> {
    return this.requestVoid(
      `/v1/spaces/${encodeURIComponent(spaceId)}/memos/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  }

  // --- Schedules ---

  createSchedule(spaceId: string, body: ApiScheduleInput & { id?: string }): Promise<ApiSchedule> {
    return this.requestJson(`/v1/spaces/${encodeURIComponent(spaceId)}/schedules`, { method: 'POST', body });
  }

  patchSchedule(spaceId: string, id: string, body: Partial<ApiScheduleInput> & { version: number }): Promise<ApiSchedule> {
    return this.requestJson(
      `/v1/spaces/${encodeURIComponent(spaceId)}/schedules/${encodeURIComponent(id)}`,
      { method: 'PATCH', body },
    );
  }

  deleteSchedule(spaceId: string, id: string): Promise<void> {
    return this.requestVoid(
      `/v1/spaces/${encodeURIComponent(spaceId)}/schedules/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  }

  // --- Calendar Stickers ---

  putSticker(spaceId: string, date: string, stickerId: string | null): Promise<{ date: string; stickerId: string | null }> {
    return this.requestJson(
      `/v1/spaces/${encodeURIComponent(spaceId)}/stickers/${encodeURIComponent(date)}`,
      { method: 'PUT', body: { stickerId } },
    );
  }

  // --- Daylogs & Comments ---

  createDaylog(spaceId: string, body: ApiDaylogInput & { id?: string }): Promise<ApiDaylog> {
    return this.requestJson(`/v1/spaces/${encodeURIComponent(spaceId)}/daylogs`, { method: 'POST', body });
  }

  patchDaylog(spaceId: string, id: string, body: Partial<ApiDaylogInput> & { version: number }): Promise<ApiDaylog> {
    return this.requestJson(
      `/v1/spaces/${encodeURIComponent(spaceId)}/daylogs/${encodeURIComponent(id)}`,
      { method: 'PATCH', body },
    );
  }

  deleteDaylog(spaceId: string, id: string): Promise<void> {
    return this.requestVoid(
      `/v1/spaces/${encodeURIComponent(spaceId)}/daylogs/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  }

  createComment(spaceId: string, daylogId: string, note: string, id?: string): Promise<ApiComment> {
    return this.requestJson(
      `/v1/spaces/${encodeURIComponent(spaceId)}/daylogs/${encodeURIComponent(daylogId)}/comments`,
      { method: 'POST', body: id ? { id, note } : { note } },
    );
  }

  patchComment(spaceId: string, daylogId: string, commentId: string, note: string): Promise<ApiComment> {
    return this.requestJson(
      `/v1/spaces/${encodeURIComponent(spaceId)}/daylogs/${encodeURIComponent(daylogId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'PATCH', body: { note } },
    );
  }

  deleteComment(spaceId: string, daylogId: string, commentId: string): Promise<void> {
    return this.requestVoid(
      `/v1/spaces/${encodeURIComponent(spaceId)}/daylogs/${encodeURIComponent(daylogId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' },
    );
  }

  // --- Saved Couple Outfits ---

  listSavedOutfits(): Promise<{ items: ApiSavedOutfit[] }> {
    return this.requestJson('/v1/saved-outfits');
  }

  createSavedOutfit(outfitSet: ApiOutfitSet): Promise<ApiSavedOutfit> {
    return this.requestJson('/v1/saved-outfits', {
      method: 'POST',
      body: { outfitSet },
    });
  }

  deleteSavedOutfit(id: string): Promise<void> {
    return this.requestVoid(`/v1/saved-outfits/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  // --- Push Notifications ---

  registerPushToken(token: string, platform: 'android' | 'ios'): Promise<{ ok: true }> {
    return this.requestJson('/v1/push-tokens', {
      method: 'POST',
      body: { token, platform },
    });
  }

  unregisterPushToken(token: string): Promise<void> {
    return this.requestVoid('/v1/push-tokens', {
      method: 'DELETE',
      body: { token },
    });
  }

  // --- Media ---

  requestMediaUploadUrl(spaceId: string, mimeType: string, byteSize: number): Promise<ApiUploadUrl> {
    return this.requestJson(`/v1/spaces/${encodeURIComponent(spaceId)}/media/upload-url`, {
      method: 'POST',
      body: { mimeType, byteSize },
    });
  }

  async uploadMediaBinary(uploadUrl: string, bytes: ArrayBuffer, mimeType: string): Promise<void> {
    const { url, isRelative } = this.resolveUrl(uploadUrl);
    const session = isRelative ? await this.getSession() : null;
    const headers = isRelative
      ? this.buildHeaders(uploadUrl.startsWith('/') ? uploadUrl : `/${uploadUrl}`, session?.accessToken, {
          'Content-Type': mimeType,
        })
      : { 'Content-Type': mimeType };

    const res = await this.fetchWithTimeout(
      url,
      { method: 'PUT', headers, body: new Uint8Array(bytes) },
      60_000,
    );
    if (!res.ok) {
      throw new ApiError(res.status, 'MEDIA_UPLOAD_FAILED', '사진·영상 업로드에 실패했어요.');
    }
  }

  completeMediaUpload(spaceId: string, mediaId: string): Promise<{ mediaId: string; status: 'ready' }> {
    return this.requestJson(
      `/v1/spaces/${encodeURIComponent(spaceId)}/media/${encodeURIComponent(mediaId)}/complete`,
      { method: 'POST' },
    );
  }

  async uploadMediaDirect(
    spaceId: string,
    bytes: ArrayBuffer,
    mimeType: string,
    retried = false,
  ): Promise<{ mediaId: string; status: 'ready' }> {
    const path = `/v1/spaces/${encodeURIComponent(spaceId)}/media/direct`;
    const session = await this.getSession();
    const headers = this.buildHeaders(path, session?.accessToken, {
      'Content-Type': mimeType,
    });
    const res = await this.fetchWithTimeout(
      `${this.baseUrl}${path}`,
      { method: 'POST', headers, body: new Uint8Array(bytes) },
      60_000,
    );
    if (res.status === 401 && !retried) {
      const refreshed = await this.refreshSession();
      if (refreshed) {
        return this.uploadMediaDirect(spaceId, bytes, mimeType, true);
      }
      this.onUnauthorized?.();
    }
    if (!res.ok) {
      throw new ApiError(res.status, 'MEDIA_UPLOAD_FAILED', '사진·영상 업로드에 실패했어요.');
    }
    this.captureSpaceVersion(res);
    return (await res.json()) as { mediaId: string; status: 'ready' };
  }

  getMediaUrls(spaceId: string, mediaIds: string[]): Promise<ApiMediaUrls> {
    return this.requestJson(`/v1/spaces/${encodeURIComponent(spaceId)}/media/urls`, {
      method: 'POST',
      body: { mediaIds },
    });
  }

  async authenticatedSource(urlOrPath: string): Promise<{ uri: string; headers: Record<string, string> }> {
    const { url, isRelative } = this.resolveUrl(urlOrPath);
    if (!isRelative) return { uri: url, headers: {} };
    const session = await this.getSession();
    const path = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
    return { uri: url, headers: this.buildHeaders(path, session?.accessToken) };
  }
}

export type { AuthSession, AuthUser };
export const daytwoApi = new DayTwoApiClient();
