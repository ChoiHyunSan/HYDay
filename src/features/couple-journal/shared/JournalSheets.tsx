import { setStringAsync } from 'expo-clipboard';
import { ArrowLeft, Check, Copy, Heart, HelpCircle, Link2, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { reminderSupported, requestReminders } from '../../../services/reminders/reminders';
import { dateInput, dateLabel, daysBetween, upcoming, validDate } from '../../../shared/domain/model';
import { Button, colors, Field, fonts, IconButton, Notice, Sheet, SwitchRow, ui } from '../../../shared/ui/ui';
import { bubbleMaxLength, type CoupleJournal } from '../coupleJournal';

export function RelationshipEditor({
  data,
  today,
  close,
  save,
}: {
  data: CoupleJournal;
  today: string;
  close: () => void;
  save: (value: Pick<CoupleJournal, 'name' | 'firstDay' | 'includeFirstDay' | 'anniversaryReminder'>) => Promise<void>;
}) {
  const [name, setName] = useState(data.name);
  const [firstDay, setDate] = useState(data.firstDay);
  const [includeFirstDay, countFirst] = useState(data.includeFirstDay);
  const [anniversaryReminder, notify] = useState(data.anniversaryReminder);
  const [showMilestones, setShowMilestones] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const milestones = useMemo(
    () => (validDate(firstDay) ? upcoming(firstDay, today) : []),
    [firstDay, today],
  );

  async function submit() {
    if (!validDate(firstDay)) {
      setError('처음 만난 날을 YYYY-MM-DD로 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      if (anniversaryReminder && !data.anniversaryReminder && reminderSupported && !(await requestReminders())) {
        setError('기기의 알림 권한을 허용해 주세요.');
        return;
      }
      await save({ name: name.trim(), firstDay, includeFirstDay, anniversaryReminder });
      close();
    } catch {
      setError('디데이 설정을 저장할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  if (showMilestones) {
    return (
      <Sheet
        title="기념일 확인하기"
        close={() => setShowMilestones(false)}
        headerLeftIcon={ArrowLeft}
      >
        {milestones.length ? (
          <View style={styles.milestoneList}>
            {milestones.map((item) => {
              const remain = daysBetween(today, item.date);
              return (
                <View key={item.id} style={styles.milestoneRow}>
                  <View style={styles.milestoneLeft}>
                    <Heart size={15} color={colors.primary} strokeWidth={1.9} />
                    <View style={ui.grow}>
                      <Text style={styles.milestoneTitle}>{item.title}</Text>
                      <Text style={styles.milestoneDate}>{dateLabel(item.date)}</Text>
                    </View>
                  </View>
                  <View style={styles.milestoneBadge}>
                    <Text style={styles.milestoneDday}>{remain === 0 ? 'D-DAY' : `D-${remain}`}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <Notice text="처음 만난 날을 입력하면 다가오는 100일·주년을 자동으로 계산해 보여드려요." />
        )}
      </Sheet>
    );
  }

  return (
    <Sheet
      title="디데이 설정"
      close={close}
      locked={busy}
      dirty={
        name !== data.name ||
        firstDay !== data.firstDay ||
        includeFirstDay !== data.includeFirstDay ||
        anniversaryReminder !== data.anniversaryReminder
      }
      headerLeftIcon={X}
      headerRight={
        <IconButton label="디데이 저장" icon={Check} disabled={busy} color={colors.primary} onPress={() => void submit()} />
      }
      footer={
        <View style={styles.feedback}>
          {!!error && <Notice text={error} error />}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="기념일 확인하기"
            onPress={() => setShowMilestones(true)}
            style={({ pressed }) => [styles.milestoneBar, pressed && ui.pressed]}
          >
            <Heart size={18} color={colors.ink} strokeWidth={1.8} />
            <Text style={styles.milestoneBarText}>기념일 확인하기</Text>
          </Pressable>
          <Button title="저장" disabled={busy} onPress={() => void submit()} />
        </View>
      }
    >
      <Field label="우리 이름" value={name} onChangeText={setName} maxLength={40} placeholder="예: 현산 ❤️ 기연" />
      <Field
        label="처음 만난 날"
        value={firstDay}
        onChangeText={(value) => {
          setDate(dateInput(value));
          setError('');
        }}
        keyboardType="number-pad"
        maxLength={10}
        placeholder={today}
      />
      <SwitchRow label="사귄 당일을 1일로 계산하기" enabled={includeFirstDay} onChange={countFirst} />
      {reminderSupported && <SwitchRow label="기념일 알림 받기" enabled={anniversaryReminder} onChange={notify} />}
    </Sheet>
  );
}

export function BubbleEditor({
  value,
  close,
  save,
}: {
  value: string;
  close: () => void;
  save: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await save(text.trim().slice(0, bubbleMaxLength));
      close();
    } catch {
      setError('한마디를 저장할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="말풍선 한마디"
      close={close}
      locked={busy}
      dirty={text !== value}
      headerLeftIcon={X}
      headerRight={
        <IconButton label="한마디 저장" icon={Check} disabled={busy} color={colors.primary} onPress={() => void submit()} />
      }
      footer={
        <View style={styles.feedback}>
          {!!error && <Notice text={error} error />}
          <Button title="저장" disabled={busy} onPress={() => void submit()} />
        </View>
      }
    >
      <View style={styles.bubbleFieldWrap}>
        <Field
          label="말풍선"
          value={text}
          onChangeText={(next) => setText(next.slice(0, bubbleMaxLength))}
          maxLength={bubbleMaxLength}
          placeholder="ex) 오늘도 화이팅, 보고싶어"
          style={styles.profileInput}
        />
        <Text style={styles.bubbleCounter}>
          {text.length}/{bubbleMaxLength}자
        </Text>
      </View>
      <View style={styles.bubbleGuide}>
        <View style={styles.bubbleHintRow}>
          <HelpCircle size={15} color={colors.subInk} strokeWidth={1.8} />
          <Text style={styles.bubbleGuideTitle}>말풍선 한마디란?</Text>
        </View>
        <View style={styles.bubbleGuideBox}>
          <Text style={styles.bubbleGuideBody}>
            {'파트너가 앱을 열었을 때 발견할 수 있도록 한마디를 남기고,\n서로의 마음을 번갈아 전해보세요.'}
          </Text>
        </View>
      </View>
    </Sheet>
  );
}

export function NameEditor({
  name,
  character,
  close,
  save,
}: {
  name: string;
  character: 'male' | 'female';
  close: () => void;
  save: (value: string, character: 'male' | 'female') => Promise<void>;
}) {
  const [text, setText] = useState(name);
  const [role, setRole] = useState<'male' | 'female'>(character);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (!text.trim()) {
      setError('이름을 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      await save(text.trim(), role);
      close();
    } catch {
      setError('프로필을 저장할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="내 프로필"
      close={close}
      locked={busy}
      dirty={text !== name || role !== character}
      headerLeftIcon={X}
      headerRight={
        <IconButton label="프로필 저장" icon={Check} disabled={busy} color={colors.ink} onPress={() => void submit()} />
      }
      footer={error ? <Notice text={error} error /> : undefined}
    >
      <Field
        label="이름"
        value={text}
        onChangeText={(value) => {
          setText(value);
          setError('');
        }}
        maxLength={30}
        style={styles.profileInput}
      />
      <View style={styles.roleSection}>
        <Text style={styles.roleLabel}>내 캐릭터</Text>
        <View accessibilityRole="radiogroup" style={styles.roleRow}>
          {([
            ['male', '남자', '왼쪽 캐릭터'],
            ['female', '여자', '오른쪽 캐릭터'],
          ] as const).map(([value, label, sub]) => {
            const selected = role === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={`${label} 캐릭터`}
                accessibilityState={{ checked: selected }}
                aria-checked={selected}
                onPress={() => setRole(value)}
                style={({ pressed }) => [
                  styles.roleOption,
                  selected && styles.roleOptionSelected,
                  pressed && ui.pressed,
                ]}
              >
                <Text style={[styles.roleOptionTitle, selected && styles.roleOptionTitleSelected]}>{label}</Text>
                <Text style={[styles.roleOptionSub, selected && styles.roleOptionSubSelected]}>{sub}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.roleHint}>
          선택한 캐릭터가 내 아바타가 되며, 말풍선 꼬리가 마지막 작성자 캐릭터 쪽을 향해요.
        </Text>
      </View>
    </Sheet>
  );
}

export function PartnerInviteSheet({
  coupleName,
  close,
  onMarkConnected,
  onCreateInvite,
  onAcceptInvite,
}: {
  coupleName: string;
  close: () => void;
  onMarkConnected: () => Promise<void>;
  onCreateInvite?: () => Promise<{ code: string; expiresAt: string }>;
  onAcceptInvite?: (code: string) => Promise<void>;
}) {
  const isRemote = Boolean(onCreateInvite && onAcceptInvite);
  const localCode = useMemo(() => {
    const seed = (coupleName || 'DAYTWO').split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 999999, 1024);
    return `DAY2-${String(seed).padStart(6, '0')}`;
  }, [coupleName]);
  const [remoteInvite, setRemoteInvite] = useState<{ code: string; expiresAt: string }>();
  const [inputCode, setInputCode] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const inviteCode = isRemote ? (remoteInvite?.code ?? '') : localCode;

  useEffect(() => {
    if (!onCreateInvite) return;
    let alive = true;
    setBusy(true);
    void onCreateInvite()
      .then((res) => {
        if (alive) setRemoteInvite(res);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : '초대 코드를 만들 수 없어요.');
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [onCreateInvite]);

  async function copyInvite() {
    if (!inviteCode) return;
    try {
      const value = isRemote ? inviteCode : `https://daytwo.app/invite/${inviteCode}`;
      if (!(await setStringAsync(value))) throw new Error('Clipboard unavailable');
      setError('');
      setFeedback(
        isRemote
          ? '초대 코드를 복사했어요. 파트너에게 전달해 주세요.'
          : '초대 링크를 복사했어요. (서버 연동 시 실제 초대가 활성화돼요)',
      );
    } catch {
      setError('초대 코드를 복사할 수 없어요.');
    }
  }

  async function submitAccept() {
    const clean = inputCode.trim().toUpperCase();
    if (clean.length < 4 || !onAcceptInvite) {
      setError('파트너에게 받은 초대 코드를 입력해 주세요.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onAcceptInvite(clean);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : '초대 코드를 확인할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  async function completeConnection() {
    setBusy(true);
    try {
      await onMarkConnected();
      close();
    } catch {
      setError('연결 상태를 저장할 수 없어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="파트너 초대" close={close} locked={busy} headerLeftIcon={X}>
      <Notice text="아직 파트너와 연결되지 않았어요. 초대 코드를 보내거나 파트너의 코드를 입력해 연결하세요." />
      <View style={styles.inviteCard}>
        <View style={styles.inviteRow}>
          <Link2 size={16} color={colors.primary} strokeWidth={1.9} />
          <Text style={styles.inviteLabel}>내 초대 코드{isRemote ? ' (24시간 유효)' : ''}</Text>
        </View>
        <Text style={styles.inviteCode}>{inviteCode || (busy ? '코드 생성 중...' : '-')}</Text>
      </View>
      {!!error && <Notice text={error} error />}
      {!!feedback && <Notice text={feedback} />}
      <Button
        title={isRemote ? '초대 코드 복사' : '초대 링크 복사'}
        icon={Copy}
        disabled={busy || !inviteCode}
        onPress={() => void copyInvite()}
      />
      {isRemote ? (
        <>
          <Field
            label="파트너 초대 코드 입력"
            placeholder="예: A1B2C3D4"
            value={inputCode}
            onChangeText={(value) => {
              setInputCode(value);
              setError('');
            }}
            maxLength={32}
            autoCapitalize="characters"
          />
          <Button
            title="초대 코드로 연결하기"
            variant="outline"
            disabled={busy || inputCode.trim().length < 4}
            onPress={() => void submitAccept()}
          />
        </>
      ) : (
        <Button
          title="파트너 연결 완료로 전환 (프로토타입)"
          variant="outline"
          disabled={busy}
          onPress={() => void completeConnection()}
        />
      )}
    </Sheet>
  );
}

export function SupportDraft({ close }: { close: () => void }) {
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState('');

  async function copy() {
    try {
      if (!(await setStringAsync(message.trim()))) throw new Error('Clipboard unavailable');
      setFeedback('문의 내용을 복사했어요.');
    } catch {
      setFeedback('문의 내용을 복사할 수 없어요.');
    }
  }

  return (
    <Sheet title="문의하기" close={close} dirty={!!message.trim()}>
      <Notice text="문의 내용을 작성해 복사할 수 있어요." />
      <Field
        label="문의 내용"
        multiline
        value={message}
        onChangeText={(value) => {
          setMessage(value);
          setFeedback('');
        }}
      />
      {!!feedback && <Notice text={feedback} />}
      <Button title="문의 내용 복사" onPress={() => void copy()} disabled={!message.trim()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  feedback: { gap: 8 },
  profileInput: {
    backgroundColor: '#FFF8FA',
    borderColor: '#5C3042',
    borderRadius: 12,
    fontSize: 15,
  },
  milestoneBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F4F4F4',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  milestoneBarText: {
    fontFamily: fonts.strong,
    fontSize: 15,
    color: '#333333',
    letterSpacing: -0.2,
  },
  milestoneList: { gap: 2 },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  milestoneLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  milestoneTitle: { fontFamily: fonts.strong, fontSize: 15, color: colors.ink, letterSpacing: -0.2 },
  milestoneDate: { fontFamily: fonts.number, fontSize: 12, color: colors.muted, marginTop: 2 },
  milestoneBadge: {
    backgroundColor: colors.softPink,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  milestoneDday: { fontFamily: fonts.number, fontSize: 12, color: colors.primary },
  bubbleFieldWrap: { gap: 4 },
  bubbleCounter: {
    alignSelf: 'flex-end',
    fontFamily: fonts.body,
    fontSize: 13,
    color: '#4C4C4C',
  },
  bubbleGuide: {
    gap: 6,
    paddingTop: 4,
  },
  bubbleHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bubbleGuideTitle: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: colors.subInk,
    letterSpacing: -0.2,
  },
  bubbleGuideBox: {
    backgroundColor: '#F5E9EE',
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleGuideBody: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    lineHeight: 16.5,
    color: colors.subInk,
    letterSpacing: -0.15,
  },
  inviteCard: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 14,
    gap: 6,
    alignItems: 'center',
  },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inviteLabel: { fontFamily: fonts.strong, fontSize: 12.5, color: colors.subInk },
  inviteCode: { fontFamily: fonts.number, fontSize: 20, color: colors.primary, letterSpacing: 1.2 },
  roleSection: { gap: 8, marginTop: 4 },
  roleLabel: { fontFamily: fonts.strong, fontSize: 13.5, color: colors.ink },
  roleRow: { flexDirection: 'row', gap: 10 },
  roleOption: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 2,
  },
  roleOptionSelected: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.softPink,
  },
  roleOptionTitle: { fontFamily: fonts.strong, fontSize: 14.5, color: colors.ink },
  roleOptionTitleSelected: { color: colors.primary },
  roleOptionSub: { fontFamily: fonts.body, fontSize: 11.5, color: colors.muted },
  roleOptionSubSelected: { color: colors.primary },
  roleHint: { fontFamily: fonts.body, fontSize: 12, color: colors.subInk, lineHeight: 17 },
});
