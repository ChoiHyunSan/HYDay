import { randomUUID } from 'expo-crypto';
import { Bell, Check, ChevronRight, Clipboard, Clock, HelpCircle, Plus, SquareCheck, Trash2, Users, X } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import {
  defaultOtherScheduleColor,
  defaultSymbolColors,
  scheduleOwners,
  symbolPalette,
  type MemoCheckItem,
  type Schedule,
  type SymbolColors,
} from '../coupleJournal';
import { CoupleDatePicker } from './CoupleDatePicker';
import { weekdayOf } from '../../../shared/domain/holidays';
import { shortDateLabel, timeLabel, validDate } from '../../../shared/domain/model';
import { Button, colors, fonts, IconButton, Notice, Sheet, touchTarget, ui } from '../../../shared/ui/ui';

const validTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
const minuteOptions = [0, 10, 15, 20, 30, 40, 45, 50];

function parseTime(value: string): { pm: boolean; hour12: number; minute: number } {
  const [hStr, mStr] = value.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return { pm: true, hour12: 6, minute: 0 };
  const pm = h >= 12;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return { pm, hour12, minute: m };
}

function formatTime24(pm: boolean, hour12: number, minute: number): string {
  const h24 = (hour12 % 12) + (pm ? 12 : 0);
  return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function ScheduleEditor({
  item,
  palette = defaultSymbolColors,
  save,
  erase,
  close,
}: {
  item: Schedule;
  palette?: SymbolColors;
  save: (item: Schedule) => Promise<void>;
  erase: (id: string) => Promise<void>;
  close: () => void;
}) {
  const [initialDraft] = useState<Schedule>(() => ({
    ...item,
    color: item.color ?? defaultOtherScheduleColor,
    items: item.items ?? [],
  }));
  const [draft, setDraft] = useState<Schedule>(initialDraft);
  const initialItemsJson = useMemo(() => JSON.stringify(initialDraft.items ?? []), [initialDraft.items]);
  const dirty =
    draft !== initialDraft &&
    (draft.title !== initialDraft.title ||
      draft.date !== initialDraft.date ||
      draft.endDate !== initialDraft.endDate ||
      draft.start !== initialDraft.start ||
      draft.end !== initialDraft.end ||
      draft.allDay !== initialDraft.allDay ||
      draft.note !== initialDraft.note ||
      draft.location !== initialDraft.location ||
      draft.owner !== initialDraft.owner ||
      draft.color !== initialDraft.color ||
      draft.reminder !== initialDraft.reminder ||
      (draft.items !== initialDraft.items && JSON.stringify(draft.items ?? []) !== initialItemsJson));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [pickingDate, setPickingDate] = useState<'date' | 'endDate'>();
  const [pickingTime, setPickingTime] = useState<'start' | 'end'>();
  const itemRefs = useRef<Record<string, TextInput | null>>({});

  function set<K extends keyof Schedule>(key: K, value: Schedule[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setProblem('');
  }

  function focusCheckItem(id: string) {
    requestAnimationFrame(() => itemRefs.current[id]?.focus());
  }

  function addCheckItem(afterIndex?: number) {
    const id = randomUUID();
    setDraft((current) => {
      const next = [...(current.items ?? [])];
      const entry: MemoCheckItem = { id, text: '', done: false };
      if (afterIndex === undefined) next.push(entry);
      else next.splice(afterIndex + 1, 0, entry);
      return { ...current, items: next };
    });
    focusCheckItem(id);
  }

  function updateCheckItem(id: string, patch: Partial<MemoCheckItem>) {
    setDraft((current) => ({
      ...current,
      items: (current.items ?? []).map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    }));
  }

  function removeCheckItem(id: string, focusPreviousId?: string) {
    setDraft((current) => ({
      ...current,
      items: (current.items ?? []).filter((entry) => entry.id !== id),
    }));
    if (focusPreviousId) focusCheckItem(focusPreviousId);
  }

  async function complete(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      close();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : '일정을 저장할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    const title = draft.title.trim();
    if (!title) {
      setProblem('일정 이름을 입력해 주세요.');
      return;
    }
    if (!validDate(draft.date) || !validDate(draft.endDate) || draft.endDate < draft.date) {
      setProblem('시작일과 종료일을 확인해 주세요.');
      return;
    }
    if (
      !draft.allDay &&
      (!validTime(draft.start) || !validTime(draft.end) || (draft.date === draft.endDate && draft.end <= draft.start))
    ) {
      setProblem('시작 시간과 종료 시간을 확인해 주세요.');
      return;
    }
    const cleanItems = (draft.items ?? [])
      .map((entry) => ({ ...entry, text: entry.text.trim() }))
      .filter((entry) => entry.text.length > 0);
    void complete(() =>
      save({
        ...draft,
        id: item.id || randomUUID(),
        title,
        note: draft.note.trim(),
        color: draft.owner === 3 ? (draft.color ?? defaultOtherScheduleColor) : undefined,
        items: cleanItems,
      }),
    );
  }

  if (pickingDate) {
    return (
      <CoupleDatePicker
        title={pickingDate === 'date' ? '시작일 선택' : '종료일 선택'}
        date={draft[pickingDate]}
        minimum={pickingDate === 'endDate' ? draft.date : undefined}
        close={() => setPickingDate(undefined)}
        choose={(date) => {
          setDraft((current) =>
            pickingDate === 'endDate'
              ? { ...current, endDate: date }
              : { ...current, date, endDate: current.date === current.endDate || date > current.endDate ? date : current.endDate },
          );
          setProblem('');
          setPickingDate(undefined);
        }}
      />
    );
  }

  const formatDate = (date: string) => `${shortDateLabel(date)}(${weekdays[weekdayOf(date)]})`;
  const activeTimeParts = pickingTime ? parseTime(draft[pickingTime]) : null;

  function updateTimePart(next: Partial<{ pm: boolean; hour12: number; minute: number }>) {
    if (!pickingTime || !activeTimeParts) return;
    const merged = { ...activeTimeParts, ...next };
    set(pickingTime, formatTime24(merged.pm, merged.hour12, merged.minute));
  }

  return (
    <Sheet
      title=""
      close={close}
      locked={busy}
      dirty={dirty}
      unsavedMessage="지금 닫으면 입력한 일정 정보가 저장되지 않아요"
      headerLeftIcon={X}
      headerRight={
        <IconButton label="일정 저장" icon={Check} disabled={busy} color={colors.ink} onPress={submit} />
      }
      footer={problem ? <Notice text={problem} error /> : undefined}
      contentStyle={styles.sheetContent}
    >
      <TextInput
        accessibilityLabel="일정 이름"
        placeholder="일정을 입력하세요."
        placeholderTextColor="#9A9195"
        value={draft.title}
        onChangeText={(value) => set('title', value)}
        maxLength={100}
        style={styles.titleInput}
      />

      <View style={styles.divider} />

      <View style={styles.section}>
        <View style={styles.rowBetween}>
          <View style={styles.rowLabel}>
            <Clock size={16} color={colors.subInk} strokeWidth={1.8} />
            <Text style={styles.labelText}>종일</Text>
          </View>
          <Switch
            accessibilityLabel="종일"
            value={draft.allDay}
            onValueChange={(value) => {
              set('allDay', value);
              if (value) setPickingTime(undefined);
            }}
            trackColor={{ false: colors.line, true: colors.primary }}
            thumbColor={Platform.OS === 'android' ? colors.white : undefined}
          />
        </View>

        <View style={styles.rangeRow}>
          <View style={styles.rangeCol}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="시작일 선택"
              onPress={() => setPickingDate('date')}
              style={({ pressed }) => [styles.rangeTap, pressed && ui.pressed]}
            >
              <Text numberOfLines={1} style={styles.dateText}>{formatDate(draft.date)}</Text>
            </Pressable>
            {!draft.allDay && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="시작 시간 선택"
                onPress={() => setPickingTime((prev) => (prev === 'start' ? undefined : 'start'))}
                style={({ pressed }) => [
                  styles.timeTap,
                  pickingTime === 'start' && styles.timeTapActive,
                  pressed && ui.pressed,
                ]}
              >
                <Text numberOfLines={1} style={styles.timeText}>{timeLabel(draft.start)}</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.rangeArrow}>
            <ChevronRight size={24} color={colors.ink} strokeWidth={1.7} />
          </View>

          <View style={styles.rangeCol}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="종료일 선택"
              onPress={() => setPickingDate('endDate')}
              style={({ pressed }) => [styles.rangeTap, pressed && ui.pressed]}
            >
              <Text numberOfLines={1} style={styles.dateText}>{formatDate(draft.endDate)}</Text>
            </Pressable>
            {!draft.allDay && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="종료 시간 선택"
                onPress={() => setPickingTime((prev) => (prev === 'end' ? undefined : 'end'))}
                style={({ pressed }) => [
                  styles.timeTap,
                  pickingTime === 'end' && styles.timeTapActive,
                  pressed && ui.pressed,
                ]}
              >
                <Text numberOfLines={1} style={styles.timeText}>{timeLabel(draft.end)}</Text>
              </Pressable>
            )}
          </View>
        </View>

        {!draft.allDay && pickingTime && activeTimeParts && (
          <View style={styles.timePickerCard}>
            <View style={styles.ampmRow}>
              {([false, true] as const).map((isPm) => {
                const selected = activeTimeParts.pm === isPm;
                return (
                  <Pressable
                    key={String(isPm)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => updateTimePart({ pm: isPm })}
                    style={[styles.pickerChip, selected && styles.pickerChipSelected]}
                  >
                    <Text style={[styles.pickerChipText, selected && styles.pickerChipTextSelected]}>
                      {isPm ? '오후' : '오전'}
                    </Text>
                  </Pressable>
                );
              })}
              <View style={ui.grow} />
              <Pressable accessibilityRole="button" onPress={() => setPickingTime(undefined)} style={styles.pickerDone}>
                <Text style={styles.pickerDoneText}>완료</Text>
              </Pressable>
            </View>
            <View style={styles.pickerGrid}>
              {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => {
                const selected = activeTimeParts.hour12 === h;
                return (
                  <Pressable
                    key={h}
                    accessibilityRole="button"
                    accessibilityLabel={`${h}시`}
                    accessibilityState={{ selected }}
                    onPress={() => updateTimePart({ hour12: h })}
                    style={[styles.pickerCell, selected && styles.pickerChipSelected]}
                  >
                    <Text style={[styles.pickerChipText, selected && styles.pickerChipTextSelected]}>{h}시</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.pickerGrid}>
              {minuteOptions.map((m) => {
                const selected = activeTimeParts.minute === m;
                return (
                  <Pressable
                    key={m}
                    accessibilityRole="button"
                    accessibilityLabel={`${m}분`}
                    accessibilityState={{ selected }}
                    onPress={() => updateTimePart({ minute: m })}
                    style={[styles.pickerCell, selected && styles.pickerChipSelected]}
                  >
                    <Text style={[styles.pickerChipText, selected && styles.pickerChipTextSelected]}>
                      {String(m).padStart(2, '0')}분
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>

      <View style={styles.divider} />

      <View style={styles.memoRow}>
        <View style={styles.rowLabel}>
          <Clipboard size={16} color={colors.subInk} strokeWidth={1.8} />
          <Text style={styles.labelText}>메모</Text>
        </View>
        <TextInput
          accessibilityLabel="메모"
          placeholder="메모를 입력하세요."
          placeholderTextColor="#B5ABB0"
          value={draft.note}
          onChangeText={(value) => set('note', value)}
          maxLength={1000}
          multiline
          style={styles.memoInput}
        />
      </View>

      <View style={styles.divider} />

      <View style={styles.rowBetween}>
        <View style={styles.rowLabel}>
          <Bell size={16} color={colors.subInk} strokeWidth={1.8} />
          <Text style={styles.labelText}>알림</Text>
        </View>
        <Switch
          accessibilityLabel="알림"
          value={draft.reminder}
          onValueChange={(value) => set('reminder', value)}
          trackColor={{ false: colors.line, true: colors.primary }}
          thumbColor={Platform.OS === 'android' ? colors.white : undefined}
        />
      </View>

      <View style={styles.divider} />

      <View style={styles.ownerSection}>
        <View style={styles.rowLabel}>
          <Users size={16} color={colors.subInk} strokeWidth={1.8} />
          <Text style={styles.labelText}>누구 일정인가요?</Text>
        </View>
        <View style={styles.ownerOptions}>
          {scheduleOwners.map((owner, index) => {
            const selected = index === draft.owner;
            const tone =
              index === 3
                ? (symbolPalette[draft.color ?? defaultOtherScheduleColor] ?? symbolPalette[defaultOtherScheduleColor])
                : (symbolPalette[palette[index]] ?? symbolPalette[0]);
            return (
              <Pressable
                key={owner}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => set('owner', index as Schedule['owner'])}
                style={({ pressed }) => [
                  styles.ownerBtn,
                  selected && styles.ownerBtnSelected,
                  pressed && ui.pressed,
                ]}
              >
                <View style={[styles.ownerDot, { backgroundColor: tone.fill, borderColor: tone.ink }]} />
                <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.ownerText, selected && styles.ownerTextSelected]}>
                  {owner}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {draft.owner === 3 ? (
          <View style={styles.otherColorBox} testID="other-schedule-color-picker">
            <Text style={styles.otherColorTitle}>기타 일정 색상</Text>
            <View style={styles.paletteRow}>
              {symbolPalette.map(({ label, fill, ink }, colorIndex) => {
                const selected = (draft.color ?? defaultOtherScheduleColor) === colorIndex;
                return (
                  <View key={label} style={styles.swatchCol}>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityLabel={`기타 ${label}`}
                      accessibilityState={{ checked: selected }}
                      aria-checked={selected}
                      onPress={() => set('color', colorIndex)}
                      style={styles.swatchTarget}
                    >
                      <View style={[styles.swatchRing, selected && styles.swatchRingSelected]}>
                        <View
                          style={[
                            styles.swatch,
                            { backgroundColor: fill, borderColor: selected ? colors.primary : ink },
                          ]}
                        >
                          {selected && <Check size={16} color={colors.primary} strokeWidth={2.5} />}
                        </View>
                      </View>
                    </Pressable>
                    <Text style={styles.swatchLabel}>{label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.colorTip}>
            <HelpCircle size={15} color={colors.subInk} strokeWidth={1.8} />
            <Text style={styles.colorTipText}>색상은 [내 프로필]에서 변경 가능해요.</Text>
          </View>
        )}
      </View>

      <View style={styles.divider} />

      <View style={styles.checklistSection} testID="schedule-checklist-section">
        <View style={styles.rowBetween}>
          <View style={styles.rowLabel}>
            <SquareCheck size={16} color={colors.subInk} strokeWidth={1.8} />
            <Text style={styles.labelText}>체크리스트</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="일정 체크 항목 추가"
            onPress={() => addCheckItem()}
            style={({ pressed }) => [styles.addCheckBtn, pressed && ui.pressed]}
          >
            <Plus size={14} color={colors.primary} strokeWidth={2.2} />
            <Text style={styles.addCheckText}>항목 추가</Text>
          </Pressable>
        </View>
        {(draft.items ?? []).length > 0 && (
          <View style={styles.checkList}>
            {(draft.items ?? []).map((entry, idx) => (
              <View key={entry.id} style={styles.checkRow}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={entry.text || `체크 항목 ${idx + 1}`}
                  accessibilityState={{ checked: entry.done }}
                  aria-checked={entry.done}
                  onPress={() => updateCheckItem(entry.id, { done: !entry.done })}
                  style={styles.checkToggle}
                >
                  <View style={[styles.checkCircle, entry.done && styles.checkCircleDone]}>
                    {entry.done && <Check size={11} color={colors.white} strokeWidth={2.6} />}
                  </View>
                </Pressable>
                <TextInput
                  ref={(node) => { itemRefs.current[entry.id] = node; }}
                  accessibilityLabel={`일정 체크 항목 ${idx + 1}`}
                  placeholder="할 일을 입력하세요."
                  placeholderTextColor="#B5ABB0"
                  value={entry.text}
                  maxLength={300}
                  returnKeyType="next"
                  onChangeText={(value) => updateCheckItem(entry.id, { text: value })}
                  onSubmitEditing={() => addCheckItem(idx)}
                  onKeyPress={({ nativeEvent }) => {
                    if (nativeEvent.key === 'Backspace' && entry.text.length === 0) {
                      const prevId = idx > 0 ? draft.items?.[idx - 1]?.id : undefined;
                      removeCheckItem(entry.id, prevId);
                    }
                  }}
                  style={[styles.checkInput, entry.done && styles.checkInputDone]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`일정 체크 항목 ${idx + 1} 삭제`}
                  hitSlop={6}
                  onPress={() => removeCheckItem(entry.id)}
                  style={styles.checkRemoveBtn}
                >
                  <X size={14} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </View>

      {!!item.id && (
        confirm ? (
          <View style={styles.deleteCard}>
            <View style={styles.deleteIcon}>
              <Trash2 size={24} color={colors.primary} strokeWidth={1.8} />
            </View>
            <Text style={[ui.label, ui.center]}>이 일정을 삭제할까요?</Text>
            <View style={styles.deleteActions}>
              <View style={ui.grow}>
                <Button title="삭제" disabled={busy} onPress={() => void complete(() => erase(item.id))} />
              </View>
              <View style={ui.grow}>
                <Button title="취소" variant="quiet" onPress={() => setConfirm(false)} />
              </View>
            </View>
          </View>
        ) : (
          <Button title="일정 삭제" icon={Trash2} variant="danger" onPress={() => setConfirm(true)} />
        )
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheetContent: {
    paddingTop: 4,
    gap: 12,
  },
  titleInput: {
    fontFamily: fonts.strong,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: colors.ink,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  divider: {
    height: 1,
    backgroundColor: '#E8E8E8',
  },
  section: {
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 38,
    paddingHorizontal: 4,
  },
  rowLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  labelText: {
    fontFamily: fonts.strong,
    fontSize: 14,
    color: colors.subInk,
    letterSpacing: -0.2,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  rangeCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  rangeTap: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dateText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  timeTap: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  timeTapActive: {
    backgroundColor: '#FFE6F0',
  },
  timeText: {
    fontFamily: fonts.strong,
    fontSize: 23,
    lineHeight: 30,
    color: '#000000',
    letterSpacing: -0.4,
  },
  rangeArrow: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePickerCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    padding: 10,
    gap: 8,
  },
  ampmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  pickerChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  pickerCell: {
    minWidth: 46,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: 'center',
  },
  pickerChipSelected: {
    borderColor: colors.primary,
    backgroundColor: '#FFE6F0',
  },
  pickerChipText: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: colors.ink,
  },
  pickerChipTextSelected: {
    color: colors.primary,
  },
  pickerDone: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  pickerDoneText: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: colors.white,
  },
  memoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  memoInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 28,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
    paddingVertical: 0,
    textAlignVertical: 'top',
  },
  ownerSection: {
    gap: 12,
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  ownerOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ownerBtn: {
    width: '48%',
    minWidth: 0,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#7B7B7B',
    backgroundColor: colors.white,
  },
  ownerBtnSelected: {
    borderColor: colors.primary,
    backgroundColor: '#FFE6F0',
  },
  ownerDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1,
    flexShrink: 0,
  },
  ownerText: {
    fontFamily: fonts.strong,
    fontSize: 12.5,
    color: colors.subInk,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  ownerTextSelected: {
    color: colors.subInk,
  },
  colorTip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 6,
  },
  colorTipText: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.subInk,
    letterSpacing: -0.15,
  },
  otherColorBox: {
    gap: 8,
    paddingTop: 4,
  },
  otherColorTitle: {
    fontFamily: fonts.strong,
    fontSize: 13,
    color: colors.subInk,
  },
  paletteRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
  },
  swatchCol: { alignItems: 'center', width: touchTarget },
  swatchTarget: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  swatchRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  swatchRingSelected: {
    borderColor: colors.primary,
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchLabel: {
    fontFamily: fonts.body,
    fontSize: 10.5,
    color: colors.muted,
  },
  checklistSection: {
    gap: 8,
    paddingHorizontal: 2,
  },
  addCheckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E9C4D5',
    backgroundColor: '#FFF5F9',
  },
  addCheckText: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: colors.primary,
  },
  checkList: {
    gap: 6,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 4,
  },
  checkToggle: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.4,
    borderColor: '#B5ABB0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkCircleDone: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 4,
  },
  checkInputDone: {
    color: colors.muted,
    textDecorationLine: 'line-through',
  },
  checkRemoveBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteCard: {
    alignItems: 'center',
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F3C7CC',
    backgroundColor: colors.white,
    gap: 12,
    marginTop: 6,
  },
  deleteIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFEFF7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 8,
  },
});
