import type { AvatarKit, StudioAvatarLook } from '../../shared/domain/model';

export const studioWidth = 1080;
export const studioHeight = 1337;
export const STAGE_ASPECT_RATIO = 1937 / 995;
export const STAGE_CHAR_WIDTH_RATIO = 0.26;
export const STAGE_SIDE_INSET_RATIO = 0.26;
export const STAGE_BOTTOM_INSET_RATIO = 0.08;
// Female foot baseline (y=1208) is 57px higher than male (y=1265) on 1080x1337 canvas
export const FEMALE_FOOT_OFFSET_RATIO = 57 / 1337;
export const DEFAULT_AVATAR_BACKGROUND = 'apple';

export const studioSections = [
  ['bang', '앞머리'],
  ['side', '옆머리'],
  ['hat', '모자·특수'],
  ['top', '상의'],
  ['bottom', '하의'],
  ['outfit', '전신'],
  ['shoe', '신발'],
  ['eye', '눈'],
  ['brow', '눈썹'],
  ['mouth', '입'],
  ['blush', '볼터치'],
  ['accessory', '악세사리'],
] as const;

export type StudioSection = typeof studioSections[number][0];

export type MainCategory = 'hair' | 'face' | 'clothes' | 'background';

export const mainCategories: readonly { id: Exclude<MainCategory, 'background'>; label: string }[] = [
  { id: 'hair', label: '머리' },
  { id: 'face', label: '얼굴' },
  { id: 'clothes', label: '의상' },
];

export function subSectionsFor(category: MainCategory, kit: AvatarKit): StudioSection[] {
  switch (category) {
    case 'hair':
      return kit === 'male' ? ['bang', 'side', 'hat'] : ['bang', 'side'];
    case 'face':
      return ['eye', 'brow', 'mouth', 'blush'];
    case 'clothes':
      return ['top', 'bottom', 'outfit', 'shoe', 'accessory'];
    case 'background':
      return [];
  }
}

export function sectionLabel(section: StudioSection): string {
  return studioSections.find(([key]) => key === section)?.[1] ?? section;
}

export function isRequiredSection(kit: AvatarKit, section: StudioSection): boolean {
  if (section === 'eye' || section === 'mouth') return true;
  return kit === 'female' && section === 'side';
}

export type Tile = { x: number; y: number; width: number; height: number; uri: string };
export type Part = {
  id: string;
  label: string;
  art: Tile;
  thumb: string;
  face?: string;
  named?: boolean;
  hideHair?: boolean;
  hideMouth?: boolean;
  isBald?: boolean;
  isHeadset?: boolean;
};

export type ResolvedStudio = Record<StudioSection, string | null> & {
  eye: string;
  mouth: string;
};

export type Catalog = {
  body: Tile;
  faces: Record<string, Tile>;
  defaults: { shortHair: ResolvedStudio; longHair?: ResolvedStudio };
  groups: Record<StudioSection, Part[]>;
};

const catalogCache: Partial<Record<AvatarKit, Catalog>> = {};

export function setCatalogOverride(kit: AvatarKit, catalog: Catalog) {
  catalogCache[kit] = catalog;
}

function getCatalog(kit: AvatarKit): Catalog {
  let cached = catalogCache[kit];
  if (!cached) {
    cached = kit === 'male'
      ? (require('../../../assets/wardrobe/male/catalog.generated.json') as Catalog)
      : (require('../../../assets/wardrobe/catalog.generated.json') as Catalog);
    catalogCache[kit] = cached;
  }
  return cached;
}

export function studioKit(look: StudioAvatarLook): AvatarKit {
  return look.kit === 'male' ? 'male' : 'female';
}

export function studioParts(look: StudioAvatarLook) {
  return getCatalog(studioKit(look)).groups;
}

export function studioDefault(avatar: number, kit: AvatarKit = avatar === 1 ? 'female' : 'male'): StudioAvatarLook {
  const defaults = getCatalog(kit).defaults;
  return { kit, studio: { ...(avatar === 1 ? defaults.longHair ?? defaults.shortHair : defaults.shortHair) } };
}

function findPart(catalog: Catalog, section: StudioSection, selection: unknown): Part | undefined {
  if (selection == null || selection === '') return undefined;
  const id = typeof selection === 'number' ? `${section}-${String(selection + 1).padStart(2, '0')}` : selection;
  return catalog.groups[section].find((part) => part.id === id);
}

function kitToAvatar(kit: AvatarKit): number {
  return kit === 'female' ? 1 : 0;
}

export function resolveStudioLook(look: StudioAvatarLook, avatar: number): { kit: AvatarKit; studio: ResolvedStudio } {
  const kit = studioKit(look);
  const catalog = getCatalog(kit);
  const defaults = studioDefault(avatar, kit).studio as ResolvedStudio;
  const studio: Record<StudioSection, string | null> = { ...defaults };
  const raw = look.studio as Record<string, unknown>;
  for (const [section] of studioSections) {
    const value = raw[section];
    if (isRequiredSection(kit, section)) {
      studio[section] = findPart(catalog, section, value)?.id ?? defaults[section] ?? catalog.groups[section][0]?.id ?? null;
    } else if (value === null || value === '' || value === -1) {
      studio[section] = null;
    } else if (value === undefined) {
      studio[section] = defaults[section] ?? null;
    } else {
      studio[section] = findPart(catalog, section, value)?.id ?? defaults[section] ?? null;
    }
  }
  // Enforce bald + headset prohibition on loaded/migrated state too
  if (kit === 'male') {
    const hat = findPart(catalog, 'hat', studio.hat);
    const acc = findPart(catalog, 'accessory', studio.accessory);
    if (hat?.isBald && acc?.isHeadset) {
      studio.accessory = null;
    }
  }
  return { kit, studio: studio as ResolvedStudio };
}

export function isHairHiddenByHat(look: StudioAvatarLook): boolean {
  const { kit, studio } = resolveStudioLook(look, 0);
  if (kit !== 'male') return false;
  return Boolean(findPart(getCatalog(kit), 'hat', studio.hat)?.hideHair);
}

export function isOutfitActive(look: StudioAvatarLook): boolean {
  const { kit, studio } = resolveStudioLook(look, 0);
  return Boolean(findPart(getCatalog(kit), 'outfit', studio.outfit));
}

export function isMouthHiddenByAccessory(look: StudioAvatarLook): boolean {
  const { kit, studio } = resolveStudioLook(look, 0);
  return Boolean(findPart(getCatalog(kit), 'accessory', studio.accessory)?.hideMouth);
}

export function isBaldActive(look: StudioAvatarLook): boolean {
  const { kit, studio } = resolveStudioLook(look, 0);
  if (kit !== 'male') return false;
  return Boolean(findPart(getCatalog(kit), 'hat', studio.hat)?.isBald);
}

export function getHiddenSections(look: StudioAvatarLook): Set<StudioSection> {
  const { studio } = resolveStudioLook(look, 0);
  const hidden = new Set<StudioSection>();
  if (isHairHiddenByHat(look)) {
    if (studio.bang) hidden.add('bang');
    if (studio.side) hidden.add('side');
  }
  if (isOutfitActive(look)) {
    if (studio.top) hidden.add('top');
    if (studio.bottom) hidden.add('bottom');
  }
  if (isMouthHiddenByAccessory(look)) {
    if (studio.mouth) hidden.add('mouth');
  }
  return hidden;
}

export function isPartDisabled(look: StudioAvatarLook, section: StudioSection, partId: string | null): boolean {
  if (!partId || section !== 'accessory') return false;
  const kit = studioKit(look);
  if (kit !== 'male' || !isBaldActive(look)) return false;
  return Boolean(findPart(getCatalog(kit), 'accessory', partId)?.isHeadset);
}

export function applyPartSelection(
  look: StudioAvatarLook,
  section: StudioSection,
  partId: string | null,
): StudioAvatarLook {
  const { kit, studio } = resolveStudioLook(look, kitToAvatar(studioKit(look)));
  const catalog = getCatalog(kit);
  const required = isRequiredSection(kit, section);

  if (required && partId === null) return { kit, studio };
  if (isPartDisabled({ kit, studio }, section, partId)) return { kit, studio };

  const next: Record<StudioSection, string | null> = { ...studio };
  const togglingOff = !required && partId !== null && studio[section] === partId;
  next[section] = togglingOff ? null : partId;

  // Selecting an item in a hidden category automatically removes the hiding item
  if (next[section] !== null) {
    if ((section === 'bang' || section === 'side') && isHairHiddenByHat({ kit, studio: next as ResolvedStudio })) {
      next.hat = null;
    }
    if ((section === 'top' || section === 'bottom') && isOutfitActive({ kit, studio: next as ResolvedStudio })) {
      next.outfit = null;
    }
    if (section === 'mouth' && isMouthHiddenByAccessory({ kit, studio: next as ResolvedStudio })) {
      next.accessory = null;
    }
  }

  // Male bald rule: equipping bald automatically unequips headset (and stays off when bald is removed)
  if (kit === 'male' && section === 'hat') {
    const hatPart = findPart(catalog, 'hat', next.hat);
    const accPart = findPart(catalog, 'accessory', next.accessory);
    if (hatPart?.isBald && accPart?.isHeadset) {
      next.accessory = null;
    }
  }

  return { kit, studio: next as ResolvedStudio };
}

export function getHiddenStatusLines(look: StudioAvatarLook, label: string): string[] {
  const lines: string[] = [];
  if (isHairHiddenByHat(look)) {
    const { kit, studio } = resolveStudioLook(look, 0);
    const hatName = findPart(getCatalog(kit), 'hat', studio.hat)?.label ?? '모자·특수헤어';
    lines.push(`${label} · ${hatName} 착용 중 · 앞머리·옆머리 잠시 숨김`);
  }
  if (isOutfitActive(look)) {
    lines.push(`${label} · 전신 착용 중 · 상의·하의 잠시 숨김`);
  }
  if (isMouthHiddenByAccessory(look)) {
    lines.push(`${label} · 삐에로 코 착용 중 · 입 잠시 숨김`);
  }
  return lines;
}

export function getSectionRuleHint(section: StudioSection): string | undefined {
  switch (section) {
    case 'outfit':
      return '전신을 입으면 상의·하의가 잠시 숨겨져요. 상의·하의를 고르면 전신이 벗겨져요.';
    case 'accessory':
      return '악세사리는 하나만 착용할 수 있어요. 삐에로 코는 입을 잠시 숨겨요.';
    case 'hat':
      return '모자·특수헤어를 쓰면 앞머리·옆머리가 잠시 숨겨져요. 대머리는 헤드셋과 함께 쓸 수 없어요.';
    default:
      return undefined;
  }
}

function pickRandom<T>(list: readonly T[], rng: () => number): T {
  return list[Math.floor(rng() * list.length)];
}

export function randomizeStudioLook(kit: AvatarKit, rng: () => number = Math.random): StudioAvatarLook {
  const catalog = getCatalog(kit);
  const pickOptional = (section: StudioSection, chance = 0.75) => {
    const list = catalog.groups[section];
    if (!list.length || rng() >= chance) return null;
    return pickRandom(list, rng).id;
  };

  const hat = kit === 'male' && rng() < 0.2 ? pickRandom(catalog.groups.hat, rng).id : null;
  const hatPart = findPart(catalog, 'hat', hat);
  const outfit = rng() < 0.25 ? pickRandom(catalog.groups.outfit, rng).id : null;

  const eligibleAccessories = catalog.groups.accessory.filter((item) => !(hatPart?.isBald && item.isHeadset));
  const accessory =
    eligibleAccessories.length > 0 && rng() < 0.5 ? pickRandom(eligibleAccessories, rng).id : null;

  const sideList = catalog.groups.side;
  const side = kit === 'female' ? pickRandom(sideList, rng).id : pickOptional('side', 0.85);

  return resolveStudioLook(
    {
      kit,
      studio: {
        bang: pickOptional('bang', 0.85),
        side,
        hat,
        top: pickOptional('top', 0.9),
        bottom: pickOptional('bottom', 0.9),
        outfit,
        shoe: pickOptional('shoe', 0.65),
        eye: pickRandom(catalog.groups.eye, rng).id,
        brow: pickOptional('brow', 0.8),
        mouth: pickRandom(catalog.groups.mouth, rng).id,
        blush: pickOptional('blush', 0.65),
        accessory,
      },
    },
    kitToAvatar(kit),
  );
}

export type AvatarLayer = { slot: string; tile: Tile };

export function sameStudioLook(left: StudioAvatarLook, right: StudioAvatarLook): boolean {
  if (left === right) return true;
  if (studioKit(left) !== studioKit(right)) return false;
  return studioSections.every(([key]) => (left.studio[key] ?? null) === (right.studio[key] ?? null));
}

export function getAvatarLayers(look: StudioAvatarLook): AvatarLayer[] {
  const { kit, studio } = resolveStudioLook(look, kitToAvatar(studioKit(look)));
  const catalog = getCatalog(kit);
  const part = (section: StudioSection) => findPart(catalog, section, studio[section]);

  const side = part('side');
  const hat = kit === 'male' ? part('hat') : undefined;
  const shoe = part('shoe');
  const bottom = part('bottom');
  const top = part('top');
  const outfit = part('outfit');
  const bangs = part('bang');
  const blush = part('blush');
  const mouth = part('mouth');
  const brow = part('brow');
  const eyes = part('eye');
  const accessory = part('accessory');

  const face = (side?.face && catalog.faces[side.face]) || Object.values(catalog.faces)[0];
  const hideHair = Boolean(hat?.hideHair);
  const hideMouth = Boolean(accessory?.hideMouth);

  const raw: [string, Tile | undefined][] =
    kit === 'male'
      ? [
          ['side', !hideHair ? side?.art : undefined],
          ['body', catalog.body],
          ['shoe', shoe?.art],
          ['bottom', !outfit ? bottom?.art : undefined],
          [outfit ? 'outfit' : 'top', outfit ? outfit.art : top?.art],
          ['face', face],
          ['bang', !hideHair ? bangs?.art : undefined],
          ['hat', hat?.art],
          ['blush', blush?.art],
          ['mouth', !hideMouth ? mouth?.art : undefined],
          ['brow', brow?.art],
          ['eye', eyes?.art],
          ['accessory', accessory?.art],
        ]
      : [
          ['side', side?.art],
          ['body', catalog.body],
          ['shoe', shoe?.art],
          ['bottom', !outfit ? bottom?.art : undefined],
          [outfit ? 'outfit' : 'top', outfit ? outfit.art : top?.art],
          ['face', face],
          ['blush', blush?.art],
          ['bang', bangs?.art],
          ['mouth', !hideMouth ? mouth?.art : undefined],
          ['brow', brow?.art],
          ['eye', eyes?.art],
          ['accessory', accessory?.art],
        ];

  const layers: AvatarLayer[] = [];
  for (const [slot, tile] of raw) {
    if (tile) layers.push({ slot, tile });
  }
  return layers;
}

export function getAvatarLayerTiles(look: StudioAvatarLook): Tile[] {
  return getAvatarLayers(look).map((layer) => layer.tile);
}
