import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

const sheet = require('../../../assets/startup/launch-frames.webp');
const columns = 6;
const rows = 5;
const crop = { x: 156, y: 306, width: 228, height: 266 };
// The final timestamp switches to the full-size ending image.
const frameTimes = [
  0, 433, 500, 567, 633, 800, 867, 933, 1100, 1167, 1233, 1300, 1367, 1433,
  1500, 1567, 1633, 1700, 1767, 1833, 1900, 1967, 2033, 2100, 2167, 2233, 2300, 2400, 2467, 2567,
];

export function StartupAnimation({ width, onComplete }: { width: number; onComplete: () => void }) {
  const [ready, setReady] = useState(false);
  const [frame, setFrame] = useState(0);
  const scale = width / 540;
  const tileWidth = crop.width * scale;
  const tileHeight = crop.height * scale;

  useEffect(() => {
    if (!ready) return;
    const started = performance.now();
    let timer: ReturnType<typeof setTimeout>;

    function advance() {
      const elapsed = performance.now() - started;
      const next = frameTimes.findIndex((time) => time > elapsed);
      if (next === -1) {
        onComplete();
        return;
      }
      setFrame(next - 1);
      timer = setTimeout(advance, Math.max(1, frameTimes[next] - elapsed));
    }

    advance();
    return () => clearTimeout(timer);
  }, [onComplete, ready]);

  return (
    <View
      testID="startup-animation"
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: crop.x * scale,
        top: crop.y * scale,
        width: tileWidth,
        height: tileHeight,
        overflow: 'hidden',
        opacity: ready ? 1 : 0,
      }}
    >
      <Image
        source={sheet}
        resizeMode="stretch"
        fadeDuration={0}
        onLoad={() => setReady(true)}
        onError={onComplete}
        style={{
          position: 'absolute',
          left: -(frame % columns) * tileWidth,
          top: -Math.floor(frame / columns) * tileHeight,
          width: columns * tileWidth,
          height: rows * tileHeight,
        }}
      />
    </View>
  );
}
