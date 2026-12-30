import {
  Archive,
  Ban,
  BookmarkPlus,
  Check,
  Image as ImageIcon,
  Scissors,
  Shirt,
  Smile,
  Trash2,
} from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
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
import {
  STAGE_CREAM_BG,
  StudioAvatar,
  applyPartSelection,
  getHiddenSections,
  getSectionRuleHint,
  isPartDisabled,
  isRequiredSection,
  mainCategories,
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
import { colors, fonts, Notice, Sheet, ui, useLayout } from '../../shared/ui/ui';

export type CoupleOutfitDraft = {
  male: StudioAvatarLook;
  female: StudioAvatarLook;
  background: string;
};

type StageSnapshot = CoupleOutfitDraft;

const optionPadding = 8;
const PINK = colors.primary;
const PINK_PILL = '#FFE6F0';
const PINK_TAB = '#FFF3F8';
const PINK_BORDER_SOFT = '#E9C4D5';
const AMBER = '#F59E0B';

const mainCategoryIcons = {
  hair: Scissors,
  face: Smile,
  clothes: Shirt,
} as const;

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

const StageMiniPreview = memo(function StageMiniPreview({
  male,
  female,
  background,
  width,
}: {
  male: StudioAvatarLook;
  female: StudioAvatarLook;
  background: string;
  width: number;
}) {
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
        <Image source={illustratedBackgrounds[background]} resizeMode="cover" resizeMethod="resize" fadeDuration={0} style={styles.stageBgImage} />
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
            <StudioAvatar look={look} compact />
          </View>
        </View>
      ))}
    </View>
  );
});

const WardrobeTile = memo(function WardrobeTile({
  section,
  optionId,
  label,
  displayLabel,
  thumb,
  showLabel,
  tileSize,
  active,
  blockedByRule,
  disabled,
  showHiddenBadge,
  onSelect,
}: {
  section: StudioSection;
  optionId: string | null;
  label: string;
  displayLabel: string;
  thumb?: string;
  showLabel: boolean;
  tileSize: number;
  active: boolean;
  blockedByRule: boolean;
  disabled: boolean;
  showHiddenBadge: boolean;
  onSelect: (section: StudioSection, partId: string | null) => void;
}) {
  const thumbSource = useMemo(() => (thumb ? { uri: thumb } : undefined), [thumb]);
  const handlePress = useCallback(() => onSelect(section, optionId), [onSelect, section, optionId]);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ checked: active, disabled }}
      aria-checked={active}
      aria-disabled={disabled}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.tile,
        { width: tileSize, height: tileSize },
        active && styles.tileSelected,
        blockedByRule && styles.tileDisabled,
        pressed && !disabled && ui.pressed,
      ]}
    >
      {thumbSource ? (
        <Image
          accessible={false}
          source={thumbSource}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          style={[styles.thumb, showLabel && styles.thumbWithLabel]}
        />
      ) : (
        <View style={styles.noneIconWrap}>
          <Ban size={20} color={colors.muted} />
        </View>
      )}
      {showLabel && (
        <Text numberOfLines={1} ellipsizeMode="tail" style={styles.tileLabel}>
          {displayLabel}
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
});

const ClosetCard = memo(function ClosetCard({
  entry,
  index,
  cardWidth,
  disabled,
  onLoad,
  onDelete,
}: {
  entry: SavedCoupleOutfit;
  index: number;
  cardWidth: number;
  disabled: boolean;
  onLoad: (entry: SavedCoupleOutfit) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <View style={[styles.closetCard, { width: cardWidth }]} testID={`saved-outfit-${index}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`저장한 코디 ${index + 1} 불러오기`}
        onPress={() => onLoad(entry)}
        style={({ pressed }) => [styles.savedPreviewBtn, pressed && ui.pressed]}
      >
        <StageMiniPreview
          male={entry.male}
          female={entry.female}
          background={entry.background}
          width={cardWidth - 2}
        />
      </Pressable>
      <View style={styles.closetCardFooter}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`저장한 코디 ${index + 1} 입히기`}
          onPress={() => onLoad(entry)}
          style={({ pressed }) => [styles.closetLoadBtn, pressed && ui.pressed]}
        >
          <Text style={styles.closetLoadText}>불러오기</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`저장한 코디 ${index + 1} 삭제`}
          disabled={disabled}
          accessibilityState={{ disabled }}
          onPress={() => onDelete(entry.id)}
          style={({ pressed }) => [styles.savedDeleteBtn, pressed && ui.pressed]}
        >
          <Trash2 size={12} color={colors.subInk} />
          <Text style={styles.savedDeleteText}>삭제</Text>
        </Pressable>
      </View>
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
  const { columns, height, shortScreen, width } = useLayout();
  const { fontScale } = useWindowDimensions();
  const largeChoices = fontScale >= 1.4;

  const [draft, setDraft] = useState<StageSnapshot>(() => resolveSet(outfitSet));
  const [side, setSide] = useState<AvatarKit>(initialSide);
  const [mainTab, setMainTab] = useState<MainCategory>('hair');
  const [lastPartTab, setLastPartTab] = useState<Exclude<MainCategory, 'background'>>('hair');
  const [closetOpen, setClosetOpen] = useState(false);
  const [savedOutfits, setSavedOutfits] = useState<SavedCoupleOutfit[]>([]);
  const [loadingSavedOutfits, setLoadingSavedOutfits] = useState(true);
  const [writingSavedOutfit, setWritingSavedOutfit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();

  const savedOutfitWrite = useRef(false);

  useEffect(() => {
    let active = true;
    const showOutfits = (items: SavedCoupleOutfit[]) => {
      if (active) setSavedOutfits(items);
    };
    void loadSavedOutfits(undefined, showOutfits)
      .then(showOutfits)
      .catch(() => {
        if (active) setMessage({ text: '코디 보관함을 불러올 수 없어요.', error: true });
      })
      .finally(() => {
        if (active) setLoadingSavedOutfits(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const actionsDisabled = busy;
  const savedOutfitActionsDisabled = loadingSavedOutfits || writingSavedOutfit;
  const activeLook = draft[side];
  const hiddenSections = getHiddenSections(activeLook);
  const subSections = subSectionsFor(mainTab, side);

  const updateStage = useCallback((updater: (current: StageSnapshot) => StageSnapshot) => {
    setMessage(undefined);
    setDraft((current) => {
      const next = updater(current);
      return sameStage(next, current) ? current : next;
    });
  }, []);

  const shortPortrait = !columns && height < 620;
  const coverCompact = shortScreen && !columns;
  const maxStageWidth = columns
    ? Math.min(Math.floor((width - 44) * 0.43), Math.floor(Math.max(120, height - 150) * STAGE_ASPECT_RATIO))
    : coverCompact
      ? Math.min(width - 32, Math.floor(Math.max(82, Math.floor(height * 0.27)) * STAGE_ASPECT_RATIO))
      : Math.min(width, 720);
  const stageWidth = Math.max(coverCompact ? 150 : 180, maxStageWidth);
  const stageHeight = Math.round(stageWidth / STAGE_ASPECT_RATIO);
  const charWidth = stageWidth * STAGE_CHAR_WIDTH_RATIO;
  const charHeight = charWidth * (studioHeight / studioWidth);
  const sideInset = stageWidth * STAGE_SIDE_INSET_RATIO;
  const bottomInset = stageHeight * STAGE_BOTTOM_INSET_RATIO;
  const femaleDrop = charHeight * FEMALE_FOOT_OFFSET_RATIO;

  const hasIllustratedBg = isIllustratedBackground(draft.background);
  const stageBgColor =
    !hasIllustratedBg && draft.background !== 'transparent' ? draft.background : STAGE_CREAM_BG;

  const baseline = useMemo(() => resolveSet(outfitSet), [outfitSet]);
  const lookDirty = !sameStage(draft, baseline);

  function selectKit(next: AvatarKit) {
    if (mainTab === 'background') setMainTab(lastPartTab);
    if (next === side) return;
    setSide(next);
  }

  function selectPartTab(next: Exclude<MainCategory, 'background'>) {
    setLastPartTab(next);
    setMainTab(next);
  }

  const selectPart = useCallback(
    (section: StudioSection, partId: string | null) => {
      updateStage((current) => {
        if (isPartDisabled(current[side], section, partId)) return current;
        return {
          ...current,
          [side]: applyPartSelection(current[side], section, partId),
        };
      });
    },
    [side, updateStage],
  );

  function selectBackground(value: string) {
    updateStage((current) => ({ ...current, background: value }));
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
      setMessage({ text: '현재 커플 코디를 코디 보관함에 저장했어요.', error: false });
    } catch {
      setMessage({ text: '코디 보관함에 저장할 수 없어요.', error: true });
    } finally {
      savedOutfitWrite.current = false;
      setWritingSavedOutfit(false);
    }
  }

  const deleteSavedOutfit = useCallback(
    async (id: string) => {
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
    },
    [loadingSavedOutfits, savedOutfits],
  );

  const handleDeleteSavedOutfit = useCallback(
    (id: string) => {
      void deleteSavedOutfit(id);
    },
    [deleteSavedOutfit],
  );

  const loadSavedOutfit = useCallback(
    (entry: SavedCoupleOutfit) => {
      updateStage(() => ({
        male: resolveStudioLook(entry.male, 0),
        female: resolveStudioLook(entry.female, 1),
        background: entry.background,
      }));
      setClosetOpen(false);
      setMessage({ text: '코디 보관함에서 불러왔어요.', error: false });
    },
    [updateStage],
  );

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

  const tileColumns = largeChoices ? 3 : 4;
  const tileGap = columns || shortPortrait ? 6 : 8;
  const panelWidth = columns ? Math.floor((width - 44) * 0.57) : width - 32;
  const tileSize = Math.max(coverCompact ? 48 : 54, Math.floor((panelWidth - tileGap * (tileColumns - 1)) / tileColumns));
  const closetCardWidth = Math.max(124, Math.floor((Math.min(width, 640) - 52) / 2));

  const stageSection = (
    <View style={[styles.stageColumn, columns && styles.stageColumnWide, coverCompact && styles.stageColumnCover]}>
      <View style={[styles.topPillRow, coverCompact && styles.topPillRowCover]}>
        {([
          { id: 'male', label: '남자', active: mainTab !== 'background' && side === 'male', onPress: () => selectKit('male') },
          { id: 'female', label: '여자', active: mainTab !== 'background' && side === 'female', onPress: () => selectKit('female') },
          { id: 'background', label: '배경', active: mainTab === 'background', onPress: () => setMainTab('background') },
        ] as const).map((pill) => (
          <Pressable
            key={pill.id}
            accessibilityRole="button"
            accessibilityLabel={pill.label}
            accessibilityState={{ selected: pill.active }}
            aria-pressed={pill.active}
            disabled={actionsDisabled}
            onPress={pill.onPress}
            style={({ pressed }) => [
              styles.topPill,
              coverCompact && styles.topPillCover,
              pill.active && styles.topPillActive,
              pressed && ui.pressed,
            ]}
          >
            {pill.id === 'background' && (
              <ImageIcon size={coverCompact ? 12 : 14} color={pill.active ? PINK : '#9A8E94'} strokeWidth={1.9} />
            )}
            <Text style={[styles.topPillText, coverCompact && styles.topPillTextCover, pill.active && styles.topPillTextActive]}>
              {pill.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View
        testID="couple-stage"
        style={[
          styles.stageFrame,
          !columns && !coverCompact && styles.stageFrameFullBleed,
          { width: stageWidth, height: stageHeight, backgroundColor: stageBgColor },
        ]}
      >
        {hasIllustratedBg && (
          <Image
            source={illustratedBackgrounds[draft.background]}
            resizeMode="cover"
            fadeDuration={0}
            style={styles.stageBgImage}
          />
        )}
        {(['male', 'female'] as const).map((target) => {
          const isFemale = target === 'female';
          const selected = side === target;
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
                testID={`mannequin-check-${target}`}
                style={[
                  styles.nameplateCheck,
                  selected && styles.nameplateCheckActive,
                  { top: -Math.max(18, Math.round(charHeight * 0.16)) },
                ]}
              >
                {selected && <Check size={11} strokeWidth={3} color={colors.white} />}
              </View>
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
    </View>
  );

  const partCatalog = mainTab === 'background' ? null : studioParts(activeLook);

  return (
    <>
      <Sheet
        title="꾸미기"
        close={close}
        fullHeight
        plainHeader
        scroll={false}
        locked={actionsDisabled}
        dirty={lookDirty}
        unsavedMessage="지금 나가면 변경한 아바타와 배경이 저장되지 않아요"
        headerRight={
          <View style={styles.headerActions}>
            <Pressable
              testID="open-outfit-closet"
              accessibilityRole="button"
              accessibilityLabel="코디 보관함"
              disabled={actionsDisabled}
              onPress={() => setClosetOpen(true)}
              style={({ pressed }) => [styles.headerIconBtn, pressed && !actionsDisabled && ui.pressed]}
            >
              <Archive size={18} color={colors.subInk} strokeWidth={1.9} />
              {savedOutfits.length > 0 && (
                <View style={styles.closetBadge}>
                  <Text style={styles.closetBadgeText}>{savedOutfits.length}</Text>
                </View>
              )}
            </Pressable>
            <Pressable
              testID="save-outfit-preset"
              accessibilityRole="button"
              accessibilityLabel="코디 저장"
              disabled={actionsDisabled || savedOutfitActionsDisabled}
              onPress={() => void saveToWardrobeList()}
              style={({ pressed }) => [
                styles.headerIconBtn,
                (actionsDisabled || savedOutfitActionsDisabled) && styles.headerActionDisabled,
                pressed && !actionsDisabled && !savedOutfitActionsDisabled && ui.pressed,
              ]}
            >
              <BookmarkPlus size={18} color={PINK} strokeWidth={1.9} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="코디 저장하기"
              disabled={actionsDisabled}
              onPress={() => void submit()}
              style={({ pressed }) => [styles.headerSaveBtn, pressed && !actionsDisabled && ui.pressed]}
            >
              <Text style={[styles.headerSaveText, actionsDisabled && styles.headerActionDisabled]}>저장</Text>
            </Pressable>
          </View>
        }
        footer={message ? <Notice text={message.text} error={message.error} /> : undefined}
      >
        <View style={[styles.wardrobe, columns && styles.wardrobeColumns, coverCompact && styles.wardrobeCover]}>
          {stageSection}

          <View style={[styles.panel, coverCompact && styles.panelCover]}>
            {mainTab !== 'background' && (
              <View accessibilityRole="tablist" style={[styles.mainTabsRow, !columns && styles.mainTabsFullBleed]}>
                {mainCategories.map((tab) => {
                  const selected = mainTab === tab.id;
                  const TabIcon = mainCategoryIcons[tab.id];
                  const hasHidden = subSectionsFor(tab.id, side).some((sec) => hiddenSections.has(sec));
                  return (
                    <Pressable
                      key={tab.id}
                      accessibilityRole="tab"
                      accessibilityLabel={tab.label}
                      accessibilityState={{ selected }}
                      aria-selected={selected}
                      onPress={() => selectPartTab(tab.id)}
                      style={[styles.mainTab, coverCompact && styles.mainTabCover, selected && styles.mainTabActive]}
                    >
                      <TabIcon size={coverCompact ? 15 : 20} color={selected ? PINK : '#9E9398'} strokeWidth={1.9} />
                      <View style={styles.tabLabelWrap}>
                        <Text numberOfLines={1} style={[styles.mainTabText, coverCompact && styles.mainTabTextCover, selected && styles.mainTabTextActive]}>
                          {tab.label}
                        </Text>
                        {hasHidden && <View testID={`hidden-dot-${tab.id}`} style={styles.hiddenDot} />}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <ScrollView
              key={`${side}:${mainTab}`}
              persistentScrollbar
              style={styles.optionList}
              contentContainerStyle={styles.optionContent}
              testID="wardrobe-choices"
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
                              resizeMethod="resize"
                              fadeDuration={0}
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
                subSections.map((sec) => {
                  const required = isRequiredSection(side, sec);
                  const rawOptions = partCatalog ? partCatalog[sec] : [];
                  const choices = required
                    ? rawOptions
                    : [{ id: null as string | null, label: '없음', thumb: undefined as string | undefined, named: true }, ...rawOptions];
                  const secHidden = hiddenSections.has(sec);
                  const secHint = getSectionRuleHint(sec);
                  return (
                    <View key={sec} testID={`wardrobe-section-${sec}`} style={styles.sectionBlock}>
                      <View style={styles.sectionHeaderRow}>
                        <View style={styles.tabLabelWrap}>
                          <Text style={styles.sectionHeading}>{sectionLabel(sec)}</Text>
                          {secHidden && <View testID={`hidden-dot-${sec}`} style={styles.hiddenDot} />}
                        </View>
                        <View style={styles.sectionDividerLine} />
                      </View>
                      {secHint && (
                        <Text style={styles.sectionRuleHint} testID={`wardrobe-rule-hint-${sec}`}>
                          {secHint}
                        </Text>
                      )}
                      <View accessibilityRole="radiogroup" style={[styles.tiles, { gap: tileGap }]}>
                        {choices.map((option) => {
                          const active = (activeLook.studio[sec] ?? null) === option.id;
                          const blockedByRule = isPartDisabled(activeLook, sec, option.id);
                          const disabled = actionsDisabled || blockedByRule;
                          const showHiddenBadge = active && secHidden && option.id !== null;
                          const showLabel = Boolean(option.named);
                          return (
                            <WardrobeTile
                              key={`${sec}-${option.id ?? 'none'}`}
                              section={sec}
                              optionId={option.id}
                              label={option.id === null ? `${sectionLabel(sec)} 없음` : option.label}
                              displayLabel={option.label}
                              thumb={option.thumb}
                              showLabel={showLabel}
                              tileSize={tileSize}
                              active={active}
                              blockedByRule={blockedByRule}
                              disabled={disabled}
                              showHiddenBadge={showHiddenBadge}
                              onSelect={selectPart}
                            />
                          );
                        })}
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Sheet>

      {closetOpen && (
        <Sheet
          title="코디 보관함"
          close={() => setClosetOpen(false)}
          fullHeight
          plainHeader
          scroll={false}
          headerRight={
            <Text style={styles.closetHeaderCount}>
              {savedOutfits.length} / {MAX_SAVED_OUTFITS}
            </Text>
          }
        >
          <FlatList
            testID="outfit-closet-sheet"
            data={savedOutfits}
            numColumns={2}
            keyExtractor={(entry) => entry.id}
            initialNumToRender={4}
            maxToRenderPerBatch={2}
            windowSize={3}
            style={styles.closetList}
            contentContainerStyle={styles.closetContainer}
            columnWrapperStyle={styles.closetRow}
            ListHeaderComponent={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="현재 코디 보관함에 추가"
                disabled={savedOutfitActionsDisabled}
                onPress={() => void saveToWardrobeList()}
                style={({ pressed }) => [
                  styles.closetAddBanner,
                  savedOutfitActionsDisabled && styles.headerActionDisabled,
                  pressed && !savedOutfitActionsDisabled && ui.pressed,
                ]}
              >
                <BookmarkPlus size={17} color={PINK} strokeWidth={2} />
                <Text style={styles.closetAddText}>현재 꾸민 커플 코디 보관하기</Text>
              </Pressable>
            }
            ListEmptyComponent={
              <View style={styles.closetEmpty}>
                <Archive size={28} color={colors.muted} strokeWidth={1.6} />
                <Text style={styles.closetEmptyText}>
                  {loadingSavedOutfits
                    ? '저장한 코디를 불러오는 중이에요.'
                    : '아직 저장한 코디가 없어요.\n마음에 드는 코디를 보관해 보세요.'}
                </Text>
              </View>
            }
            renderItem={({ item, index }) => (
              <ClosetCard
                entry={item}
                index={index}
                cardWidth={closetCardWidth}
                disabled={savedOutfitActionsDisabled}
                onLoad={loadSavedOutfit}
                onDelete={handleDeleteSavedOutfit}
              />
            )}
          />
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  closetBadge: {
    position: 'absolute',
    top: 3,
    right: 2,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: PINK,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closetBadgeText: {
    fontFamily: fonts.strong,
    fontSize: 9,
    color: colors.white,
  },
  headerSaveBtn: {
    minWidth: 44,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  headerSaveText: {
    fontFamily: fonts.strong,
    fontSize: 16.5,
    color: PINK,
    letterSpacing: -0.2,
  },
  headerActionDisabled: {
    opacity: 0.42,
  },
  wardrobe: { flex: 1, minHeight: 0, paddingHorizontal: 16, paddingTop: 2, gap: 6 },
  wardrobeColumns: { flexDirection: 'row', gap: 12 },
  wardrobeCover: { paddingTop: 0, gap: 3 },
  stageColumn: { alignItems: 'center', gap: 6 },
  stageColumnWide: { width: '43%', justifyContent: 'center' },
  stageColumnCover: { gap: 3 },
  topPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  topPillRowCover: { gap: 6, paddingVertical: 0 },
  topPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minWidth: 68,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#FFF5F9',
    borderWidth: 1,
    borderColor: '#CECECE',
  },
  topPillCover: { minWidth: 58, height: 28, paddingHorizontal: 10, gap: 4 },
  topPillActive: {
    backgroundColor: PINK_PILL,
    borderWidth: 1.5,
    borderColor: PINK,
  },
  topPillText: {
    fontFamily: fonts.strong,
    fontSize: 13.5,
    color: '#9A8E94',
    letterSpacing: -0.2,
  },
  topPillTextCover: { fontSize: 12 },
  topPillTextActive: {
    color: PINK,
  },
  stageFrame: {
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: PINK_BORDER_SOFT,
  },
  stageFrameFullBleed: {
    marginHorizontal: -16,
    borderRadius: 0,
    borderWidth: 0,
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
  nameplateCheck: {
    position: 'absolute',
    zIndex: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#D4B4C2',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameplateCheckActive: {
    backgroundColor: PINK,
    borderColor: PINK,
  },
  canvasWrap: {
    position: 'absolute',
    bottom: 0,
  },
  panel: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    gap: 6,
  },
  panelCover: { gap: 3 },
  mainTabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#DADADA',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#ECE4E8',
  },
  mainTabsFullBleed: {
    marginHorizontal: -16,
  },
  mainTab: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    backgroundColor: colors.white,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  mainTabCover: {
    flexDirection: 'row',
    minHeight: 34,
    gap: 5,
    paddingVertical: 4,
  },
  mainTabActive: {
    backgroundColor: PINK_TAB,
    borderBottomColor: PINK,
  },
  mainTabText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: '#9E9398',
    letterSpacing: -0.2,
  },
  mainTabTextCover: { fontSize: 12 },
  mainTabTextActive: {
    fontFamily: fonts.strong,
    color: PINK,
  },
  tabLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hiddenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: AMBER,
  },
  optionList: {
    flex: 1,
  },
  optionContent: {
    paddingVertical: optionPadding,
    paddingBottom: 24,
    gap: 16,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionHeading: {
    fontFamily: fonts.strong,
    fontSize: 14,
    color: colors.subInk,
    letterSpacing: -0.2,
  },
  sectionDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#EBD7E0',
  },
  sectionRuleHint: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.muted,
    marginTop: -2,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: {
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#CFCFCF',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    overflow: 'hidden',
  },
  tileSelected: {
    borderWidth: 1.8,
    borderColor: PINK,
    backgroundColor: PINK_TAB,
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
    backgroundColor: PINK,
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
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#CFCFCF',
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
    color: PINK,
  },
  closetHeaderCount: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.muted,
    paddingHorizontal: 8,
  },
  closetList: {
    flex: 1,
  },
  closetContainer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  closetRow: {
    gap: 12,
  },
  closetAddBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PINK_BORDER_SOFT,
    backgroundColor: PINK_TAB,
  },
  closetAddText: {
    fontFamily: fonts.strong,
    fontSize: 14,
    color: PINK,
    letterSpacing: -0.2,
  },
  closetEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    gap: 10,
  },
  closetEmptyText: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
  },
  closetCard: {
    gap: 6,
  },
  savedPreviewBtn: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  miniStage: {
    position: 'relative',
    overflow: 'hidden',
  },
  closetCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  closetLoadBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: PINK_PILL,
  },
  closetLoadText: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: PINK,
  },
  savedDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F5EFF2',
  },
  savedDeleteText: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    color: colors.subInk,
  },
});
