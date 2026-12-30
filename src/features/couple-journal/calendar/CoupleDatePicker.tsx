import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, colors, Sheet, touchTarget, ui } from '../../../shared/ui/ui';

export const firstCalendarDate = '1900-01-01';
export const lastCalendarDate = '2100-12-31';
const years = range(1900, 2100);
const months = range(1, 12);
const rowHeight = touchTarget;
const getRowLayout = (_: ArrayLike<number> | null | undefined, index: number) => ({
  index,
  length: rowHeight,
  offset: index * rowHeight,
});

function range(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

const ChoiceColumn = memo(function ChoiceColumn({ unit, values, selected, onSelect }: {
  unit: string; values: number[]; selected: number; onSelect: (value: number) => void;
}) {
  return <View style={ui.grow}>
    <Text style={[ui.muted, styles.columnLabel]}>{unit}</Text>
    <FlatList
      style={styles.choices}
      testID={'date-column-' + unit}
      data={values}
      extraData={selected}
      keyExtractor={String}
      initialScrollIndex={Math.max(0, Math.min(values.length - 5, values.indexOf(selected) - 2))}
      getItemLayout={getRowLayout}
      nestedScrollEnabled
      renderItem={({ item }) => <Pressable accessibilityRole="radio" accessibilityLabel={item + unit}
        aria-checked={item === selected} accessibilityState={{ checked: item === selected }} onPress={() => onSelect(item)}
        style={({ pressed }) => [styles.choice, item === selected && styles.selected, pressed && ui.pressed]}>
        <Text style={item === selected ? ui.label : ui.muted}>{item}{unit}</Text>
      </Pressable>}
    />
  </View>;
});

export function CoupleDatePicker({ title, date, close, choose, monthOnly = false, minimum = firstCalendarDate }: {
  title: string; date: string; close: () => void; choose: (date: string) => void; monthOnly?: boolean; minimum?: string;
}) {
  const lowerBound = minimum > lastCalendarDate ? lastCalendarDate : minimum < firstCalendarDate ? firstCalendarDate : minimum;
  const initial = date < lowerBound ? lowerBound : date > lastCalendarDate ? lastCalendarDate : date;
  const [year, setYear] = useState(() => Number(initial.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(initial.slice(5, 7)));
  const [day, setDay] = useState(() => Number(initial.slice(8, 10)));
  const [minYear, minMonth, minDay] = lowerBound.split('-').map(Number);
  const visibleYears = useMemo(() => years.slice(minYear - years[0]), [minYear]);
  const visibleMonths = useMemo(() => (year === minYear ? months.slice(minMonth - 1) : months), [year, minYear, minMonth]);
  const visibleMonth = Math.max(month, visibleMonths[0]);
  const firstDay = year === minYear && visibleMonth === minMonth ? minDay : 1;
  const days = useMemo(
    () => range(firstDay, new Date(Date.UTC(year, visibleMonth, 0)).getUTCDate()),
    [firstDay, year, visibleMonth],
  );
  const visibleDay = Math.max(firstDay, Math.min(day, days[days.length - 1]));
  const value = [year, visibleMonth, monthOnly ? 1 : visibleDay].map((part) => String(part).padStart(2, '0')).join('-');

  return <Sheet title={title} close={close} scroll={false}
    footer={<Button title={monthOnly ? '이 달 보기' : '날짜 선택 완료'} onPress={() => choose(value)} />}>
    <View style={styles.picker}>
      <Text accessibilityLiveRegion="polite" style={[ui.label, styles.columnLabel]}>
        {year}년 {visibleMonth}월{monthOnly ? '' : ` ${visibleDay}일`}
      </Text>
      <View accessibilityRole="radiogroup" style={styles.columns}>
        <ChoiceColumn unit="년" values={visibleYears} selected={year} onSelect={setYear} />
        <ChoiceColumn key={visibleMonths[0]} unit="월" values={visibleMonths} selected={visibleMonth} onSelect={setMonth} />
        {!monthOnly && <ChoiceColumn key={`${year}-${visibleMonth}`} unit="일" values={days} selected={visibleDay} onSelect={setDay} />}
      </View>
    </View>
  </Sheet>;
}

const styles = StyleSheet.create({
  picker: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14, gap: 10 },
  columns: { flexDirection: 'row', gap: 8 },
  columnLabel: { textAlign: 'center', paddingBottom: 5 },
  choices: { flexGrow: 0, height: rowHeight * 5 },
  choice: { height: rowHeight, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderRadius: 7 },
  selected: { backgroundColor: colors.header },
});
