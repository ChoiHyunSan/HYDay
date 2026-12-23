import { randomUUID } from 'expo-crypto';
import { removeAsset } from '../../services/media/media';
import type { DaylogEntry } from '../../shared/domain/model';
import { moveMemoToTarget, widgetHeights, type CoupleJournal, type MemoNote, type WidgetSize } from './coupleJournal';

export function useJournalActions({
  data,
  update,
  onError,
  onAfterErasePhoto,
}: {
  data: CoupleJournal;
  update: (transform: (current: CoupleJournal) => CoupleJournal) => Promise<void>;
  onError: (message: string) => void;
  onAfterErasePhoto: () => void;
}) {
  function toggleMemoItem(memoId: string, itemId: string) {
    void update((old) => ({
      ...old,
      memos: old.memos.map((memo) =>
        memo.id === memoId
          ? { ...memo, items: memo.items.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item)) }
          : memo,
      ),
    })).catch(() => onError('체크 상태를 저장할 수 없어요.'));
  }

  function toggleMemoCollapse(memoId: string) {
    void update((old) => ({
      ...old,
      memos: old.memos.map((memo) => (memo.id === memoId ? { ...memo, collapsed: !memo.collapsed } : memo)),
    })).catch(() => onError('메모 상태를 저장할 수 없어요.'));
  }

  function setMemoSize(memoId: string, nextSize: WidgetSize, expand = false) {
    void update((old) => ({
      ...old,
      memos: old.memos.map((memo) =>
        memo.id === memoId
          ? { ...memo, size: nextSize, height: widgetHeights[nextSize], collapsed: expand ? false : memo.collapsed }
          : memo,
      ),
    })).catch(() => onError('위젯 크기를 저장할 수 없어요.'));
  }

  function toggleMemoPin(memoId: string) {
    void update((old) => ({
      ...old,
      memos: old.memos.map((memo) => (memo.id === memoId ? { ...memo, pinned: !memo.pinned } : memo)),
    })).catch(() => onError('즐겨찾기를 저장할 수 없어요.'));
  }

  function addMemoCategory(name: string) {
    const clean = name.trim().slice(0, 20);
    if (!clean || clean === '전체') return;
    void update((old) => ({
      ...old,
      memoCategories: old.memoCategories.includes(clean) ? old.memoCategories : [...old.memoCategories, clean],
    })).catch(() => onError('카테고리를 추가할 수 없어요.'));
  }

  function deleteMemoCategory(name: string) {
    void update((old) => ({
      ...old,
      memoCategories: old.memoCategories.filter((item) => item !== name),
      memos: old.memos.map((memo) => (memo.category === name ? { ...memo, category: undefined } : memo)),
    })).catch(() => onError('카테고리를 삭제할 수 없어요.'));
  }

  function dropReorderMemo(
    draggedId: string,
    targetId: string,
    filter: (memo: MemoNote) => boolean,
    orderKey: 'order' | 'homeOrder',
  ) {
    void update((old) => ({
      ...old,
      memos: moveMemoToTarget(old.memos, draggedId, targetId, filter, orderKey),
    })).catch(() => onError('위젯 순서를 저장할 수 없어요.'));
  }

  async function saveMemo(memo: MemoNote, files: Record<string, string>) {
    let unusedAssets: Array<[string, string]> = [];
    await update((old) => {
      const existing = old.memos.find((item) => item.id === memo.id);
      const unused = existing?.images.filter((id) => !memo.images.includes(id)) ?? [];
      unusedAssets = unused.map((id) => [id, old.media[id]]);
      const media = { ...old.media, ...files };
      unused.forEach((id) => delete media[id]);
      const exists = Boolean(existing);
      const nextMemos = exists
        ? old.memos.map((item) => (item.id === memo.id ? memo : item))
        : [
            { ...memo, order: 0, homeOrder: 0 },
            ...old.memos.map((item) => ({ ...item, order: item.order + 1, homeOrder: item.homeOrder + 1 })),
          ];
      return { ...old, memos: nextMemos, media };
    });
    await Promise.allSettled(unusedAssets.map(([id, mime]) => removeAsset(id, mime)));
  }

  async function deleteMemo(memoId: string) {
    let removedAssets: Array<[string, string]> = [];
    await update((old) => {
      const existing = old.memos.find((item) => item.id === memoId);
      removedAssets = (existing?.images ?? []).map((id) => [id, old.media[id]]);
      const media = { ...old.media };
      existing?.images.forEach((id) => delete media[id]);
      return { ...old, memos: old.memos.filter((item) => item.id !== memoId), media };
    });
    if (removedAssets.length) {
      await Promise.allSettled(removedAssets.map(([id, mime]) => removeAsset(id, mime)));
    }
  }

  function saveComment(entryId: string, note: string, id?: string) {
    return update((old) => {
      const thread = old.comments[entryId] ?? [];
      if (id && !thread.some((comment) => comment.id === id && comment.author === old.active)) {
        throw new Error('이 코멘트를 편집할 수 없어요.');
      }
      const comments = id
        ? thread.map((comment) => (comment.id === id ? { ...comment, note } : comment))
        : [...thread, { id: randomUUID(), note, author: old.active }];
      return { ...old, comments: { ...old.comments, [entryId]: comments } };
    });
  }

  function deleteComment(entryId: string, id: string) {
    return update((old) => {
      const thread = old.comments[entryId] ?? [];
      return {
        ...old,
        comments: {
          ...old.comments,
          [entryId]: thread.filter((comment) => !(comment.id === id && comment.author === old.active)),
        },
      };
    });
  }

  async function savePhoto(entry: DaylogEntry, files: Record<string, string>) {
    const original = data.records.find(({ id }) => id === entry.id);
    const unused = original?.media.filter((id) => !entry.media.includes(id)) ?? [];
    await update((old) => {
      const authors = { ...old.authors };
      authors[entry.id] ??= old.active;
      const media = { ...old.media, ...files };
      unused.forEach((id) => delete media[id]);
      return { ...old, records: [entry, ...old.records.filter(({ id }) => id !== entry.id)], media, authors };
    });
    await Promise.allSettled(unused.map((id) => removeAsset(id, data.media[id])));
  }

  async function erasePhoto(entry: DaylogEntry) {
    await update((old) => {
      const media = { ...old.media };
      const comments = { ...old.comments };
      const authors = { ...old.authors };
      entry.media.forEach((id) => delete media[id]);
      delete comments[entry.id];
      delete authors[entry.id];
      return { ...old, records: old.records.filter(({ id }) => id !== entry.id), media, comments, authors };
    });
    await Promise.allSettled(entry.media.map((id) => removeAsset(id, data.media[id])));
    onAfterErasePhoto();
  }

  return {
    toggleMemoItem,
    toggleMemoCollapse,
    setMemoSize,
    toggleMemoPin,
    addMemoCategory,
    deleteMemoCategory,
    dropReorderMemo,
    saveMemo,
    deleteMemo,
    saveComment,
    deleteComment,
    savePhoto,
    erasePhoto,
  };
}
