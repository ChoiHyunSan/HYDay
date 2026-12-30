import { Directory, File, Paths } from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';
import { assetName, mediaMax } from './media-types';

const MAX_IMAGE_DIMENSION = 1600;
const JPEG_QUALITY = 0.8;
const MAX_CONCURRENT_DOWNLOADS = 3;
const MAX_CACHED_MEDIA_FILES = 300;
const MAX_MEMORY_CACHE_ENTRIES = 600;

const root = new Directory(Paths.document, 'daytwo-media');
const cacheRoot = new Directory(Paths.cache, 'daytwo-media-cache');
const inFlightDownloads = new Map<string, Promise<{ uri: string; headers: Record<string, string> }>>();
// In-memory LRU index of verified local/cached file URIs to avoid synchronous JSI disk stat() calls during FlatList scroll
const localUriCache = new Map<string, string>();
let activeDownloads = 0;
let cacheTrimmedThisSession = false;
const downloadWaiters: Array<() => void> = [];

function rememberLocalUri(key: string, uri: string) {
  localUriCache.delete(key);
  localUriCache.set(key, uri);
  if (localUriCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    localUriCache.delete(localUriCache.keys().next().value as string);
  }
}

function trimDiskCacheOnce() {
  if (cacheTrimmedThisSession) return;
  cacheTrimmedThisSession = true;
  try {
    const entries = cacheRoot.list();
    if (entries.length > MAX_CACHED_MEDIA_FILES) {
      for (const entry of entries.slice(0, entries.length - (MAX_CACHED_MEDIA_FILES - 40))) {
        localUriCache.delete(entry.name);
        entry.delete();
      }
    }
  } catch {
    // Ignore cache directory listing/eviction errors
  }
}

async function acquireDownloadSlot(): Promise<void> {
  if (activeDownloads < MAX_CONCURRENT_DOWNLOADS) {
    activeDownloads += 1;
    return;
  }
  await new Promise<void>((resolve) => downloadWaiters.push(resolve));
  activeDownloads += 1;
}

function releaseDownloadSlot() {
  activeDownloads = Math.max(0, activeDownloads - 1);
  const next = downloadWaiters.shift();
  if (next) next();
}

function fileFor(id: string, mime: string) {
  return new File(root, assetName(id, mime));
}

function cacheFileFor(id: string, mime: string) {
  return new File(cacheRoot, assetName(id, mime));
}

export async function storeAsset(asset: ImagePickerAsset, id: string, mime: string): Promise<string> {
  root.create({ idempotent: true, intermediates: true });
  const source = new File(asset.uri);
  if (source.size > mediaMax) throw new Error('파일은 25MB까지 첨부할 수 있어요.');

  if (mime.startsWith('image/')) {
    try {
      const actions =
        asset.width && asset.height && Math.max(asset.width, asset.height) > MAX_IMAGE_DIMENSION
          ? [asset.width >= asset.height ? { resize: { width: MAX_IMAGE_DIMENSION } } : { resize: { height: MAX_IMAGE_DIMENSION } }]
          : [];
      const result = await manipulateAsync(asset.uri, actions, {
        compress: JPEG_QUALITY,
        format: SaveFormat.JPEG,
      });
      const compressed = new File(result.uri);
      const target = fileFor(id, 'image/jpeg');
      try {
        await compressed.copy(target);
      } finally {
        try { compressed.delete(); } catch { /* Ignore temporary-file cleanup failure. */ }
      }
      rememberLocalUri(assetName(id, 'image/jpeg'), target.uri);
      return 'image/jpeg';
    } catch {
      // Fall back to copying original file if manipulation fails
    }
  }

  const file = fileFor(id, mime);
  await source.copy(file, { overwrite: true });
  rememberLocalUri(assetName(id, mime), file.uri);
  return mime;
}

export async function readAsset(id: string, mime: string) {
  return fileFor(id, mime).arrayBuffer();
}

export async function removeAsset(id: string, mime: string) {
  localUriCache.delete(assetName(id, mime));
  const file = fileFor(id, mime);
  if (file.exists) file.delete();
  const cached = cacheFileFor(id, mime);
  if (cached.exists) cached.delete();
}

export async function writeAsset(bytes: ArrayBuffer, id: string, mime: string) {
  root.create({ idempotent: true, intermediates: true });
  const target = fileFor(id, mime);
  target.write(new Uint8Array(bytes));
  rememberLocalUri(assetName(id, mime), target.uri);
}

export async function localSource(id: string, mime: string) {
  const key = assetName(id, mime);
  const memoized = localUriCache.get(key);
  if (memoized) return memoized;
  const file = fileFor(id, mime);
  if (file.exists) {
    rememberLocalUri(key, file.uri);
    return file.uri;
  }
  const cached = cacheFileFor(id, mime);
  if (cached.exists && cached.size > 0) {
    rememberLocalUri(key, cached.uri);
    return cached.uri;
  }
  throw new Error('기기에 저장된 파일을 찾을 수 없어요.');
}

export async function remoteSource(
  source: { uri: string; headers: Record<string, string> },
  id?: string,
  mime?: string,
) {
  if (!id || !mime || mime.startsWith('video/')) return source;
  const key = assetName(id, mime);
  const memoized = localUriCache.get(key);
  if (memoized) {
    return { uri: memoized, headers: {} };
  }
  const cached = cacheFileFor(id, mime);
  if (cached.exists && cached.size > 0) {
    rememberLocalUri(key, cached.uri);
    return { uri: cached.uri, headers: {} };
  }

  const existing = inFlightDownloads.get(key);
  if (existing) return existing;

  const task = (async () => {
    await acquireDownloadSlot();
    try {
      // Re-check cache after waiting for a download slot
      if (cached.exists && cached.size > 0) {
        rememberLocalUri(key, cached.uri);
        return { uri: cached.uri, headers: {} };
      }

      cacheRoot.create({ idempotent: true, intermediates: true });

      // Prefer native background streaming download when available (zero Hermes heap allocation & zero JS-thread disk write)
      if (typeof File.downloadFileAsync === 'function') {
        const tempFile = new File(cacheRoot, `${key}.part`);
        try {
          await File.downloadFileAsync(source.uri, tempFile, {
            headers: Object.keys(source.headers).length ? source.headers : undefined,
            idempotent: true,
          });
          if (tempFile.exists && tempFile.size > 0) {
            await tempFile.copy(cached, { overwrite: true });
            try { tempFile.delete(); } catch { /* Ignore temp cleanup failure. */ }
            rememberLocalUri(key, cached.uri);
            trimDiskCacheOnce();
            return { uri: cached.uri, headers: {} };
          }
          try { if (tempFile.exists) tempFile.delete(); } catch { /* Ignore temp cleanup failure. */ }
          return source;
        } catch {
          try { if (tempFile.exists) tempFile.delete(); } catch { /* Ignore temp cleanup failure. */ }
          return source;
        }
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      try {
        const response = await fetch(source.uri, { headers: source.headers, signal: controller.signal });
        if (!response.ok) return source;
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength === 0) return source;
        cached.write(new Uint8Array(bytes));
        rememberLocalUri(key, cached.uri);
        trimDiskCacheOnce();
        return { uri: cached.uri, headers: {} };
      } catch {
        return source;
      } finally {
        clearTimeout(timeout);
      }
    } finally {
      releaseDownloadSlot();
      inFlightDownloads.delete(key);
    }
  })();

  inFlightDownloads.set(key, task);
  return task;
}

export function invalidateLocalSource(id: string, mime: string) {
  localUriCache.delete(assetName(id, mime));
  try {
    const cached = cacheFileFor(id, mime);
    if (cached.exists) cached.delete();
  } catch {
    // Ignore stale cache cleanup failure
  }
}

export function releaseSource(uri: string) {
  void uri;
}
