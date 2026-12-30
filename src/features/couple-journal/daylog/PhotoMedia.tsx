import { VideoView, useVideoPlayer } from 'expo-video';
import { ImagePlus } from 'lucide-react-native';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { isDemo } from '../../../config/appVariant';
import { invalidateLocalSource, localSource, releaseSource, remoteSource } from '../../../services/media/media';
import { resolveRemoteMedia } from '../../../services/media/remoteMediaResolver';
import { colors } from '../../../shared/ui/ui';
import { coupleDemoMedia } from '../coupleDemoMedia';

function Movie({ uri }: { uri: string }) {
  return <VideoView style={StyleSheet.absoluteFill} player={useVideoPlayer(uri)} nativeControls />;
}

export const PhotoMedia = memo(function PhotoMedia({
  id,
  mime,
  localUri,
  localOnly = false,
  view = false,
  portrait = false,
  frame3x4 = false,
  fill = false,
}: {
  id?: string;
  mime?: string;
  localUri?: string;
  localOnly?: boolean;
  view?: boolean;
  portrait?: boolean;
  frame3x4?: boolean;
  fill?: boolean;
}) {
  const [source, setSource] = useState<{ id: string; uri: string; headers?: Record<string, string> }>();
  const [failed, setFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const retriedIdRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (retriedIdRef.current !== id) {
      retriedIdRef.current = undefined;
    }
  }, [id]);
  const video = mime?.startsWith('video/');
  const sample = isDemo && id ? coupleDemoMedia[id] : undefined;
  useEffect(() => {
    setFailed(false);
    if (localUri || !id || !mime || sample || (video && !view)) return;
    let alive = true;
    let opened: string | undefined;
    const loadAsset = async () => {
      try {
        const uri = await localSource(id, mime);
        return { uri, headers: undefined };
      } catch {
        if (localOnly) throw new Error('local-missing');
        const resolved = await resolveRemoteMedia(id);
        if (!resolved) throw new Error('missing');
        const ready = await remoteSource(resolved, id, mime);
        return { uri: ready.uri, headers: Object.keys(ready.headers).length ? ready.headers : undefined };
      }
    };
    void loadAsset()
      .then((next) => {
        if (!alive) releaseSource(next.uri);
        else {
          opened = next.uri;
          setSource({ id, uri: next.uri, headers: next.headers });
        }
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      if (opened) releaseSource(opened);
    };
  }, [id, mime, localUri, localOnly, sample, video, view, retryTick]);
  const activeSource = localUri
    ? { id: id ?? localUri, uri: localUri, headers: undefined }
    : source?.id === id
      ? source
      : undefined;
  const uri = activeSource?.uri;
  const headers = activeSource?.headers;
  const imageSource = useMemo(
    () => (sample ?? (uri ? { uri, ...(headers ? { headers } : {}) } : undefined)),
    [sample, uri, headers],
  );
  const showEmptyIcon = !id || failed;
  return (
    <View style={[styles.media, portrait && styles.mediaPortrait, frame3x4 && styles.mediaFrame3x4]}>
      {imageSource && !failed && (uri && video && view ? (
        <Movie uri={uri} />
      ) : (
        <Image
          source={imageSource}
          accessibilityLabel="기록 사진"
          resizeMode={(view && !fill) || frame3x4 ? 'contain' : 'cover'}
          resizeMethod="resize"
          fadeDuration={0}
          style={styles.image}
          onError={() => {
            // If Android OS evicted a cached file while app was alive, invalidate memory cache and retry remote once
            if (id && mime && !localUri && !sample && uri?.startsWith('file://') && retriedIdRef.current !== id) {
              retriedIdRef.current = id;
              invalidateLocalSource(id, mime);
              setSource(undefined);
              setRetryTick((n) => n + 1);
              return;
            }
            setFailed(true);
          }}
        />
      ))}
      {showEmptyIcon && <ImagePlus size={24} color={colors.muted} />}
    </View>
  );
});

export const ZoomablePhoto = memo(function ZoomablePhoto({
  id,
  mime,
  view = true,
  portrait = false,
  frame3x4 = true,
  fill = false,
}: {
  id: string;
  mime?: string;
  view?: boolean;
  portrait?: boolean;
  frame3x4?: boolean;
  fill?: boolean;
}) {
  const isVideo = Boolean(mime?.startsWith('video/'));
  const [zooming, setZooming] = useState(false);
  const zoomedRef = useRef(false);
  const sizeRef = useRef({ width: 320, height: 400 });
  const scale = useRef(new Animated.Value(1)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const useNative = Platform.OS !== 'web';

  // Pure 2-finger pinch zoom only (activates only on real pinch start, never re-renders on 1-finger scroll/pull)
  const pinch = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        .onStart(() => {
          zoomedRef.current = true;
          setZooming(true);
        })
        .onUpdate((event) => {
          if (!zoomedRef.current) return;
          const clamped = Math.max(1, Math.min(3.5, event.scale));
          scale.setValue(clamped);
          const cx = sizeRef.current.width / 2;
          const cy = sizeRef.current.height / 2;
          const factor = (clamped - 1) / clamped;
          tx.setValue((cx - event.focalX) * factor);
          ty.setValue((cy - event.focalY) * factor);
        })
        .onFinalize(() => {
          if (!zoomedRef.current) return;
          zoomedRef.current = false;
          Animated.parallel([
            Animated.spring(scale, { toValue: 1, speed: 24, bounciness: 0, useNativeDriver: useNative }),
            Animated.spring(tx, { toValue: 0, speed: 24, bounciness: 0, useNativeDriver: useNative }),
            Animated.spring(ty, { toValue: 0, speed: 24, bounciness: 0, useNativeDriver: useNative }),
          ]).start(() => {
            if (!zoomedRef.current) setZooming(false);
          });
        }),
    [scale, tx, ty, useNative],
  );

  if (isVideo) {
    return <PhotoMedia id={id} mime={mime} view={view} portrait={portrait} frame3x4={frame3x4} fill={fill} />;
  }

  return (
    <View
      style={zooming ? styles.zoomElevated : undefined}
      onLayout={({ nativeEvent }) => {
        sizeRef.current = { width: nativeEvent.layout.width, height: nativeEvent.layout.height };
      }}
    >
      <GestureDetector gesture={pinch}>
        <Animated.View style={{ transform: [{ translateX: tx }, { translateY: ty }, { scale }] }}>
          <PhotoMedia id={id} mime={mime} view={view} portrait={portrait} frame3x4={frame3x4} fill={fill} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  media: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  mediaPortrait: { aspectRatio: 4 / 5 },
  mediaFrame3x4: { aspectRatio: 3 / 4, backgroundColor: '#F2F2F2' },
  image: { width: '100%', height: '100%' },
  zoomElevated: { zIndex: 50, elevation: 16 },
});
