# DayTwo(데이투) 기능별 상세 스펙 인덱스

> **최신 기준**: 2026-12-11 (`main` `1b4c9e1`, 앱 버전 `1.0.0`, Figma `library-5.fig`)
> **현재 단계**: **1단계 (로컬 우선 프로토타입 완성)** — API 비연동, 기기 로컬 저장(`LocalJournalRepository`) 기반

이 디렉터리는 DayTwo 앱의 기능·디자인·데이터·빌드 명세를 **단일 책임 단위**로 나누어 관리한다.
자잘한 수정이 잦은 프로토타입 특성을 고려해 **공통 값(색·스키마·공통 UX)은 한 문서에만 정의**하고, 각 기능 문서는 **규칙 ID(`HOME-01`, `MEMO-03` 등)** 단위로 독립 편집할 수 있도록 구성한다.

---

## 1. 문서 목차

| 번호 | 문서 | 규칙 접두사 | 담당 범위 | 주요 코드 |
| --- | --- | --- | --- | --- |
| 01 | [디자인 시스템 · 공통 UI](01-design-system.md) | `DS-*` | 컬러·팔레트·타이포·반응형·접근성·팝오버·`Sheet` | `src/shared/ui/ui.tsx`, `shared/MenuOption.tsx` |
| 02 | [내비게이션 · 공통 UX](02-navigation-and-ux.md) | `UX-*` | 하단 4탭·상단 헤더·모달 호스트·`BackHandler`·햅틱·탄성 새로고침 | `App.tsx`, `JournalModalHost.tsx`, `PullToRefresh.tsx`, `haptics.ts` |
| 03 | [홈](03-home.md) | `HOME-*` | 디데이·상단 팝오버 2종·말풍선·커플 스테이지·위젯·홈 피드 | `home/HomeScreen.tsx`, `home/HomeFeed.tsx`, `home/CouplePair.tsx` |
| 04 | [메모 · 체크리스트](04-memo-checklist.md) | `MEMO-*` | 메모 보드·사용자 카테고리·위젯 카드·드래그/리사이즈·통합 에디터 | `memos/MemoBoard.tsx`, `memos/MemoCard.tsx`, `memos/DraggableWidgetGrid.tsx`, `memos/QuickMemoEditor.tsx` |
| 05 | [캘린더 · 일정](05-calendar-schedule.md) | `CAL-*` | 월간 그리드·직각 테이프·스와이프/재탭/롱프레스·일정 편집·날짜 피커 | `calendar/CoupleCalendar.tsx`, `calendar/ScheduleEditor.tsx`, `calendar/CoupleDatePicker.tsx` |
| 06 | [데이로그 (사진 · 상세 · 댓글)](06-daylog-photos.md) | `LOG-*` | 4:5 갤러리·좌우 스와이프·연속 스크롤 상세·댓글 시트·작성/편집 | `daylog/PhotoGallery.tsx`, `daylog/PhotoDetail.tsx`, `daylog/DaylogFeedCard.tsx`, `daylog/PhotoComposer.tsx` |
| 07 | [아바타 스튜디오](07-avatar-studio.md) | `AVT-*` | 독립 커플 코디 세트·지연 로딩 1080×1337 파츠 합성·배경 6종·PNG 저장 | `avatar/AvatarDressing.tsx`, `avatar/avatarStudio.tsx`, `avatar/avatarPng.ts` |
| 08 | [프로필 · 검색 · 설정](08-profile-search-settings.md) | `PROF-*`, `SRCH-*` | 이름 변경·상징 색상 6종·일정/데이로그 검색·문의하기·프로필 전환 | `shared/SymbolColorEditor.tsx`, `shared/JournalSearch.tsx`, `shared/JournalSheets.tsx` |
| 09 | [데이터 모델 · 저장소 · API 경계](09-data-and-storage.md) | `DATA-*` | `CoupleJournal` 스키마·정규화·시드·`JournalRepository`·2단계 API 매핑 | `coupleJournal.ts`, `model.ts`, `src/services/repository/` |
| 10 | [QA · 빌드 · CI/CD](10-qa-build-ci.md) | `OPS-*` | 테스트/커버리지·Playwright 4해상도·APK 최적화(19MB)·GitHub Actions | `package.json`, `app.config.js`, `scripts/`, `.github/workflows/` |
| 11 | [모바일 홈 화면 위젯](11-home-widgets.md) | `WGT-*` | Android 디데이·월간 캘린더 AppWidget 2종, 자정 갱신·딥링크, iOS WidgetKit 공용 브리지 준비 | `src/services/widgets/`, `modules/hyday-widgets/`, `plugins/withHydayWidgets.js` |

- 신규 기능 추가 시 템플릿: [스펙 표준 템플릿](_template.md)
- 스펙 작성·갱신 AI 지침 스킬: `daytwo-spec-authoring` ([SKILL.md](../../.agents/skills/daytwo-spec-authoring/SKILL.md))

---

## 2. 앱 변형 요약 (`production` vs `demo`)

| 항목 | 일반 앱 (`production`) | 데모 앱 (`demo`) |
| --- | --- | --- |
| 앱 이름 / 스킴 | `데이투` / `daytwo` | `데이투 데모` / `daytwo-demo` |
| Android 패키지 / iOS 번들 ID | `app.daytwo.mobile` | `app.daytwo.mobile.demo` |
| 로컬 저장 키 | `daytwo.journal.v1` | `daytwo.demo.v1` |
| 초기 상태 | 빈 데이터 (`emptyCoupleJournal`) | 시드 데이터 (`seedCoupleJournal`) |

---

## 3. 빠른 수정 원칙

1. **한 곳만 고친다 (Single Source of Truth)**:
   - 색상·폰트·여백 변경 → [01-design-system.md](01-design-system.md)만 수정
   - 공통 제스처·햅틱·뒤로가기 변경 → [02-navigation-and-ux.md](02-navigation-and-ux.md)만 수정
   - 데이터 필드·제약·마이그레이션 변경 → [09-data-and-storage.md](09-data-and-storage.md)만 수정
   - 특정 화면 규칙 변경 → 해당 기능 문서의 규칙 ID 행만 수정
2. **규칙 ID는 재사용하지 않는다**: 삭제된 규칙은 취소선/폐기 표기 또는 제거하고, 신규 규칙은 다음 번호를 부여한다.
3. **코드와 동시 갱신**: 기능을 바꾼 커밋(또는 직후 문서 커밋)에서 관련 스펙 문서의 `최종 갱신일`과 `변경 이력` 1줄을 함께 갱신한다.
