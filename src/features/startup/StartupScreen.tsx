import { useEffect, useState } from 'react';
import { Image, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useReducedMotion } from '../../shared/ui/ui';
import { StartupVideo } from './StartupVideo';

const opening = require('../../../assets/startup/launch-opening.jpg');
const ending = require('../../../assets/startup/launch-ending.jpg');
const aspectRatio = 9 / 16;
const videoDelayMs = 180;

export function StartupScreen() {
  const reducedMotion = useReducedMotion(true);
  const [playVideo, setPlayVideo] = useState(false);
  const [finished, setFinished] = useState(false);
  const { width, height } = useWindowDimensions();
  const artworkWidth = Math.min(width, height * aspectRatio);
  const artworkHeight = artworkWidth / aspectRatio;
  const top = (height - artworkHeight) / 2;

  useEffect(() => {
    if (reducedMotion || playVideo) return;
    const timer = setTimeout(() => setPlayVideo(true), videoDelayMs);
    return () => clearTimeout(timer);
  }, [reducedMotion, playVideo]);

  return (
    <View style={styles.screen} accessible accessibilityRole="progressbar" accessibilityLabel="하이데이 불러오는 중">
      <StatusBar barStyle="dark-content" />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="launch-sky" x1={0} y1={top} x2={0} y2={top + artworkHeight} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor="#FDD9E5" />
            <Stop offset={0.25} stopColor="#FFE0ED" />
            <Stop offset={0.5} stopColor="#FFECF2" />
            <Stop offset={0.75} stopColor="#FEF6F6" />
            <Stop offset={1} stopColor="#FFFFFF" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#launch-sky)" />
      </Svg>
      <View style={{ width: artworkWidth, height: artworkHeight }}>
        <Image source={finished ? ending : opening} resizeMode="contain" fadeDuration={0} style={styles.artwork} />
        {playVideo && !reducedMotion && !finished ? <StartupVideo onComplete={() => setFinished(true)} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDD9E5' },
  artwork: { position: 'absolute', width: '100%', height: '100%' },
});
