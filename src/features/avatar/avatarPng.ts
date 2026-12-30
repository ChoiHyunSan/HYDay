import { Directory } from 'expo-file-system';
import { Image, Platform } from 'react-native';
import type Svg from 'react-native-svg';
import type { StudioAvatarLook } from '../../shared/domain/model';
import { illustratedBackgrounds, isIllustratedBackground } from './avatarBackgrounds';
import {
  STAGE_CREAM_BG,
  STAGE_EXPORT_HEIGHT,
  STAGE_EXPORT_WIDTH,
  getAvatarLayerTiles,
  getStageExportMetrics,
} from './avatarStudio';

function resolveWebAssetUri(source: unknown): string | undefined {
  if (typeof source === 'string') return source;
  if (typeof source === 'object' && source !== null) {
    if ('uri' in source && typeof (source as { uri?: unknown }).uri === 'string') {
      return (source as { uri: string }).uri;
    }
    if ('default' in source && typeof (source as { default?: unknown }).default === 'string') {
      return (source as { default: string }).default;
    }
  }
  if (typeof Image.resolveAssetSource === 'function') {
    return Image.resolveAssetSource(source as never)?.uri;
  }
  return undefined;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 불러오지 못했어요.'));
    img.src = src;
  });
}

async function renderCoupleStageWebDataUri({
  male,
  female,
  background,
}: {
  male: StudioAvatarLook;
  female: StudioAvatarLook;
  background: string;
}): Promise<string> {
  const { w, h, scale, maleX, femaleX, maleY, femaleY } = getStageExportMetrics();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const hasBg = isIllustratedBackground(background);
  ctx.fillStyle = !hasBg && background !== 'transparent' && background ? background : STAGE_CREAM_BG;
  ctx.fillRect(0, 0, w, h);

  if (hasBg) {
    const bgUri = resolveWebAssetUri(illustratedBackgrounds[background]);
    if (bgUri) {
      const bgImg = await loadHtmlImage(bgUri);
      ctx.drawImage(bgImg, 0, 0, w, h);
    }
  }

  const drawCharacter = async (look: StudioAvatarLook, offsetX: number, offsetY: number) => {
    const tiles = getAvatarLayerTiles(look);
    const images = await Promise.all(tiles.map((tile) => loadHtmlImage(tile.uri)));
    tiles.forEach((tile, index) => {
      ctx.drawImage(
        images[index],
        offsetX + tile.x * scale,
        offsetY + tile.y * scale,
        tile.width * scale,
        tile.height * scale,
      );
    });
  };

  await drawCharacter(male, maleX, maleY);
  await drawCharacter(female, femaleX, femaleY);

  return canvas.toDataURL('image/png');
}

export async function renderCoupleStagePngDataUri(
  stage: { male: StudioAvatarLook; female: StudioAvatarLook; background: string },
  svg?: Svg | null,
): Promise<string> {
  if (Platform.OS === 'web') {
    return renderCoupleStageWebDataUri(stage);
  }
  if (!svg) throw new Error('SVG exporter not ready.');
  const base64 = await new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('PNG render did not complete.')), 8000);
    try {
      svg.toDataURL(
        (data) => {
          clearTimeout(timeout);
          if (data) resolve(data);
          else reject(new Error('PNG render returned no image.'));
        },
        { width: STAGE_EXPORT_WIDTH, height: STAGE_EXPORT_HEIGHT },
      );
    } catch (error) {
      clearTimeout(timeout);
      reject(error);
    }
  });
  return `data:image/png;base64,${base64}`;
}

export async function saveCoupleStagePng(dataUri: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    const link = document.createElement('a');
    link.href = dataUri;
    link.download = 'daytwo-couple.png';
    link.click();
    return true;
  }

  const base64 = dataUri.replace(/^data:image\/png;base64,/, '');
  let directory: Directory;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (/cancel/i.test(String(error))) return false;
    throw error;
  }
  const file = directory.createFile(`daytwo-couple-${Date.now()}.png`, 'image/png');
  try {
    file.write(base64, { encoding: 'base64' });
  } catch (error) {
    try { file.delete(); } catch { /* Preserve the write error. */ }
    throw error;
  }
  return true;
}
