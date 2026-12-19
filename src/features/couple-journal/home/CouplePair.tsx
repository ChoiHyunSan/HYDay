import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  DEFAULT_AVATAR_BACKGROUND,
  FEMALE_FOOT_OFFSET_RATIO,
  STAGE_ASPECT_RATIO,
  STAGE_BOTTOM_INSET_RATIO,
  STAGE_CHAR_WIDTH_RATIO,
  STAGE_SIDE_INSET_RATIO,
  illustratedBackgrounds,
  isIllustratedBackground,
} from '../../avatar/avatarBackgrounds';
import { StudioAvatar, studioHeight, studioWidth } from '../../avatar/avatarStudio';
import { useLayout } from '../../../shared/ui/ui';
import type { CoupleJournal, PersonIndex } from '../coupleJournal';

const homeAvatars = [
  require('../../../../assets/design/avatars/default-male.png'),
  require('../../../../assets/design/avatars/default-female.png'),
];

export const CouplePair = memo(function CouplePair({
  data,
  owner,
  small = false,
  fullBleed = false,
  inColumn = false,
}: {
  data: CoupleJournal;
  owner: PersonIndex;
  small?: boolean;
  fullBleed?: boolean;
  inColumn?: boolean;
}) {
  const { columns, height, width } = useLayout();
  const lowLandscape = columns && height < 500;
  const outfitSet = data.outfitSets?.[owner];
  const pairLooks = [outfitSet?.male, outfitSet?.female] as const;
  const rawBg = outfitSet?.background ?? DEFAULT_AVATAR_BACKGROUND;
  const illustratedBg = isIllustratedBackground(rawBg) ? illustratedBackgrounds[rawBg] : undefined;
  const setBg = !illustratedBg && rawBg !== 'transparent' ? rawBg : undefined;

  const appWidth = Math.min(width, 720);
  const fullBleedWidth = columns && inColumn ? Math.max(200, Math.floor((appWidth - 60) / 2)) : appWidth;
  const maxStageWidth = fullBleed
    ? fullBleedWidth
    : columns
      ? Math.min(width * 0.48, 380)
      : Math.min(width - (small ? 12 : 8), 420);
  const stageWidth = fullBleed
    ? maxStageWidth
    : lowLandscape
      ? Math.min(maxStageWidth, 260)
      : small
        ? Math.min(maxStageWidth, 356)
        : maxStageWidth;
  const stageHeight = Math.round(stageWidth / STAGE_ASPECT_RATIO);
  const charWidth = stageWidth * STAGE_CHAR_WIDTH_RATIO;
  const charHeight = charWidth * (studioHeight / studioWidth);
  const sideInset = stageWidth * STAGE_SIDE_INSET_RATIO;
  const bottomInset = stageHeight * STAGE_BOTTOM_INSET_RATIO;
  const femaleDrop = charHeight * FEMALE_FOOT_OFFSET_RATIO;
  const shadowColor = illustratedBg ? 'rgba(34, 72, 34, 0.22)' : 'rgba(126, 154, 120, 0.22)';

  return (
    <View
      testID={fullBleed ? 'home-couple-stage' : undefined}
      style={[
        styles.stage,
        { width: stageWidth, height: stageHeight },
        fullBleed && styles.stageFullBleed,
        small && styles.galleryStage,
        lowLandscape && styles.stageLandscape,
        !fullBleed && Boolean(illustratedBg || setBg) && styles.stageFramed,
        setBg ? { backgroundColor: setBg } : undefined,
      ]}
      accessible={false}
    >
      {illustratedBg && (
        <Image source={illustratedBg} resizeMode="cover" fadeDuration={0} style={styles.illustratedBg} />
      )}
      {([0, 1] as const).map((index) => {
        const isFemale = index === 1;
        const look = pairLooks[index];
        const posStyle = isFemale ? { right: sideInset } : { left: sideInset };
        return (
          <View
            key={index}
            style={[
              styles.characterAnchor,
              posStyle,
              { width: charWidth, height: charHeight, bottom: bottomInset },
            ]}
          >
            <View
              style={[
                styles.shadow,
                {
                  width: charWidth * 0.56,
                  height: Math.max(6, charWidth * 0.12),
                  backgroundColor: shadowColor,
                },
              ]}
            />
            <View
              style={[
                styles.canvasWrap,
                { width: charWidth, height: charHeight },
                isFemale ? { transform: [{ translateY: femaleDrop }] } : undefined,
              ]}
            >
              {!look ? (
                <Image source={homeAvatars[index]} resizeMode="contain" fadeDuration={0} style={styles.homeAvatar} />
              ) : (
                <StudioAvatar look={look} />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  stage: {
    alignSelf: 'center',
    position: 'relative',
    marginVertical: 2,
  },
  stageFullBleed: {
    marginVertical: 0,
    borderRadius: 0,
    overflow: 'hidden',
  },
  stageFramed: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  stageLandscape: {
    marginVertical: 0,
  },
  galleryStage: {
    marginTop: 6,
    marginBottom: 8,
  },
  illustratedBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  characterAnchor: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  shadow: {
    position: 'absolute',
    bottom: 1,
    borderRadius: 999,
  },
  canvasWrap: {
    position: 'absolute',
    bottom: 0,
  },
  homeAvatar: {
    width: '100%',
    height: '100%',
  },
});
