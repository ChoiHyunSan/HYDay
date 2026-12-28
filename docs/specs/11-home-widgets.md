# 11. 모바일 홈 화면 위젯 스펙

| 항목 | 내용 |
| --- | --- |
| **문서 ID** | `WGT` |
| **관련 코드** | `src/services/widgets/`, `modules/hyday-widgets/`, `plugins/withHydayWidgets.js`, `app.config.js`, `App.tsx` |
| **플랫폼 현황** | **Android**: 100% 네이티브 벡터 `RemoteViews` `AppWidget` 2종 구현 완료 / **iOS**: `WidgetKit` 공용 스냅샷·브리지(`HydayWidgetsModule.swift`, `HydayWidgetSnapshot.swift`, App Group 옵션) 사전 준비 완료 |
| **최종 갱신** | `2026-12-28` |

---

## 1. 목적 및 위젯 구성

- **목적**: 앱을 열지 않고도 휴대폰 바탕화면(홈 화면)에서 **만난 지 며칠째인지(디데이)**와 **월간 커플 캘린더(일정·기념일·스티커·날짜별 일정 확인)**를 네이티브 해상도 그대로 선명하게 확인하고 바로 조작한다.
- **위젯 2종 (`WGT-01` ~ `WGT-05`)**

| ID | 영역 | 규칙 | 비고 / 제약 |
| --- | --- | --- | --- |
| `WGT-01` | 하이데이 디데이 위젯 (`2×1` 고정) | 가로 2 × 세로 1 고정 크기(`resizeMode="none"`). 상단 줄에 `♥ 커플 이름` + 다음 기념일 배지(`200일 D-20`), 하단 줄에 강조 `N일째`(미래일 `D-N`) + 처음 만난 날(`YYYY.MM.DD~`)을 100% 네이티브 `TextView`로 표시. | 비트맵 메모리 `0 KB`, 3x~4x 고해상도에서도 선명. 탭 시 `hyday://home`으로 `홈` 탭 진입. |
| `WGT-02` | 하이데이 캘린더 위젯 (`4×4` 고정) | 가로 4 × 세로 4 고정 크기(`resizeMode="none"`). 상단 한 줄 `‹ YYYY년 M월 ›` + 우측 `♥ N일째` 배지, 완전 캡슐 분홍(`#FFE5F0`) 일~토 요일 바, 5~6주 네이티브 `LinearLayout` × 7열 **개별 클릭 가능한 42개 날짜 셀**(오늘 원형 링, 선택일 핑크 원, 공휴일·일요일 빨간색/토요일 파란색, 날짜별 13dp 스티커, 자동 기념일·일정 색 막대 최대 2개 + `+N`), 최하단 **선택일 일정 요약 바** 구성. | 날짜 첫 탭 → 해당 날짜 핑크 강조 + 하단 일정 바 즉시 갱신(공휴일·기념일·일정 제목 표시). 이미 선택된 날짜 재탭 또는 하단 일정 바 탭 → `hyday://calendar?date=YYYY-MM-DD`로 해당 날짜 일정 시트 바로 열기. `‹`·`›`로 월 넘기기, 이동 상태에서 월 제목 탭 시 이번 달 복귀, `♥ N일째` 탭 시 `홈` 탭 이동. |
| `WGT-03` | 공용 스냅샷 동기화 (`WidgetSnapshot` v1) | `buildWidgetSnapshot(journal, today)`가 커플 이름·`firstDay`·`includeFirstDay`·`sharedBubble`·전후 일정(`-120일~+240일`, 색상 hex 사전 계산)·스티커·한국 공휴일(전/당/차년도)을 단일 JSON으로 직렬화해 `syncHomeWidgets()`로 전달. 동일 페이로드 중복 전송 방지, 로그아웃/인증 만료 시 `clearHomeWidgets()` 호출. | Android `SharedPreferences`(`hyday_widget_snapshot`), iOS `UserDefaults(suiteName: "group.app.daytwo.mobile.widgets")` 공용 키 `snapshot_json` 사용. |
| `WGT-04` | 자정 자동 갱신 · 딥링크 | Android `WidgetDateChangeReceiver`가 `DATE_CHANGED`·`TIME_SET`·`TIMEZONE_CHANGED`·`ACTION_MIDNIGHT_REFRESH`(`AlarmManager.setWindow`, 특수 권한 불필요)를 수신해 앱을 열지 않아도 자정 직후 `N일째`와 오늘 표시를 자동 갱신. `App.tsx`가 `Linking`으로 `hyday://home`·`hyday://calendar?date=YYYY-MM-DD` 수신. | 변형별 스킴(`hyday` / `hyday-demo`)은 `withHydayWidgets`가 `HYDAY_WIDGET_SCHEME` 메타데이터로 자동 주입. |
| `WGT-05` | iOS WidgetKit 확장 준비 | `modules/hyday-widgets/ios/HydayWidgetsModule.swift`가 App Group `UserDefaults` 저장 및 `WidgetCenter.shared.reloadAllTimelines()` 호출을 이미 구현. `HydayWidgetSnapshot.swift`가 `Codable` 모델을 제공하며, `withHydayWidgets`는 `EXPO_ENABLE_IOS_WIDGET_APP_GROUP=1`로 Entitlements App Group을 활성화할 수 있음. | Apple 개발자 서명/프로비저닝 구성 시 SwiftUI WidgetKit Extension 타깃만 추가하면 JS·브리지 변경 없이 즉시 연동 가능. |

---

## 2. 변경 이력

| 날짜 | 규칙 ID | 변경 요약 |
| --- | --- | --- |
| `2026-12-28` | `WGT-01` ~ `WGT-05` | Android 디데이(`2×2`)·월간 캘린더(`4×3~4×4`) `AppWidget` 2종, 로컬 Expo 모듈·Config Plugin, 자정 갱신·딥링크 및 iOS WidgetKit 공용 브리지 사전 준비 반영 |
| `2026-12-28` | `WGT-01`, `WGT-02` | 비트맵 렌더링을 100% 네이티브 벡터 `RemoteViews`로 전면 전환하고 최적 고정 크기(`디데이 2×1`, `캘린더 4×4`, `resizeMode="none"`) 및 캘린더 개별 날짜 클릭·하단 선택일 일정 바·해당 날짜 딥링크 연동 추가 |
