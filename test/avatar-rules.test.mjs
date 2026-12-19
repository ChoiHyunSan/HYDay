import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, next) {
    if (
      context.parentURL?.includes('/src/') &&
      specifier.startsWith('.') &&
      !specifier.endsWith('.ts') &&
      !specifier.endsWith('.tsx') &&
      !specifier.endsWith('.js')
    ) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const {
  DEFAULT_AVATAR_BACKGROUND,
  FEMALE_FOOT_OFFSET_RATIO,
  STAGE_ASPECT_RATIO,
  applyPartSelection,
  getAvatarLayers,
  getAvatarLayerTiles,
  sameStudioLook,
  getHiddenSections,
  getHiddenStatusLines,
  isBaldActive,
  isHairHiddenByHat,
  isMouthHiddenByAccessory,
  isOutfitActive,
  isPartDisabled,
  isRequiredSection,
  randomizeStudioLook,
  resolveStudioLook,
  setCatalogOverride,
  studioDefault,
  studioParts,
  subSectionsFor,
} = await import('../src/features/avatar/avatarRules.ts');

const maleCatalog = JSON.parse(readFileSync(new URL('../assets/wardrobe/male/catalog.generated.json', import.meta.url), 'utf8'));
const femaleCatalog = JSON.parse(readFileSync(new URL('../assets/wardrobe/catalog.generated.json', import.meta.url), 'utf8'));
setCatalogOverride('male', maleCatalog);
setCatalogOverride('female', femaleCatalog);

test('wardrobe catalog counts and defaults match 캐릭터 옷입히기 spec', () => {
  const maleGroups = studioParts({ kit: 'male', studio: {} });
  const femaleGroups = studioParts({ kit: 'female', studio: {} });

  // Male: 76 PNGs = 2 base (body + face) + 74 selectable parts (hat merged into accessory)
  assert.equal(maleGroups.bang.length, 9);
  assert.equal(maleGroups.side.length, 7);
  assert.equal(maleGroups.hat.length, 0);
  assert.equal(maleGroups.top.length, 14);
  assert.equal(maleGroups.bottom.length, 7);
  assert.equal(maleGroups.outfit.length, 6);
  assert.equal(maleGroups.shoe.length, 3);
  assert.equal(maleGroups.eye.length, 7);
  assert.equal(maleGroups.brow.length, 3);
  assert.equal(maleGroups.mouth.length, 8);
  assert.equal(maleGroups.blush.length, 4);
  assert.equal(maleGroups.accessory.length, 6);

  // Female: 96 PNGs = 3 base (body + face1 + face2) + 93 selectable parts
  assert.equal(femaleGroups.bang.length, 9);
  assert.equal(femaleGroups.side.length, 19);
  assert.equal(femaleGroups.hat.length, 0);
  assert.equal(femaleGroups.top.length, 12);
  assert.equal(femaleGroups.bottom.length, 10);
  assert.equal(femaleGroups.outfit.length, 8);
  assert.equal(femaleGroups.shoe.length, 4);
  assert.equal(femaleGroups.eye.length, 7);
  assert.equal(femaleGroups.brow.length, 3);
  assert.equal(femaleGroups.mouth.length, 10);
  assert.equal(femaleGroups.blush.length, 4);
  assert.equal(femaleGroups.accessory.length, 7);

  // Defaults
  const maleDefault = studioDefault(0, 'male').studio;
  assert.equal(maleDefault.side, 'male-side-01');
  assert.equal(maleDefault.bang, 'male-bang-01');
  assert.equal(maleDefault.top, 'male-top-02');
  assert.equal(maleDefault.bottom, 'male-bottom-01');
  assert.equal(maleDefault.shoe, null);
  assert.equal(maleDefault.outfit, null);
  assert.equal(maleDefault.hat, null);
  assert.equal(maleDefault.accessory, null);
  assert.equal(maleDefault.eye, 'male-eye-01');
  assert.equal(maleDefault.brow, 'male-brow-01');
  assert.equal(maleDefault.mouth, 'male-mouth-01');
  assert.equal(maleDefault.blush, 'male-blush-01');

  const femaleDefault = studioDefault(1, 'female').studio;
  assert.equal(femaleDefault.side, 'side-01');
  assert.equal(femaleDefault.bang, 'bang-01');
  assert.equal(femaleDefault.top, 'top-01');
  assert.equal(femaleDefault.bottom, 'bottom-01');
  assert.equal(femaleDefault.shoe, null);
  assert.equal(femaleDefault.outfit, null);
  assert.equal(femaleDefault.accessory, null);
  assert.equal(femaleDefault.eye, 'eye-01');
  assert.equal(femaleDefault.brow, 'brow-01');
  assert.equal(femaleDefault.mouth, 'mouth-01');
  assert.equal(femaleDefault.blush, 'blush-01');

  // Stage & background constants
  assert.equal(DEFAULT_AVATAR_BACKGROUND, 'apple');
  assert.ok(Math.abs(STAGE_ASPECT_RATIO - 1937 / 995) < 1e-6);
  assert.ok(Math.abs(FEMALE_FOOT_OFFSET_RATIO - 57 / 1337) < 1e-6);
});

test('tab structure and required sections follow spec', () => {
  assert.deepEqual(subSectionsFor('hair', 'male'), ['bang', 'side']);
  assert.deepEqual(subSectionsFor('hair', 'female'), ['bang', 'side']);
  assert.deepEqual(subSectionsFor('clothes', 'male'), ['top', 'bottom', 'outfit', 'shoe', 'accessory']);
  assert.deepEqual(subSectionsFor('face', 'female'), ['eye', 'brow', 'mouth', 'blush']);
  assert.deepEqual(subSectionsFor('background', 'female'), []);

  assert.equal(isRequiredSection('male', 'eye'), true);
  assert.equal(isRequiredSection('male', 'mouth'), true);
  assert.equal(isRequiredSection('male', 'bang'), true);
  assert.equal(isRequiredSection('male', 'side'), true);
  assert.equal(isRequiredSection('female', 'bang'), true);
  assert.equal(isRequiredSection('female', 'side'), true);

  // Required parts cannot be cleared
  const female = studioDefault(1, 'female');
  assert.equal(applyPartSelection(female, 'bang', null).studio.bang, 'bang-01');
  assert.equal(applyPartSelection(female, 'side', null).studio.side, 'side-01');
  assert.equal(applyPartSelection(female, 'eye', null).studio.eye, 'eye-01');
  assert.equal(applyPartSelection(female, 'mouth', null).studio.mouth, 'mouth-01');
  const male = studioDefault(0, 'male');
  assert.equal(applyPartSelection(male, 'bang', null).studio.bang, 'male-bang-01');
  assert.equal(applyPartSelection(male, 'side', null).studio.side, 'male-side-01');
  // side-19 (옆머리 2-12) binds to face-02
  const femaleSide19 = resolveStudioLook({ kit: 'female', studio: { side: 'side-19' } }, 1);
  assert.equal(getAvatarLayers(femaleSide19).find((layer) => layer.slot === 'face')?.tile.uri, femaleCatalog.faces['face-02'].uri);
});

test('male and female layer stacks follow exact spec ordering and auto-face binding', () => {
  const male = resolveStudioLook(
    {
      kit: 'male',
      studio: {
        side: 'male-side-01',
        shoe: 'male-shoe-01',
        bottom: 'male-bottom-01',
        top: 'male-top-02',
        bang: 'male-bang-01',
        hat: null,
        blush: 'male-blush-01',
        mouth: 'male-mouth-01',
        brow: 'male-brow-01',
        eye: 'male-eye-01',
        accessory: 'male-acc-glasses',
      },
    },
    0,
  );
  const maleTiles = getAvatarLayerTiles(male);
  assert.equal(maleTiles[0].uri, maleCatalog.groups.side[0].art.uri);
  assert.equal(maleTiles[1].uri, maleCatalog.body.uri);
  assert.equal(maleTiles[2].uri, maleCatalog.groups.shoe[0].art.uri);
  assert.equal(maleTiles[3].uri, maleCatalog.groups.bottom[0].art.uri);
  assert.equal(maleTiles[4].uri, maleCatalog.groups.top[1].art.uri);
  assert.equal(maleTiles[5].uri, maleCatalog.faces['face-01'].uri);
  assert.equal(maleTiles[6].uri, maleCatalog.groups.bang[0].art.uri);
  assert.equal(maleTiles[7].uri, maleCatalog.groups.blush[0].art.uri);
  assert.equal(maleTiles[8].uri, maleCatalog.groups.mouth[0].art.uri);
  assert.equal(maleTiles[9].uri, maleCatalog.groups.brow[0].art.uri);
  assert.equal(maleTiles[10].uri, maleCatalog.groups.eye[0].art.uri);
  assert.equal(maleTiles[11].uri, maleCatalog.groups.accessory[1].art.uri);

  const maleLayers = getAvatarLayers(male);
  assert.deepEqual(
    maleLayers.map((layer) => layer.slot),
    ['side', 'body', 'shoe', 'bottom', 'top', 'face', 'bang', 'blush', 'mouth', 'brow', 'eye', 'accessory'],
  );
  assert.equal(sameStudioLook(male, male), true);
  assert.equal(sameStudioLook(male, { kit: male.kit, studio: { ...male.studio } }), true);
  assert.equal(sameStudioLook(male, applyPartSelection(male, 'top', 'male-top-01')), false);
  assert.equal(sameStudioLook(male, studioDefault(1, 'female')), false);

  // Female with side-01 uses face-01, and places blush BEFORE bang
  const female1 = resolveStudioLook(
    {
      kit: 'female',
      studio: {
        side: 'side-01',
        shoe: 'shoe-01',
        bottom: 'bottom-01',
        top: 'top-01',
        blush: 'blush-01',
        bang: 'bang-01',
        mouth: 'mouth-01',
        brow: 'brow-01',
        eye: 'eye-01',
        accessory: 'acc-heart-pin',
      },
    },
    1,
  );
  const female1Tiles = getAvatarLayerTiles(female1);
  assert.equal(female1Tiles[5].uri, femaleCatalog.faces['face-01'].uri);
  assert.equal(female1Tiles[6].uri, femaleCatalog.groups.blush[0].art.uri);
  assert.equal(female1Tiles[7].uri, femaleCatalog.groups.bang[0].art.uri);

  // Female with side-08..18 (2-1..2-11) automatically binds face-02
  const female2 = applyPartSelection(female1, 'side', 'side-08');
  const female2Tiles = getAvatarLayerTiles(female2);
  assert.equal(female2Tiles[5].uri, femaleCatalog.faces['face-02'].uri);
});

test('non-destructive hide/restore and auto-unhide rules work for hat, outfit, and clown nose', () => {
  // 1) Male hat (now inside accessory) hides bang & side, renders at hat layer above face, restores on clear, auto-removes on hair pick
  let male = applyPartSelection(studioDefault(0, 'male'), 'bang', 'male-bang-05');
  male = applyPartSelection(male, 'side', 'male-side-04');
  male = applyPartSelection(male, 'accessory', 'male-hat-beret');
  assert.equal(isHairHiddenByHat(male), true);
  assert.equal(getHiddenSections(male).has('bang'), true);
  assert.equal(getHiddenSections(male).has('side'), true);
  assert.equal(male.studio.bang, 'male-bang-05');
  assert.equal(male.studio.side, 'male-side-04');
  assert.equal(male.studio.hat, null);
  assert.equal(male.studio.accessory, 'male-hat-beret');
  assert.ok(getHiddenStatusLines(male, '남자')[0].includes('앞머리·옆머리 잠시 숨김'));

  const hatTiles = getAvatarLayerTiles(male);
  assert.equal(hatTiles.some((t) => t.uri === maleCatalog.groups.bang[4].art.uri), false);
  assert.equal(hatTiles.some((t) => t.uri === maleCatalog.groups.side[3].art.uri), false);
  const beretPart = maleCatalog.groups.accessory.find((p) => p.id === 'male-hat-beret');
  const faceIdx = hatTiles.findIndex((t) => t.uri === maleCatalog.faces['face-01'].uri);
  const hatIdx = hatTiles.findIndex((t) => t.uri === beretPart.art.uri);
  const eyeIdx = hatTiles.findIndex((t) => t.uri === maleCatalog.groups.eye[0].art.uri);
  assert.ok(hatIdx > faceIdx && hatIdx < eyeIdx, 'male hat accessory must render above face and below eye');

  const hatCleared = applyPartSelection(male, 'accessory', null);
  assert.equal(isHairHiddenByHat(hatCleared), false);
  assert.equal(hatCleared.studio.bang, 'male-bang-05');
  assert.equal(hatCleared.studio.side, 'male-side-04');

  const autoUnhidHair = applyPartSelection(male, 'bang', 'male-bang-02');
  assert.equal(autoUnhidHair.studio.accessory, null);
  assert.equal(autoUnhidHair.studio.bang, 'male-bang-02');

  // 2) Full outfit hides top & bottom, restores on clear, auto-removes when picking top/bottom
  let female = applyPartSelection(studioDefault(1, 'female'), 'top', 'top-05');
  female = applyPartSelection(female, 'bottom', 'bottom-04');
  female = applyPartSelection(female, 'outfit', 'outfit-01');
  assert.equal(isOutfitActive(female), true);
  assert.equal(getHiddenSections(female).has('top'), true);
  assert.equal(getHiddenSections(female).has('bottom'), true);
  assert.equal(applyPartSelection(female, 'outfit', null).studio.top, 'top-05');
  assert.equal(applyPartSelection(female, 'outfit', null).studio.bottom, 'bottom-04');
  const pickedTop = applyPartSelection(female, 'top', 'top-03');
  assert.equal(pickedTop.studio.outfit, null);
  assert.equal(pickedTop.studio.top, 'top-03');

  // 3) Clown nose hides mouth, restores on clear, auto-removes when picking mouth
  let clown = applyPartSelection(studioDefault(1, 'female'), 'mouth', 'mouth-06');
  clown = applyPartSelection(clown, 'accessory', 'acc-clown-nose');
  assert.equal(isMouthHiddenByAccessory(clown), true);
  assert.equal(getHiddenSections(clown).has('mouth'), true);
  assert.equal(
    getAvatarLayerTiles(clown).some((t) => t.uri === femaleCatalog.groups.mouth[5].art.uri),
    false,
  );
  assert.equal(applyPartSelection(clown, 'accessory', null).studio.mouth, 'mouth-06');
  const pickedMouth = applyPartSelection(clown, 'mouth', 'mouth-03');
  assert.equal(pickedMouth.studio.accessory, null);
  assert.equal(pickedMouth.studio.mouth, 'mouth-03');
});

test('unified male accessory single-select, legacy hat migration, and randomizer constraints', () => {
  // Selecting bald replaces headset in the single accessory slot (mutually exclusive)
  let male = applyPartSelection(studioDefault(0, 'male'), 'accessory', 'male-acc-headset');
  assert.equal(male.studio.accessory, 'male-acc-headset');

  male = applyPartSelection(male, 'accessory', 'male-hat-bald');
  assert.equal(isBaldActive(male), true);
  assert.equal(male.studio.accessory, 'male-hat-bald');
  assert.equal(male.studio.hat, null);
  assert.equal(isPartDisabled(male, 'accessory', 'male-acc-headset'), false);

  // Switching back to headset replaces bald seamlessly
  male = applyPartSelection(male, 'accessory', 'male-acc-headset');
  assert.equal(isBaldActive(male), false);
  assert.equal(male.studio.accessory, 'male-acc-headset');

  // Legacy saved state migration: hat-only moves into accessory; hat+accessory keeps single accessory and clears hat
  const migratedHatOnly = resolveStudioLook({ kit: 'male', studio: { hat: 'male-hat-beret' } }, 0);
  assert.equal(migratedHatOnly.studio.accessory, 'male-hat-beret');
  assert.equal(migratedHatOnly.studio.hat, null);
  assert.equal(isHairHiddenByHat(migratedHatOnly), true);

  const migratedBoth = resolveStudioLook(
    { kit: 'male', studio: { hat: 'male-hat-beret', accessory: 'male-acc-glasses' } },
    0,
  );
  assert.equal(migratedBoth.studio.accessory, 'male-acc-glasses');
  assert.equal(migratedBoth.studio.hat, null);

  let seed = 1;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 250; i++) {
    const randMale = randomizeStudioLook('male', rng);
    assert.equal(randMale.studio.hat, null);
    const randFemale = randomizeStudioLook('female', rng);
    assert.ok(Boolean(randFemale.studio.side));
    assert.ok(Boolean(randFemale.studio.eye));
    assert.ok(Boolean(randFemale.studio.mouth));
  }
});

test('saved outfits store persists, prepends newest, caps at 20, and removes cleanly', { timeout: 5000 }, async (t) => {
  const mem = new Map();
  t.mock.module('@react-native-async-storage/async-storage', {
    exports: {
      default: {
        getItem: async (k) => mem.get(k) ?? null,
        setItem: async (k, v) => { mem.set(k, v); },
        removeItem: async (k) => { mem.delete(k); },
      },
    },
  });

  const {
    MAX_SAVED_OUTFITS,
    createSavedCoupleOutfit,
    deleteSavedOutfitEntry,
    loadSavedOutfits,
    persistSavedOutfits,
    prependSavedOutfit,
    removeSavedOutfit,
    saveSavedOutfitEntry,
  } = await import('../src/features/avatar/savedOutfitsStore.ts');

  let list = [];
  for (let i = 0; i < 25; i++) {
    const entry = createSavedCoupleOutfit(
      {
        male: studioDefault(0, 'male'),
        female: studioDefault(1, 'female'),
        background: i % 2 === 0 ? 'apple' : 'space',
      },
      `saved-${i}`,
    );
    list = prependSavedOutfit(list, entry);
  }
  assert.equal(list.length, MAX_SAVED_OUTFITS);
  assert.equal(list[0].id, 'saved-24');
  assert.equal(list[19].id, 'saved-5');

  await persistSavedOutfits(list);
  const reloaded = await loadSavedOutfits();
  assert.equal(reloaded.length, MAX_SAVED_OUTFITS);
  assert.equal(reloaded[0].id, 'saved-24');

  const afterRemove = removeSavedOutfit(reloaded, 'saved-24');
  assert.equal(afterRemove.length, MAX_SAVED_OUTFITS - 1);
  assert.equal(afterRemove[0].id, 'saved-23');

  // Remote sync round-trip (uses remote client when signed in, caches locally)
  const remoteDb = [];
  const fakeRemote = {
    getSession: async () => ({ accessToken: 'tok', user: { id: 'u-1' } }),
    listSavedOutfits: async () => ({ items: [...remoteDb] }),
    createSavedOutfit: async (outfitSet) => {
      const item = { id: `srv-${remoteDb.length + 1}`, outfitSet, createdAt: '2026-12-14T12:00:00.000Z' };
      remoteDb.unshift(item);
      return item;
    },
    deleteSavedOutfit: async (id) => {
      const idx = remoteDb.findIndex((x) => x.id === id);
      if (idx >= 0) remoteDb.splice(idx, 1);
    },
  };

  const savedRemote = await saveSavedOutfitEntry(
    { male: studioDefault(0, 'male'), female: studioDefault(1, 'female'), background: 'space' },
    [],
    fakeRemote,
  );
  assert.equal(savedRemote.length, 1);
  assert.equal(savedRemote[0].id, 'srv-1');
  assert.equal(savedRemote[0].background, 'space');

  const fetchedRemote = await loadSavedOutfits(fakeRemote);
  assert.equal(fetchedRemote.length, 1);
  assert.equal(fetchedRemote[0].id, 'srv-1');

  const remoteResponse = Promise.withResolvers();
  const firstRender = Promise.withResolvers();
  const revalidated = loadSavedOutfits(
    { ...fakeRemote, listSavedOutfits: () => remoteResponse.promise },
    firstRender.resolve,
  );
  const cached = await firstRender.promise;
  assert.equal(cached[0].id, 'srv-1');
  remoteResponse.resolve({ items: [...remoteDb] });
  assert.equal(await revalidated, cached, 'an unchanged response should reuse the visible previews');

  const differentAccount = {
    ...fakeRemote,
    getSession: async () => ({ user: { id: 'separate-account' } }),
    listSavedOutfits: async () => { throw new Error('offline'); },
  };
  assert.deepEqual(await loadSavedOutfits(differentAccount), []);

  const afterDelRemote = await deleteSavedOutfitEntry('srv-1', fetchedRemote, fakeRemote);
  assert.equal(afterDelRemote.length, 0);
  assert.equal(remoteDb.length, 0);

  // Offline save -> reconnect flushes pending add to server (never lost)
  const offlineClient = {
    ...fakeRemote,
    createSavedOutfit: async () => { throw new Error('network down'); },
    deleteSavedOutfit: async () => { throw new Error('network down'); },
    listSavedOutfits: async () => { throw new Error('network down'); },
  };
  const savedOffline = await saveSavedOutfitEntry(
    { male: studioDefault(0, 'male'), female: studioDefault(1, 'female'), background: 'apple' },
    afterDelRemote,
    offlineClient,
  );
  assert.equal(savedOffline.length, 1);
  assert.equal(remoteDb.length, 0);
  assert.equal((await loadSavedOutfits(offlineClient)).length, 1);

  // Reconnect: pending add uploads to server and appears in synced list
  const syncedAfterAdd = await loadSavedOutfits(fakeRemote);
  assert.equal(remoteDb.length, 1);
  assert.equal(syncedAfterAdd.length, 1);
  assert.equal(syncedAfterAdd[0].id, remoteDb[0].id);
  assert.equal(syncedAfterAdd[0].background, 'apple');

  // Offline delete of server outfit -> reconnect deletes on server (never reappears)
  const deletedOffline = await deleteSavedOutfitEntry(syncedAfterAdd[0].id, syncedAfterAdd, offlineClient);
  assert.equal(deletedOffline.length, 0);
  assert.equal(remoteDb.length, 1);
  const syncedAfterDel = await loadSavedOutfits(fakeRemote);
  assert.equal(remoteDb.length, 0);
  assert.equal(syncedAfterDel.length, 0);

  // Offline add + offline delete of same unsynced outfit cancels cleanly without server upload
  const addedTemp = await saveSavedOutfitEntry(
    { male: studioDefault(0, 'male'), female: studioDefault(1, 'female'), background: 'space' },
    syncedAfterDel,
    offlineClient,
  );
  assert.equal(addedTemp.length, 1);
  const canceledTemp = await deleteSavedOutfitEntry(addedTemp[0].id, addedTemp, offlineClient);
  assert.equal(canceledTemp.length, 0);
  const syncedAfterCancel = await loadSavedOutfits(fakeRemote);
  assert.equal(remoteDb.length, 0);
  assert.equal(syncedAfterCancel.length, 0);
});
