const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { PNG } = require('pngjs');

const url = process.env.APP_TEST_URL || 'http://127.0.0.1:4784/';
const captures = process.env.COUPLE_CANVAS_DIR;
const standard = { width: 393, height: 852 };
const sizes = process.env.COUPLE_STANDARD_ONLY === '1'
  ? [standard]
  : [standard, { width: 320, height: 568 }, { width: 568, height: 320 }, { width: 820, height: 1180 }];

async function verify(browser, viewport, capture) {
  const context = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: true });
  const page = await context.newPage();
  await page.clock.setSystemTime(new Date('2026-12-09T12:00:00+09:00'));
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const button = (label) => page.getByRole('button', { name: label, exact: true });
  const tab = (label) => page.getByRole('tab', { name: label, exact: true });
  const text = (label) => page.getByText(label, { exact: true });
  const field = (label) => page.getByRole('textbox', { name: label, exact: true });
  const dialog = page.getByRole('dialog');
  const close = () => dialog.getByRole('button', { name: '닫기', exact: true }).click();
  const shot = async (name) => {
    if (!capture) return;
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (image) => image.decode().catch(() => {})));
    });
    await page.screenshot({ path: path.join(captures, `${name}.png`), animations: 'disabled' });
  };

  try {
    if (viewport === standard) {
      let releaseFonts;
      const fontsHeld = new Promise((resolve) => { releaseFonts = resolve; });
      const fonts = /\.(?:otf|ttf|woff2)(?:\?|$)/;
      await page.route(fonts, async (route) => {
        await fontsHeld;
        await route.continue();
      });
      const endingImage = /\/startup\/launch-ending\.[^/]+\.webp$/;
      const endingHeld = Promise.withResolvers();
      await page.route(endingImage, async (route) => {
        await endingHeld.promise;
        await route.continue();
      });
      const startup = page.getByRole('progressbar', { name: '하이데이 불러오는 중' });
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await startup.waitFor();
        const imageSize = (name) => startup.locator(`img[src*="launch-${name}"]`).first().evaluate(async (image) => {
          await image.decode();
          return [image.naturalWidth, image.naturalHeight];
        });
        assert.deepEqual(await imageSize('opening'), [1080, 1920]);
        assert.equal(await startup.evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(255, 255, 255)');
        const animation = startup.getByTestId('startup-animation');
        await animation.waitFor();
        assert.deepEqual(await Promise.all([imageSize('characters'), imageSize('caption')]), [[2592, 2064], [1740, 340]]);
        assert.equal(await startup.locator('video, audio').count(), 0);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await animation.waitFor({ state: 'detached' });
        const endingRequested = page.waitForRequest(endingImage);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await animation.waitFor();
        await endingRequested;
        assert.equal(await animation.count(), 1);
        assert.equal(await animation.evaluate((element) => getComputedStyle(element).opacity), '1');
        assert.deepEqual(await imageSize('opening'), [1080, 1920]);
        endingHeld.resolve();
        assert.deepEqual(await imageSize('ending'), [1080, 1920]);
        await animation.waitFor({ state: 'detached' });
      } finally {
        endingHeld.resolve();
        releaseFonts();
      }
      await startup.waitFor({ state: 'hidden' });
      await page.unroute(fonts);
      await page.unroute(endingImage);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    } else {
      await page.goto(url);
    }
    await button('함께한 날 편집').waitFor();
    assert.deepEqual(
      await page.getByRole('tab').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label'))),
      ['홈', '캘린더', '메모', '데이로그'],
    );
    assert.equal(await tab('홈').getAttribute('aria-selected'), 'true');
    const navigation = page.getByTestId('bottom-navigation');
    const navigationBox = await navigation.boundingBox();
    const homeTabBox = await tab('홈').boundingBox();
    const activeIcon = page.getByTestId('active-tab-icon');
    const selectedIcon = await activeIcon.boundingBox();
    const expectedPillWidth = viewport.width < 350 ? 60 : 70;
    const expectedPillHeight = viewport.width < 350 ? 46 : 48;
    assert.ok(navigationBox && navigationBox.x >= 18 && navigationBox.width <= 355);
    assert.ok(
      homeTabBox &&
        selectedIcon &&
        Math.abs(selectedIcon.width - expectedPillWidth) <= 1 &&
        Math.abs(selectedIcon.height - expectedPillHeight) <= 1 &&
        selectedIcon.width > selectedIcon.height,
    );
    const assertPillHighlight = async (color) => {
      const image = PNG.sync.read(await activeIcon.screenshot({ scale: 'css' }));
      const pixel = (x, y) => [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 3)];
      const midX = Math.floor(image.width / 2);
      const midY = Math.floor(image.height / 2);
      assert.deepEqual(pixel(midX, 4), color);
      assert.deepEqual(pixel(8, midY), color);
      assert.deepEqual(pixel(image.width - 9, midY), color);
      for (const [x, y] of [[1, 1], [image.width - 2, 1], [1, image.height - 2], [image.width - 2, image.height - 2]]) {
        assert.notDeepEqual(pixel(x, y), color, 'Highlight color must stay out of the rounded corners');
      }
      // Verify the icon glyph itself renders ABOVE the SVG pill (not buried underneath)
      let glyphPixels = 0;
      for (let y = midY - 12; y <= midY + 12; y++) {
        for (let x = midX - 12; x <= midX + 12; x++) {
          const [r, g, b] = pixel(x, y);
          if (Math.abs(r - color[0]) + Math.abs(g - color[1]) + Math.abs(b - color[2]) > 80) {
            glyphPixels++;
          }
        }
      }
      assert.ok(glyphPixels >= 30, `Active tab icon glyph must be visible above highlight pill (got ${glyphPixels} px)`);
    };
    await assertPillHighlight([255, 240, 246]);
    await page.mouse.move(homeTabBox.x + homeTabBox.width / 2, homeTabBox.y + homeTabBox.height / 2);
    await page.mouse.down();
    try {
      await activeIcon.locator('rect[fill="#f8dbe7" i]').waitFor();
      await assertPillHighlight([248, 219, 231]);
    } finally {
      await page.mouse.up();
    }

    const simulatedInset = await page.addStyleTag({
      content: 'body > [style*="safe-area-inset-bottom"] { padding-bottom: 24px !important; }',
    });
    await page.waitForFunction(() => {
      const dock = document.querySelector('[data-testid="bottom-navigation"]').getBoundingClientRect();
      return Math.abs(window.innerHeight - dock.bottom - 36) < 1;
    });
    const contentBox = await page.getByTestId('tab-content-area').boundingBox();
    assert.ok(contentBox && Math.abs(contentBox.y + contentBox.height - viewport.height) < 1);
    const dockStyle = await navigation.evaluate((node) => {
      const { backgroundColor, borderRadius } = getComputedStyle(node);
      return { backgroundColor, borderRadius };
    });
    assert.deepEqual(dockStyle, { backgroundColor: 'rgb(255, 255, 255)', borderRadius: '31px' });
    await simulatedInset.evaluate((node) => node.remove());
    await page.waitForFunction(() => {
      const dock = document.querySelector('[data-testid="bottom-navigation"]').getBoundingClientRect();
      return Math.abs(window.innerHeight - dock.bottom - 12) < 1;
    });

    // Verify full-bleed straight-edged home stage + speech bubble overlapping top of background
    const homeStage = page.getByTestId('home-couple-stage');
    const stageBox = await homeStage.boundingBox();
    const bubbleBox = await button('말풍선 한마디 편집').boundingBox();
    const stageRadius = await homeStage.evaluate((node) => getComputedStyle(node).borderRadius);
    assert.equal(stageRadius, '0px', 'Home background stage must have no rounded corners');
    if (viewport.width < 560) {
      assert.ok(
        stageBox && stageBox.x <= 1 && Math.abs(stageBox.width - viewport.width) <= 2,
        `Home background stage must span full width (got x=${stageBox?.x}, w=${stageBox?.width}, vp=${viewport.width})`,
      );
    }
    assert.ok(
      stageBox && bubbleBox && bubbleBox.y + bubbleBox.height > stageBox.y && bubbleBox.y + bubbleBox.height < stageBox.y + stageBox.height * 0.45,
      'Speech bubble must overlap the upper area of the home background stage',
    );
    // Real touch input must trigger refresh, with short movement ignored.
    const ddayBeforePull = await button('함께한 날 편집').boundingBox();
    assert.ok(ddayBeforePull);
    const pullX = Math.round(viewport.width * 0.5);
    const pullStartY = Math.round(ddayBeforePull.y + 30);
    const touchSession = await context.newCDPSession(page);
    const refreshLoader = page.getByTestId('pull-to-refresh-loading');
    const touch = (type, dy = 0) => touchSession.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' || type === 'touchCancel'
        ? [] : [{ x: pullX, y: pullStartY + dy, id: 0 }],
    });
    const pull = async (distance, end = 'touchEnd') => {
      await touch('touchStart');
      for (let step = 1; step <= 10; step += 1) {
        await touch('touchMove', distance * step / 10);
      }
      if (distance >= 100) {
        const ddayDuringPull = await button('함께한 날 편집').boundingBox();
        assert.ok(ddayDuringPull && ddayDuringPull.y > ddayBeforePull.y + 25, 'PullToRefresh should physically translate content downward');
      }
      await touch(end);
    };
    await pull(30);
    await page.waitForTimeout(300);
    assert.equal(await refreshLoader.count(), 0, 'A short pull must not refresh');
    await pull(110, 'touchCancel');
    await page.waitForTimeout(300);
    assert.equal(await refreshLoader.count(), 0, 'A canceled pull must not refresh');
    await pull(100);
    await refreshLoader.waitFor({ state: 'visible' });
    await refreshLoader.waitFor({ state: 'hidden' });
    await touchSession.detach();
    await page.waitForTimeout(300);
    const ddayAfterPull = await button('함께한 날 편집').boundingBox();
    assert.ok(
      ddayAfterPull && Math.abs(ddayAfterPull.y - ddayBeforePull.y) < 3,
      `PullToRefresh should spring content cleanly back to top (before=${ddayBeforePull.y}, after=${ddayAfterPull?.y})`,
    );
    await shot('01-home');

    // Speech bubble edit (v7 help callout + short text keeps intact bubble shape, then full 20-char cap check)
    await button('말풍선 한마디 편집').click();
    await dialog.getByRole('heading', { name: '말풍선 한마디', exact: true }).waitFor();
    await dialog.getByText('말풍선 한마디란?', { exact: true }).waitFor();
    await dialog.getByRole('textbox').fill('응');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await text('응').waitFor();
    const shortBubbleBox = await button('말풍선 한마디 편집').boundingBox();
    assert.ok(shortBubbleBox && shortBubbleBox.width >= 94, 'Short speech bubble must preserve minimum width without breaking shape');
    await button('말풍선 한마디 편집').click();
    await dialog.getByRole('textbox').fill('오늘도 데이투와 함께!');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await text('오늘도 데이투와 함께!').waitFor();

    // Home settings popover + Widget font size (test) live stepper + Drag & Drop reorder + Resize
    assert.equal(await button('메모 전체 보기').count(), 0, 'Home memo widgets must not render top-right memo board buttons');
    const quickMemoBefore = await button('빠른 메모').boundingBox();
    const movieTitleBeforeSize = await page.getByTestId('memo-title-memo-movies').evaluate((el) => parseFloat(getComputedStyle(el.querySelector('div') || el).fontSize));
    assert.equal(movieTitleBeforeSize, 14.5, 'Default home widget title font size should use the +2 baseline (14.5px)');
    const assertPopoverStacking = async () => {
      const layers = await page.evaluate(() => {
        const body = document.querySelector('[data-testid="tab-content-area"]');
        const nav = document.querySelector('[data-testid="bottom-navigation"]')?.parentElement;
        const popover = document.querySelector('[data-testid="popover-overlay-layer"]');
        const z = (el) => (el ? Number(getComputedStyle(el).zIndex) || 0 : -1);
        return { body: z(body), nav: z(nav), popover: z(popover) };
      });
      assert.ok(
        layers.body < layers.nav && layers.nav < layers.popover,
        `Stacking order must keep body < bottom-nav < popover (got ${JSON.stringify(layers)})`,
      );
    };

    await button('홈 설정').click();
    await text('순서·크기 조절 및 위젯을 삭제해요.').waitFor();
    await assertPopoverStacking();
    await shot('02-home-settings');
    await button('위젯 글자 크게').click();
    await text('크게 (+1)').waitFor();
    const movieTitleLargerSize = await page.getByTestId('memo-title-memo-movies').evaluate((el) => parseFloat(getComputedStyle(el.querySelector('div') || el).fontSize));
    assert.ok(movieTitleLargerSize > movieTitleBeforeSize, `Widget font size should grow live (before=${movieTitleBeforeSize}, after=${movieTitleLargerSize})`);
    await page.getByTestId('widget-font-size-value').click();
    await text('기본 (0)').waitFor();
    await page.getByText('위젯 편집', { exact: true }).click();
    await page.getByTestId('edit-mode-confirm').waitFor();
    await page.getByTestId('delete-widget-memo-movies').waitFor();
    await page.getByTestId('resize-border-memo-sauce').waitFor();
    await shot('02b-home-edit-mode');
    const quickMemoDuring = await button('빠른 메모').boundingBox();
    assert.ok(quickMemoBefore && quickMemoDuring);
    assert.ok(Math.abs(quickMemoDuring.width - quickMemoBefore.width) < 4, '빠른 메모 width should stay stable in unified edit mode');
    const firstDrag = page.getByTestId('draggable-memo-memo-movies');
    const secondDrag = page.getByTestId('draggable-memo-memo-sauce');
    await secondDrag.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const firstBox = await firstDrag.boundingBox();
    const secondBox = await secondDrag.boundingBox();
    assert.ok(firstBox && secondBox);
    if (firstBox.y >= 0 && firstBox.y + firstBox.height <= viewport.height - 54 && secondBox.y >= 0 && secondBox.y + secondBox.height <= viewport.height - 54) {
      await page.mouse.move(secondBox.x + secondBox.width / 2, secondBox.y + secondBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(firstBox.x + firstBox.width / 2, firstBox.y + firstBox.height / 2, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(120);
      const secondAfter = await secondDrag.boundingBox();
      assert.ok(secondAfter);
      if (viewport.width >= 330) {
        assert.ok(Math.abs(secondAfter.x - firstBox.x) < 12, 'Dragged memo should swap columns cleanly on Home');
      }
    }
    // Corner resize handle drag inside the same unified edit mode (snaps 46 / 100 / 154)
    const homeResizeHandle = page.getByTestId('resize-border-memo-sauce');
    await homeResizeHandle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const hrBefore = await homeResizeHandle.boundingBox();
    assert.ok(hrBefore);
    const homeDragDy = hrBefore.y + 65 > viewport.height - 96 ? -65 : 65;
    await page.mouse.move(hrBefore.x + hrBefore.width / 2, hrBefore.y + hrBefore.height / 2);
    await page.mouse.down();
    await page.mouse.move(hrBefore.x + hrBefore.width / 2, hrBefore.y + hrBefore.height / 2 + homeDragDy, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const hrAfter = await homeResizeHandle.boundingBox();
    assert.ok(hrAfter && Math.abs(hrAfter.y - hrBefore.y) > 30, 'Home widget bottom-right corner handle drag should resize height');
    await page.getByTestId('edit-mode-confirm').click();

    // Long-press enters unified jiggle edit mode (drag + corner resize + delete button all active at once)
    const sauceTitle = page.getByTestId('memo-title-memo-sauce');
    await sauceTitle.scrollIntoViewIfNeeded();
    const sauceBox = await sauceTitle.boundingBox();
    assert.ok(sauceBox);
    await page.mouse.move(sauceBox.x + sauceBox.width / 2, sauceBox.y + sauceBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(540);
    await page.mouse.up();
    await page.getByTestId('edit-mode-confirm').waitFor();
    await firstDrag.waitFor();
    await page.getByTestId('delete-widget-memo-sauce').waitFor();
    await homeResizeHandle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const combinedHomeBefore = await secondDrag.boundingBox();
    await homeResizeHandle.click({ force: true });
    const combinedHomeAfter = await secondDrag.boundingBox();
    assert.ok(combinedHomeBefore && combinedHomeAfter && combinedHomeBefore.height !== combinedHomeAfter.height);
    await page.getByTestId('edit-mode-confirm').click();

    // Feed sort popover (Figma 홈 3) & unified DaylogFeedCard parity on Home feed (no moods, no '코멘트 남기기', no PhotoDetail nav)
    assert.equal(await page.getByRole('button', { name: '좋아요', exact: true }).count(), 0);
    assert.equal(await page.getByText('코멘트 남기기', { exact: false }).count(), 0);
    const nextPhotoBtn = button('다음 사진').first();
    await nextPhotoBtn.scrollIntoViewIfNeeded();
    await nextPhotoBtn.click();
    await button('이전 사진').first().waitFor();
    await button('이전 사진').first().click();
    // Home -더보기 opens Comments sheet directly without navigating to PhotoDetail('기록')
    await button('댓글 3개 전체 보기').first().click();
    const homeCommentDialog = page.getByRole('dialog').last();
    await homeCommentDialog.getByRole('heading', { name: '댓글', exact: true }).waitFor();
    assert.equal(await page.getByRole('heading', { name: '기록', exact: true }).count(), 0);
    await homeCommentDialog.getByRole('button', { name: '닫기', exact: true }).click();
    await button('데이로그 정렬').scrollIntoViewIfNeeded();
    const firstFeedBeforeSort = await page.getByTestId('home-daylog').first().boundingBox();
    await button('데이로그 정렬').click();
    await page.getByTestId('home-sort-popover').waitFor();
    await text('추억이 무작위로 섞여요').waitFor();
    await assertPopoverStacking();
    const firstFeedDuringSort = await page.getByTestId('home-daylog').first().boundingBox();
    assert.ok(
      firstFeedBeforeSort && firstFeedDuringSort && Math.abs(firstFeedDuringSort.y - firstFeedBeforeSort.y) <= 1,
      `Sort popover must float above feed without shifting layout (before=${firstFeedBeforeSort?.y}, during=${firstFeedDuringSort?.y})`,
    );
    await shot('03-home-sort');
    await page.getByText('랜덤순', { exact: true }).click();
    assert.match(await button('데이로그 정렬').innerText(), /랜덤순/);
    await button('데이로그 정렬').click();
    await page.getByText('최신순', { exact: true }).last().click();

    // D-day edit + Milestones viewer (library-6.fig ♡ 기념일 확인하기; header Check saves, no bottom 저장 button)
    await button('함께한 날 편집').click();
    assert.equal(await dialog.getByRole('button', { name: '저장', exact: true }).count(), 0);
    await field('우리 이름').fill('현산 ❤️ 기연');
    await dialog.getByRole('button', { name: '기념일 확인하기', exact: true }).click();
    await dialog.getByRole('heading', { name: '기념일 확인하기', exact: true }).waitFor();
    await dialog.getByText('함께한 지 1000일').waitFor();
    await dialog.getByText('5주년').waitFor();
    await dialog.getByRole('button', { name: '닫기', exact: true }).click();
    await dialog.getByRole('button', { name: '디데이 저장', exact: true }).click();

    // Home Profile popover (no 파트너 데이로그 navigation; includes 파트너 초대 when unconnected + 프로필 설정)
    await button('내 프로필').click();
    await text('이름과 내 캐릭터(남자·여자)를 설정해요.').waitFor();
    assert.equal(await page.getByText('파트너 데이로그', { exact: true }).count(), 0, '파트너 데이로그 option must be removed');
    await text('파트너 초대').waitFor();
    await assertPopoverStacking();
    await shot('02d-home-profile-popover');
    await page.getByText('파트너 초대', { exact: true }).click();
    await dialog.getByRole('heading', { name: '파트너 초대', exact: true }).waitFor();
    await close();
    await button('내 프로필').click();
    await page.getByText('프로필 설정', { exact: true }).click();
    await dialog.getByRole('heading', { name: '내 프로필', exact: true }).waitFor();
    await dialog.getByRole('radio', { name: '남자 캐릭터', exact: true }).waitFor();
    await dialog.getByRole('radio', { name: '여자 캐릭터', exact: true }).waitFor();
    const nameSheetBox = await dialog.boundingBox();
    assert.ok(nameSheetBox && nameSheetBox.height >= 220, 'NameEditor sheet should not collapse');
    await close();
    await button('내 프로필').click();
    await page.getByText('상징 색상 변경', { exact: true }).click();
    await dialog.getByRole('heading', { name: '색상 선택', exact: true }).waitFor();
    const colorSheetBox = await dialog.boundingBox();
    assert.ok(colorSheetBox && colorSheetBox.height >= 240, 'SymbolColorEditor sheet should not collapse');
    assert.equal(await dialog.getByRole('radio', { name: '파트너 보라색', exact: true }).getAttribute('aria-disabled'), 'true');
    assert.equal(await dialog.getByRole('radio', { name: '나 보라색', exact: true }).getAttribute('aria-disabled'), 'true');
    await shot('13-symbol-colors');
    await close();

    // Unified Memo Editor (v6 bottom 3-button pill bar keeps focus/keyboard open, overlay palette, title-only color)
    await button('빠른 메모').click();
    const pinSwitch = dialog.getByRole('switch', { name: '홈탭 즐겨찾기', exact: true });
    await pinSwitch.waitFor();
    assert.equal(await pinSwitch.isChecked(), true);
    await close();
    await dialog.waitFor({ state: 'hidden' });
    await button('빠른 메모').click();
    const titleField = field('제목');
    const bodyField = field('내용');
    await titleField.fill('주말 메모');
    await bodyField.fill('다음에 가 볼 카페 정리하기');
    await bodyField.focus();
    assert.equal(await dialog.getByRole('button', { name: '굵게', exact: true }).count(), 0);
    const titleBeforePalette = await titleField.boundingBox();
    await dialog.getByRole('button', { name: '위젯 배경 색상', exact: true }).click();
    await dialog.getByRole('radio', { name: '위젯 배경 화이트', exact: true }).waitFor();
    const stillFocused = await bodyField.evaluate((el) => document.activeElement === el);
    assert.equal(stillFocused, true, 'Tapping bottom memo toolbar must keep keyboard/input focus open');
    const titleDuringPalette = await titleField.boundingBox();
    assert.ok(
      titleBeforePalette && titleDuringPalette && Math.abs(titleDuringPalette.y - titleBeforePalette.y) < 2,
      'Opening color palette overlay must not shift editor UI',
    );
    await dialog.getByRole('radio', { name: '위젯 배경 크림', exact: true }).click();
    await dialog.getByRole('button', { name: '글씨 색상', exact: true }).click();
    await dialog.getByRole('radio', { name: '글씨 색상 기본', exact: true }).waitFor();
    await shot('04-memo-editor');
    await dialog.getByRole('radio', { name: '글씨 색상 레드', exact: true }).click();
    const bodyTextColor = await bodyField.evaluate((el) => getComputedStyle(el).color);
    const titleTextColor = await titleField.evaluate((el) => getComputedStyle(el).color);
    assert.equal(bodyTextColor, 'rgb(0, 0, 0)', 'Memo body text must stay fixed black');
    assert.equal(titleTextColor, 'rgb(170, 65, 65)', 'Memo title text must apply selected color');
    await dialog.getByRole('button', { name: '메모 저장', exact: true }).click();
    await button('주말 메모 메모 열기').waitFor();

    // Memo Board hides stars until 홈탭 설정 is active.
    await tab('메모').click();
    await page.getByRole('heading', { name: '메모', exact: true }).waitFor();
    await shot('05-memo-board');
    assert.equal(await button('주말 메모 홈에 표시').count(), 0, 'Stars must be hidden in normal Memo Board view');
    // Custom category add & filter check
    await button('카테고리 추가').click();
    await field('새 카테고리 이름').fill('여행');
    await button('카테고리 저장').click();
    await button('여행 카테고리').waitFor();
    await button('전체 카테고리').click();

    // Open gear menu -> 홈탭 설정 shows stars & bottom-center confirm button
    await button('메모 위젯 설정').click();
    await text('순서·크기 조절 및 위젯을 삭제해요.').waitFor();
    await assertPopoverStacking();
    await shot('06-memo-board-menu');
    await page.getByText('홈탭 설정', { exact: true }).click();
    await page.getByTestId('edit-mode-confirm').waitFor();
    await button('주말 메모 홈 표시 해제').click();
    await button('주말 메모 홈에 표시').click();
    await button('주말 메모 홈 표시 해제').waitFor();

    // Collapsed 46px card in 홈탭 설정 mode: star must not overlap title
    const bucketStar = button('💪 버킷리스트 홈에 표시');
    const bucketTitle = page.getByTestId('memo-title-memo-bucket');
    await bucketStar.scrollIntoViewIfNeeded();
    const [bStarBox, bTitleBox] = await Promise.all([bucketStar.boundingBox(), bucketTitle.boundingBox()]);
    assert.ok(bStarBox && bTitleBox, 'collapsed memo star/title must have bounding boxes');
    assert.ok(bTitleBox.x + bTitleBox.width <= bStarBox.x + 1, 'collapsed memo title must not overlap star');
    await bucketStar.click();
    await button('💪 버킷리스트 홈 표시 해제').waitFor();
    await button('💪 버킷리스트 홈 표시 해제').click();

    // Long body card in 홈탭 설정 mode: star footer sits below body text
    const routineStar = button('헬스 루틴 🏋️ 홈에 표시');
    const routineBody = page.getByTestId('memo-body-memo-routine');
    await routineStar.scrollIntoViewIfNeeded();
    const [rStarBox, rBodyBox] = await Promise.all([routineStar.boundingBox(), routineBody.boundingBox()]);
    assert.ok(rStarBox && rBodyBox, 'long-body memo star & body must have bounding boxes');
    assert.ok(rStarBox.y >= rBodyBox.y + rBodyBox.height - 1, 'long-body memo star must sit below body text');
    await page.getByTestId('edit-mode-confirm').click();
    assert.equal(await button('주말 메모 홈에 표시').count(), 0, 'Stars must hide after exiting 홈탭 설정');

    // Unified Memo Board widget edit mode (reorder + corner resize + delete badge simultaneously)
    await button('메모 위젯 설정').click();
    await page.getByText('위젯 편집', { exact: true }).click();
    await page.getByTestId('edit-mode-confirm').waitFor();
    const boardDragA = page.getByTestId('draggable-memo-memo-movies');
    const boardDragB = page.getByTestId('draggable-memo-memo-sauce');
    await boardDragB.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const baBox = await boardDragA.boundingBox();
    const bbBox = await boardDragB.boundingBox();
    assert.ok(baBox && bbBox);
    if (baBox.y >= 48 && bbBox.y >= 48 && bbBox.y + bbBox.height <= viewport.height - 54) {
      await page.mouse.move(bbBox.x + bbBox.width / 2, bbBox.y + bbBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(baBox.x + baBox.width / 2, baBox.y + baBox.height / 2, { steps: 10 });
      await page.mouse.up();
    }
    const borderHandle = page.getByLabel('주말 메모 크기 조절', { exact: true });
    await borderHandle.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const hBox = await borderHandle.boundingBox();
    assert.ok(hBox);
    const boardDragDy = hBox.y + 65 > viewport.height - 64 ? -65 : 65;
    await page.mouse.move(hBox.x + hBox.width / 2, hBox.y + hBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(hBox.x + hBox.width / 2, hBox.y + hBox.height / 2 + boardDragDy, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const hBoxAfter = await borderHandle.boundingBox();
    assert.ok(hBoxAfter && Math.abs(hBoxAfter.y - hBox.y) > 30, 'Memo board widget bottom-right corner drag should resize height');
    await page.getByTestId('edit-mode-confirm').click();

    const weekendTitle = button('주말 메모 메모 열기');
    await weekendTitle.scrollIntoViewIfNeeded();
    const weekendBox = await weekendTitle.boundingBox();
    assert.ok(weekendBox);
    await page.mouse.move(weekendBox.x + weekendBox.width / 2, weekendBox.y + weekendBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(540);
    await page.mouse.up();
    await boardDragA.waitFor();
    await borderHandle.waitFor();
    await page.getByTestId('edit-mode-confirm').click();

    // A checklist-only card is editable from its label, and the circle toggles independently.
    await button('메모 추가').click();
    await pinSwitch.waitFor();
    assert.equal(await pinSwitch.isChecked(), false);
    await pinSwitch.click();
    await dialog.getByRole('button', { name: '체크리스트 형식', exact: true }).click();
    await field('체크 항목 1').fill('제목 없는 장보기');
    await dialog.getByRole('button', { name: '메모 저장', exact: true }).click();
    for (const location of ['메모', '홈']) {
      await tab(location).click();
      const checklistItem = text('제목 없는 장보기');
      await checklistItem.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const labelBox = await checklistItem.boundingBox();
      assert.ok(labelBox);
      await page.mouse.click(labelBox.x + labelBox.width / 2, labelBox.y + labelBox.height / 2);
      await dialog.getByRole('heading', { name: '메모 편집', exact: true }).waitFor();
      assert.equal(await field('제목').inputValue(), '');
      await close();
      await dialog.waitFor({ state: 'hidden' });
      const checkbox = page.getByRole('checkbox', { name: '제목 없는 장보기', exact: true });
      const checked = await checkbox.getAttribute('aria-checked');
      await checkbox.click();
      assert.notEqual(await checkbox.getAttribute('aria-checked'), checked);
      assert.equal(await dialog.count(), 0);
    }

    // Calendar: single-line "2026년 12월", auto milestone "♥ 200일" on Dec 29, date stickers, & ScheduleEditor (기타 + color + checklist)
    await tab('캘린더').click();
    await button('연도와 월 선택').waitFor();
    assert.match(await page.getByTestId('calendar-month-title').textContent(), /2026년\s*12월/);
    await page.getByTestId('calendar-milestone-2026-12-29').waitFor();
    await page.getByTestId('calendar-sticker-2026-12-09').waitFor();
    const osakaWeek2 = page.getByRole('button', { name: '일본 오사카 여행 일정 열기', exact: true }).last();
    const dinnerTape = page.getByRole('button', { name: '회식 일정 열기', exact: true }).first();
    if (await dinnerTape.count() > 0 && await osakaWeek2.count() > 0) {
      const [osakaBox, dinnerBox] = await Promise.all([osakaWeek2.boundingBox(), dinnerTape.boundingBox()]);
      if (osakaBox && dinnerBox && Math.abs(osakaBox.y - dinnerBox.y) < 30) {
        assert.ok(
          Math.abs(osakaBox.x - dinnerBox.x) <= 1.5,
          `Week-continuation tape must align flush with single-day tape (osaka=${osakaBox.x}, dinner=${dinnerBox.x})`,
        );
      }
    }
    await shot('07-calendar');
    // Calendar gear opens Home-style white compact popover above bottom navigation
    await button('설정').click();
    await text('우리 이름과 처음 만난 날을 변경해요.').waitFor();
    await assertPopoverStacking();
    await shot('07b-calendar-settings');
    await button('설정').click();
    // Calendar 6 compressed view: tapping a date WITH schedules compresses grid & shows bottom agenda sheet
    const isPortrait = viewport.width < 620 && !(viewport.width >= 480 && viewport.width > viewport.height);
    await button('2026-12-05').click({ position: { x: 12, y: 12 } });
    await button('익선동 데이트💗').waitFor();
    if (isPortrait) {
      await page.getByTestId('calendar-agenda-sheet').waitFor();
      await page.getByTestId('calendar-compact-markers').first().waitFor();
      await shot('07c-calendar-compressed');
      await button('선택일 일정 닫기').click();
      assert.equal(await page.getByTestId('calendar-agenda-sheet').count(), 0);
    } else {
      await button('선택일 일정 닫기').click();
    }
    // Tapping an empty date selects without compressing; add a sticker to 2026-12-08
    await button('2026-12-08').click({ position: { x: 12, y: 12 } });
    assert.equal(await page.getByTestId('calendar-agenda-sheet').count(), 0);
    await page.getByTestId('calendar-sticker-fab').click();
    await dialog.getByTestId('calendar-sticker-picker').waitFor();
    await dialog.getByRole('radio', { name: '케이크 스티커', exact: true }).click();
    await page.getByTestId('calendar-sticker-2026-12-08').waitFor();
    // Add an '기타' schedule with custom palette color + checklist items
    await button('일정 추가').click();
    const schedBox = await dialog.boundingBox();
    assert.ok(schedBox && schedBox.height >= 240, 'ScheduleEditor sheet should not collapse');
    await field('일정 이름').fill('검증용 저녁 약속');
    await dialog.getByRole('button', { name: '기타', exact: true }).click();
    await dialog.getByTestId('other-schedule-color-picker').waitFor();
    await dialog.getByRole('radio', { name: '기타 하늘색', exact: true }).click();
    await dialog.getByRole('button', { name: '일정 체크 항목 추가', exact: true }).click();
    await dialog.getByRole('textbox', { name: '일정 체크 항목 1', exact: true }).fill('식당 예약 확인');
    await shot('08-schedule-editor');
    await dialog.getByRole('button', { name: '일정 저장', exact: true }).click();

    // Drag across calendar dates (2026-12-15 -> 2026-12-18): month must stay 2026년 12월 and ScheduleEditor opens with 26.12.15 ~ 26.12.18
    const dragStartCell = button('2026-12-15');
    const dragEndCell = button('2026-12-18');
    await dragStartCell.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(80);
    const [dStartBox, dEndBox] = await Promise.all([dragStartCell.boundingBox(), dragEndCell.boundingBox()]);
    assert.ok(dStartBox && dEndBox, 'drag start/end calendar cells must have bounding boxes');
    await page.mouse.move(dStartBox.x + dStartBox.width / 2, dStartBox.y + 14);
    await page.mouse.down();
    await page.mouse.move(dEndBox.x + dEndBox.width / 2, dEndBox.y + 14, { steps: 10 });
    await page.getByTestId('calendar-drag-range-badge').waitFor();
    assert.match(await page.getByTestId('calendar-drag-range-badge').textContent(), /12\.15\s*~\s*12\.18\s*·\s*4일/);
    await page.mouse.up();
    await dialog.getByRole('button', { name: '시작일 선택', exact: true }).waitFor();
    assert.equal((await dialog.getByRole('button', { name: '시작일 선택', exact: true }).textContent()).trim(), '26.12.15(화)');
    assert.equal((await dialog.getByRole('button', { name: '종료일 선택', exact: true }).textContent()).trim(), '26.12.18(금)');
    await close();
    assert.match(await page.getByTestId('calendar-month-title').textContent(), /2026년\s*12월/);

    await button('일정 검색').click();
    await field('검색어').fill('익선동');
    await text('제목 ｜ 익선동 데이트💗').waitFor();
    await shot('09-calendar-search');
    await close();

    // Daylog Gallery (saved names centered + full-bleed stage + 함께 / 파트너 via profile click)
    await tab('데이로그').click();
    await page.getByRole('heading', { name: '기연', exact: true }).waitFor();
    const galleryStage = page.getByTestId('home-couple-stage');
    const galleryStageRadius = await galleryStage.evaluate((node) => getComputedStyle(node).borderRadius);
    assert.equal(galleryStageRadius, '0px', 'Daylog gallery background stage must have no rounded corners');
    await button('즐거웠던 롯데월드 데이트! 💏 🎠').waitFor();
    await shot('10-daylog-gallery');
    // Horizontal swipe switches between 내 데이로그(👤) and 함께 데이로그(👥) with sliding indicator
    const indicator = page.getByTestId('gallery-tab-indicator');
    await indicator.waitFor();
    const indStart = await indicator.boundingBox();
    assert.ok(indStart && indStart.x < viewport.width / 4, `expected indicator on left, got x=${indStart?.x}`);
    const swipeY = Math.round(viewport.height * 0.62);
    const swipeRightX = Math.round(viewport.width * 0.78);
    const swipeLeftX = Math.round(viewport.width * 0.22);
    await page.mouse.move(swipeRightX, swipeY);
    await page.mouse.down();
    await page.mouse.move(swipeLeftX, swipeY, { steps: 10 });
    await page.mouse.up();
    await page.getByRole('heading', { name: '함께', exact: true }).waitFor();
    await page.waitForTimeout(320);
    const indRight = await indicator.boundingBox();
    assert.ok(indRight && indRight.x >= viewport.width * 0.45, `expected indicator on right, got x=${indRight?.x}`);
    await page.mouse.move(swipeLeftX, swipeY);
    await page.mouse.down();
    await page.mouse.move(swipeRightX, swipeY, { steps: 10 });
    await page.mouse.up();
    await page.getByRole('heading', { name: '기연', exact: true }).waitFor();
    await page.waitForTimeout(320);
    const indLeftAgain = await indicator.boundingBox();
    assert.ok(indLeftAgain && indLeftAgain.x < viewport.width / 4, `expected indicator back on left, got x=${indLeftAgain?.x}`);
    await button('즐거웠던 롯데월드 데이트! 💏 🎠').click();
    await dialog.getByRole('heading', { name: '기록', exact: true }).waitFor();
    await shot('11-daylog-detail');
    // 2 comments preview + -더보기 opens full Comments sheet (데이로그 5)
    await dialog.getByRole('button', { name: '댓글 3개 전체 보기', exact: true }).click();
    const commentDialog = page.getByRole('dialog').last();
    await commentDialog.getByRole('heading', { name: '댓글', exact: true }).waitFor();
    await commentDialog.getByText(/회전목마 앞에서 찍은 사진/).waitFor();
    await shot('11b-daylog-comments');
    await commentDialog.getByRole('textbox', { name: '코멘트', exact: true }).fill('로컬 테스트 코멘트');
    await commentDialog.getByRole('button', { name: '코멘트 남기기', exact: true }).click();
    await commentDialog.getByText(/로컬 테스트 코멘트/).waitFor();
    await commentDialog.getByRole('button', { name: '로컬 테스트 코멘트 코멘트 삭제', exact: true }).click();
    assert.equal(await commentDialog.getByText(/로컬 테스트 코멘트/).count(), 0);
    // Partner daylog navigation from comment/post profiles is removed
    assert.equal(await commentDialog.getByRole('button', { name: '현산 댓글 프로필 보기', exact: true }).count(), 0);
    assert.equal(await commentDialog.getByRole('button', { name: '현산 데이로그 보기', exact: true }).count(), 0);
    await commentDialog.getByRole('button', { name: '닫기', exact: true }).click();
    // 3-dot menu on own post -> 게시물 삭제 / 게시물 편집 (unified edit layout without separate '기록 제목')
    await dialog.getByRole('button', { name: '기연 게시물 메뉴', exact: true }).first().click();
    await dialog.getByRole('button', { name: '게시물 편집', exact: true }).waitFor();
    await dialog.getByRole('button', { name: '게시물 삭제', exact: true }).waitFor();
    await dialog.getByRole('button', { name: '게시물 편집', exact: true }).click();
    const editDialog = page.getByRole('dialog').last();
    await editDialog.getByRole('heading', { name: '기록 편집', exact: true }).waitFor();
    assert.equal(await editDialog.getByRole('textbox', { name: '기록 제목', exact: true }).count(), 0);
    assert.equal(await editDialog.getByRole('button', { name: '좋아요', exact: true }).count(), 0);
    assert.equal(await editDialog.getByRole('button', { name: '보통이에요', exact: true }).count(), 0);
    assert.equal(await editDialog.getByRole('button', { name: '아쉬워요', exact: true }).count(), 0);
    await editDialog.getByRole('textbox', { name: '기록 내용', exact: true }).waitFor();
    await shot('11c-daylog-edit');
    await editDialog.getByRole('button', { name: '닫기', exact: true }).click();
    await close();

    // Switch to 함께 tab & verify partner post opens without profile navigation to a separate partner daylog
    await tab('함께 데이로그').click();
    await page.getByRole('heading', { name: '함께', exact: true }).waitFor();
    await button('깨굴 클라이밍 ㅎㅎ').waitFor();
    await button('깨굴 클라이밍 ㅎㅎ').click();
    await dialog.getByRole('heading', { name: '기록', exact: true }).waitFor();
    assert.equal(await dialog.getByRole('button', { name: '현산 데이로그 보기', exact: true }).count(), 0);
    await close();

    // Avatar Dressing: toolbar 5 icons removed, top 코디 저장 + 코디 보관함 sheet, vertical scroll sub-sections with dividers
    await tab('홈').click();
    await button('아바타 꾸미기').click();
    const mannequin = page.getByTestId('mannequin');
    await mannequin.waitFor({ state: 'visible' });
    for (const removed of ['되돌리기', '다시하기', '랜덤', '초기화', '사진으로 보기']) {
      assert.equal(await dialog.getByRole('button', { name: removed, exact: true }).count(), 0, `${removed} toolbar icon must be removed`);
    }
    await dialog.getByTestId('wardrobe-section-bang').waitFor();
    await dialog.getByTestId('wardrobe-section-side').waitFor();
    await shot('14-avatar-dressing');
    await dialog.getByRole('radio', { name: '앞머리 5', exact: true }).click();
    // Non-destructive full outfit check inside vertical-scroll 의상 sections (no sub-tabs)
    await dialog.getByRole('tab', { name: '의상', exact: true }).click();
    await dialog.getByTestId('wardrobe-section-top').waitFor();
    await dialog.getByTestId('wardrobe-section-outfit').waitFor();
    await dialog.getByRole('radio', { name: '공주 드레스', exact: true }).scrollIntoViewIfNeeded();
    await dialog.getByRole('radio', { name: '공주 드레스', exact: true }).click();
    await dialog.getByTestId('hidden-dot-top').waitFor();
    await dialog.getByTestId('avatar-choice-hidden').first().waitFor();
    await dialog.getByRole('radio', { name: '상의 2', exact: true }).scrollIntoViewIfNeeded();
    await dialog.getByRole('radio', { name: '상의 2', exact: true }).click();
    assert.equal(await dialog.getByTestId('hidden-dot-top').count(), 0);
    // Male kit edit + unified accessory in vertical scroll
    await dialog.getByRole('button', { name: '남자', exact: true }).click();
    await dialog.getByRole('tab', { name: '의상', exact: true }).click();
    await dialog.getByRole('radio', { name: '대머리', exact: true }).scrollIntoViewIfNeeded();
    await dialog.getByRole('radio', { name: '대머리', exact: true }).click();
    await dialog.getByTestId('hidden-dot-hair').waitFor();
    await dialog.getByRole('radio', { name: '헤드셋', exact: true }).click();
    assert.equal(await dialog.getByTestId('hidden-dot-hair').count(), 0);
    await dialog.getByRole('radio', { name: '군인 베레모', exact: true }).click();
    await dialog.getByTestId('hidden-dot-hair').waitFor();
    await dialog.getByRole('tab', { name: '머리', exact: true }).click();
    await dialog.getByRole('radio', { name: '앞머리 3', exact: true }).click();
    assert.equal(await dialog.getByTestId('hidden-dot-hair').count(), 0);
    // Background picker (없음 + 사과나무 언덕 + 우주 + 교실 + 겨울 + 고양이)
    await dialog.getByRole('button', { name: '배경', exact: true }).click();
    for (const [label, asset, expectedW] of [
      ['사과나무 언덕', 'apple-hill', 1937],
      ['교실', 'classroom', 1024],
      ['겨울', 'winter', 1024],
      ['고양이', 'cat', 1024],
      ['우주', 'space-planet', 1937],
    ]) {
      await dialog.getByRole('radio', { name: `${label} 배경`, exact: true }).click();
      const image = dialog.getByTestId('couple-stage').locator(`img[src*="${asset}"][src$=".png"]`);
      assert.equal(await image.evaluate(async (node) => { await node.decode(); return node.naturalWidth; }), expectedW);
    }
    await shot('14b-avatar-backgrounds');
    // Save preset via top 코디 저장 & verify separate 코디 보관함 sheet
    await dialog.getByTestId('save-outfit-preset').click();
    await dialog.getByTestId('open-outfit-closet').click();
    const closetDialog = page.getByRole('dialog').last();
    await closetDialog.getByTestId('outfit-closet-sheet').waitFor();
    await closetDialog.getByTestId('saved-outfit-0').waitFor();
    await shot('14c-outfit-closet');
    await closetDialog.getByRole('button', { name: '닫기', exact: true }).click();
    await button('코디 저장하기').click();
    await page.waitForTimeout(150);
    await shot('01b-home-custom-outfit');

    // Shared couple outfit: switching to partner profile still renders the exact same saved outfit/background
    assert.equal(await page.getByTestId('home-couple-stage').locator('img[src*="space-planet"]').count(), 1);
    await button('내 프로필').click();
    await page.getByText('파트너 프로필로 전환', { exact: true }).click();
    await page.waitForTimeout(120);
    assert.equal(await page.getByTestId('home-couple-stage').locator('img[src*="space-planet"]').count(), 1);
    await button('내 프로필').click();
    await page.getByText('내 프로필로 전환', { exact: true }).click();
    await page.waitForTimeout(120);

    // Reload persistence check
    await page.reload();
    await text('오늘도 데이투와 함께!').waitFor();

    assert.deepEqual(errors, []);
    console.log(`${viewport.width}×${viewport.height} · DayTwo smoke passed`);
  } finally {
    await context.close();
  }
}

(async () => {
  if (captures) await fs.mkdir(captures, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
  try {
    for (const size of sizes) await verify(browser, size, size === standard && !!captures);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
