import type { ImagePickerAsset } from 'expo-image-picker';
import { mediaMax } from './media-types';
import { isDemo } from '../../config/appVariant';

async function assetDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(isDemo ? 'daytwo-demo-media' : 'daytwo-media', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('assets');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function access<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await assetDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('assets', mode);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      const request = action(transaction.objectStore('assets'));
    });
  } finally {
    db.close();
  }
}

export async function storeAsset(asset: ImagePickerAsset, id: string, mime: string): Promise<string> {
  const input = asset.file ?? await (await fetch(asset.uri)).blob();
  if (input.size > mediaMax) throw new Error('파일은 25MB까지 첨부할 수 있어요.');
  await access('readwrite', (store) => store.put(input.slice(0, input.size, mime), id));
  return mime;
}

async function blob(id: string) {
  const file = await access<Blob | undefined>('readonly', (store) => store.get(id));
  if (!file) throw new Error('기기에 저장된 파일을 찾을 수 없어요.');
  return file;
}

export async function readAsset(id: string, mime: string) {
  void mime;
  return (await blob(id)).arrayBuffer();
}

export async function removeAsset(id: string, mime: string) {
  void mime;
  await access('readwrite', (store) => store.delete(id));
}

export async function writeAsset(bytes: ArrayBuffer, id: string, mime: string) {
  await access('readwrite', (store) => store.put(new Blob([bytes], { type: mime }), id));
}

export async function localSource(id: string, mime: string) {
  void mime;
  return URL.createObjectURL(await blob(id));
}

export async function remoteSource(
  source: { uri: string; headers: Record<string, string> },
  id?: string,
  mime?: string,
) {
  void id;
  void mime;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(source.uri, { headers: source.headers, signal: controller.signal });
    if (!response.ok) throw new Error('공유 파일을 열 수 없어요.');
    return { uri: URL.createObjectURL(await response.blob()), headers: {} };
  } finally {
    clearTimeout(timeout);
  }
}

export function invalidateLocalSource(id: string, mime: string) {
  void id;
  void mime;
}

export function releaseSource(uri: string) {
  if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
}
