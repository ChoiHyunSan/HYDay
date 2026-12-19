const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { PNG } = require('pngjs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const url = process.env.APP_TEST_URL || 'http://127.0.0.1:4784/';
const output = process.env.WARDROBE_CAPTURES;
const kits = [
  {
    id: 'male',
    label: '남자',
    side: 'male-side-01',
    selectedBang: 'male-bang-02',
    firstOutfit: '전신 1',
    catalog: [
      ['머리', '앞머리', 9],  // 필수 9
      ['머리', '옆머리', 7],  // 필수 7
      ['의상', '상의', 15],     // 없음 + 14
      ['의상', '하의', 8],      // 없음 + 7
      ['의상', '전신', 7],      // 없음 + 6
      ['의상', '신발', 4],      // 없음 + 3
      ['의상', '악세사리', 7],  // 없음 + 6 (헤드셋·안경·삐에로코·군인베레모·대머리·숏컷)
      ['얼굴', '눈', 7],      // 필수 7
      ['얼굴', '눈썹', 4],    // 없음 + 3
      ['얼굴', '입', 8],      // 필수 8
      ['얼굴', '볼터치', 5],  // 없음 + 4
    ],
  },
  {
    id: 'female',
    label: '여자',
    side: 'side-01',
    selectedBang: 'bang-02',
    firstOutfit: '공주 드레스',
    catalog: [
      ['머리', '앞머리', 9],  // 필수 9
      ['머리', '옆머리', 19], // 필수 19
      ['의상', '상의', 13],     // 없음 + 12
      ['의상', '하의', 11],     // 없음 + 10
      ['의상', '전신', 9],      // 없음 + 8
      ['의상', '신발', 5],      // 없음 + 4
      ['의상', '악세사리', 8],  // 없음 + 7
      ['얼굴', '눈', 7],      // 필수 7
      ['얼굴', '눈썹', 4],    // 없음 + 3
      ['얼굴', '입', 10],     // 필수 10
      ['얼굴', '볼터치', 5],  // 없음 + 4
    ],
  },
];

async function layout(mannequin) {
  return mannequin.evaluate((element) => {
    const canvas = element.querySelector('[data-testid="studio-avatar-canvas"]');
    if (!canvas) return { width: element.clientWidth, height: element.clientHeight, hasCanvas: false, registered: false };
    const canvasRect = canvas.getBoundingClientRect();
    const images = [...canvas.querySelectorAll('img')];
    return {
      width: element.clientWidth,
      height: element.clientHeight,
      hasCanvas: true,
      registered:
        images.length >= 4 &&
        images.every((image) => {
          const rect = image.getBoundingClientRect();
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.left >= canvasRect.left - 1.5 &&
            rect.top >= canvasRect.top - 1.5 &&
            rect.right <= canvasRect.right + 1.5 &&
            rect.bottom <= canvasRect.bottom + 1.5
          );
        }),
    };
  });
}

async function run() {
  if (output) await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
  try {
    for (const viewport of [{ width: 393, height: 852 }, { width: 320, height: 568 }, { width: 568, height: 320 }]) {
      for (const kit of kits) await checkKit(browser, viewport, kit);
    }
  } finally {
    await browser.close();
  }
}

async function checkKit(browser, viewport, kit) {
  const page = await browser.newPage({ viewport, locale: 'ko-KR' });
  try {
    await page.goto(url);
    await page.getByRole('button', { name: '아바타 꾸미기', exact: true }).click();
    const sheet = page.getByRole('dialog');
    const mannequin = sheet.getByTestId('mannequin');
    const tab = (name) => sheet.getByRole('tab', { name, exact: true });
    const button = (name) => sheet.getByRole('button', { name, exact: true });
    const options = sheet.getByRole('radio');
    await mannequin.waitFor();
    await button(kit.label).click();

    const initial = await layout(mannequin);
    assert.equal(initial.hasCanvas, true);
    assert.ok(initial.registered);

    const tools = await Promise.all(
      ['되돌리기', '다시하기', '랜덤', '초기화', '코디 저장', '사진으로 보기'].map((name) => button(name).boundingBox()),
    );
    assert.ok(
      tools.every((bounds) => bounds && Math.abs(bounds.y - tools[0].y) < 2 && bounds.x >= 0 && bounds.x + bounds.width <= viewport.width + 1),
      'studio toolbar must stay on one row',
    );

    let checked = 0;
    for (const [mainTab, subTab, count] of kit.catalog) {
      await tab(mainTab).click();
      if (subTab) await tab(subTab).click();
      assert.equal(await options.count(), count, `${mainTab}/${subTab ?? 'root'}`);
      for (let index = 0; index < count; index++) {
        const option = options.nth(index);
        if ((await option.getAttribute('aria-disabled')) === 'true') continue;
        await option.click();
        await option.getByTestId('avatar-choice-selected').waitFor({ state: 'attached' });
        for (const control of [mannequin, button('코디 저장하기')]) {
          const bounds = await control.boundingBox();
          assert.ok(
            bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width + 1 && bounds.y + bounds.height <= viewport.height + 1,
            'preview or save button clipped',
          );
        }
        assert.deepEqual(await layout(mannequin), initial, `${mainTab}/${subTab ?? ''} #${index + 1} changed geometry`);
        checked++;
      }
      // Reset hiding sections after cycling so subsequent checks stay clean
      if (subTab === '전신' || subTab === '악세사리') {
        await options.first().click();
      }
    }

    // Non-destructive full outfit -> hidden dot & badge -> restore (no hidden status banner text)
    await tab('의상').click();
    await tab('전신').click();
    await sheet.getByRole('radio', { name: kit.firstOutfit, exact: true }).click();
    assert.equal(await sheet.getByTestId('wardrobe-hidden-status').count(), 0);
    await sheet.getByTestId('hidden-dot-top').waitFor();
    await tab('상의').click();
    await sheet.getByTestId('avatar-choice-hidden').waitFor();
    await tab('전신').click();
    await sheet.getByRole('radio', { name: '없음', exact: true }).click();
    assert.equal(await sheet.getByTestId('hidden-dot-top').count(), 0);

    // Non-destructive clown nose -> hides mouth -> restore
    await tab('의상').click();
    await tab('악세사리').click();
    await sheet.getByRole('radio', { name: '삐에로 코', exact: true }).click();
    await sheet.getByTestId('hidden-dot-face').waitFor();
    await tab('얼굴').click();
    await sheet.getByTestId('hidden-dot-mouth').waitFor();
    await tab('의상').click();
    await tab('악세사리').click();
    await sheet.getByRole('radio', { name: '없음', exact: true }).click();

    // Male merged accessory (hats/special hair inside accessory: hides hair, single-select with headset/glasses)
    if (kit.id === 'male') {
      await tab('의상').click();
      await tab('악세사리').click();
      await sheet.getByRole('radio', { name: '대머리', exact: true }).click();
      await sheet.getByTestId('hidden-dot-hair').waitFor();
      await sheet.getByRole('radio', { name: '헤드셋', exact: true }).click();
      assert.equal(await sheet.getByTestId('hidden-dot-hair').count(), 0);
      await sheet.getByRole('radio', { name: '없음', exact: true }).click();
    }

    // Undo / Redo / Reset
    await tab('얼굴').click();
    await tab('눈썹').click();
    await sheet.getByRole('radio', { name: '없음', exact: true }).click();
    await button('되돌리기').click();
    assert.equal(await sheet.getByRole('radio', { name: '없음', exact: true }).getByTestId('avatar-choice-selected').count(), 0);
    await button('다시하기').click();
    assert.equal(await sheet.getByRole('radio', { name: '없음', exact: true }).getByTestId('avatar-choice-selected').count(), 1);
    await button('초기화').click();
    await tab('머리').click();
    await tab('앞머리').click();
    await sheet.getByRole('radio', { name: '앞머리 2', exact: true }).click();

    // Saved outfits + Photo preview PNG (1080x555)
    if (viewport.width === 393) {
      await button('코디 저장').click();
      await sheet.getByTestId('saved-outfit-0').waitFor();

      await button('사진으로 보기').click();
      const previewImg = page.getByTestId('couple-photo-preview-img');
      await previewImg.waitFor();
      const src = await previewImg.getAttribute('src');
      assert.ok(src && src.startsWith('data:image/png;base64,'), 'photo preview must render PNG data URI');
      const pngBytes = Buffer.from(src.replace(/^data:image\/png;base64,/, ''), 'base64');
      const rendered = PNG.sync.read(pngBytes);
      assert.equal(rendered.width, 1080);
      assert.equal(rendered.height, 555);
      if (output) await fs.writeFile(path.join(output, `studio-${kit.id}-export.png`), pngBytes);
      await page.getByRole('button', { name: '사진 미리보기 닫기', exact: true }).click();
    }

    if (output) {
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.screenshot({ path: path.join(output, `studio-${kit.id}-${viewport.width}.png`), animations: 'disabled' });
    }

    await button('코디 저장하기').click();
    await sheet.waitFor({ state: 'hidden' });
    await page.reload();
    await page.getByRole('button', { name: '아바타 꾸미기', exact: true }).click();
    await button(kit.label).click();
    await sheet.getByRole('radio', { name: '앞머리 2', exact: true }).getByTestId('avatar-choice-selected').waitFor({ state: 'attached' });
    if (viewport.width === 393) {
      await sheet.getByTestId('saved-outfit-0').waitFor();
    }

    console.log(`${viewport.width} × ${viewport.height} · ${kit.label} · ${checked} wardrobe choices checked`);
  } finally {
    await page.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
