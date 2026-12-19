import { memo, type Ref } from 'react';
import { Image as RNImage, StyleSheet, View, type ImageStyle } from 'react-native';
import Svg, { Ellipse, G, Image, Rect } from 'react-native-svg';
import type { StudioAvatarLook } from '../../shared/domain/model';
import {
  FEMALE_FOOT_OFFSET_RATIO,
  STAGE_BOTTOM_INSET_RATIO,
  STAGE_CHAR_WIDTH_RATIO,
  STAGE_SIDE_INSET_RATIO,
  illustratedBackgrounds,
  isIllustratedBackground,
} from './avatarBackgrounds';
import {
  getAvatarLayers,
  getAvatarLayerTiles,
  sameStudioLook,
  studioHeight,
  studioKit,
  studioWidth,
  type Tile,
} from './avatarRules';

export * from './avatarRules';

export const STAGE_EXPORT_WIDTH = 1080;
export const STAGE_EXPORT_HEIGHT = 555;
export const STAGE_CREAM_BG = '#F8F1E3';

const tileSourceCache = new Map<string, { uri: string }>();
const tileStyleCache = new WeakMap<Tile, ImageStyle>();

function getCachedTileSource(uri: string): { uri: string } {
  let cached = tileSourceCache.get(uri);
  if (!cached) {
    cached = { uri };
    tileSourceCache.set(uri, cached);
  }
  return cached;
}

function getCachedTileStyle(tile: Tile): ImageStyle {
  let cached = tileStyleCache.get(tile);
  if (!cached) {
    cached = {
      position: 'absolute',
      left: `${(tile.x / studioWidth) * 100}%`,
      top: `${(tile.y / studioHeight) * 100}%`,
      width: `${(tile.width / studioWidth) * 100}%`,
      height: `${(tile.height / studioHeight) * 100}%`,
    };
    tileStyleCache.set(tile, cached);
  }
  return cached;
}

function Layer({ tile }: { tile: Tile }) {
  const { x, y, width, height, uri } = tile;
  return <Image x={x} y={y} width={width} height={height} href={getCachedTileSource(uri)} preserveAspectRatio="none" />;
}

export const StudioAvatar = memo(
  function StudioAvatar({
    look,
    compact = false,
  }: {
    look: StudioAvatarLook;
    compact?: boolean;
  }) {
    const kit = studioKit(look);
    const layers = getAvatarLayers(look);
    return (
      <View
        pointerEvents="none"
        accessible={false}
        testID="studio-avatar-canvas"
        style={styles.avatarCanvas}
      >
        {layers.map(({ slot, tile }) => (
          <RNImage
            key={`${kit}-${slot}-${tile.x}-${tile.y}-${tile.width}-${tile.height}`}
            accessible={false}
            source={getCachedTileSource(tile.uri)}
            resizeMode="stretch"
            resizeMethod={compact ? 'resize' : 'auto'}
            fadeDuration={0}
            style={getCachedTileStyle(tile)}
          />
        ))}
      </View>
    );
  },
  (prev, next) => prev.compact === next.compact && sameStudioLook(prev.look, next.look),
);

const styles = StyleSheet.create({
  avatarCanvas: {
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
});

export function getStageExportMetrics() {
  const w = STAGE_EXPORT_WIDTH;
  const h = STAGE_EXPORT_HEIGHT;
  const charW = w * STAGE_CHAR_WIDTH_RATIO;
  const charH = charW * (studioHeight / studioWidth);
  const scale = charW / studioWidth;
  const maleX = w * STAGE_SIDE_INSET_RATIO;
  const femaleX = w - w * STAGE_SIDE_INSET_RATIO - charW;
  const baseBottomY = h * (1 - STAGE_BOTTOM_INSET_RATIO);
  const maleY = baseBottomY - charH;
  const femaleY = maleY + charH * FEMALE_FOOT_OFFSET_RATIO;
  return { w, h, charW, charH, scale, maleX, femaleX, baseBottomY, maleY, femaleY };
}

export function CoupleStageExportSvg({
  male,
  female,
  background,
  svgRef,
}: {
  male: StudioAvatarLook;
  female: StudioAvatarLook;
  background: string;
  svgRef: Ref<Svg>;
}) {
  const { w, h, charW, scale, maleX, femaleX, baseBottomY, maleY, femaleY } = getStageExportMetrics();
  const hasBg = isIllustratedBackground(background);
  const bgFill = !hasBg && background !== 'transparent' && background ? background : STAGE_CREAM_BG;
  const shadowFill = hasBg ? 'rgba(34, 72, 34, 0.22)' : 'rgba(126, 154, 120, 0.22)';
  const maleTiles = getAvatarLayerTiles(male);
  const femaleTiles = getAvatarLayerTiles(female);

  return (
    <Svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} accessible={false}>
      <Rect x={0} y={0} width={w} height={h} fill={bgFill} />
      {hasBg && (
        <Image x={0} y={0} width={w} height={h} href={illustratedBackgrounds[background]} preserveAspectRatio="none" />
      )}
      <Ellipse cx={maleX + charW / 2} cy={baseBottomY - 4} rx={charW * 0.28} ry={charW * 0.06} fill={shadowFill} />
      <Ellipse cx={femaleX + charW / 2} cy={baseBottomY - 4} rx={charW * 0.28} ry={charW * 0.06} fill={shadowFill} />
      <G transform={`translate(${maleX}, ${maleY}) scale(${scale})`}>
        {maleTiles.map((tile, index) => (
          <Layer key={`m-${index}-${tile.x}-${tile.y}`} tile={tile} />
        ))}
      </G>
      <G transform={`translate(${femaleX}, ${femaleY}) scale(${scale})`}>
        {femaleTiles.map((tile, index) => (
          <Layer key={`f-${index}-${tile.x}-${tile.y}`} tile={tile} />
        ))}
      </G>
    </Svg>
  );
}
