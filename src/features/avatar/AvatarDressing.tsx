import {
  Ban,
  BookmarkPlus,
  Camera,
  Check,
  Download,
  Redo2,
  RotateCcw,
  Shuffle,
  Trash2,
  Undo2,
  X,
} from 'lucide-react-native';
import { createElement, memo, useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type Svg from 'react-native-svg';
import type { AvatarKit, AvatarLook, StudioAvatarLook } from '../../shared/domain/model';
import {
  DEFAULT_AVATAR_BACKGROUND,
  FEMALE_FOOT_OFFSET_RATIO,
  STAGE_ASPECT_RATIO,
  STAGE_BOTTOM_INSET_RATIO,
  STAGE_CHAR_WIDTH_RATIO,
  STAGE_SIDE_INSET_RATIO,
  avatarBackgrounds,
  illustratedBackgrounds,
  isIllustratedBackground,
} from './avatarBackgrounds';
import { renderCoupleStagePngDataUri, saveCoupleStagePng } from './avatarPng';
import {
  CoupleStageExportSvg,
  STAGE_CREAM_BG,
  StudioAvatar,
  applyPartSelection,
  getHiddenSections,
  getHiddenStatusLines,
  getSectionRuleHint,
  isPartDisabled,
  isRequiredSection,
  mainCategories,
  randomizeStudioLook,
  resolveStudioLook,
  sectionLabel,
  studioDefault,
  studioHeight,
  studioKit,
  studioParts,
  studioSections,
  studioWidth,
  subSectionsFor,
  type MainCategory,
  type StudioSection,
} from './avatarStudio';
import {
  MAX_SAVED_OUTFITS,
  deleteSavedOutfitEntry,
  loadSavedOutfits,
  saveSavedOutfitEntry,
  type SavedCoupleOutfit,
} from './savedOutfitsStore';
import { Button, colors, fonts, Notice, Sheet, ui, useLayout } from '../../shared/ui/ui';

export type CoupleOutfitDraft = {
  male: StudioAvatarLook;
  female: StudioAvatarLook;
  background: string;
};

type StageSnapshot = CoupleOutfitDraft;

type Draft = StageSnapshot & {
  past: StageSnapshot[];
  future: StageSnapshot[];
  listRevision: number;
};

type OpeningOption = {
  key: string;
  id: string | null;
  listHeight?: number;
  contentHeight?: number;
  frame?: { y: number; height: number };
  positioned?: boolean;
};

const MAX_HISTORY = 80;
const optionPadding = 6;
const SAGE = '#7E9A78';
const SAGE_SOFT = '#EEF4EC';
const AMBER = '#F59E0B';
const AMBER_SOFT = '#FEF3C7';
const AMBER_INK = '#92400E';

function resolveSet(saved?: {
  male?: AvatarLook;
  female?: AvatarLook;
  background?: string;
}): StageSnapshot {
  return {
    male: saved?.male ? resolveStudioLook(saved.male, 0) : studioDefault(0, 'male'),
    female: saved?.female ? resolveStudioLook(saved.female, 1) : studioDefault(1, 'female'),
    background: saved?.background ?? DEFAULT_AVATAR_BACKGROUND,
  };
}

function initialDraft(saved?: {
  male?: AvatarLook;
  female?: AvatarLook;
  background?: string;
}): Draft {
  const base = resolveSet(saved);
  return { ...base, past: [], future: [], listRevision: 0 };
}

function sameLook(left: StudioAvatarLook, right: StudioAvatarLook): boolean {
  return (
    studioKit(left) === studioKit(right) &&
    studioSections.every(([key]) => (left.studio[key] ?? null) === (right.studio[key] ?? null))
  );
}

function sameStage(left: StageSnapshot, right: StageSnapshot): boolean {
  return (
    left.background === right.background &&
    sameLook(left.male, right.male) &&
    sameLook(left.female, right.female)
  );
}

const savedPreviewWidth = 118;
const savedPreviewGap = 8;
const savedPreviewPitch = savedPreviewWidth + savedPreviewGap;

function SavedPreviewSeparator() {
  return <View style={styles.savedSeparator} />;
}

const StageMiniPreview = memo(function StageMiniPreview({
  male,
  female,
  background,
}: {
  male: StudioAvatarLook;
  female: StudioAvatarLook;
  background: string;
}) {
  const width = savedPreviewWidth;
  const height = Math.round(width / STAGE_ASPECT_RATIO);
  const charW = width * STAGE_CHAR_WIDTH_RATIO;
  const charH = charW * (studioHeight / studioWidth);
  const sideInset = width * STAGE_SIDE_INSET_RATIO;
  const bottomInset = height * STAGE_BOTTOM_INSET_RATIO;
  const femaleDrop = charH * FEMALE_FOOT_OFFSET_RATIO;
  const hasBg = isIllustratedBackground(background);
  const bgColor = !hasBg && background !== 'transparent' ? background : STAGE_CREAM_BG;

  return (
    <View style={[styles.miniStage, { width, height, backgroundColor: bgColor }]}>
      {hasBg && (
        <Image source={illustratedBackgrounds[background]} resizeMode="cover" style={styles.stageBgImage} />
      )}
      {([
        { look: male, isFemale: false },
        { look: female, isFemale: true },
      ] as const).map(({ look, isFemale }) => (
        <View
          key={isFemale ? 'f' : 'm'}
          style={[
            styles.characterAnchor,
            isFemale ? { right: sideInset } : { left: sideInset },
            { width: charW, height: charH, bottom: bottomInset },
          ]}
        >
          <View
            style={[
              styles.canvasWrap,
              { width: charW, height: charH },
              isFemale ? { transform: [{ translateY: femaleDrop }] } : undefined,
            ]}
          >
            <StudioAvatar look={look} />
          </View>
        </View>
      ))}
    </View>
  );
});

export function AvatarDressing({
  initialSide = 'female',
  outfitSet,
  close,
  save,
}: {
  name?: string;
  initialSide?: AvatarKit;
  outfitSet?: { male?: AvatarLook; female?: AvatarLook; background?: string };
  close: () => void;
  save: (next: CoupleOutfitDraft) => Promise<void>;
}) {
  const { columns, height, width } = useLayout();
  const { fontScale } = useWindowDimensions();
  const largeChoices = fontScale >= 1.4;

  const [draft, setDraft] = useState<Draft>(() => initialDraft(outfitSet));
  const [side, setSide] = useState<AvatarKit>(initialSide);
  const [mainTab, setMainTab] = useState<MainCategory>('hair');
  const [subByTab, setSubByTab] = useState<Record<Exclude<MainCategory, 'background'>, StudioSection>>({
    hair: 'bang',
    clothes: 'top',
    face: 'eye',
    accessory: 'accessory',
  });
  const [savedOutfits, setSavedOutfits] = useState<SavedCoupleOutfit[]>([]);
  const [loadingSavedOutfits, setLoadingSavedOutfits] = useState(true);
  const [writingSavedOutfit, setWritingSavedOutfit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [preparingNativeExport, setPreparingNativeExport] = useState(false);
  const [photoPreviewUri, setPhotoPreviewUri] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();

  const exportSvgRef = useRef<Svg>(null);
  const optionList = useRef<ScrollView>(null);
  const openingOption = useRef<OpeningOption>(undefined);
  const savedOutfitWrite = useRef(false);

  useEffect(() => {
    let active = true;
    const showOutfits = (items: SavedCoupleOutfit[]) => {
      if (active) setSavedOutfits(items);
    };
    void loadSavedOutfits(undefined, showOutfits)
      .then(showOutfits)
      .catch(() => {
        if (active) setMessage({ text: '저장한 코디를 불러올 수 없어요.', error: true });
      })
      .finally(() => {
        if (active) setLoadingSavedOutfits(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const actionsDisabled = busy || exporting;
  const savedOutfitActionsDisabled = loadingSavedOutfits || writingSavedOutfit;
  const activeLook = draft[side];
  const hiddenSections = getHiddenSections(activeLook);
  const subSections = subSectionsFor(mainTab, side);
  const activeSection: StudioSection =
    mainTab === 'background'
      ? 'bang'
      : subSections.includes(subByTab[mainTab])
        ? subByTab[mainTab]
        : subSections[0] ?? 'bang';

  const commitStage = useCallback(
    (updater: (current: StageSnapshot) => StageSnapshot, revealSelection = false) => {
      setMessage(undefined);
      setDraft((current) => {
        const snapshot: StageSnapshot = {
          male: current.male,
          female: current.female,
          background: current.background,
        };
        const next = updater(snapshot);
        const listRevision = current.listRevision + Number(revealSelection);
        if (sameStage(next, snapshot)) {
          return listRevision === current.listRevision ? current : { ...current, listRevision };
        }
        return {
          ...next,
          past: [...current.past.slice(-(MAX_HISTORY - 1)), snapshot],
          future: [],
          listRevision,
        };
      });
    },
    [],
  );

  const undo = useCallback(() => {
    setMessage(undefined);
    setDraft((current) => {
      const previous = current.past.at(-1);
      if (!previous) return current;
      const present: StageSnapshot = {
        male: current.male,
        female: current.female,
        background: current.background,
      };
      return {
        ...previous,
        past: current.past.slice(0, -1),
        future: [present, ...current.future.slice(0, MAX_HISTORY - 1)],
        listRevision: current.listRevision + 1,
      };
    });
  }, []);

  const redo = useCallback(() => {
    setMessage(undefined);
    setDraft((current) => {
      const next = current.future[0];
      if (!next) return current;
      const present: StageSnapshot = {
        male: current.male,
        female: current.female,
        background: current.background,
      };
      return {
        ...next,
        past: [...current.past.slice(-(MAX_HISTORY - 1)), present],
        future: current.future.slice(1),
        listRevision: current.listRevision + 1,
      };
    });
  }, []);

  // Web keyboard shortcuts: Ctrl/Cmd+Z (undo), Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y (redo)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  // Capture offscreen native SVG once mounted
  useEffect(() => {
    if (!preparingNativeExport) return;
    const frame = requestAnimationFrame(() => {
      const svg = exportSvgRef.current;
      if (!svg) {
        setPreparingNativeExport(false);
        setExporting(false);
        setMessage({ text: '사진을 생성할 수 없어요. 다시 시도해 주세요.', error: true });
        return;
      }
      void renderCoupleStagePngDataUri(
        { male: draft.male, female: draft.female, background: draft.background },
        svg,
      )
        .then((uri) => setPhotoPreviewUri(uri))
        .catch(() => setMessage({ text: '사진을 생성할 수 없어요. 다시 시도해 주세요.', error: true }))
        .finally(() => {
          setPreparingNativeExport(false);
          setExporting(false);
        });
    });
    return () => cancelAnimationFrame(frame);
  }, [preparingNativeExport, draft.male, draft.female, draft.background]);

  const shortPortrait = !columns && height < 620;
  const maxStageWidth = columns
    ? Math.min(Math.floor((width - 44) * 0.43), Math.floor(Math.max(120, height - 150) * STAGE_ASPECT_RATIO))
    : Math.min(width - 32, Math.floor(height * (shortPortrait ? 0.24 : 0.27) * STAGE_ASPECT_RATIO), 372);
  const stageWidth = Math.max(180, maxStageWidth);
  const stageHeight = Math.round(stageWidth / STAGE_ASPECT_RATIO);
  const charWidth = stageWidth * STAGE_CHAR_WIDTH_RATIO;
  const charHeight = charWidth * (studioHeight / studioWidth);
  const sideInset = stageWidth * STAGE_SIDE_INSET_RATIO;
  const bottomInset = stageHeight * STAGE_BOTTOM_INSET_RATIO;
  const femaleDrop = charHeight * FEMALE_FOOT_OFFSET_RATIO;

  const hasIllustratedBg = isIllustratedBackground(draft.background);
  const stageBgColor =
    !hasIllustratedBg && draft.background !== 'transparent' ? draft.background : STAGE_CREAM_BG;

  const listKey = `${side}:${mainTab}:${activeSection}:${draft.listRevision}`;
  const currentPartId = activeLook.studio[activeSection] ?? null;
  if (openingOption.current?.key !== listKey) {
    openingOption.current = { key: listKey, id: currentPartId };
  }
  const initialOption = openingOption.current;

  const requiredSection = isRequiredSection(side, activeSection);
  const sectionOptions = mainTab === 'background' ? [] : studioParts(activeLook)[activeSection];
  const choices = requiredSection
    ? sectionOptions
    : [{ id: null as string | null, label: '없음', thumb: undefined as string | undefined, named: true }, ...sectionOptions];

  const baseline = resolveSet(outfitSet);
  const lookDirty = !sameStage(draft, baseline);
  const hiddenStatusLines = [
    ...getHiddenStatusLines(draft[side], side === 'male' ? '남자' : '여자'),
    ...getHiddenStatusLines(draft[side === 'male' ? 'female' : 'male'], side === 'male' ? '여자' : '남자'),
  ];
  const ruleHint = mainTab === 'background' ? undefined : getSectionRuleHint(activeSection);

  function showOpeningOption(option: OpeningOption | undefined) {
    if (!option || option.positioned || !option.listHeight || !option.contentHeight || !option.frame) return;
    option.positioned = true;
    requestAnimationFrame(() => {
      if (openingOption.current !== option || !option.listHeight || !option.frame) return;
      const { y, height: frameHeight } = option.frame;
      if (y + frameHeight + optionPadding * 2 > option.listHeight) {
        optionList.current?.scrollTo({ y, animated: false });
      }
    });
  }

  function selectKit(next: AvatarKit) {
    if (next === side) return;
    setSide(next);
    if (next === 'female' && subByTab.hair === 'hat') {
      setSubByTab((prev) => ({ ...prev, hair: 'bang' }));
    }
  }

  function selectPart(partId: string | null) {
    if (isPartDisabled(activeLook, activeSection, partId)) return;
    commitStage((current) => ({
      ...current,
      [side]: applyPartSelection(current[side], activeSection, partId),
    }));
  }

  function selectBackground(value: string) {
    commitStage((current) => ({ ...current, background: value }));
  }

  function randomizeActive() {
    commitStage(
      (current) => ({
        ...current,
        [side]: randomizeStudioLook(side),
      }),
      true,
    );
  }

  function resetActive() {
    commitStage(
      (current) => ({
        ...current,
        [side]: studioDefault(side === 'female' ? 1 : 0, side),
      }),
      true,
    );
  }

  async function saveToWardrobeList() {
    if (loadingSavedOutfits || savedOutfitWrite.current) return;
    savedOutfitWrite.current = true;
    setWritingSavedOutfit(true);
    try {
      const next = await saveSavedOutfitEntry(
        { male: draft.male, female: draft.female, background: draft.background },
        savedOutfits,
      );
      setSavedOutfits(next);
      setMessage({ text: '현재 커플 코디를 저장한 코디 목록에 추가했어요.', error: false });
    } catch {
      setMessage({ text: '저장한 코디를 보관할 수 없어요.', error: true });
    } finally {
      savedOutfitWrite.current = false;
      setWritingSavedOutfit(false);
    }
  }

  async function deleteSavedOutfit(id: string) {
    if (loadingSavedOutfits || savedOutfitWrite.current) return;
    savedOutfitWrite.current = true;
    setWritingSavedOutfit(true);
    try {
      const next = await deleteSavedOutfitEntry(id, savedOutfits);
      setSavedOutfits(next);
    } catch {
      setMessage({ text: '저장한 코디를 삭제할 수 없어요.', error: true });
    } finally {
      savedOutfitWrite.current = false;
      setWritingSavedOutfit(false);
    }
  }

  function loadSavedOutfit(entry: SavedCoupleOutfit) {
    commitStage(
      () => ({
        male: resolveStudioLook(entry.male, 0),
        female: resolveStudioLook(entry.female, 1),
        background: entry.background,
      }),
      true,
    );
    setMessage({ text: '저장한 코디를 불러왔어요.', error: false });
  }

  async function openPhotoPreview() {
    setExporting(true);
    setMessage(undefined);
    if (Platform.OS === 'web') {
      try {
        const uri = await renderCoupleStagePngDataUri({
          male: draft.male,
          female: draft.female,
          background: draft.background,
        });
        setPhotoPreviewUri(uri);
      } catch {
        setMessage({ text: '사진을 생성할 수 없어요. 다시 시도해 주세요.', error: true });
      } finally {
        setExporting(false);
      }
      return;
    }
    setPreparingNativeExport(true);
  }

  async function downloadPreviewPng() {
    if (!photoPreviewUri) return;
    try {
      const saved = await saveCoupleStagePng(photoPreviewUri);
      if (saved) setMessage({ text: '커플 코디 PNG를 저장했어요.', error: false });
    } catch {
      setMessage({ text: 'PNG를 저장할 수 없어요. 다시 시도해 주세요.', error: true });
    }
  }

  async function submit() {
    setBusy(true);
    setMessage(undefined);
    try {
      await save({ male: draft.male, female: draft.female, background: draft.background });
      close();
    } catch {
      setMessage({ text: '코디를 저장할 수 없어요. 다시 시도해 주세요.', error: true });
    } finally {
      setBusy(false);
    }
  }

  function moveChoice(event: KeyboardEvent<HTMLElement>, index: number) {
    if (actionsDisabled) return;
    const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    if (!direction) return;
    const next = (index + direction + choices.length) % choices.length;
    const radio = event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')[next];
    if (!radio) return;
    event.preventDefault();
    selectPart(choices[next].id);
    radio.focus();
  }

  const tileColumns = largeChoices ? 3 : 4;
  const tileGap = columns || shortPortrait ? 6 : 8;
  const panelWidth = columns ? Math.floor((width - 44) * 0.57) : width - 32;
  const tileSize = Math.max(54, Math.floor((panelWidth - tileGap * (tileColumns - 1)) / tileColumns));
  const isSectionHidden = mainTab !== 'background' && hiddenSections.has(activeSection);

  const stageSection = (
    <View style={[styles.stageColumn, columns && styles.stageColumnWide]}>
      <View
        testID="couple-stage"
        style={[
          styles.stageFrame,
          { width: stageWidth, height: stageHeight, backgroundColor: stageBgColor },
        ]}
      >
        {hasIllustratedBg && (
          <Image
            source={illustratedBackgrounds[draft.background]}
            resizeMode="cover"
            style={styles.stageBgImage}
          />
        )}
        {(['male', 'female'] as const).map((target) => {
          const isFemale = target === 'female';
          const selected = side === target;
          const shadowColor = hasIllustratedBg
            ? selected
              ? 'rgba(34, 72, 34, 0.30)'
              : 'rgba(34, 72, 34, 0.18)'
            : selected
              ? 'rgba(126, 154, 120, 0.30)'
              : 'rgba(126, 154, 120, 0.16)';
          return (
            <Pressable
              key={target}
              accessibilityRole="button"
              accessibilityLabel={isFemale ? '여자 캐릭터 선택' : '남자 캐릭터 선택'}
              accessibilityState={{ selected }}
              onPress={() => selectKit(target)}
              testID={selected ? 'mannequin' : `mannequin-${target}`}
              style={[
                styles.characterAnchor,
                isFemale ? { right: sideInset } : { left: sideInset },
                { width: charWidth, height: charHeight, bottom: bottomInset },
              ]}
            >
              <View
                style={[
                  styles.nameplate,
                  selected && styles.nameplateActive,
                  { top: -Math.max(16, Math.round(charHeight * 0.15)) },
                ]}
              >
                <Text style={[styles.nameplateText, selected && styles.nameplateTextActive]}>
                  {isFemale ? '여자' : '남자'}
                </Text>
              </View>
              <View
                style={[
                  styles.shadow,
                  {
                    width: charWidth * 0.56,
                    height: Math.max(5, charWidth * 0.12),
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
                <StudioAvatar look={draft[target]} />
              </View>
            </Pressable>
          );
        })}
      </View>

      {hiddenStatusLines.length > 0 && (
        <View style={styles.hiddenStatusBar} testID="wardrobe-hidden-status">
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.hiddenStatusText}>
            {hiddenStatusLines[0]}
          </Text>
        </View>
      )}

      <View style={styles.toolBar}>
        {([
          { label: '되돌리기', short: '되돌리기', icon: Undo2, disabled: actionsDisabled || draft.past.length === 0, onPress: undo },
          { label: '다시하기', short: '다시하기', icon: Redo2, disabled: actionsDisabled || draft.future.length === 0, onPress: redo },
          { label: '랜덤', short: '랜덤', icon: Shuffle, disabled: actionsDisabled, onPress: randomizeActive },
          { label: '초기화', short: '초기화', icon: RotateCcw, disabled: actionsDisabled, onPress: resetActive },
          { label: '코디 저장', short: '코디저장', icon: BookmarkPlus, disabled: actionsDisabled || savedOutfitActionsDisabled, onPress: () => void saveToWardrobeList() },
          { label: '사진으로 보기', short: '사진', icon: Camera, disabled: actionsDisabled, onPress: () => void openPhotoPreview() },
        ] as const).map(({ label, short, icon: Icon, disabled, onPress }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [
              styles.toolButton,
              disabled && styles.toolButtonDisabled,
              pressed && !disabled && ui.pressed,
            ]}
          >
            <Icon size={15} color={disabled ? colors.muted : colors.ink} />
            <Text numberOfLines={1} style={[styles.toolButtonLabel, disabled && styles.toolButtonLabelDisabled]}>
              {short}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <Sheet
      title="꾸미기"
      close={close}
      fullHeight
      plainHeader
      scroll={false}
      locked={actionsDisabled}
      dirty={lookDirty}
      unsavedMessage="지금 나가면 변경한 아바타와 배경이 저장되지 않아요"
      footer={
        <>
          {message && <Notice text={message.text} error={message.error} />}
          <View style={styles.footerRow}>
            <View style={styles.footerSave}>
              <Button title="적용하기" label="코디 저장하기" icon={Check} disabled={actionsDisabled} onPress={() => void submit()} />
            </View>
          </View>
        </>
      }
    >
      <View style={[styles.wardrobe, columns && styles.wardrobeColumns]}>
        {stageSection}

        <View style={styles.panel}>
          <View style={styles.kitToggleRow}>
            {([
              ['male', '남자 꾸미기'],
              ['female', '여자 꾸미기'],
            ] as const).map(([value, label]) => {
              const selected = side === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  aria-pressed={selected}
                  disabled={actionsDisabled}
                  onPress={() => selectKit(value)}
                  style={({ pressed }) => [
                    styles.kitToggleButton,
                    selected && styles.kitToggleButtonActive,
                    pressed && ui.pressed,
                  ]}
                >
                  <Text style={[styles.kitToggleText, selected && styles.kitToggleTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View accessibilityRole="tablist" style={styles.mainTabsRow}>
            {mainCategories.map((tab) => {
              const selected = mainTab === tab.id;
              const hasHidden =
                tab.id !== 'background' &&
                subSectionsFor(tab.id, side).some((sec) => hiddenSections.has(sec));
              return (
                <Pressable
                  key={tab.id}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected }}
                  aria-selected={selected}
                  onPress={() => setMainTab(tab.id)}
                  style={[styles.mainTab, selected && styles.mainTabActive]}
                >
                  <View style={styles.tabLabelWrap}>
                    <Text numberOfLines={1} style={[styles.mainTabText, selected && styles.mainTabTextActive]}>
                      {tab.label}
                    </Text>
                    {hasHidden && <View testID={`hidden-dot-${tab.id}`} style={styles.hiddenDot} />}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {subSections.length > 1 && (
            <View accessibilityRole="tablist" style={styles.subTabsRow}>
              {subSections.map((sec) => {
                const selected = activeSection === sec;
                const hasHidden = hiddenSections.has(sec);
                return (
                  <Pressable
                    key={sec}
                    accessibilityRole="tab"
                    accessibilityLabel={sectionLabel(sec)}
                    accessibilityState={{ selected }}
                    aria-selected={selected}
                    onPress={() => {
                      if (mainTab !== 'background') {
                        setSubByTab((prev) => ({ ...prev, [mainTab]: sec }));
                      }
                    }}
                    style={[styles.subTab, selected && styles.subTabActive]}
                  >
                    <View style={styles.tabLabelWrap}>
                      <Text numberOfLines={1} style={[styles.subTabText, selected && styles.subTabTextActive]}>
                        {sectionLabel(sec)}
                      </Text>
                      {hasHidden && <View testID={`hidden-dot-${sec}`} style={styles.hiddenDot} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {ruleHint && (
            <View style={styles.ruleHintBar} testID="wardrobe-rule-hint">
              <Text style={styles.ruleHintText}>{ruleHint}</Text>
            </View>
          )}

          <ScrollView
            key={listKey}
            ref={optionList}
            persistentScrollbar
            style={styles.optionList}
            contentContainerStyle={styles.optionContent}
            testID="wardrobe-choices"
            onLayout={({ nativeEvent }) => {
              if (!initialOption) return;
              initialOption.listHeight = nativeEvent.layout.height;
              showOpeningOption(initialOption);
            }}
            onContentSizeChange={(_, contentHeight) => {
              if (!initialOption) return;
              initialOption.contentHeight = contentHeight;
              showOpeningOption(initialOption);
            }}
          >
            {mainTab === 'background' ? (
              <View accessibilityRole="radiogroup" style={styles.bgGrid}>
                {avatarBackgrounds.map((bg) => {
                  const selected = draft.background === bg.value;
                  return (
                    <Pressable
                      key={bg.value}
                      accessibilityRole="radio"
                      accessibilityLabel={`${bg.label} 배경`}
                      accessibilityState={{ checked: selected }}
                      aria-checked={selected}
                      onPress={() => selectBackground(bg.value)}
                      style={({ pressed }) => [
                        styles.bgCard,
                        selected && styles.tileSelected,
                        pressed && ui.pressed,
                      ]}
                    >
                      <View style={styles.bgThumbWrap}>
                        {bg.kind === 'image' ? (
                          <Image
                            accessible={false}
                            source={illustratedBackgrounds[bg.value]}
                            resizeMode="cover"
                            style={styles.bgThumb}
                          />
                        ) : (
                          <View style={styles.bgNoneThumb}>
                            <Ban size={18} color={colors.muted} />
                          </View>
                        )}
                      </View>
                      <Text numberOfLines={1} style={[styles.bgLabel, selected && styles.bgLabelSelected]}>
                        {bg.label}
                      </Text>
                      {selected && (
                        <View testID="avatar-choice-selected" style={styles.checkBadge}>
                          <Check color={colors.white} size={11} />
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View accessibilityRole="radiogroup" style={[styles.tiles, { gap: tileGap }]}>
                {choices.map((option, index) => {
                  const active = (activeLook.studio[activeSection] ?? null) === option.id;
                  const disabled = actionsDisabled || isPartDisabled(activeLook, activeSection, option.id);
                  const blockedByRule = isPartDisabled(activeLook, activeSection, option.id);
                  const showHiddenBadge = active && isSectionHidden && option.id !== null;
                  const showLabel = Boolean(option.named);
                  return (
                    <Pressable
                      key={option.id ?? 'none'}
                      accessibilityRole="radio"
                      accessibilityLabel={option.label}
                      disabled={disabled}
                      accessibilityState={{ checked: active, disabled }}
                      aria-checked={active}
                      aria-disabled={disabled}
                      onPress={() => selectPart(option.id)}
                      onLayout={
                        initialOption && initialOption.id === option.id
                          ? ({ nativeEvent }) => {
                              initialOption.frame = nativeEvent.layout;
                              showOpeningOption(initialOption);
                            }
                          : undefined
                      }
                      {...(Platform.OS === 'web' && {
                        tabIndex: active ? 0 : -1,
                        onKeyDown: (event: KeyboardEvent<HTMLElement>) => moveChoice(event, index),
                      })}
                      style={({ pressed }) => [
                        styles.tile,
                        { width: tileSize, height: tileSize },
                        active && styles.tileSelected,
                        blockedByRule && styles.tileDisabled,
                        pressed && !disabled && ui.pressed,
                      ]}
                    >
                      {option.thumb ? (
                        <Image
                          accessible={false}
                          source={{ uri: option.thumb }}
                          resizeMode="contain"
                          style={[styles.thumb, showLabel && styles.thumbWithLabel]}
                        />
                      ) : (
                        <View style={styles.noneIconWrap}>
                          <Ban size={20} color={colors.muted} />
                        </View>
                      )}
                      {showLabel && (
                        <Text numberOfLines={1} ellipsizeMode="tail" style={styles.tileLabel}>
                          {option.label}
                        </Text>
                      )}
                      {active && (
                        <View testID="avatar-choice-selected" style={styles.checkBadge}>
                          <Check color={colors.white} size={11} />
                        </View>
                      )}
                      {showHiddenBadge && (
                        <View testID="avatar-choice-hidden" style={styles.hiddenBadge}>
                          <Text style={styles.hiddenBadgeText}>가려짐</Text>
                        </View>
                      )}
                      {blockedByRule && (
                        <View testID="avatar-choice-disabled" style={styles.disabledBadge}>
                          <Text style={styles.disabledBadgeText}>선택 불가</Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.savedSection} testID="saved-outfits-section">
              <View style={styles.savedHeader}>
                <Text style={styles.savedTitle}>저장한 코디</Text>
                <Text style={styles.savedCount}>
                  {savedOutfits.length} / {MAX_SAVED_OUTFITS}
                </Text>
              </View>
              {savedOutfits.length === 0 ? (
                <Text style={styles.savedEmpty}>
                  {loadingSavedOutfits ? '저장한 코디를 불러오는 중이에요.' : '저장한 코디가 없어요. 위의 코디 저장 버튼을 눌러 보관해 보세요.'}
                </Text>
              ) : (
                <FlatList
                  horizontal
                  data={savedOutfits}
                  keyExtractor={(entry) => entry.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.savedRow}
                  ItemSeparatorComponent={SavedPreviewSeparator}
                  initialNumToRender={4}
                  maxToRenderPerBatch={3}
                  windowSize={3}
                  getItemLayout={(_, index) => ({ length: savedPreviewWidth, offset: savedPreviewPitch * index, index })}
                  renderItem={({ item: entry, index }) => (
                    <View style={styles.savedCard} testID={`saved-outfit-${index}`}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`저장한 코디 ${index + 1} 불러오기`}
                        onPress={() => loadSavedOutfit(entry)}
                        style={({ pressed }) => [styles.savedPreviewBtn, pressed && ui.pressed]}
                      >
                        <StageMiniPreview
                          male={entry.male}
                          female={entry.female}
                          background={entry.background}
                        />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`저장한 코디 ${index + 1} 삭제`}
                        disabled={savedOutfitActionsDisabled}
                        accessibilityState={{ disabled: savedOutfitActionsDisabled }}
                        onPress={() => void deleteSavedOutfit(entry.id)}
                        style={({ pressed }) => [styles.savedDeleteBtn, pressed && ui.pressed]}
                      >
                        <Trash2 size={11} color={colors.subInk} />
                        <Text style={styles.savedDeleteText}>삭제</Text>
                      </Pressable>
                    </View>
                  )}
                />
              )}
            </View>
          </ScrollView>
        </View>
      </View>

      {Platform.OS !== 'web' && preparingNativeExport && (
        <View style={styles.offscreenExport} pointerEvents="none">
          <CoupleStageExportSvg
            male={draft.male}
            female={draft.female}
            background={draft.background}
            svgRef={exportSvgRef}
          />
        </View>
      )}

      <Modal
        visible={Boolean(photoPreviewUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoPreviewUri(null)}
      >
        <View style={styles.photoBackdrop}>
          <View style={styles.photoModal} testID="photo-preview-modal">
            <View style={styles.photoHeader}>
              <Text style={styles.photoTitle}>사진으로 보기</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="사진 미리보기 닫기"
                onPress={() => setPhotoPreviewUri(null)}
                style={styles.photoCloseBtn}
              >
                <X size={18} color={colors.ink} />
              </Pressable>
            </View>
            {photoPreviewUri &&
              (Platform.OS === 'web' ? (
                createElement('img', {
                  src: photoPreviewUri,
                  alt: '커플 코디 사진',
                  'data-testid': 'couple-photo-preview-img',
                  style: {
                    width: '100%',
                    aspectRatio: '1080 / 555',
                    borderRadius: 10,
                    display: 'block',
                    objectFit: 'contain',
                    backgroundColor: STAGE_CREAM_BG,
                  },
                })
              ) : (
                <Image
                  source={{ uri: photoPreviewUri }}
                  resizeMode="contain"
                  style={styles.photoPreviewImage}
                />
              ))}
            <Text style={styles.photoHint}>
              {Platform.OS === 'web'
                ? '이미지를 길게 누르거나 우클릭해 저장하거나 아래 버튼을 눌러 다운로드하세요.'
                : '아래 버튼을 눌러 커플 코디 PNG를 저장할 수 있어요.'}
            </Text>
            <View style={styles.photoActions}>
              <Button title="PNG 저장" label="PNG 다운로드" icon={Download} onPress={() => void downloadPreviewPng()} />
              <Button title="닫기" label="미리보기 닫기" variant="quiet" onPress={() => setPhotoPreviewUri(null)} />
            </View>
          </View>
        </View>
      </Modal>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wardrobe: { flex: 1, minHeight: 0, paddingHorizontal: 16, paddingTop: 2, gap: 6 },
  wardrobeColumns: { flexDirection: 'row', gap: 12 },
  stageColumn: { alignItems: 'center', gap: 5 },
  stageColumnWide: { width: '43%', justifyContent: 'center' },
  stageFrame: {
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E6DEC8',
  },
  stageBgImage: {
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
  nameplate: {
    position: 'absolute',
    zIndex: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1,
    borderColor: '#D6D1C4',
  },
  nameplateActive: {
    backgroundColor: SAGE,
    borderColor: SAGE,
  },
  nameplateText: {
    fontFamily: fonts.strong,
    fontSize: 10.5,
    color: colors.subInk,
  },
  nameplateTextActive: {
    color: colors.white,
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
  hiddenStatusBar: {
    alignSelf: 'stretch',
    backgroundColor: AMBER_SOFT,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: 'center',
  },
  hiddenStatusText: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    color: AMBER_INK,
  },
  toolBar: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: 4,
  },
  toolButton: {
    flex: 1,
    minHeight: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    paddingHorizontal: 2,
    gap: 1,
  },
  toolButtonDisabled: {
    opacity: 0.42,
  },
  toolButtonLabel: {
    fontFamily: fonts.body,
    fontSize: 9.5,
    color: colors.ink,
  },
  toolButtonLabelDisabled: {
    color: colors.muted,
  },
  panel: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    gap: 5,
  },
  kitToggleRow: {
    flexDirection: 'row',
    backgroundColor: STAGE_CREAM_BG,
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  kitToggleButton: {
    flex: 1,
    minHeight: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kitToggleButtonActive: {
    backgroundColor: SAGE,
  },
  kitToggleText: {
    fontFamily: fonts.strong,
    fontSize: 12.5,
    color: colors.subInk,
  },
  kitToggleTextActive: {
    color: colors.white,
  },
  mainTabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  mainTab: {
    flex: 1,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    paddingHorizontal: 2,
  },
  mainTabActive: {
    borderBottomColor: SAGE,
  },
  mainTabText: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.muted,
  },
  mainTabTextActive: {
    fontFamily: fonts.strong,
    color: SAGE,
  },
  subTabsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  subTab: {
    flex: 1,
    minHeight: 30,
    borderRadius: 8,
    backgroundColor: '#F5F2EB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  subTabActive: {
    backgroundColor: SAGE_SOFT,
    borderWidth: 1,
    borderColor: SAGE,
  },
  subTabText: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    color: colors.subInk,
  },
  subTabTextActive: {
    fontFamily: fonts.strong,
    color: '#3D5A38',
  },
  tabLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  hiddenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: AMBER,
  },
  ruleHintBar: {
    backgroundColor: '#FBF8F1',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#EDE5D2',
  },
  ruleHintText: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.subInk,
  },
  optionList: {
    flex: 1,
  },
  optionContent: {
    paddingVertical: optionPadding,
    gap: 12,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    overflow: 'hidden',
  },
  tileSelected: {
    borderWidth: 2,
    borderColor: SAGE,
    backgroundColor: SAGE_SOFT,
  },
  tileDisabled: {
    opacity: 0.45,
    backgroundColor: '#F3F4F6',
  },
  thumb: {
    width: '86%',
    height: '86%',
  },
  thumbWithLabel: {
    height: '66%',
  },
  noneIconWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: {
    fontFamily: fonts.body,
    fontSize: 10,
    color: colors.ink,
    textAlign: 'center',
    maxWidth: '100%',
  },
  checkBadge: {
    position: 'absolute',
    right: 3,
    top: 3,
    backgroundColor: SAGE,
    padding: 2,
    borderRadius: 10,
  },
  hiddenBadge: {
    position: 'absolute',
    left: 3,
    top: 3,
    backgroundColor: AMBER,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 5,
  },
  hiddenBadgeText: {
    fontFamily: fonts.strong,
    fontSize: 8.5,
    color: colors.white,
  },
  disabledBadge: {
    position: 'absolute',
    left: 2,
    right: 2,
    bottom: 2,
    backgroundColor: 'rgba(55, 65, 81, 0.84)',
    paddingVertical: 1,
    borderRadius: 4,
    alignItems: 'center',
  },
  disabledBadgeText: {
    fontFamily: fonts.strong,
    fontSize: 8.5,
    color: colors.white,
  },
  bgGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bgCard: {
    width: '48%',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 6,
    alignItems: 'center',
    gap: 5,
  },
  bgThumbWrap: {
    width: '100%',
    aspectRatio: STAGE_ASPECT_RATIO,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: STAGE_CREAM_BG,
  },
  bgThumb: {
    width: '100%',
    height: '100%',
  },
  bgNoneThumb: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: STAGE_CREAM_BG,
  },
  bgLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  bgLabelSelected: {
    fontFamily: fonts.strong,
    color: '#3D5A38',
  },
  savedSection: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
    gap: 6,
  },
  savedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  savedTitle: {
    fontFamily: fonts.strong,
    fontSize: 12.5,
    color: colors.ink,
  },
  savedCount: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.muted,
  },
  savedEmpty: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    color: colors.muted,
    paddingVertical: 4,
  },
  savedRow: {
    paddingBottom: 4,
  },
  savedSeparator: { width: savedPreviewGap },
  savedCard: {
    width: savedPreviewWidth,
    gap: 4,
    alignItems: 'center',
  },
  savedPreviewBtn: {
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  miniStage: {
    position: 'relative',
    overflow: 'hidden',
  },
  savedDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#F5F2EB',
  },
  savedDeleteText: {
    fontFamily: fonts.body,
    fontSize: 10.5,
    color: colors.subInk,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  footerSave: {
    flex: 1,
  },
  offscreenExport: {
    position: 'absolute',
    left: -9999,
    top: -9999,
    opacity: 0,
  },
  photoBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  photoModal: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  photoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  photoTitle: {
    fontFamily: fonts.strong,
    fontSize: 16,
    color: colors.ink,
  },
  photoCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPreviewImage: {
    width: '100%',
    aspectRatio: STAGE_ASPECT_RATIO,
    borderRadius: 10,
    backgroundColor: STAGE_CREAM_BG,
  },
  photoHint: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.subInk,
    textAlign: 'center',
  },
  photoActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
});
