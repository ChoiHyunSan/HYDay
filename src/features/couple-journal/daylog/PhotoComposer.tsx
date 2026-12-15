import { randomUUID } from 'expo-crypto';
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { Camera, MapPin, Plus, Trash2, X } from 'lucide-react-native';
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
}: {
  entry?: DaylogEntry;
  today: string;
  media: Record<string, string>;
  save: (entry: DaylogEntry, files: Record<string, string>) => Promise<void>;
  erase: () => Promise<void>;
  close: () => void;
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
    writing.current = true;
    setBusy(true);
    try {
      if (remove) {
        await erase();
        await discard();
      } else {
        const cleanNote = note.trim();
        await save(
          {
            ...(entry ?? makeDaylogDraft(fieldDate)),
            id: entry?.id ?? randomUUID(),
            version: (entry?.version ?? 0) + 1,
            note: cleanNote,
            location: location.trim(),
            media: ids,
          },
          Object.fromEntries(Object.entries(files).filter(([id]) => ids.includes(id))),
        );
        await Promise.allSettled(
          Object.entries(files).filter(([id]) => !ids.includes(id)).map(([id, mime]) => removeAsset(id, mime)),
        );
        close();
      }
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
              <Button title={entry ? '저장' : '업로드'} disabled={busy} onPress={() => void submit()} />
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
          accessibilityLabel="사진 찍기"
          disabled={busy || ids.length >= 12}
          onPress={() => void attach(true)}
          style={({ pressed }) => [styles.attachmentTarget, pressed && ui.pressed]}
        >
          <Camera size={25} color={colors.primary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="사진·영상 추가"
          disabled={busy || ids.length >= 12}
          onPress={() => void attach()}
          style={({ pressed }) => [styles.attachmentTarget, pressed && ui.pressed]}
        >
          <View style={styles.attachmentAdd}>
            <Plus size={20} color={colors.muted} />
          </View>
        </Pressable>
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
  composerMedia: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  composerMediaInline: { marginTop: -4 },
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
  attachmentTarget: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  attachmentAdd: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#EAEAEA' },
  composerFooter: { gap: 6, marginBottom: 8 },
  centerActions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  upload: { minWidth: 112 },
});
