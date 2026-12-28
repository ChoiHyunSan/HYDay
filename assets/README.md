# 앱 리소스

## 코디 파츠

[여자 캐릭터 manifest.json](wardrobe/manifest.json)과 [남자 캐릭터 manifest.json](wardrobe/male/manifest.json)에 11개 카테고리(`앞머리`·`옆머리`·`눈`·`눈썹`·`입`·`볼터치`·`상의`·`하의`·`전신 의상`·`신발`·`악세사리`)의 표시 순서, 고정 ID, 한국어 이름, 얼굴 연동(`face`), 모자 머리 숨김(`hideHair`), 기본 조합을 등록한다.

- 추가하려면 해당 카테고리 아래 새 ID로 폴더를 만들고 `art.png`와 `thumbnail.png`를 넣는다.
- 실제 파츠는 흰 내부 채움이 포함된 투명 배경 1080 × 1337 PNG를 사용한다.
- 수정 뒤 생성·검증 명령을 실행해 카탈로그(`catalog.generated.json`)와 기본 캐릭터 합성본(`design/avatars/default-*.png`)을 함께 갱신하고 고아 파일이 없는지 확인한다.

```sh
npm run assets:wardrobe
npm run assets:wardrobe:check
npm run test:wardrobe
```

## 기본 캐릭터 · 배경 · 글꼴 · 데모 사진

- `icon.png`, `favicon.png`: 앱 아이콘(1024 × 1024, Android Adaptive Icon 전경 공용)과 웹 파비콘(48 × 48)
- `design/avatars/`: 코디를 저장하기 전 홈·갤러리에서 사용하는 남녀 기본 캐릭터 합성 PNG (`build-wardrobe-assets.cjs` 자동 생성)
- `design/backgrounds/`: 아바타 스테이지의 첨부 원본 PNG 5종(`apple-hill.png`, `space-planet.png`, `classroom.png`, `winter.png`, `cat.png`)
- `stickers/`: 캘린더 날짜별 임시 스티커 PNG 8종(`heart.png`, `cake.png`, `star.png`, `coffee.png`, `travel.png`, `flower.png`, `movie.png`, `gift.png`, 128 × 128 투명 PNG; 정식 스티커 디자인 교체 시 동일 파일 교체 또는 `calendarStickers.ts` 갱신)
- `fonts/`: 기연 롱롱체 Regular/Bold(`GiyeonLonglong.ttf`, `GiyeonLonglong-Bold.ttf` 네이티브용 / `GiyeonLonglong.woff2`, `GiyeonLonglong-Bold.woff2` 웹용)
- `prototype/`: 데모 변형(`EXPO_PUBLIC_APP_VARIANT=demo`) 전용 예시 사진 (프로덕션 번들 미포함)
- 앱의 UI 아이콘은 Lucide(`lucide-react-native`)를 사용한다.

## Google Drive 버전별 리소스 관리

`assets/` 전체 리소스는 Google Drive의 `DayTwo-Resources/v<버전>/` 디렉터리로 버전 단위 동기화할 수 있다. 설정은 [drive-resources.config.json](../scripts/drive-resources.config.json), 실행 스크립트는 [sync-drive-resources.cjs](../scripts/sync-drive-resources.cjs)에 있다.

```sh
npm run assets:drive:push                 # 현재 프로젝트 버전(v1.0.0 등)으로 업로드/증분 갱신
npm run assets:drive:push -- --dry-run    # 실제 업로드 없이 변경 계획만 확인
npm run assets:drive:status               # 로컬 assets/와 Drive 버전 매니페스트 비교
npm run assets:drive:list                 # Drive에 등록된 버전 목록 조회
npm run assets:drive:pull -- --version v1.0.0 --out /tmp/daytwo-restore  # 특정 버전 복원 및 SHA-256 검증
```
