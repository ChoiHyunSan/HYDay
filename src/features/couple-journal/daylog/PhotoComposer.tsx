import { randomUUID } from 'expo-crypto';
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { Camera, Image as ImageIcon, MapPin, Trash2, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { assetMime } from '../../../services/media/media-types';
import { removeAsset, storeAsset } from '../../../services/media/media';
import { weekdayOf } from '../../../shared/domain/holidays';
import { dateLabel, makeDaylogDraft, type DaylogEntry } from '../../../shared/domain/model';
import { Button, colors, fonts, IconButton, Notice, Sheet, touchTarget, ui, useLayout } from '../../../shared/ui/ui';
import { PhotoMedia } from './PhotoMedia';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

export function PhotoComposer({
  entry,
  today,
  media,
  save,
  erase,
  close,
  onBackgroundError,
}: {
  entry?: DaylogEntry;
  today: string;
  media: Record<string, string>;
  save: (entry: DaylogEntry, files: Record<string, string>) => Promise<void>;
  erase: () => Promise<void>;
  close: () => void;
  onBackgroundError?: (message: string) => void;
}) {
  const { width } = useLayout();
  const previewWidth = Math.min(240, Math.max(160, Math.floor((width - 40) * 0.72)));
  const initialNote = entry?.note ?? '';
  const [note, setNote] = useState(initialNote);
  const [location, setLocation] = useState(entry?.location ?? '');
  const [ids, setIds] = useState(entry?.media ?? []);
  const [files, setFiles] = useState<Record<string, string>>({});
  const [previewUris, setPreviewUris] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const [error, setError] = useState('');
  const fieldDate = entry?.date ?? today;
  const dirty =
    note !== initialNote ||
    location !== (entry?.location ?? '') ||
    ids.join() !== (entry?.media ?? []).join();
  const writing = useRef(false);

  async function attach(camera = false) {
    if (writing.current || ids.length >= 12) return;
    writing.current = true;
    setBusy(true);
    setError('');
    const stored: Record<string, string> = {};
    try {
      if (camera && !(await requestCameraPermissionsAsync()).granted) {
        setError('사진을 찍으려면 카메라 권한을 허용해 주세요.');
        return;
      }
      const result = camera
        ? await launchCameraAsync({ quality: 0.85 })
        : await launchImageLibraryAsync({
            mediaTypes: ['images', 'videos'],
            allowsMultipleSelection: true,
            selectionLimit: 12 - ids.length,
            quality: 0.85,
          });
      if (result.canceled) return;
      const picked = result.assets.slice(0, 12 - ids.length).map((asset) => ({
        asset,
        id: randomUUID(),
        initialMime: assetMime(asset),
      }));
      // Show picked photos immediately using picker URI while compressing in background
      setPreviewUris((current) => ({
        ...current,
        ...Object.fromEntries(picked.map(({ id, asset }) => [id, asset.uri])),
      }));
      setFiles((current) => ({
        ...current,
        ...Object.fromEntries(picked.map(({ id, initialMime }) => [id, initialMime])),
      }));
      setIds((current) => [...current, ...picked.map(({ id }) => id)]);

      const failedIds: string[] = [];
      let firstError = '';
      const concurrency = 3;
      for (let i = 0; i < picked.length; i += concurrency) {
        const chunk = picked.slice(i, i + concurrency);
        await Promise.all(
          chunk.map(async ({ asset, id, initialMime }) => {
            try {
              const effectiveMime = await storeAsset(asset, id, initialMime);
              stored[id] = effectiveMime;
            } catch (err) {
              failedIds.push(id);
              if (!firstError) firstError = err instanceof Error ? err.message : '파일을 추가할 수 없어요.';
            }
          }),
        );
      }
      if (Object.keys(stored).length) {
        setFiles((current) => ({ ...current, ...stored }));
      }
      if (failedIds.length) {
        const failedSet = new Set(failedIds);
        setIds((current) => current.filter((value) => !failedSet.has(value)));
        setFiles((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !failedSet.has(key))));
        setPreviewUris((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !failedSet.has(key))));
        setError(firstError);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '파일을 추가할 수 없어요.');
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  async function discard() {
    await Promise.allSettled(Object.entries(files).map(([id, mime]) => removeAsset(id, mime)));
    close();
  }

  async function submit(remove = false) {
    if (writing.current) return;
    if (!remove && !note.trim() && !ids.length) {
      setError('내용을 쓰거나 사진을 추가해 주세요.');
      return;
    }
    if (remove) {
      writing.current = true;
      void erase().catch(() => {
        onBackgroundError?.('기록을 삭제할 수 없어요.');
      });
      void Promise.allSettled(Object.entries(files).map(([id, mime]) => removeAsset(id, mime)));
      close();
      return;
    }

    const cleanNote = note.trim();
    const keptFiles = Object.fromEntries(Object.entries(files).filter(([id]) => ids.includes(id)));
    const discardedFiles = Object.entries(files).filter(([id]) => !ids.includes(id));
    const nextEntry: DaylogEntry = {
      ...(entry ?? makeDaylogDraft(fieldDate)),
      id: entry?.id ?? randomUUID(),
      version: (entry?.version ?? 0) + 1,
      note: cleanNote,
      location: location.trim(),
      media: ids,
    };

    // Text/location-only edits or text-only posts close immediately (<16ms) while syncing in background
    if (Object.keys(keptFiles).length === 0) {
      writing.current = true;
      void save(nextEntry, keptFiles).catch(() => {
        onBackgroundError?.('기록을 저장할 수 없어요.');
      });
      if (discardedFiles.length) {
        void Promise.allSettled(discardedFiles.map(([id, mime]) => removeAsset(id, mime)));
      }
      close();
      return;
    }

    writing.current = true;
    setBusy(true);
    try {
      await save(nextEntry, keptFiles);
      await Promise.allSettled(discardedFiles.map(([id, mime]) => removeAsset(id, mime)));
      close();
    } catch {
      setError('기록을 저장할 수 없어요.');
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={entry ? '기록 편집' : '기록 추가'}
      fullHeight
      plainHeader
      close={() => void discard()}
      dirty={dirty}
      locked={busy}
      unsavedMessage="지금 닫으면 고른 사진과 적어 둔 이야기가 사라져요"
      footer={
        <View style={styles.composerFooter}>
          {!!error && <Notice text={error} error />}
          <View style={styles.centerActions}>
            <View style={styles.upload}>
              <Button
                title={busy ? (entry ? '저장 중...' : '업로드 중...') : entry ? '저장' : '업로드'}
                disabled={busy}
                onPress={() => void submit()}
              />
            </View>
          </View>
        </View>
      }
    >
      <Text style={styles.composerDate}>
        {dateLabel(fieldDate)}({weekdays[weekdayOf(fieldDate)]})
      </Text>
      {!!ids.length && (
        <ScrollView horizontal contentContainerStyle={styles.previewRow}>
          {ids.map((id, index) => (
            <View key={id} style={[styles.preview, { width: previewWidth }]}>
              <PhotoMedia
                id={id}
                mime={files[id] ?? media[id]}
                localUri={previewUris[id]}
                localOnly={id in files}
                view
                frame3x4
              />
              <View style={styles.removePreview}>
                <IconButton
                  label={`${index + 1}번 사진 제거`}
                  icon={X}
                  disabled={busy}
                  onPress={() => setIds(ids.filter((value) => value !== id))}
                />
              </View>
            </View>
          ))}
        </ScrollView>
      )}
      <View style={[styles.composerMedia, !!ids.length && styles.composerMediaInline]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="사진·영상 추가"
          accessibilityState={{ expanded: mediaMenuOpen }}
          disabled={busy || ids.length >= 12}
          onPress={() => setMediaMenuOpen((prev) => !prev)}
          style={({ pressed }) => [
            styles.v7CameraBox,
            !!ids.length && styles.v7CameraBoxCompact,
            pressed && ui.pressed,
          ]}
        >
          <Camera size={ids.length ? 24 : 30} color={colors.primary} strokeWidth={1.7} />
        </Pressable>
        {mediaMenuOpen && (
          <View style={styles.mediaChoiceRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="앨범에서 선택"
              disabled={busy || ids.length >= 12}
              onPress={() => {
                setMediaMenuOpen(false);
                void attach(false);
              }}
              style={({ pressed }) => [styles.mediaChoiceBtn, pressed && ui.pressed]}
            >
              <ImageIcon size={15} color={colors.primary} strokeWidth={1.9} />
              <Text style={styles.mediaChoiceText}>앨범에서 선택</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="사진 찍기"
              disabled={busy || ids.length >= 12}
              onPress={() => {
                setMediaMenuOpen(false);
                void attach(true);
              }}
              style={({ pressed }) => [styles.mediaChoiceBtn, pressed && ui.pressed]}
            >
              <Camera size={15} color={colors.primary} strokeWidth={1.9} />
              <Text style={styles.mediaChoiceText}>사진 찍기</Text>
            </Pressable>
          </View>
        )}
      </View>
      <View style={styles.placeInput}>
        <MapPin size={18} color={colors.primary} />
        <TextInput
          accessibilityLabel="위치"
          placeholder="위치"
          placeholderTextColor={colors.muted}
          maxLength={120}
          value={location}
          onChangeText={setLocation}
          style={styles.locationInput}
        />
      </View>
      <TextInput
        accessibilityLabel="기록 내용"
        placeholder="오늘 하루를 기록해보세요."
        placeholderTextColor={colors.muted}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={1000}
        style={[styles.editor, styles.newEntryText]}
      />
      {!!entry && (
        confirm ? (
          <View style={styles.reply}>
            <Text style={ui.label}>기록을 삭제하시겠습니까?</Text>
            <View style={styles.replyActions}>
              <Button title="취소" variant="outline" onPress={() => setConfirm(false)} />
              <Button title="삭제" variant="danger" disabled={busy} onPress={() => void submit(true)} />
            </View>
          </View>
        ) : (
          <Button title="기록 삭제" icon={Trash2} variant="danger" onPress={() => setConfirm(true)} />
        )
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  reply: { gap: 8 },
  replyActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 },
  previewRow: { gap: 8 },
  preview: { alignItems: 'center' },
  removePreview: { position: 'absolute', top: 2, right: 2, borderRadius: 24, backgroundColor: '#FFFFFFD9' },
  editor: {
    ...ui.input,
    backgroundColor: colors.white,
    borderWidth: 0,
    minHeight: 180,
    paddingHorizontal: 4,
    textAlignVertical: 'top',
    fontSize: 15,
    lineHeight: 22,
  },
  newEntryText: { marginTop: 8 },
  composerMedia: { flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' },
  composerMediaInline: { marginTop: 2 },
  composerDate: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, lineHeight: 18 },
  placeInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  locationInput: { ...ui.input, flex: 1, backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: 0 },
  v7CameraBox: {
    width: 87,
    height: 87,
    borderRadius: 10,
    backgroundColor: '#FFF0F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  v7CameraBoxCompact: {
    width: 56,
    height: 56,
    borderRadius: 10,
  },
  mediaChoiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  mediaChoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E9C4D5',
    backgroundColor: '#FFF8FB',
  },
  mediaChoiceText: {
    fontFamily: fonts.strong,
    fontSize: 13,
    color: colors.subInk,
    letterSpacing: -0.2,
  },
  composerFooter: { gap: 6, marginBottom: 8 },
  centerActions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  upload: { minWidth: 112 },
});
