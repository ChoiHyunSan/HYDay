import { Search, X } from 'lucide-react-native';
import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, colors, fonts, IconButton, Sheet, touchTarget, ui } from '../../../shared/ui/ui';
import { weekdayOf } from '../../../shared/domain/holidays';
import { symbolPalette, type SearchScope } from '../coupleJournal';

const fullWeek = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
function formatFullDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일 ${fullWeek[weekdayOf(date)]}`;
}

export type SearchItem = {
  id: string;
  date: string;
  title?: string;
  note: string;
  location?: string;
  category: number;
  color: number;
  open: () => void;
};

export const JournalSearch = memo(function JournalSearch({
  scope,
  items,
  history,
  saveHistory,
  close,
}: {
  scope: SearchScope;
  items: SearchItem[];
  history: string[];
  saveHistory: (terms: string[]) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<number>();
  const categories = scope === 'calendar' ? ['나', '파트너', '함께', '기타'] : ['나', '파트너'];
  const words = useMemo(
    () => query.trim().toLocaleLowerCase('ko').split(/\s+/).filter(Boolean),
    [query],
  );
  const matches = useMemo(
    () =>
      words.length
        ? items.filter(
            (item) =>
              (filter === undefined || item.category === filter) &&
              words.every((word) =>
                [item.title, item.note, item.location].some((value) => value?.toLocaleLowerCase('ko').includes(word)),
              ),
          )
        : [],
    [words, items, filter],
  );

  function remember(term: string) {
    const clean = term.trim();
    if (clean) saveHistory([clean, ...history.filter((value) => value !== clean)].slice(0, 8));
  }

  return (
    <Sheet title={scope === 'calendar' ? '일정 검색' : '데이로그 검색'} close={close} fullHeight plainHeader>
      <View style={styles.inputRow}>
        <Search size={19} color={colors.muted} />
        <TextInput
          accessibilityLabel="검색어"
          placeholder={scope === 'calendar' ? '일정, 메모로 찾기' : '데이로그, 장소로 찾기'}
          placeholderTextColor={colors.muted}
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          onSubmitEditing={() => remember(query)}
        />
        {!!query && <IconButton label="검색어 지우기" icon={X} onPress={() => setQuery('')} />}
      </View>

      <View style={styles.filters}>
        {['전체', ...categories].map((title, index) => {
          const category = index > 0 ? index - 1 : undefined;
          const selected = category === filter;
          return (
            <Pressable
              key={title}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setFilter(category)}
              style={[styles.chip, selected && styles.active]}
            >
              <Text style={selected ? styles.activeText : ui.muted}>{title}</Text>
            </Pressable>
          );
        })}
      </View>

      {!words.length && (
        <View style={styles.history}>
          <View style={styles.historyTitle}>
            <Text style={[ui.label, ui.grow]}>최근 검색</Text>
            {!!history.length && <Button title="전체 삭제" variant="quiet" onPress={() => saveHistory([])} />}
          </View>
          {!!history.length && (
            <View style={styles.filters}>
              {history.map((term) => (
                <View key={term} style={[styles.chip, styles.historyChip]}>
                  <Pressable accessibilityRole="button" onPress={() => { setQuery(term); remember(term); }}>
                    <Text numberOfLines={1} ellipsizeMode="tail" style={styles.historyTerm}>{term}</Text>
                  </Pressable>
                  <IconButton
                    label={`${term} 검색어 삭제`}
                    icon={X}
                    onPress={() => saveHistory(history.filter((value) => value !== term))}
                  />
                </View>
              ))}
            </View>
          )}
          <View style={styles.hintBox}>
            <Text style={styles.hintTitle}>이렇게 찾을 수 있어요</Text>
            <Text style={styles.hintBody}>
              {scope === 'calendar'
                ? "- 일정 제목: ‘크리스마스’\n- 메모 속 단어: ‘예약’, ‘케이크’\n- 여러 단어: ‘진주 호텔 예약’"
                : "- 데이로그 제목: ‘롯데월드’\n- 내용·장소: ‘클라이밍’, ‘익선동’\n- 여러 단어: ‘주말 밤 산책’"}
            </Text>
          </View>
        </View>
      )}

      {!!words.length && !matches.length && <Text style={ui.muted}>검색 결과가 없어요.</Text>}

      {matches.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => {
            remember(query);
            item.open();
          }}
          style={({ pressed }) => [styles.result, pressed && ui.pressed]}
        >
          <Text style={styles.resultDate}>{formatFullDate(item.date)}</Text>
          <View style={styles.resultRow}>
            <View style={[styles.dot, { backgroundColor: symbolPalette[item.color]?.fill ?? colors.header }]} />
            <Text numberOfLines={1} ellipsizeMode="tail" style={[ui.label, ui.grow]}>
              {item.title ? `제목 ｜ ${item.title}` : item.note.replace(/\n+/g, ' ') || '사진 기록'}
            </Text>
          </View>
          {!!item.title && !!item.note.trim() && (
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.resultNote}>
              메모 ｜ {item.note.trim().replace(/\n+/g, ' ')}
            </Text>
          )}
        </Pressable>
      ))}
    </Sheet>
  );
});

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 4,
    borderRadius: 24,
    gap: 8,
    minHeight: touchTarget,
    backgroundColor: '#F2EAEE',
  },
  input: { ...ui.input, backgroundColor: 'transparent', paddingHorizontal: 0, borderWidth: 0, flex: 1 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DEC1CE',
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  active: { borderColor: colors.primary, backgroundColor: colors.header },
  activeText: { ...ui.label, color: colors.primary },
  history: { gap: 10, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  historyTitle: { flexDirection: 'row', alignItems: 'center', minHeight: touchTarget },
  historyChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.header, paddingRight: 2, maxWidth: '100%' },
  historyTerm: { ...ui.label, maxWidth: 180 },
  hintBox: { backgroundColor: colors.softPink, borderRadius: 14, padding: 15, gap: 6, marginTop: 4 },
  hintTitle: { fontFamily: fonts.strong, fontSize: 13, color: colors.subInk },
  hintBody: { fontFamily: fonts.body, fontSize: 13, lineHeight: 21, color: colors.muted, letterSpacing: -0.15 },
  result: { gap: 5, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  resultDate: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultNote: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, paddingLeft: 21, letterSpacing: -0.15 },
  dot: { width: 13, height: 13, borderRadius: 7, borderWidth: StyleSheet.hairlineWidth, borderColor: '#00000022', flexShrink: 0 },
});
