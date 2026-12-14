import type { ImageSourcePropType } from 'react-native';

export {
  DEFAULT_AVATAR_BACKGROUND,
  FEMALE_FOOT_OFFSET_RATIO,
  STAGE_ASPECT_RATIO,
  STAGE_BOTTOM_INSET_RATIO,
  STAGE_CHAR_WIDTH_RATIO,
  STAGE_SIDE_INSET_RATIO,
} from './avatarRules';

export const illustratedBackgrounds: Record<string, ImageSourcePropType> = {
  apple: require('../../../assets/design/backgrounds/apple-hill.jpg'),
  space: require('../../../assets/design/backgrounds/space.png'),
  cat: require('../../../assets/design/backgrounds/cat.png'),
  sea: require('../../../assets/design/backgrounds/sea.png'),
};

export const avatarBackgrounds = [
  { label: '없음', value: 'transparent', kind: 'none' as const },
  { label: '사과나무 언덕', value: 'apple', kind: 'image' as const },
  { label: '우주', value: 'space', kind: 'image' as const },
  { label: '고양이', value: 'cat', kind: 'image' as const },
  { label: '바다', value: 'sea', kind: 'image' as const },
] as const;

export function isIllustratedBackground(value?: string): value is keyof typeof illustratedBackgrounds {
  return Boolean(value && Object.prototype.hasOwnProperty.call(illustratedBackgrounds, value));
}
