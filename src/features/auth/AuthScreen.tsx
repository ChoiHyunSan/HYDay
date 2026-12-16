import { Heart, LogIn } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { devApiKey } from '../../config/appVariant';
import { ApiError, daytwoApi, type AuthSession } from '../../services/api/daytwoApi';
import { GoogleSignInCancelledError, signInWithGoogleIdToken } from '../../services/auth/googleAuth';
import { Button, colors, Field, fonts, Notice, ui } from '../../shared/ui/ui';

export function AuthScreen({ onSignedIn }: { onSignedIn: (session: AuthSession) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showDev, setShowDev] = useState(false);
  const [devSubject, setDevSubject] = useState('');
  const [devName, setDevName] = useState('');

  async function handleGoogleSignIn() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { idToken } = await signInWithGoogleIdToken();
      const session = await daytwoApi.loginWithGoogle(idToken);
      onSignedIn(session);
    } catch (err) {
      if (err instanceof GoogleSignInCancelledError) return;
      if (err instanceof ApiError) setError(err.message);
      else setError(err instanceof Error ? err.message : 'Google 로그인에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDevSignIn() {
    const cleanSubject = devSubject.trim();
    if (!cleanSubject) {
      setError('테스트 계정 ID를 입력해 주세요.');
      return;
    }
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const session = await daytwoApi.devLogin(cleanSubject, devName.trim());
      onSignedIn(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : '테스트 로그인에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }

  const allowDevPanel = __DEV__ || Boolean(devApiKey);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.brand}>
          <View style={styles.logoCircle}>
            <Heart size={30} color={colors.primary} fill={colors.primary} />
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            하이데이
          </Text>
          <Text style={styles.subtitle}>둘만의 하루를 함께 기록해요</Text>
        </View>

        <View style={styles.actions}>
          {!!error && <Notice text={error} error />}
          <Button
            title={busy ? '로그인 중...' : 'Google로 계속하기'}
            icon={LogIn}
            disabled={busy}
            onPress={() => void handleGoogleSignIn()}
          />

          {allowDevPanel && (
            <View style={styles.devWrap}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setShowDev((prev) => !prev);
                  setError('');
                }}
                style={({ pressed }) => [styles.devToggle, pressed && ui.dim]}
              >
                <Text style={styles.devToggleText}>{showDev ? '개발용 로그인 닫기' : '개발용 테스트 로그인'}</Text>
              </Pressable>

              {showDev && (
                <View style={styles.devCard}>
                  <Field
                    label="테스트 계정 ID"
                    placeholder="예: partner-a"
                    value={devSubject}
                    onChangeText={setDevSubject}
                    maxLength={64}
                    autoCapitalize="none"
                  />
                  <Field
                    label="표시 이름 (선택)"
                    placeholder="예: 기연"
                    value={devName}
                    onChangeText={setDevName}
                    maxLength={30}
                  />
                  <Button
                    title="테스트 계정으로 시작"
                    variant="outline"
                    disabled={busy}
                    onPress={() => void handleDevSignIn()}
                  />
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.hero },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingVertical: 56,
  },
  brand: { alignItems: 'center', gap: 10, marginTop: 40 },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  title: { fontFamily: fonts.strong, fontSize: 30, lineHeight: 38, color: colors.ink, letterSpacing: -0.4 },
  subtitle: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.muted },
  actions: { gap: 12 },
  devWrap: { marginTop: 8, gap: 10 },
  devToggle: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  devToggleText: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textDecorationLine: 'underline' },
  devCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
});
