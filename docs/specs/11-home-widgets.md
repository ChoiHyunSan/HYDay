# 11. 모바일 홈 화면 위젯 스펙

| 항목 | 내용 |
| --- | --- |
| **문서 ID** | `WGT` |
| **관련 코드** | `src/services/widgets/`, `modules/hyday-widgets/`, `plugins/withHydayWidgets.js`, `app.config.js`, `App.tsx` |
| **플랫폼 현황** | **Android**: `AppWidget` 2종 구현 완료 / **iOS**: `WidgetKit` 공용 스냅샷·브리지(`HydayWidgetsModule.swift`, `HydayWidgetSnapshot.swift`, App Group 옵션) 사전 준비 완료 |
| **최종 갱신** | `2026-12-28` |

---

## 1. 목적 및 위젯 구성

- **목적**: 앱을 열지 않고도 휴대폰 바탕화면(홈 화면)에서 **만난 지 며칠째인지(디데이)**와 **이번 달 커플 캘린더(일정·자동 기념일·스티커)**를 바로 확인하고 탭으로 해당 탭에 진입한다.
- **위젯 2종 (`WGT-01` ~ `WGT-05`)**

| ID | 영역 | 규칙 | 비고 / 제약 |
| --- | --- | --- | --- |
| `WGT-01` | 하이데이 디데이 위젯 (`2×2` 기본) | `N일째`(미래일 `D-N`, 미설정 시 안내), 커플 이름, 처음 만난 날(`YYYY.MM.DD ~`), 다음 기념일 배지(`♥ 300일 · D-N` / `♥ 오늘 N일!`) 표시. 가로로 넓게(`≥ 220dp`) 리사이즈하면 우측에 `sharedBubble` 말풍선 한마디 카드 추가 표시. | 기연 롱롱체(`GiyeonLonglong.ttf` / `Bold`) 적용. 탭 시 `hyday://home`으로 `홈` 탭 진입. |
| `WGT-02` | 하이데이 캘린더 위젯 (`4×3` 기본 ~ `4×4`+) | 상단 한 줄 `‹ YYYY년 M월 ›` + 우측 `♥ N일째` 배지, 완전 캡슐 분홍(`#FFE5F0`) 일~토 요일 바, 5~6주 가변 그리드, 오늘 원형 링, 한국 공휴일·일요일 빨간색/토요일 파란색, 날짜별 스티커 PNG, 자동 기념일(`♥ 200일`·`♥ N주년`) 핑크 배지, 다일·단일 일정 직각 막대(색상 일치, 초과 시 `+N`) 표시. | `‹`·`›` 버튼으로 홈 화면에서 바로 월 이동(위젯별 오프셋 저장), 이동 상태에서 월 제목 탭 시 이번 달 복귀. 캘린더 본문 탭 → `hyday://calendar`, 우상단 `♥ N일째` 탭 → `hyday://home`. |
| `WGT-03` | 공용 스냅샷 동기화 (`WidgetSnapshot` v1) | `buildWidgetSnapshot(journal, today)`가 커플 이름·`firstDay`·`includeFirstDay`·`sharedBubble`·전후 일정(`-120일~+240일`, 색상 hex 사전 계산)·스티커·한국 공휴일(전/당/차년도)을 단일 JSON으로 직렬화해 `syncHomeWidgets()`로 전달. 동일 페이로드 중복 전송 방지, 로그아웃/인증 만료 시 `clearHomeWidgets()` 호출. | Android `SharedPreferences`(`hyday_widget_snapshot`), iOS `UserDefaults(suiteName: "group.app.daytwo.mobile.widgets")` 공용 키 `snapshot_json` 사용. |
| `WGT-04` | 자정 자동 갱신 · 딥링크 | Android `WidgetDateChangeReceiver`가 `DATE_CHANGED`·`TIME_SET`·`TIMEZONE_CHANGED`·`ACTION_MIDNIGHT_REFRESH`(`AlarmManager.setWindow`, 특수 권한 불필요)를 수신해 앱을 열지 않아도 자정 직후 `N일째`와 오늘 표시를 자동 갱신. `App.tsx`가 `Linking`으로 `hyday://home`·`hyday://calendar` 수신. | 변형별 스킴(`hyday` / `hyday-demo`)은 `withHydayWidgets`가 `HYDAY_WIDGET_SCHEME` 메타데이터로 자동 주입. |
| `WGT-05` | iOS WidgetKit 확장 준비 | `modules/hyday-widgets/ios/HydayWidgetsModule.swift`가 App Group `UserDefaults` 저장 및 `WidgetCenter.shared.reloadAllTimelines()` 호출을 이미 구현. `HydayWidgetSnapshot.swift`가 `Codable` 모델을 제공하며, `withHydayWidgets`는 `EXPO_ENABLE_IOS_WIDGET_APP_GROUP=1`로 Entitlements App Group을 활성화할 수 있음. | Apple 개발자 서명/프로비저닝 구성 시 SwiftUI WidgetKit Extension 타깃만 추가하면 JS·브리지 변경 없이 즉시 연동 가능. |

---

## 2. 변경 이력

| 날짜 | 규칙 ID | 변경 요약 |
| --- | --- | --- |
| `2026-12-28` | `WGT-01` ~ `WGT-05` | Android 디데이(`2×2`)·월간 캘린더(`4×3~4×4`) `AppWidget` 2종, 로컬 Expo 모듈·Config Plugin, 자정 갱신·딥링크 및 iOS WidgetKit 공용 브리지 사전 준비 반영 |
