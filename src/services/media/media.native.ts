import { Directory, File, Paths } from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';
import { assetName, mediaMax } from './media-types';

const MAX_IMAGE_DIMENSION = 1600;
const JPEG_QUALITY = 0.8;

const root = new Directory(Paths.document, 'daytwo-media');
const cacheRoot = new Directory(Paths.cache, 'daytwo-media-cache');
const inFlightDownloads = new Map<string, Promise<{ uri: string; headers: Record<string, string> }>>();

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
      return 'image/jpeg';
    } catch {
      // Fall back to copying original file if manipulation fails
    }
  }

  const file = fileFor(id, mime);
  await source.copy(file, { overwrite: true });
  return mime;
}

export async function readAsset(id: string, mime: string) {
  return fileFor(id, mime).arrayBuffer();
}

export async function removeAsset(id: string, mime: string) {
  const file = fileFor(id, mime);
  if (file.exists) file.delete();
  const cached = cacheFileFor(id, mime);
  if (cached.exists) cached.delete();
}

export async function writeAsset(bytes: ArrayBuffer, id: string, mime: string) {
  root.create({ idempotent: true, intermediates: true });
  fileFor(id, mime).write(new Uint8Array(bytes));
}

export async function localSource(id: string, mime: string) {
  const file = fileFor(id, mime);
  if (file.exists) return file.uri;
  const cached = cacheFileFor(id, mime);
  if (cached.exists && cached.size > 0) return cached.uri;
  throw new Error('기기에 저장된 파일을 찾을 수 없어요.');
}

export async function remoteSource(
  source: { uri: string; headers: Record<string, string> },
  id?: string,
  mime?: string,
) {
  if (!id || !mime || mime.startsWith('video/')) return source;
  const cached = cacheFileFor(id, mime);
  if (cached.exists && cached.size > 0) {
    return { uri: cached.uri, headers: {} };
  }

  const key = assetName(id, mime);
  const existing = inFlightDownloads.get(key);
  if (existing) return existing;

  const task = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(source.uri, { headers: source.headers, signal: controller.signal });
      if (!response.ok) return source;
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength === 0) return source;
      cacheRoot.create({ idempotent: true, intermediates: true });
      cached.write(new Uint8Array(bytes));
      return { uri: cached.uri, headers: {} };
    } catch {
      return source;
    } finally {
      clearTimeout(timeout);
      inFlightDownloads.delete(key);
    }
  })();

  inFlightDownloads.set(key, task);
  return task;
}

export function releaseSource(uri: string) {
  void uri;
}
