import { randomUUID } from 'expo-crypto';
import { useMemo, useRef } from 'react';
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
  const ctxRef = useRef({ data, update, onError, onAfterErasePhoto });
  ctxRef.current = { data, update, onError, onAfterErasePhoto };

  return useMemo(() => {
    function toggleMemoItem(memoId: string, itemId: string) {
      const { update: runUpdate, onError: reportError } = ctxRef.current;
      void runUpdate((old) => ({
        ...old,
        memos: old.memos.map((memo) =>
          memo.id === memoId
            ? { ...memo, items: memo.items.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item)) }
            : memo,
        ),
      })).catch(() => reportError('체크 상태를 저장할 수 없어요.'));
    }

    function toggleMemoCollapse(memoId: string) {
      const { update: runUpdate, onError: reportError } = ctxRef.current;
      void runUpdate((old) => ({
        ...old,
        memos: old.memos.map((memo) => (memo.id === memoId ? { ...memo, collapsed: !memo.collapsed } : memo)),
      })).catch(() => reportError('메모 상태를 저장할 수 없어요.'));
    }

    function setMemoSize(memoId: string, nextSize: WidgetSize, expand = false) {
      const { update: runUpdate, onError: reportError } = ctxRef.current;
      void runUpdate((old) => ({
        ...old,
        memos: old.memos.map((memo) =>
          memo.id === memoId
            ? { ...memo, size: nextSize, height: widgetHeights[nextSize], collapsed: expand ? false : memo.collapsed }
            : memo,
        ),
      })).catch(() => reportError('위젯 크기를 저장할 수 없어요.'));
    }

    function toggleMemoPin(memoId: string) {
      const { update: runUpdate, onError: reportError } = ctxRef.current;
      void runUpdate((old) => ({
        ...old,
        memos: old.memos.map((memo) => (memo.id === memoId ? { ...memo, pinned: !memo.pinned } : memo)),
      })).catch(() => reportError('즐겨찾기를 저장할 수 없어요.'));
    }

    function addMemoCategory(name: string) {
      const clean = name.trim().slice(0, 20);
      if (!clean || clean === '전체') return;
      const { update: runUpdate, onError: reportError } = ctxRef.current;
      void runUpdate((old) => ({
        ...old,
        memoCategories: old.memoCategories.includes(clean) ? old.memoCategories : [...old.memoCategories, clean],
      })).catch(() => reportError('카테고리를 추가할 수 없어요.'));
    }

    function deleteMemoCategory(name: string) {
      const { update: runUpdate, onError: reportError } = ctxRef.current;
      void runUpdate((old) => ({
        ...old,
        memoCategories: old.memoCategories.filter((item) => item !== name),
        memos: old.memos.map((memo) => (memo.category === name ? { ...memo, category: undefined } : memo)),
      })).catch(() => reportError('카테고리를 삭제할 수 없어요.'));
    }

    function dropReorderMemo(
      draggedId: string,
      targetId: string,
      filter: (memo: MemoNote) => boolean,
      orderKey: 'order' | 'homeOrder',
    ) {
      const { update: runUpdate, onError: reportError } = ctxRef.current;
      void runUpdate((old) => ({
        ...old,
        memos: moveMemoToTarget(old.memos, draggedId, targetId, filter, orderKey),
      })).catch(() => reportError('위젯 순서를 저장할 수 없어요.'));
    }

    async function saveMemo(memo: MemoNote, files: Record<string, string>) {
      const { data: currentData, update: runUpdate } = ctxRef.current;
      const existingBefore = currentData.memos.find((item) => item.id === memo.id);
      const unused = existingBefore?.images.filter((id) => !memo.images.includes(id)) ?? [];
      const unusedAssets: Array<[string, string]> = unused.map((id) => [id, currentData.media[id]]);
      const hasAddedFiles = Object.keys(files).length > 0;
      await runUpdate((old) => {
        const existing = old.memos.find((item) => item.id === memo.id);
        const dropIds = existing?.images.filter((id) => !memo.images.includes(id)) ?? [];
        const media =
          hasAddedFiles || dropIds.length > 0
            ? (() => {
                const nextMedia = { ...old.media, ...files };
                dropIds.forEach((id) => delete nextMedia[id]);
                return nextMedia;
              })()
            : old.media;
        const exists = Boolean(existing);
        const nextMemos = exists
          ? old.memos.map((item) => (item.id === memo.id ? memo : item))
          : [
              { ...memo, order: 0, homeOrder: 0 },
              ...old.memos.map((item) => ({ ...item, order: item.order + 1, homeOrder: item.homeOrder + 1 })),
            ];
        return { ...old, memos: nextMemos, media };
      });
      if (unusedAssets.length) {
        await Promise.allSettled(unusedAssets.map(([id, mime]) => removeAsset(id, mime)));
      }
    }

    async function deleteMemo(memoId: string) {
      const { data: currentData, update: runUpdate } = ctxRef.current;
      const existingBefore = currentData.memos.find((item) => item.id === memoId);
      const removedAssets: Array<[string, string]> = (existingBefore?.images ?? []).map((id) => [id, currentData.media[id]]);
      await runUpdate((old) => {
        const existing = old.memos.find((item) => item.id === memoId);
        const dropIds = existing?.images ?? [];
        const media =
          dropIds.length > 0
            ? (() => {
                const nextMedia = { ...old.media };
                dropIds.forEach((id) => delete nextMedia[id]);
                return nextMedia;
              })()
            : old.media;
        return { ...old, memos: old.memos.filter((item) => item.id !== memoId), media };
      });
      if (removedAssets.length) {
        await Promise.allSettled(removedAssets.map(([id, mime]) => removeAsset(id, mime)));
      }
    }

    function saveComment(entryId: string, note: string, id?: string) {
      const targetId = id ?? randomUUID();
      return ctxRef.current.update((old) => {
        const thread = old.comments[entryId] ?? [];
        if (id && !thread.some((comment) => comment.id === id && comment.author === old.active)) {
          throw new Error('이 코멘트를 편집할 수 없어요.');
        }
        const comments = id
          ? thread.map((comment) => (comment.id === id ? { ...comment, note } : comment))
          : [...thread, { id: targetId, note, author: old.active }];
        return { ...old, comments: { ...old.comments, [entryId]: comments } };
      });
    }

    function deleteComment(entryId: string, id: string) {
      return ctxRef.current.update((old) => {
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
      const { data: currentData, update: runUpdate } = ctxRef.current;
      const original = currentData.records.find(({ id }) => id === entry.id);
      const unused = original?.media.filter((id) => !entry.media.includes(id)) ?? [];
      const hasAddedFiles = Object.keys(files).length > 0;
      await runUpdate((old) => {
        const authors = entry.id in old.authors ? old.authors : { ...old.authors, [entry.id]: old.active };
        const media =
          hasAddedFiles || unused.length > 0
            ? (() => {
                const nextMedia = { ...old.media, ...files };
                unused.forEach((id) => delete nextMedia[id]);
                return nextMedia;
              })()
            : old.media;
        return { ...old, records: [entry, ...old.records.filter(({ id }) => id !== entry.id)], media, authors };
      });
      if (unused.length) {
        await Promise.allSettled(unused.map((id) => removeAsset(id, currentData.media[id])));
      }
    }

    async function erasePhoto(entry: DaylogEntry) {
      const { data: currentData, update: runUpdate, onAfterErasePhoto: afterErase } = ctxRef.current;
      await runUpdate((old) => {
        const media =
          entry.media.length > 0
            ? (() => {
                const nextMedia = { ...old.media };
                entry.media.forEach((id) => delete nextMedia[id]);
                return nextMedia;
              })()
            : old.media;
        const comments = entry.id in old.comments ? (() => {
          const nextComments = { ...old.comments };
          delete nextComments[entry.id];
          return nextComments;
        })() : old.comments;
        const authors = entry.id in old.authors ? (() => {
          const nextAuthors = { ...old.authors };
          delete nextAuthors[entry.id];
          return nextAuthors;
        })() : old.authors;
        return { ...old, records: old.records.filter(({ id }) => id !== entry.id), media, comments, authors };
      });
      if (entry.media.length) {
        await Promise.allSettled(entry.media.map((id) => removeAsset(id, currentData.media[id])));
      }
      afterErase();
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
  }, []);
}
