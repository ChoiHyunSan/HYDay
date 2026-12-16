import { useEventListener } from 'expo';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

const video = require('../../../assets/startup/launch.mp4');

export type StartupVideoProps = { onComplete: () => void };

export function StartupVideo({ onComplete }: StartupVideoProps) {
  const [frameReady, setFrameReady] = useState(false);
  const player = useVideoPlayer(video, (instance) => {
    instance.muted = true;
    instance.audioMixingMode = 'mixWithOthers';
    instance.play();
  });
  useEventListener(player, 'playToEnd', onComplete);
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onComplete();
  });

  return (
    <VideoView
      player={player}
      nativeControls={false}
      contentFit="contain"
      surfaceType="textureView"
      onFirstFrameRender={() => setFrameReady(true)}
      style={[StyleSheet.absoluteFill, !frameReady && styles.hidden]}
    />
  );
}

const styles = StyleSheet.create({ hidden: { opacity: 0 } });
