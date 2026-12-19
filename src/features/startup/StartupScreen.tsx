import { useCallback, useEffect, useState } from 'react';
import { Image, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useReducedMotion } from '../../shared/ui/ui';
import { StartupAnimation } from './StartupAnimation';

const opening = require('../../../assets/startup/launch-opening.webp');
const ending = require('../../../assets/startup/launch-ending.webp');
const aspectRatio = 9 / 16;
const animationDelayMs = 180;
type AnimationPhase = 'waiting' | 'playing' | 'complete' | 'failed';

export function StartupScreen() {
  const reducedMotion = useReducedMotion(true);
  const [phase, setPhase] = useState<AnimationPhase>('waiting');
  const [endingReady, setEndingReady] = useState(false);
  const complete = useCallback(() => setPhase('complete'), []);
  const fail = useCallback(() => setPhase('failed'), []);
  const endingRequested = phase === 'complete' || phase === 'failed';
  const showEnding = endingRequested && endingReady && !reducedMotion;
  const showAnimation = !reducedMotion && !showEnding && (phase === 'playing' || phase === 'complete');
  const { width, height } = useWindowDimensions();
  const artworkWidth = Math.min(width, height * aspectRatio);
  const artworkHeight = artworkWidth / aspectRatio;
  const top = (height - artworkHeight) / 2;

  useEffect(() => {
    if (reducedMotion || phase !== 'waiting') return;
    const timer = setTimeout(() => setPhase('playing'), animationDelayMs);
    return () => clearTimeout(timer);
  }, [reducedMotion, phase]);

  return (
    <View style={styles.screen} accessible accessibilityRole="progressbar" accessibilityLabel="하이데이 불러오는 중">
      <StatusBar barStyle="dark-content" />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="launch-sky" x1={0} y1={top} x2={0} y2={top + artworkHeight} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor="#FFDCE8" />
            <Stop offset={0.25} stopColor="#FFE5ED" />
            <Stop offset={0.5} stopColor="#FFEEF4" />
            <Stop offset={0.75} stopColor="#FEF6F8" />
            <Stop offset={1} stopColor="#FFFFFF" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#launch-sky)" />
      </Svg>
      <View style={{ width: artworkWidth, height: artworkHeight }}>
        {!showEnding && <Image source={opening} resizeMode="contain" fadeDuration={0} style={styles.artwork} />}
        {showAnimation && (
          <StartupAnimation width={artworkWidth} completed={phase === 'complete'} onComplete={complete} onError={fail} />
        )}
        {endingRequested && (
          <Image
            source={ending}
            resizeMode="contain"
            fadeDuration={0}
            onLoad={() => setEndingReady(true)}
            onError={() => setEndingReady(false)}
            style={[styles.artwork, { opacity: showEnding ? 1 : 0 }]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFDCE8' },
  artwork: { position: 'absolute', width: '100%', height: '100%' },
});
