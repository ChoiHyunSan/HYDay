import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, colors, fonts, IconButton, Notice, Sheet, touchTarget, ui } from '../../../shared/ui/ui';
import { symbolPalette, type PersonIndex, type SymbolColors } from '../coupleJournal';

export function SymbolColorEditor({
  value,
  active,
  close,
  save,
}: {
  value: SymbolColors;
  active: PersonIndex;
  close: () => void;
  save: (value: SymbolColors) => Promise<void>;
}) {
  const [current, setCurrent] = useState<SymbolColors>([...value]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const partner: PersonIndex = active === 0 ? 1 : 0;
  const rows = [
    [active, '나'],
    [partner, '파트너'],
    [2, '함께'],
  ] as const;

  const ownerLabel = (owner: number) => (owner === active ? '나' : owner === partner ? '파트너' : '함께');

  async function submit() {
    setBusy(true);
    setFailed(false);
    try {
      await save(current);
      close();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="색상 선택"
      close={close}
      locked={busy}
      dirty={current.some((color, index) => color !== value[index])}
      headerLeftIcon={X}
      headerRight={
        <IconButton label="색상 저장" icon={Check} disabled={busy} color={colors.primary} onPress={() => void submit()} />
      }
      footer={
        <View style={styles.footer}>
          {failed && <Notice text="색상을 저장할 수 없어요." error />}
          <Button title="색상 저장" icon={Check} disabled={busy} onPress={() => void submit()} />
        </View>
      }
    >
      {rows.map(([owner, title]) => {
        const readOnly = owner === partner;
        return (
          <View key={owner} style={styles.group}>
            <View style={styles.groupHeader}>
              <Text accessibilityRole="header" style={styles.groupTitle}>
                {title}
              </Text>
              {readOnly && <Text style={styles.readOnlyHint}>상대방 폰에서 변경</Text>}
            </View>
            <View style={styles.palette}>
              {symbolPalette.map(({ label, fill, ink }, color) => {
                const selected = current[owner] === color;
                const takenBy = current.findIndex((c, idx) => c === color && idx !== owner);
                const disabled = readOnly || takenBy >= 0;
                return (
                  <View key={label} style={styles.swatchCol}>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityLabel={`${title} ${label}`}
                      accessibilityState={{ checked: selected, disabled }}
                      aria-checked={selected}
                      disabled={disabled}
                      style={[styles.target, !selected && disabled && styles.dim]}
                      onPress={() =>
                        setCurrent((previous) => {
                          const next: SymbolColors = [...previous];
                          next[owner] = color;
                          return next;
                        })
                      }
                    >
                      <View style={[styles.swatchRing, selected && styles.swatchRingSelected]}>
                        <View
                          style={[
                            styles.swatch,
                            { backgroundColor: fill, borderColor: selected ? colors.primary : ink },
                          ]}
                        >
                          {selected && <Check size={18} color={colors.primary} strokeWidth={2.5} />}
                        </View>
                      </View>
                    </Pressable>
                    <Text style={styles.takenLabel}>{takenBy >= 0 ? ownerLabel(takenBy) : ' '}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
      <Notice text={'바꾼 색은 달력의 모든 일정에 바로 적용돼요.\n자기 색은 자기 폰에서 정하고, 서로 같은 색은 고를 수 없어요.'} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  groupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  groupTitle: { fontFamily: fonts.strong, fontSize: 15, color: colors.subInk, letterSpacing: -0.2 },
  readOnlyHint: { fontFamily: fonts.body, fontSize: 11, color: colors.muted, letterSpacing: -0.1 },
  palette: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  swatchCol: { alignItems: 'center', width: touchTarget },
  target: { width: touchTarget, height: touchTarget, justifyContent: 'center', alignItems: 'center' },
  dim: { opacity: 0.36 },
  swatchRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  swatchRingSelected: {
    borderColor: colors.primary,
  },
  swatch: {
    width: 34, height: 34, borderRadius: 17, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  takenLabel: {
    fontFamily: fonts.body,
    fontSize: 10.5,
    color: '#BDB5B8',
    marginTop: 1,
  },
  footer: { gap: 8 },
});
