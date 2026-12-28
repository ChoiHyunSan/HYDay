import type { ImageSourcePropType } from 'react-native';

export type CalendarSticker = {
  id: string;
  label: string;
  source: ImageSourcePropType;
};

export const calendarStickers: readonly CalendarSticker[] = [
  { id: 'heart', label: '하트', source: require('../../../../assets/stickers/heart.png') },
  { id: 'cake', label: '케이크', source: require('../../../../assets/stickers/cake.png') },
  { id: 'star', label: '별', source: require('../../../../assets/stickers/star.png') },
  { id: 'coffee', label: '카페', source: require('../../../../assets/stickers/coffee.png') },
  { id: 'travel', label: '여행', source: require('../../../../assets/stickers/travel.png') },
  { id: 'flower', label: '꽃', source: require('../../../../assets/stickers/flower.png') },
  { id: 'movie', label: '영화', source: require('../../../../assets/stickers/movie.png') },
  { id: 'gift', label: '선물', source: require('../../../../assets/stickers/gift.png') },
] as const;

const stickerMap = new Map<string, CalendarSticker>(calendarStickers.map((item) => [item.id, item]));

export function stickerById(id?: string): CalendarSticker | undefined {
  return id ? stickerMap.get(id) : undefined;
}
