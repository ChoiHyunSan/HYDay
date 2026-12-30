import { Heart, LogIn } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, daytwoApi, type AuthSession } from '../../services/api/daytwoApi';
import { GoogleSignInCancelledError, signInWithGoogleIdToken } from '../../services/auth/googleAuth';
import { Button, colors, fonts, Notice } from '../../shared/ui/ui';

export function AuthScreen({ onSignedIn }: { onSignedIn: (session: AuthSession) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
});
