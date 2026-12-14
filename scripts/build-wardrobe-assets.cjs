const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');

const sections = [
  'bang',
  'side',
  'hat',
  'eye',
  'brow',
  'mouth',
  'blush',
  'top',
  'bottom',
  'outfit',
  'shoe',
  'accessory',
];
const optionalSections = new Set([
  'bang',
  'side',
  'hat',
  'brow',
  'blush',
  'top',
  'bottom',
  'outfit',
  'shoe',
  'accessory',
]);
const validId = (id) => typeof id === 'string' && /^[a-z][a-z0-9-]*$/.test(id);
const data = (bytes) => 'data:image/png;base64,' + bytes.toString('base64');

function isGrayscale(png) {
  for (let i = 0; i < png.data.length; i += 4) {
    if (png.data[i + 3] === 0) continue;
    const r = png.data[i];
    const g = png.data[i + 1];
    const b = png.data[i + 2];
    if (Math.abs(r - g) > 2 || Math.abs(g - b) > 2) return false;
  }
  return true;
}

function encodeOptimizedPng(png) {
  const gray = isGrayscale(png);
  return PNG.sync.write(png, {
    colorType: gray ? 4 : 6,
    inputHasAlpha: true,
    deflateLevel: 9,
    deflateStrategy: 1,
  });
}

function cropped(image) {
  let x = image.width;
  let y = image.height;
  let right = 0;
  let bottom = 0;
  for (let row = 0; row < image.height; row++) {
    for (let col = 0; col < image.width; col++) {
      if (!image.data[(row * image.width + col) * 4 + 3]) continue;
      x = Math.min(x, col);
      y = Math.min(y, row);
      right = Math.max(right, col + 1);
      bottom = Math.max(bottom, row + 1);
    }
  }
  const width = right - x;
  const height = bottom - y;
  if (width <= 0 || height <= 0) throw new Error('Empty character layer.');
  const tile = new PNG({ width, height });
  PNG.bitblt(image, tile, x, y, width, height, 0, 0);
  return { x, y, width, height, uri: data(encodeOptimizedPng(tile)) };
}

function compileCatalog(root, kit) {
  const read = (file) => fs.readFileSync(path.join(root, file));
  const manifest = JSON.parse(read('manifest.json'));
  const { width, height, faces, defaults, groups } = manifest;

  function decode(file) {
    const image = PNG.sync.read(read(file));
    if (image.width !== width || image.height !== height) throw new Error('Unexpected canvas size: ' + file);
    return image;
  }

  if (
    width !== 1080 ||
    height !== 1337 ||
    !faces.length ||
    faces.some((id) => !validId(id)) ||
    new Set(faces).size !== faces.length
  ) {
    throw new Error('The wardrobe needs a 1080 × 1337 canvas and unique face IDs.');
  }

  const body = decode('base/body.png');
  const expectedBaseFiles = new Set(['body.png', ...faces.map((id) => `${id}.png`)]);
  for (const entry of fs.readdirSync(path.join(root, 'base'))) {
    if (entry.startsWith('.')) continue;
    if (!expectedBaseFiles.has(entry)) {
      throw new Error(`Orphaned base wardrobe file: ${path.join(root, 'base', entry)}`);
    }
  }

  const catalog = {
    body: cropped(body),
    faces: Object.fromEntries(faces.map((id) => [id, cropped(decode(`base/${id}.png`))])),
    defaults,
    groups: {},
  };

  for (const section of sections) {
    const list = groups[section];
    if (!Array.isArray(list)) {
      throw new Error(`Missing wardrobe section "${section}" in ${root}`);
    }
    const ids = new Set();
    catalog.groups[section] = list.map(({ id, label, face, named, hideHair, hideMouth, isBald, isHeadset }) => {
      if (!validId(id) || ids.has(id) || !label || (face != null && !faces.includes(face))) {
        throw new Error(`Invalid or duplicate wardrobe entry: ${section}/${id}`);
      }
      ids.add(id);
      const prefix = `${section}/${id}`;
      const partDir = path.join(root, prefix);
      for (const file of fs.readdirSync(partDir)) {
        if (file.startsWith('.')) continue;
        if (file !== 'art.png' && file !== 'thumbnail.png') {
          throw new Error(`Unexpected file in wardrobe part folder: ${path.join(partDir, file)}`);
        }
      }
      const entry = {
        id,
        label,
        art: cropped(decode(`${prefix}/art.png`)),
        thumb: data(read(`${prefix}/thumbnail.png`)),
      };
      if (face != null) entry.face = face;
      if (named) entry.named = true;
      if (hideHair) entry.hideHair = true;
      if (hideMouth) entry.hideMouth = true;
      if (isBald) entry.isBald = true;
      if (isHeadset) entry.isHeadset = true;
      return entry;
    });

    // Ensure no orphaned part folders exist on disk
    const sectionDir = path.join(root, section);
    if (fs.existsSync(sectionDir)) {
      for (const dirEntry of fs.readdirSync(sectionDir)) {
        if (dirEntry.startsWith('.')) continue;
        if (!ids.has(dirEntry)) {
          throw new Error(`Orphaned wardrobe part directory: ${path.join(sectionDir, dirEntry)}`);
        }
      }
    }

    for (const [profile, selection] of Object.entries(defaults)) {
      const value = selection[section];
      const canBeNull = optionalSections.has(section) && !(kit === 'female' && section === 'side');
      if (!ids.has(value) && !(canBeNull && value === null)) {
        throw new Error(`Replace the removed default ${section} in ${profile}.`);
      }
    }
  }

  const output = path.join(root, 'catalog.generated.json');
  const built = JSON.stringify(catalog) + '\n';
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(output, 'utf-8') !== built) {
      throw new Error('Run npm run assets:wardrobe to update the catalog.');
    }
  } else {
    fs.writeFileSync(output, built);
  }
}

function blendOver(dst, src) {
  for (let i = 0; i < dst.data.length; i += 4) {
    const sa = src.data[i + 3] / 255;
    if (sa === 0) continue;
    const da = dst.data[i + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) continue;
    dst.data[i] = Math.round((src.data[i] * sa + dst.data[i] * da * (1 - sa)) / outA);
    dst.data[i + 1] = Math.round((src.data[i + 1] * sa + dst.data[i + 1] * da * (1 - sa)) / outA);
    dst.data[i + 2] = Math.round((src.data[i + 2] * sa + dst.data[i + 2] * da * (1 - sa)) / outA);
    dst.data[i + 3] = Math.round(outA * 255);
  }
}

function downsampleHalf(src) {
  const w = Math.floor(src.width / 2);
  const h = Math.floor(src.height / 2);
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, aSum = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const idx = ((y * 2 + dy) * src.width + (x * 2 + dx)) * 4;
          const a = src.data[idx + 3];
          r += src.data[idx] * a;
          g += src.data[idx + 1] * a;
          b += src.data[idx + 2] * a;
          aSum += a;
        }
      }
      const oIdx = (y * w + x) * 4;
      const outA = Math.round(aSum / 4);
      out.data[oIdx + 3] = outA;
      if (aSum > 0) {
        out.data[oIdx] = Math.round(r / aSum);
        out.data[oIdx + 1] = Math.round(g / aSum);
        out.data[oIdx + 2] = Math.round(b / aSum);
      }
    }
  }
  return out;
}

function renderDefaultAvatar(root, manifest, kit, profileKey, outPath) {
  const selection = manifest.defaults[profileKey] || manifest.defaults.shortHair;
  const decode = (file) => PNG.sync.read(fs.readFileSync(path.join(root, file)));
  const canvas = new PNG({ width: manifest.width, height: manifest.height });
  const findEntry = (section) => {
    const id = selection[section];
    if (!id) return undefined;
    return manifest.groups[section].find((item) => item.id === id);
  };
  const side = findEntry('side');
  const hat = findEntry('hat');
  const shoe = findEntry('shoe');
  const bottom = findEntry('bottom');
  const top = findEntry('top');
  const outfit = findEntry('outfit');
  const bang = findEntry('bang');
  const blush = findEntry('blush');
  const mouth = findEntry('mouth');
  const brow = findEntry('brow');
  const eye = findEntry('eye');
  const accessory = findEntry('accessory');
  const hideHair = Boolean(hat && hat.hideHair);
  const hideMouth = Boolean(accessory && accessory.hideMouth);
  const faceId = (side && side.face) || manifest.faces[0];

  const layerFiles = kit === 'male'
    ? [
        !hideHair && side ? `side/${side.id}/art.png` : null,
        'base/body.png',
        shoe ? `shoe/${shoe.id}/art.png` : null,
        !outfit && bottom ? `bottom/${bottom.id}/art.png` : null,
        outfit ? `outfit/${outfit.id}/art.png` : top ? `top/${top.id}/art.png` : null,
        `base/${faceId}.png`,
        !hideHair && bang ? `bang/${bang.id}/art.png` : null,
        hat ? `hat/${hat.id}/art.png` : null,
        blush ? `blush/${blush.id}/art.png` : null,
        !hideMouth && mouth ? `mouth/${mouth.id}/art.png` : null,
        brow ? `brow/${brow.id}/art.png` : null,
        eye ? `eye/${eye.id}/art.png` : null,
        accessory ? `accessory/${accessory.id}/art.png` : null,
      ].filter(Boolean)
    : [
        side ? `side/${side.id}/art.png` : null,
        'base/body.png',
        shoe ? `shoe/${shoe.id}/art.png` : null,
        !outfit && bottom ? `bottom/${bottom.id}/art.png` : null,
        outfit ? `outfit/${outfit.id}/art.png` : top ? `top/${top.id}/art.png` : null,
        `base/${faceId}.png`,
        blush ? `blush/${blush.id}/art.png` : null,
        bang ? `bang/${bang.id}/art.png` : null,
        !hideMouth && mouth ? `mouth/${mouth.id}/art.png` : null,
        brow ? `brow/${brow.id}/art.png` : null,
        eye ? `eye/${eye.id}/art.png` : null,
        accessory ? `accessory/${accessory.id}/art.png` : null,
      ].filter(Boolean);

  for (const file of layerFiles) {
    blendOver(canvas, decode(file));
  }
  const encoded = encodeOptimizedPng(downsampleHalf(canvas));
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(outPath) || !fs.readFileSync(outPath).equals(encoded)) {
      throw new Error(`Run npm run assets:wardrobe to update ${path.relative(process.cwd(), outPath)}.`);
    }
  } else {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, encoded);
  }
}

const wardrobe = path.join(__dirname, '..', 'assets', 'wardrobe');
const defaultAvatarsDir = path.join(__dirname, '..', 'assets', 'design', 'avatars');
compileCatalog(wardrobe, 'female');
compileCatalog(path.join(wardrobe, 'male'), 'male');
renderDefaultAvatar(
  path.join(wardrobe, 'male'),
  JSON.parse(fs.readFileSync(path.join(wardrobe, 'male', 'manifest.json'), 'utf-8')),
  'male',
  'shortHair',
  path.join(defaultAvatarsDir, 'default-male.png'),
);
renderDefaultAvatar(
  wardrobe,
  JSON.parse(fs.readFileSync(path.join(wardrobe, 'manifest.json'), 'utf-8')),
  'female',
  'longHair',
  path.join(defaultAvatarsDir, 'default-female.png'),
);
