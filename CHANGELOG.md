# Changelog

## [1.8.0](https://github.com/ChoiHyunSan/HYDay/compare/v1.7.0...v1.8.0) (2026-12-30)


### Features

* **avatar:** add vertical scroll sections and outfit closet sheet ([5422bb3](https://github.com/ChoiHyunSan/HYDay/commit/5422bb3b478f6f84807dd95199bc8e3b49a7dbbe))
* **calendar:** add single-line header, stickers, milestones, and schedule checklist ([2fb819c](https://github.com/ChoiHyunSan/HYDay/commit/2fb819c3a890899b2a0096e947a599b800273ef4))
* **calendar:** support drag-to-select date range for new schedules ([cd398af](https://github.com/ChoiHyunSan/HYDay/commit/cd398af7dbd4836559bfcad0deaef377cf6f5d88))
* **config:** add Android foldable manifest support for Z Flip continuity ([4f74c4a](https://github.com/ChoiHyunSan/HYDay/commit/4f74c4a423fb149754c06eb58a55f2bb929fc5d6))
* **widget:** add Android D-day and calendar home widgets with iOS bridge prep ([a238db3](https://github.com/ChoiHyunSan/HYDay/commit/a238db32c8dcee5c17a8241ba76089e6264e3606))
* **widget:** unify jiggle edit mode with corner resize and delete ([827704d](https://github.com/ChoiHyunSan/HYDay/commit/827704de00fe3e4acb6ec4b3f65980fc49554f13))


### Bug Fixes

* **app:** guard push unsubscription race, pull-to-refresh interpolations, and PNG export timeout ([8f889b9](https://github.com/ChoiHyunSan/HYDay/commit/8f889b99641cbc023dc89306993cb0e127f20e42))
* **app:** prevent stale sync overwrite, photo removal blanking, and drag listener leaks ([c8d9879](https://github.com/ChoiHyunSan/HYDay/commit/c8d987907c409cb28e021955e8fef58c440071a5))
* **layout:** adapt cover-screen layouts, sheets, and live fold resize ([73f3312](https://github.com/ChoiHyunSan/HYDay/commit/73f3312731462adf36a408126c4e3edc5180459d))
* **widget:** wiggle only dragged card and fix Android calendar widget inflation ([5d2df65](https://github.com/ChoiHyunSan/HYDay/commit/5d2df653ae3e5050297d116489d1188a828ebd4c))


### Performance Improvements

* **app:** add cold-start snapshot cache, race-free optimistic queue, and native UI polish ([a33b047](https://github.com/ChoiHyunSan/HYDay/commit/a33b0472976993aca6d18b8eda587877286f360d))
* **app:** copy-on-write sync diffing, bounded media cache, and throttled push sync ([5421348](https://github.com/ChoiHyunSan/HYDay/commit/542134858803ca7f3e824176de8718377e511527))
* **app:** eliminate tab switch remounts, redundant re-renders, and main-thread jank ([2a4f2c8](https://github.com/ChoiHyunSan/HYDay/commit/2a4f2c82ba6d486816eaf8160d4a4977308b42d3))
* **app:** make saves instant optimistic and eliminate scroll jank and memory buildup ([f7408d1](https://github.com/ChoiHyunSan/HYDay/commit/f7408d1a109a52e58530d7510c8b48d411bbf722))
* **app:** memoize calendar week rows, virtualize outfit closet, and fix editor dirty checks ([5b1dadc](https://github.com/ChoiHyunSan/HYDay/commit/5b1dadcc2602b51ef53440cac20c9c7b6ff8cb21))
* **app:** optimize avatar rule lookups, modal search memoization, and date picker lists ([fe8e776](https://github.com/ChoiHyunSan/HYDay/commit/fe8e7765c1c9174e5f7f037af49208b7bc5389a5))
* **release:** fix R8 and ccache misses and merge latest APK publish ([5b8f137](https://github.com/ChoiHyunSan/HYDay/commit/5b8f1378a16921d95035bad7b640584bf942708f))
* **widgets:** pre-filter calendar widget schedules, cache app scheme, and cancel idle midnight alarm ([3c0fdde](https://github.com/ChoiHyunSan/HYDay/commit/3c0fddecd80047a8ce36c7468ee691eaafcde27f))


### Code Refactoring

* **widget:** rebuild Android widgets as native vector RemoteViews with interactive date agenda ([b7594b1](https://github.com/ChoiHyunSan/HYDay/commit/b7594b1a95a5a6623c8e651e86532531c9a2606f))

## [1.7.0](https://github.com/ChoiHyunSan/HYDay/compare/v1.6.0...v1.7.0) (2026-12-26)


### Features

* **ui:** update Giyeon Longlong Regular and apply Giyeon Longlong Bold ([574ec67](https://github.com/ChoiHyunSan/HYDay/commit/574ec67fc3235a965e902685b6b855b067ea7f3e))


### Bug Fixes

* **ui:** float popovers over static nav, remove partner daylog nav, and share single couple outfit ([c07faed](https://github.com/ChoiHyunSan/HYDay/commit/c07faeddbbc50f5c3b4d63285b0cfa9d078de556))

## [1.6.0](https://github.com/ChoiHyunSan/HYDay/compare/v1.5.2...v1.6.0) (2026-12-25)


### Features

* **ui:** switch all app fonts to Giyeon Longlong (TTF native / WOFF2 web) ([e7a9845](https://github.com/ChoiHyunSan/HYDay/commit/e7a984529d98aa9d726e58b09ffd871ca0f0152e))


### Bug Fixes

* **memos:** eliminate 1+N order patches, auto-merge 409 conflicts, and sync on foreground ([ba68355](https://github.com/ChoiHyunSan/HYDay/commit/ba6835548d3ee273dc0a7b574656a9587e4fe2c4))

## [1.5.2](https://github.com/ChoiHyunSan/HYDay/compare/v1.5.1...v1.5.2) (2026-12-22)


### Bug Fixes

* **push:** break Metro self-import cycle in pushNotifications.native.ts ([9112ffd](https://github.com/ChoiHyunSan/HYDay/commit/9112ffd9c42213e451e6296a2d938188ca68370b))

## [1.5.1](https://github.com/ChoiHyunSan/HYDay/compare/v1.5.0...v1.5.1) (2026-12-22)


### Bug Fixes

* **ux:** use native RefreshControl on mobile and stop 1-finger ZoomablePhoto re-renders ([1f56a52](https://github.com/ChoiHyunSan/HYDay/commit/1f56a5247e7f895f89d4e394cce44bee74e7a775))

## [1.5.0](https://github.com/ChoiHyunSan/HYDay/compare/v1.4.0...v1.5.0) (2026-12-22)


### Features

* **home:** remove duplicate D-day save button and expand upcoming milestones ([151bf47](https://github.com/ChoiHyunSan/HYDay/commit/151bf472e7548aa6cb6f5fb0db20f2f2d686947c))
* **push:** add Android FCM push registration and notification routing ([7d867c4](https://github.com/ChoiHyunSan/HYDay/commit/7d867c4bd36715e2bc22e9302e09b95582aa8617))


### Bug Fixes

* **home:** make pull-to-refresh reliably accept touch gestures ([1040683](https://github.com/ChoiHyunSan/HYDay/commit/1040683218258ace3ebe27c0faee431c1784235d))

## [1.4.0](https://github.com/ChoiHyunSan/daytwo/compare/v1.3.0...v1.4.0) (2026-12-19)


### Features

* **avatar:** merge male hat/special hair into single-select accessory slot ([f84423e](https://github.com/ChoiHyunSan/daytwo/commit/f84423ea7bc1aa276b60350c93f9c9532bb548dc))
* **avatar:** replace male-side-04 hair asset ([8b4c928](https://github.com/ChoiHyunSan/daytwo/commit/8b4c928b186143f052795b1e30f4b95c1bd57413))
* **daylog:** navigate to author daylog from all comment and inline profiles ([91760e0](https://github.com/ChoiHyunSan/daytwo/commit/91760e044abf095db4cd6202426c0a3b0a91cdba))
* **home:** remove widget board buttons and make +2 the default widget font size ([5d8c9c1](https://github.com/ChoiHyunSan/daytwo/commit/5d8c9c10f91a13706f5f5fa0df63d53d158f845d))


### Bug Fixes

* **avatar:** show check badge only above stage characters ([9a17838](https://github.com/ChoiHyunSan/daytwo/commit/9a17838c28c0cf663e10968e09fcdd725586cbd9))
* **startup:** remove dark matting artifacts in narrow logo gaps ([a6974af](https://github.com/ChoiHyunSan/daytwo/commit/a6974af9098cac532a3ecfc5ba0bc290cc746434))

## [1.3.0](https://github.com/ChoiHyunSan/daytwo/compare/v1.2.0...v1.3.0) (2026-12-19)


### Features

* **app:** set HyDay app icon and web favicon ([75773c7](https://github.com/ChoiHyunSan/daytwo/commit/75773c7d26288099eb988dbd3559247e81e77ef7))
* **avatar:** remove character foot shadows and add check-badge selector ([b42c430](https://github.com/ChoiHyunSan/daytwo/commit/b42c43078502709a22aa68a9cbba0ea26bdddd55))
* **avatar:** update wardrobe assets, backgrounds, and studio rules ([2e05a7e](https://github.com/ChoiHyunSan/daytwo/commit/2e05a7e3b6d53f6d5468b360ca45c1336383a01d))
* **daylog:** align gallery stage full-bleed and center saved name title ([e116d00](https://github.com/ChoiHyunSan/daytwo/commit/e116d0050e824af774e12ee1afcb223ce29280c0))
* **startup:** replace intro with lossless white-background sprite sheets ([a042254](https://github.com/ChoiHyunSan/daytwo/commit/a04225495738232f3355d71ba4efa9e3d0ad45dc))

## [1.2.0](https://github.com/ChoiHyunSan/daytwo/compare/v1.1.1...v1.2.0) (2026-12-19)


### Features

* **layout:** align journal screens and avatar studio with v7 design ([c13f84d](https://github.com/ChoiHyunSan/daytwo/commit/c13f84d9d6351cb296fc3ae76cdc18e9da261e3c))


### Bug Fixes

* **album:** preserve photo attachments through upload ([db59b1a](https://github.com/ChoiHyunSan/daytwo/commit/db59b1ad9fdc5e6afa4ab2e1b9561c8609923970))
* **layout:** restore full-resolution startup animation ([e150a56](https://github.com/ChoiHyunSan/daytwo/commit/e150a56035770342679209ceaf5176f2892c502e))
* **sharing:** isolate media requests and sync offline outfits ([24fa837](https://github.com/ChoiHyunSan/daytwo/commit/24fa837aec2f8c2e3ae63d1cf6fc63056ce0e623))

## [1.1.1](https://github.com/ChoiHyunSan/daytwo/compare/v1.1.0...v1.1.1) (2026-12-16)


### Bug Fixes

* **layout:** keep startup animation out of media playback ([df59b24](https://github.com/ChoiHyunSan/daytwo/commit/df59b240dfb10617d72f5fd6ff8fe95cfe05fe41))

## [1.1.0](https://github.com/ChoiHyunSan/daytwo/compare/v1.0.0...v1.1.0) (2026-12-16)


### Features

* **api:** integrate daytwo-api with Google OIDC, SecureStore, and remote repository sync ([a6601aa](https://github.com/ChoiHyunSan/daytwo/commit/a6601aa5ff4774a8c01ef26395458aa66775ed8c))
* **avatar:** implement couple dressing studio with final wardrobe assets and rules ([f3daeba](https://github.com/ChoiHyunSan/daytwo/commit/f3daebadcac12eaab77548de6d9d39d4c5c65cb7))
* **avatar:** integrate official DayTwo 11-category wardrobe assets and 4 backgrounds ([2320c06](https://github.com/ChoiHyunSan/daytwo/commit/2320c06b10fe71a8f2c83cb275891233b8f6f6ee))
* **avatar:** switch to colored apple/space backgrounds and sync saved outfits with daytwo-api ([b8d4268](https://github.com/ChoiHyunSan/daytwo/commit/b8d42689b8a8f61826360bdcceb09d4e24786be0))
* build the reference-led couple diary app ([9fb5150](https://github.com/ChoiHyunSan/daytwo/commit/9fb5150a0bd614278bbd2f8e1bb9173530d9b369))
* **config:** rename the app to Hyday ([9d5b914](https://github.com/ChoiHyunSan/daytwo/commit/9d5b9141aca10d9c5c2e9907920494e901dbdaf9))
* **daylog:** align home feed card, add sliding gallery transition, and remove title and mood ([b3cc6f1](https://github.com/ChoiHyunSan/daytwo/commit/b3cc6f1292053f29ef454cb73f5a1cb4efc78554))
* **home:** add space UFO background layer and studio avatar masking ([b82d495](https://github.com/ChoiHyunSan/daytwo/commit/b82d495e4df4b5b394ece12bbf5578d72662a043))
* **home:** add widget long-press reorder and home feed photo swipe ([b60b780](https://github.com/ChoiHyunSan/daytwo/commit/b60b7807dc26b80126551f13d205a76588340fce))
* **home:** align DayTwo UI, widgets, calendar, and daylog with Figma v4 ([e59da98](https://github.com/ChoiHyunSan/daytwo/commit/e59da9876af778d6d4a3e0e6533440a484b4a466))
* **home:** share couple bubble with author tail and add character role in profile ([cc34153](https://github.com/ChoiHyunSan/daytwo/commit/cc34153e9e71e4ecf87ebb209798e8274b08b410))
* **layout:** add native back handling, haptics, calendar gestures, and focus polish ([40e7799](https://github.com/ChoiHyunSan/daytwo/commit/40e7799d73c34b0de639906933c54cb1e3fa8731))
* **layout:** adopt Figma v5 memo tab, profile popover, and UI fixes ([0eaf8c9](https://github.com/ChoiHyunSan/daytwo/commit/0eaf8c9df7f74f3606053cbad53593e90cffd90c))
* **layout:** play a lightweight startup animation ([51f7892](https://github.com/ChoiHyunSan/daytwo/commit/51f789257ecb8ccc64542ae1b41eb23a422a26b2))
* **layout:** refine bottom navigation and memo widget interactions ([c761380](https://github.com/ChoiHyunSan/daytwo/commit/c761380813907c9982d2509f796b6cbf82458b9b))
* **layout:** soften the floating tab bar ([b969389](https://github.com/ChoiHyunSan/daytwo/commit/b969389245d62e3a9b1a4b8c48a66d7185a2d2a9))
* **nav:** float translucent bottom bar over edge-to-edge content with SVG circular highlight ([29e1969](https://github.com/ChoiHyunSan/daytwo/commit/29e19698b6babbeff9fde8b5ab0dcf5f853a2675))
* rebuild DayTwo couple journal app and demo tooling ([921c2a7](https://github.com/ChoiHyunSan/daytwo/commit/921c2a7be8c6bc6eaa2a27d6acc0c3a727dfa578))
* **ui:** apply library-6 calendar compressed sheet, 3:4 photo framing, and memo keyboard retention ([c969663](https://github.com/ChoiHyunSan/daytwo/commit/c9696637b94c8884e84b7ccfa07bc4af0abf1c7a))
* **ui:** reorganize couple-journal domains and polish widgets, memo editor, calendar, and daylog ([2810c4a](https://github.com/ChoiHyunSan/daytwo/commit/2810c4a1f134435b22bd701db1ff8d4f72f6ddd0))
* **ux:** add pull-to-refresh and Daylog gallery swipe navigation ([77d484e](https://github.com/ChoiHyunSan/daytwo/commit/77d484e6043f98fd01c0cc6a3372f59026753b8f))
* **ux:** upgrade pull-to-refresh with elastic physical pull and spring return ([44ced80](https://github.com/ChoiHyunSan/daytwo/commit/44ced80c4719e7dc68da774d44dcee61aba70ea6))


### Bug Fixes

* **android:** switch PullToRefresh and Daylog swipe to native gesture-handler ([d0a7c6d](https://github.com/ChoiHyunSan/daytwo/commit/d0a7c6da25c3036eb9d51c6baaaabd3707a2dfd3))
* **assets:** improve Drive sync rate-limit backoff and interrupted upload resume ([b247e70](https://github.com/ChoiHyunSan/daytwo/commit/b247e70f7dcb38434a2f0256fb5f100581d0e8cc))
* **avatar:** display all 11 wardrobe categories in two fixed rows ([9bcf9a9](https://github.com/ChoiHyunSan/daytwo/commit/9bcf9a908951d9468074e67e10d2228160f99be3))
* **avatar:** use the supplied orchard and space backgrounds ([02706aa](https://github.com/ChoiHyunSan/daytwo/commit/02706aa021e51e2e4e0c658c79e4d12162ff3ce6))
* **daylog:** remove fullscreen photo tap modal while keeping pinch zoom ([3c9d5c8](https://github.com/ChoiHyunSan/daytwo/commit/3c9d5c8281d1f65c898dee424f39968ab770247a))
* **layout:** prevent Android auto-height sheets from collapsing ([6c46783](https://github.com/ChoiHyunSan/daytwo/commit/6c467838f0406e84a67f63900110d311eb477a6f))
* **memo:** prevent star button overlap across widget states ([d7dab2b](https://github.com/ChoiHyunSan/daytwo/commit/d7dab2b358bce94e68cb655eeee293c19c942cd9))
* **ui:** unify compressed calendar dots, remove drag haptic, and shrink category add button ([04b4023](https://github.com/ChoiHyunSan/daytwo/commit/04b4023d277ae0f4f63a259ce1767769e8c64458))
* **ux:** prevent pull-to-refresh touch cancellation and remove refresh haptics ([f46a09b](https://github.com/ChoiHyunSan/daytwo/commit/f46a09bf74f0f6029cecedc2d06ce812483b3c91))
* **ux:** remove haptic feedback on active bottom tab re-tap ([5b2a744](https://github.com/ChoiHyunSan/daytwo/commit/5b2a74454690a4d451dc6f1cc8cc1edead32394f))


### Performance Improvements

* **album:** reuse cached photos when saving daylogs ([9cfec22](https://github.com/ChoiHyunSan/daytwo/commit/9cfec22472e47e73a583ee3d6d73444535c6dc20))
* **avatar:** prioritize cached outfits and visible previews ([298d3e1](https://github.com/ChoiHyunSan/daytwo/commit/298d3e10bb0ecd660e749881393a3b94c912ac6c))
* **build:** strip demo media from production bundle and align demo signing ([10f919b](https://github.com/ChoiHyunSan/daytwo/commit/10f919b535b4c37a06c2d9f0fff65a6a4a586b88))
* **media:** compress picked images, add disk cache, instant composer previews, and parallel uploads ([11b368c](https://github.com/ChoiHyunSan/daytwo/commit/11b368c5c67f701166fe56e3369f8714e59f3edf))
* **sharing:** load device preferences and journal in parallel ([5e07970](https://github.com/ChoiHyunSan/daytwo/commit/5e07970f708986e9f7465aa03d65d7aa55963bf0))
