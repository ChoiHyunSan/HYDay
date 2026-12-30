import { randomUUID } from 'expo-crypto';
import {
  Check, Image as ImageIcon, Plus, SquareCheck, Trash2, X,
} from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, Platform } from 'react-native';
import { removeAsset } from '../../../services/media/media';
import { Button, colors, fonts, IconButton, Notice, Sheet, SwitchRow, ui } from '../../../shared/ui/ui';
import {
  memoBackgrounds, memoTextColors, type MemoBackground, type MemoCheckItem, type MemoNote, type MemoTextColor,
} from '../coupleJournal';
import { PhotoMedia } from '../daylog/PhotoMedia';

const EMPTY_CHECK_ITEMS: MemoCheckItem[] = [];

export function QuickMemoEditor({
  memo,
  defaultCategory,
  defaultPinned = false,
  categories,
  media,
  onAddCategory,
  close,
  save,
  erase,
  onBackgroundError,
}: {
  memo?: MemoNote;
  defaultCategory?: string;
  defaultPinned?: boolean;
  categories: string[];
  media: Record<string, string>;
  onAddCategory: (name: string) => void;
  close: () => void;
  save: (memo: MemoNote, files: Record<string, string>) => Promise<void>;
  erase?: (id: string) => Promise<void>;
  onBackgroundError?: (message: string) => void;
}) {
  const [title, setTitle] = useState(memo?.title ?? '');
  const [body, setBody] = useState(memo?.body ?? '');
  const [category, setCategory] = useState<string | undefined>(memo?.category ?? defaultCategory);
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const initialPinned = memo?.pinned ?? defaultPinned;
  const [pinned, setPinned] = useState(initialPinned);
  const [background, setBackground] = useState<MemoBackground>(memo?.background ?? '#FFFFFF');
  const [textColor, setTextColor] = useState<MemoTextColor>(memo?.textColor ?? '#000000');
  const [openMenu, setOpenMenu] = useState<'background' | 'text' | null>(null);
  const [checklist, setChecklist] = useState(memo?.checklist ?? false);
  const initialItems = memo?.items ?? EMPTY_CHECK_ITEMS;
  const [items, setItems] = useState<MemoCheckItem[]>(initialItems);
  const initialItemsJson = useMemo(() => JSON.stringify(initialItems), [initialItems]);
  const [images, setImages] = useState<string[]>(memo?.images ?? []);
  const [files] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const draftIdRef = useRef(memo?.id || randomUUID());
  const writing = useRef(false);
  const titleInputRef = useRef<TextInput>(null);
  const bodyInputRef = useRef<TextInput>(null);
  const itemRefs = useRef<Record<string, TextInput | null>>({});
  const lastFocusedRef = useRef<'title' | 'body' | string | null>(null);
  const restoringFocusRef = useRef(false);

  function restoreActiveInputFocus() {
    const target = lastFocusedRef.current;
    if (!target) return;
    const node = target === 'title' ? titleInputRef.current : target === 'body' ? bodyInputRef.current : itemRefs.current[target];
    if (!node) return;
    restoringFocusRef.current = true;
    requestAnimationFrame(() => {
      node.focus();
      requestAnimationFrame(() => {
        restoringFocusRef.current = false;
      });
    });
  }

  function handleInputFocus(target: 'title' | 'body' | string) {
    lastFocusedRef.current = target;
    if (!restoringFocusRef.current) setOpenMenu(null);
  }

  const keepKeyboardProps = Platform.OS === 'web'
    ? ({ onPointerDown: (e: { preventDefault: () => void }) => e.preventDefault() } as Record<string, unknown>)
    : ({ focusable: false } as Record<string, unknown>);

  const dirty =
    title !== (memo?.title ?? '') ||
    body !== (memo?.body ?? '') ||
    (category ?? '') !== (memo?.category ?? defaultCategory ?? '') ||
    pinned !== initialPinned ||
    background !== (memo?.background ?? '#FFFFFF') ||
    textColor !== (memo?.textColor ?? '#000000') ||
    checklist !== (memo?.checklist ?? false) ||
    (items !== initialItems && JSON.stringify(items) !== initialItemsJson) ||
    images.join() !== (memo?.images ?? []).join();

  async function discard() {
    await Promise.allSettled(Object.entries(files).map(([id, mime]) => removeAsset(id, mime)));
    close();
  }

  function focusItem(id: string) {
    requestAnimationFrame(() => itemRefs.current[id]?.focus());
  }

  function toggleChecklistMode() {
    setChecklist((prev) => {
      const next = !prev;
      if (next && items.length === 0) {
        const id = randomUUID();
        setItems([{ id, text: '', done: false }]);
        focusItem(id);
      }
      return next;
    });
  }

  function insertItemAfter(index: number) {
    const id = randomUUID();
    setChecklist(true);
    setItems((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, { id, text: '', done: false });
      return next;
    });
    focusItem(id);
  }

  function handleItemKeyPress(index: number, item: MemoCheckItem, key: string) {
    // Samsung Notes behavior: Backspace deletes text normally; pressing Backspace again when empty removes the row
    if (key !== 'Backspace' || item.text.length > 0) return;
    const previousId = index > 0 ? items[index - 1]?.id : undefined;
    setItems((prev) => {
      const next = prev.filter((it) => it.id !== item.id);
      if (next.length === 0) setChecklist(false);
      return next;
    });
    if (previousId) focusItem(previousId);
  }

  async function submit() {
    if (writing.current) return;
    const finalItems = items
      .map((item) => ({ ...item, text: item.text.trim() }))
      .filter((item) => item.text);
    if (!title.trim() && !body.trim() && !finalItems.length && !images.length) {
      setError('제목, 내용 또는 항목을 입력해 주세요.');
      return;
    }
    const keptFiles = Object.fromEntries(Object.entries(files).filter(([id]) => images.includes(id)));
    const discardedFiles = Object.entries(files).filter(([id]) => !images.includes(id));
    const hasNewUploads = Object.keys(keptFiles).length > 0;

    const nextMemo: MemoNote = {
      id: memo?.id || draftIdRef.current,
      title: title.trim(),
      body: body.trim(),
      owner: memo?.owner ?? 2,
      category,
      pinned,
      collapsed: memo?.collapsed ?? false,
      size: memo?.size ?? 'md',
      height: memo?.height,
      order: memo?.order ?? 0,
      homeOrder: memo?.homeOrder ?? 0,
      background,
      textColor,
      checklist: checklist || finalItems.length > 0,
      items: finalItems,
      images,
    };

    // Text/checklist/style-only memos close immediately (<16ms) while syncing in background
    if (!hasNewUploads) {
      writing.current = true;
      void save(nextMemo, keptFiles).catch((err) => {
        const detail = err instanceof Error && err.message.trim() ? err.message.trim() : '';
        onBackgroundError?.(detail || '메모를 저장할 수 없어요.');
      });
      if (discardedFiles.length) {
        void Promise.allSettled(discardedFiles.map(([id, mime]) => removeAsset(id, mime)));
      }
      close();
      return;
    }

    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await save(nextMemo, keptFiles);
      await Promise.allSettled(discardedFiles.map(([id, mime]) => removeAsset(id, mime)));
      close();
    } catch (err) {
      const detail = err instanceof Error && err.message.trim() ? err.message.trim() : '';
      setError(detail || '메모를 저장할 수 없어요.');
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  async function removeCurrent() {
    if (!memo?.id || !erase || writing.current) return;
    writing.current = true;
    void erase(memo.id).catch(() => {
      onBackgroundError?.('메모를 삭제할 수 없어요.');
    });
    void Promise.allSettled(Object.entries(files).map(([id, mime]) => removeAsset(id, mime)));
    close();
  }

  return (
    <Sheet
      title={memo ? '메모 편집' : '빠른 메모'}
      fullHeight
      plainHeader
      close={() => void discard()}
      locked={busy}
      dirty={dirty}
      unsavedMessage="지금 닫으면 작성 중인 메모가 사라져요"
      headerRight={
        busy ? (
          <View style={styles.headerSpinner}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        ) : (
          <IconButton
            label="메모 저장"
            icon={Check}
            disabled={busy}
            color={colors.primary}
            onPress={() => void submit()}
          />
        )
      }
      contentStyle={[styles.canvas, { backgroundColor: background }]}
      overlay={
        openMenu !== null ? (
          <View pointerEvents="box-none" style={styles.paletteOverlayRoot}>
            <Pressable
              accessible={false}
              onPress={() => setOpenMenu(null)}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.paletteOverlayAnchor}>
              <View style={styles.paletteBubble}>
                {(openMenu === 'background' ? memoBackgrounds : memoTextColors).map((swatch) => {
                  const isBg = openMenu === 'background';
                  const selected = isBg ? swatch.value === background : swatch.value === textColor;
                  return (
                    <Pressable
                      key={swatch.value}
                      {...keepKeyboardProps}
                      accessibilityRole="radio"
                      accessibilityLabel={isBg ? `위젯 배경 ${swatch.label}` : `글씨 색상 ${swatch.label}`}
                      accessibilityState={{ checked: selected }}
                      onPress={() => {
                        if (isBg) setBackground(swatch.value as MemoBackground);
                        else setTextColor(swatch.value as MemoTextColor);
                        setOpenMenu(null);
                        restoreActiveInputFocus();
                      }}
                      style={[styles.swatch, { backgroundColor: swatch.value }]}
                    >
                      {selected && (
                        <Check size={14} color={isBg ? '#2B2B2B' : colors.white} strokeWidth={2.4} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
              <View
                pointerEvents="none"
                style={[
                  styles.palettePointerDown,
                  openMenu === 'text' ? styles.palettePointerText : styles.palettePointerBg,
                ]}
              />
            </View>
          </View>
        ) : undefined
      }
      footer={
        <View style={styles.footer}>
          {!!error && <Notice text={error} error />}
          <View style={styles.bottomToolbar}>
            <Pressable
              {...keepKeyboardProps}
              accessibilityRole="button"
              accessibilityLabel="글씨 색상"
              accessibilityState={{ expanded: openMenu === 'text' }}
              onPress={() => {
                setOpenMenu((prev) => (prev === 'text' ? null : 'text'));
                restoreActiveInputFocus();
              }}
              style={[styles.toolBtn, openMenu === 'text' && styles.toolBtnActive]}
            >
              <View style={styles.textColorIcon}>
                <Text style={[styles.textColorGlyph, { color: openMenu === 'text' ? colors.primary : textColor }]}>T</Text>
                <View style={[styles.textColorBar, { backgroundColor: textColor }]} />
              </View>
            </Pressable>
            <Pressable
              {...keepKeyboardProps}
              accessibilityRole="button"
              accessibilityLabel="위젯 배경 색상"
              accessibilityState={{ expanded: openMenu === 'background' }}
              onPress={() => {
                setOpenMenu((prev) => (prev === 'background' ? null : 'background'));
                restoreActiveInputFocus();
              }}
              style={[styles.toolBtn, openMenu === 'background' && styles.toolBtnActive]}
            >
              <View style={styles.bgColorIcon}>
                <ImageIcon size={19} color={openMenu === 'background' ? colors.primary : colors.ink} strokeWidth={1.8} />
                {background !== '#FFFFFF' && (
                  <View style={[styles.bgColorDot, { backgroundColor: background }]} />
                )}
              </View>
            </Pressable>
            <Pressable
              {...keepKeyboardProps}
              accessibilityRole="button"
              accessibilityLabel="체크리스트 형식"
              accessibilityState={{ selected: checklist }}
              aria-pressed={checklist}
              onPress={() => {
                setOpenMenu(null);
                toggleChecklistMode();
              }}
              style={[styles.toolBtn, checklist && styles.toolBtnActive]}
            >
              <SquareCheck size={19} color={checklist ? colors.primary : colors.ink} strokeWidth={1.8} />
            </Pressable>
          </View>
        </View>
      }
    >

      <View style={styles.titleRow}>
        <TextInput
          ref={titleInputRef}
          accessibilityLabel="제목"
          placeholder="제목을 입력하세요."
          placeholderTextColor={colors.muted}
          value={title}
          maxLength={80}
          returnKeyType="next"
          blurOnSubmit={false}
          onFocus={() => handleInputFocus('title')}
          onSubmitEditing={() => {
            if (checklist && items.length > 0) focusItem(items[0].id);
            else bodyInputRef.current?.focus();
          }}
          onChangeText={(val) => { setTitle(val); setError(''); }}
          style={[styles.titleInput, { color: textColor }]}
        />
        {!!title && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="제목 지우기"
            onPress={() => setTitle('')}
            style={({ pressed }) => [styles.titleClearTarget, pressed && ui.dim]}
          >
            <View style={styles.titleClearCircle}>
              <X size={11} color={colors.muted} strokeWidth={2.2} />
            </View>
          </Pressable>
        )}
      </View>

      {(checklist || items.length > 0) && (
        <View style={styles.checklistSection}>
          {items.map((item, index) => (
            <View key={item.id} style={styles.checkEditRow}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={item.text || '체크 항목'}
                accessibilityState={{ checked: item.done }}
                onPress={() => setItems((prev) => prev.map((it) => it.id === item.id ? { ...it, done: !it.done } : it))}
                style={styles.checkTarget}
              >
                <View style={[styles.checkCircle, item.done && styles.checkCircleDone]}>
                  {item.done && <Check size={11} color={colors.completed} strokeWidth={2.4} />}
                </View>
              </Pressable>
              <TextInput
                ref={(node) => { itemRefs.current[item.id] = node; }}
                accessibilityLabel={`체크 항목 ${index + 1}`}
                placeholder={index === 0 ? '할 일을 입력하세요' : ''}
                placeholderTextColor={colors.muted}
                value={item.text}
                maxLength={80}
                blurOnSubmit={false}
                returnKeyType="next"
                onFocus={() => handleInputFocus(item.id)}
                onChangeText={(text) => setItems((prev) => prev.map((it) => it.id === item.id ? { ...it, text } : it))}
                onSubmitEditing={() => insertItemAfter(index)}
                onKeyPress={({ nativeEvent }) => handleItemKeyPress(index, item, nativeEvent.key)}
                style={[styles.checkInput, item.done && styles.checkInputDone]}
              />
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="체크 항목 추가"
            onPress={() => insertItemAfter(items.length - 1)}
            style={({ pressed }) => [styles.addCheckLine, pressed && ui.pressed]}
          >
            <Plus size={14} color={colors.muted} strokeWidth={1.8} />
            <Text style={styles.addCheckLineText}>항목 추가</Text>
          </Pressable>
        </View>
      )}

      {!!images.length && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imageStrip}>
          {images.map((id, index) => (
            <View key={id} style={styles.imageCard}>
              <PhotoMedia id={id} mime={files[id] ?? media[id]} />
              <View style={styles.imageRemove}>
                <IconButton
                  label={`${index + 1}번 이미지 제거`}
                  icon={X}
                  disabled={busy}
                  onPress={() => setImages((prev) => prev.filter((item) => item !== id))}
                />
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <TextInput
        ref={bodyInputRef}
        accessibilityLabel="내용"
        multiline
        maxLength={5000}
        value={body}
        onFocus={() => handleInputFocus('body')}
        onChangeText={(val) => { setBody(val); setError(''); }}
        placeholder="메모 내용을 입력하세요."
        placeholderTextColor={colors.muted}
        style={styles.bodyInput}
        textAlignVertical="top"
      />

      <View style={styles.metaSection}>
        <View style={styles.categories}>
          <Text style={styles.metaLabel}>카테고리</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: !category }}
            onPress={() => setCategory(undefined)}
            style={[styles.catChip, !category && styles.catChipActive]}
          >
            <Text style={[styles.catChipText, !category && styles.catChipTextActive]}>없음</Text>
          </Pressable>
          {categories.map((name) => {
            const selected = category === name;
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setCategory(name)}
                style={[styles.catChip, selected && styles.catChipActive]}
              >
                <Text style={[styles.catChipText, selected && styles.catChipTextActive]}>{name}</Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="새 카테고리 추가"
            hitSlop={6}
            onPress={() => setAddingCat((prev) => !prev)}
            style={styles.catAddChip}
          >
            <Plus size={12} color={colors.primary} strokeWidth={2.2} />
          </Pressable>
        </View>
        {addingCat && (
          <View style={styles.catAddRow}>
            <TextInput
              accessibilityLabel="메모 새 카테고리 이름"
              placeholder="새 카테고리 입력"
              placeholderTextColor={colors.muted}
              value={newCatName}
              maxLength={20}
              onChangeText={setNewCatName}
              onSubmitEditing={() => {
                const clean = newCatName.trim().slice(0, 20);
                if (clean && clean !== '전체') {
                  onAddCategory(clean);
                  setCategory(clean);
                }
                setNewCatName('');
                setAddingCat(false);
              }}
              returnKeyType="done"
              style={styles.catAddInput}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const clean = newCatName.trim().slice(0, 20);
                if (clean && clean !== '전체') {
                  onAddCategory(clean);
                  setCategory(clean);
                }
                setNewCatName('');
                setAddingCat(false);
              }}
              style={styles.catAddConfirm}
            >
              <Text style={styles.catAddConfirmText}>추가</Text>
            </Pressable>
          </View>
        )}
        <SwitchRow label="홈탭 즐겨찾기" enabled={pinned} onChange={setPinned} />

        {!!memo?.id && !!erase && (
          confirmDelete ? (
            <View style={styles.deleteBox}>
              <Text style={ui.label}>이 메모를 삭제할까요?</Text>
              <View style={styles.deleteActions}>
                <Button title="취소" variant="outline" onPress={() => setConfirmDelete(false)} />
                <Button title="삭제" variant="danger" disabled={busy} onPress={() => void removeCurrent()} />
              </View>
            </View>
          ) : (
            <Button title="메모 삭제" icon={Trash2} variant="danger" onPress={() => setConfirmDelete(true)} />
          )
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  canvas: {
    flexGrow: 1,
    gap: 12,
    position: 'relative',
  },
  paletteOverlayRoot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 30,
    elevation: 12,
  },
  paletteOverlayAnchor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 10,
    alignItems: 'center',
  },
  bottomToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    alignSelf: 'center',
    width: 164,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#979797',
    backgroundColor: colors.white,
    paddingHorizontal: 8,
  },
  toolBtn: {
    minWidth: 40,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 6,
  },
  toolBtnActive: {
    backgroundColor: '#FFF0F6',
  },
  bgColorIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bgColorDot: {
    position: 'absolute',
    right: -3,
    bottom: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#4A4A4A',
  },
  textColorIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  textColorGlyph: {
    fontFamily: fonts.strong,
    fontSize: 16,
    lineHeight: 17,
  },
  textColorBar: {
    width: 15,
    height: 2.5,
    borderRadius: 1.5,
  },
  palettePointerDown: {
    width: 11,
    height: 11,
    marginTop: -6,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderRightWidth: 1,
    borderColor: '#DADADA',
    transform: [{ rotate: '45deg' }],
  },
  palettePointerText: {
    transform: [{ translateX: -46 }, { rotate: '45deg' }],
  },
  palettePointerBg: {
    transform: [{ translateX: 0 }, { rotate: '45deg' }],
  },
  paletteBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: 216,
    height: 46,
    gap: 9,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#DADADA',
    boxShadow: '0px 3px 10px rgba(80, 54, 64, 0.14)',
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#4A4A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DADADA',
    backgroundColor: colors.white,
    paddingLeft: 14,
    paddingRight: 6,
  },
  titleInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.strong,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.25,
    color: colors.ink,
    paddingVertical: 8,
  },
  titleClearTarget: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleClearCircle: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D6CDD1',
    backgroundColor: '#F5F1F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checklistSection: {
    gap: 2,
  },
  checkEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  checkTarget: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.3,
    borderColor: '#B5ABB0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleDone: {
    borderColor: colors.completed,
    backgroundColor: '#FFF5F6',
  },
  checkInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: '#000000',
    paddingVertical: 5,
  },
  checkInputDone: {
    color: '#A59DA1',
    textDecorationLine: 'line-through',
  },
  addCheckLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  addCheckLineText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  imageStrip: {
    gap: 10,
    paddingVertical: 4,
  },
  imageCard: {
    width: 112,
    height: 112,
    borderRadius: 12,
    overflow: 'hidden',
  },
  imageRemove: {
    position: 'absolute',
    top: 2,
    right: 2,
    borderRadius: 20,
    backgroundColor: '#FFFFFFDD',
  },
  bodyInput: {
    minHeight: 150,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: '#000000',
    letterSpacing: -0.15,
    paddingVertical: 6,
  },
  metaSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: 12,
    gap: 10,
  },
  metaLabel: {
    ...ui.label,
    marginRight: 6,
  },
  categories: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  catChipActive: {
    borderColor: colors.primary,
    backgroundColor: '#FFF3F8',
  },
  catChipText: {
    fontFamily: fonts.strong,
    fontSize: 12.5,
    color: '#B38C9D',
  },
  catChipTextActive: {
    color: colors.primary,
  },
  catAddChip: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E5B8CA',
    backgroundColor: '#FFF3F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  catAddInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  catAddConfirm: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  catAddConfirmText: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: colors.white,
  },
  deleteBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFF5F6',
    gap: 8,
  },
  deleteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  footer: {
    gap: 6,
  },
  headerSpinner: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
