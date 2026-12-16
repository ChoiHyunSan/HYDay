import { Asset } from 'expo-asset';
import { useState } from 'react';
import type { StartupVideoProps } from './StartupVideo';

const video = Asset.fromModule(require('../../../assets/startup/launch.mp4')).uri;

export function StartupVideo({ onComplete }: StartupVideoProps) {
  const [frameReady, setFrameReady] = useState(false);
  return (
    <video
      aria-hidden
      src={video}
      autoPlay
      muted
      playsInline
      onPlaying={() => setFrameReady(true)}
      onEnded={onComplete}
      onError={onComplete}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: frameReady ? 1 : 0 }}
    />
  );
}
