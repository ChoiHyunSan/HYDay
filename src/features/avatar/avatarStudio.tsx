import type { Ref } from 'react';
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
import { getAvatarLayerTiles, studioHeight, studioWidth, type Tile } from './avatarRules';

export * from './avatarRules';

export const STAGE_EXPORT_WIDTH = 1080;
export const STAGE_EXPORT_HEIGHT = 555;
export const STAGE_CREAM_BG = '#F8F1E3';

const fullCanvas = `0 0 ${studioWidth} ${studioHeight}`;

function Layer({ tile }: { tile: Tile }) {
  const { x, y, width, height, uri } = tile;
  return <Image x={x} y={y} width={width} height={height} href={{ uri }} preserveAspectRatio="none" />;
}

export function StudioAvatar({
  look,
  small,
  svgRef,
}: {
  look: StudioAvatarLook;
  small?: boolean;
  svgRef?: Ref<Svg>;
}) {
  const tiles = getAvatarLayerTiles(look);
  return (
    <Svg
      ref={svgRef}
      width="100%"
      height="100%"
      viewBox={small ? '130 140 760 760' : fullCanvas}
      accessible={false}
    >
      {tiles.map((tile, index) => (
        <Layer key={`${index}-${tile.x}-${tile.y}`} tile={tile} />
      ))}
    </Svg>
  );
}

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
