import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';

type Sheet = {
  source: ImageSourcePropType;
  columns: number;
  rows: number;
  crop: { x: number; y: number; width: number; height: number };
  frames: readonly number[];
};

// Coordinates and frame numbers refer to the original 1080 × 1920, 30fps clip.
const characters: Sheet = {
  source: require('../../../assets/startup/launch-characters.webp'),
  columns: 6,
  rows: 6,
  crop: { x: 332, y: 624, width: 432, height: 344 },
  frames: [
    0, 13, 14, 15, 16, 17, 18, 19, 24, 25, 26, 27, 28, 30,
    33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 60,
  ],
};
const caption: Sheet = {
  source: require('../../../assets/startup/launch-caption.webp'),
  columns: 5,
  rows: 5,
  crop: { x: 376, y: 1060, width: 348, height: 68 },
  frames: [
    0, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67,
    71, 72, 73, 74,
  ],
};
const frameDuration = 1000 / 30;
const endFrame = 76;
const timeline = [...new Set([...characters.frames, ...caption.frames, endFrame])].sort((a, b) => a - b);

function FrameSheet({ sheet, frame, scale, onLoad, onError }: {
  sheet: Sheet;
  frame: number;
  scale: number;
  onLoad: () => void;
  onError: () => void;
}) {
  const { crop, columns, rows, frames } = sheet;
  const following = frames.findIndex((number) => number > frame);
  const index = following === -1 ? frames.length - 1 : following - 1;
  const tileWidth = crop.width * scale;
  const tileHeight = crop.height * scale;

  return (
    <View style={{
      position: 'absolute',
      left: crop.x * scale,
      top: crop.y * scale,
      width: tileWidth,
      height: tileHeight,
      overflow: 'hidden',
    }}>
      <Image
        source={sheet.source}
        resizeMode="stretch"
        fadeDuration={0}
        onLoad={onLoad}
        onError={onError}
        style={{
          position: 'absolute',
          left: -(index % columns) * tileWidth,
          top: -Math.floor(index / columns) * tileHeight,
          width: columns * tileWidth,
          height: rows * tileHeight,
        }}
      />
    </View>
  );
}

export function StartupAnimation({ width, completed, onComplete, onError }: {
  width: number;
  completed: boolean;
  onComplete: () => void;
  onError: () => void;
}) {
  const [charactersReady, setCharactersReady] = useState(false);
  const [captionReady, setCaptionReady] = useState(false);
  const ready = charactersReady && captionReady;
  const [frame, setFrame] = useState(0);
  const scale = width / 1080;

  useEffect(() => {
    if (!ready || completed) return;
    const started = performance.now();
    let timer: ReturnType<typeof setTimeout>;

    function advance() {
      const elapsed = performance.now() - started;
      const next = timeline.findIndex((number) => number * frameDuration > elapsed);
      if (next === -1) {
        onComplete();
        return;
      }
      setFrame(timeline[next - 1]);
      timer = setTimeout(advance, Math.max(1, timeline[next] * frameDuration - elapsed));
    }

    advance();
    return () => clearTimeout(timer);
  }, [completed, onComplete, ready]);

  return (
    <View
      testID="startup-animation"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity: ready ? 1 : 0 }]}
    >
      <FrameSheet
        sheet={characters}
        frame={completed ? endFrame : frame}
        scale={scale}
        onLoad={() => setCharactersReady(true)}
        onError={onError}
      />
      <FrameSheet
        sheet={caption}
        frame={completed ? endFrame : frame}
        scale={scale}
        onLoad={() => setCaptionReady(true)}
        onError={onError}
      />
    </View>
  );
}
