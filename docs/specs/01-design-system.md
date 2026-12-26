# 01. 디자인 시스템 · 공통 UI 스펙

| 항목 | 내용 |
| --- | --- |
| **문서 ID** | `DS` |
| **관련 코드** | `src/shared/ui/ui.tsx`, `src/features/couple-journal/shared/MenuOption.tsx`, `src/features/couple-journal/coupleJournal.ts`, `src/features/avatar/avatarBackgrounds.ts`, `App.tsx` |
| **디자인 기준** | Figma `박기연의 팀 team library` v5 (`library-5.fig`), 라이트 테마 고정 |
| **최종 갱신** | `2026-12-26` |

> **Single Source of Truth**: 색상·팔레트·폰트·반응형 브레이크포인트·팝오버·`Sheet` 규약은 이 문서에만 정의하며, 개별 기능 스펙은 이 문서를 참조한다.

---

## 1. 컬러 토큰 (`DS-01` ~ `DS-04`)

### `DS-01` 브랜드 · 기본 UI 컬러 (`colors`)

| 토큰 | Hex | 용도 |
| --- | --- | --- |
| `hero` | `#FFE8F1` | 홈 상단 그라데이션 시작색, 홈 `SafeAreaView` 배경 |
| `header` | `#FFF3F7` | 비-홈 탭 상단 그라데이션 시작색, 기본 앱 배경 |
| `tabs` | `#FFF0F6` | 하단 바의 활성 탭 배경, 홈 피드 정렬 아이콘 배경 |
| `primary` / `primaryPressed` | `#B32859` / `#8B1F46` | 주요 CTA, 디데이 숫자, FAB, 활성 강조 |
| `active` / `inactive` | `#98234D` / `#8A777E` | 활성/비활성 탭 아이콘 및 강조 텍스트 |
| `ink` / `subInk` / `muted` | `#2B2B2B` / `#5C3042` / `#6E666A` | 본문 / 보조 강조 / 부가 설명 텍스트 |
| `completed` / `danger` | `#C93F41` / `#A33138` | 체크 완료 / 삭제·오류 경고 |
| `white` / `paper` / `surface` | `#FFFFFF` / `#FFFBFD` / `#FAFAFA` | 본문, 카드, 입력 배경 |
| `cardBorder` / `line` / `pressed` | `#E5DDE0` / `#E6DFE2` / `#F8DBE7` | 카드 경계선, 구분선, 눌림 배경 |

### `DS-02` 커플 상징 색상 6종 (`symbolPalette`)

- 기본값(`defaultSymbolColors`): `현산(0) = 1(보라색)`, `기연(1) = 0(분홍색)`, `함께(2) = 2(초록색)`
- 적용처: 캘린더 일정 테이프, 일정 소유자 점, 작성자/댓글 아바타 원, 검색 결과 배지.

| 인덱스 | 라벨 | 채움 (`fill`) | 테두리 · 잉크 (`ink`) |
| --- | --- | --- | --- |
| `0` | 분홍색 | `#FFDFED` | `#AD2756` |
| `1` | 보라색 | `#E0DFFF` | `#4C48AF` |
| `2` | 초록색 | `#CFEFCE` | `#267422` |
| `3` | 노란색 | `#FFF2C5` | `#775600` |
| `4` | 빨간색 | `#FFBDBD` | `#923738` |
| `5` | 하늘색 | `#CDFAFF` | `#146875` |

### `DS-03` 메모 위젯 배경 6색 · 글씨 6색 (`memoBackgrounds`, `memoTextColors`)

| 순번 | 배경 라벨 / Hex | 글씨 라벨 / Hex |
| --- | --- | --- |
| 1 (기본) | 화이트 `#FFFFFF` | 기본 `#000000` |
| 2 | 크림 `#FFFBEE` | 골드 `#8C5600` |
| 3 | 민트 `#F6FFF5` | 그린 `#35984F` |
| 4 | 하늘 `#EFF8FF` | 블루 `#3874CE` |
| 5 | 라벤더 `#F6F3FF` | 퍼플 `#533B99` |
| 6 | 살구 `#FFF4EE` | 레드 `#AA4141` |

### `DS-04` 아바타 스테이지 배경 9종 (`avatarBackgrounds`)

- **공식 일러스트 배경 4종** (`assets/design/backgrounds/`, `1024×526` 투명 PNG): `우주('space', 기본)` · `고양이('cat')` · `사과('apple')` · `바다('sea')`
- **단색 · 투명 배경 5종**: `기본 배경('transparent')` · `분홍 배경('#FFF0F6')` · `보라 배경('#EFEBFF')` · `크림 배경('#FFF7DB')` · `초록 배경('#E6F6E8')`

---

## 2. 타이포그래피 · 텍스트 규칙 (`DS-05` ~ `DS-06`)

| ID | 항목 | 규칙 |
| --- | --- | --- |
| `DS-05` | 폰트 패밀리 (`fonts`) | `body`: `GiyeonLonglong` (기연 롱롱체 Regular — 네이티브 `GiyeonLonglong.ttf`, 웹 `GiyeonLonglong.woff2`), `strong` · `number`: `GiyeonLonglongBold` (기연 롱롱체 Bold — 네이티브 `GiyeonLonglong-Bold.ttf`, 웹 `GiyeonLonglong-Bold.woff2`) |
| `DS-06` | 말줄임 · 자간 · 정렬 | 긴 제목·본문·체크 항목·말풍선·테이프·작성자명은 `numberOfLines` + `ellipsizeMode="tail"`로 `...` 처리. 한글 자간 `-0.15 ~ -0.4` 유지. Flex 행 텍스트 컨테이너는 `flex: 1, minWidth: 0`을 반드시 부여해 치우침·잘림 방지. |

---

## 3. 반응형 레이아웃 · 접근성 (`DS-07` ~ `DS-09`)

| ID | 항목 | 규칙 |
| --- | --- | --- |
| `DS-07` | 반응형 브레이크포인트 (`useLayout`) | 루트 최대폭 `Math.min(safeWidth, 720)` 중앙 정렬. `compact`: `safeHeight < 710`. `columns`(넓은/가로 분할): `safeWidth >= 620 \|\| (safeWidth >= 480 && safeWidth > safeHeight)`. |
| `DS-08` | 열 수 전환 기준 | 홈 위젯 2열: `width >= 330`, 메모 보드 2열: `width >= 340`, 데이로그 갤러리: `width >= 620` 4열 / 그 외 3열. |
| `DS-09` | 터치 영역 · 접근성 | 최소 터치 타겟(`touchTarget`): Android `48dp`, iOS·Web `44px`. 아이콘 전용 버튼에 `accessibilityLabel` 필수, 상태는 `accessibilityState` 병기. `useReducedMotion()` 활성화 시 시트 전환 애니메이션 비활성화. |

---

## 4. 공통 팝오버 · `Sheet` 규약 (`DS-10` ~ `DS-11`)

| ID | 컴포넌트 | 규칙 |
| --- | --- | --- |
| `DS-10` | 공통 팝오버 (`MenuOption.tsx`) | 홈 `설정`, 홈 `내 프로필`, 홈 데이로그 `정렬`, 캘린더 `설정`, 메모 `설정` 팝오버 모두 **흰 배경(`#FFFFFF`) + `#AE2B6C` 테두리 + 활성 선택 항목 `#FFDBED` 배경**으로 통일하며, 앱 최상위 `popover-overlay-layer`(`zIndex: 40`, `elevation: 20`)에서 화면 콘텐츠(`zIndex: 0`)와 하단 내비게이션(`zIndex: 10`) 위에 겹쳐 렌더링한다(하단 바 스택 순서를 뒤집지 않고 레이아웃을 밀어내지 않음). 바깥 백드롭 탭 시 즉시 닫힘. |
| `DS-11` | 공통 시트 (`Sheet` in `ui.tsx`) | 하단 시트(기본)와 전체화면 시트(`fullHeight`) 지원. 드래그 핸들 하향 스와이프(`dy >= 66` 또는 `dy >= 24 && vy > 0.55`) 닫기 지원. `dirty={true}` 시 화면별 미저장 확인 모달 표시. **Android Yoga 안전 규칙**: 비-전체화면 auto-height 시트 본문 래퍼에는 `flex: 1` 금지(높이 0 붕괴 방지). |

---

## 5. 변경 이력

| 날짜 | 규칙 ID | 변경 요약 |
| --- | --- | --- |
| `2026-12-11` | `DS-04` | 공식 아바타 일러스트 배경 4종(`우주`·`고양이`·`사과`·`바다`) + 단색 5종(총 9종) 반영 |
| `2026-12-15` | `DS-01` | 하단 바의 활성 탭 색상 정의 갱신 |
| `2026-12-25` | `DS-05` | 앱 전체 폰트를 기연 롱롱체(`GiyeonLonglong`, 네이티브 `.ttf` / 웹 `.woff2`)로 통일 |
| `2026-12-26` | `DS-05` | 기연 롱롱체 Regular 갱신 및 Bold(`GiyeonLonglongBold`) 추가 적용(`strong`·`number`에 Bold 매핑) |
