# DayTwo 후속 작업 TODO

실서비스 안정성·스토어 출시·운영 분리를 위한 후속 작업 목록입니다.
Stage 1(공간 `PATCH` 409 충돌 방어, 계정별 코디·기기 설정 캐시 분리, 오프라인 코디 추가/삭제 재동기화 큐)은 `2026-12-19`에 완료되었습니다.

---

## Stage 2 — 스토어 출시 직전 필수

### 1. 계정 탈퇴 UI + 서버 30일 만료 데이터 정리 배치
- **배경**: Google Play / Apple App Store 모두 앱 내 계정 삭제 진입점이 심사 필수 요건입니다. 서버 `DELETE /v1/account`와 클라이언트 `daytwoApi.deleteAccount()`는 이미 구현되어 있으나 UI와 30일 후 영구 삭제 배치가 비어 있습니다.
- **앱 작업** (`도토리데이`):
  - `내 프로필` 시트 또는 팝오버 하단에 `계정 탈퇴` 진입점 및 2단계 확인 모달 추가
  - 탈퇴 성공 시 `signOutGoogle()` · `remoteJournalRepository.reset()` · 세션 정리 후 로그인 화면 복귀
- **서버 작업** (`daytwo-api`):
  - Cloudflare Workers `Cron Trigger` 추가 (`wrangler.jsonc` `triggers.crons` + `scheduled` 핸들러)
  - `purge_after <= now()`인 삭제 계정의 DB 레코드 및 연결된 R2 미디어 객체 영구 삭제
- **완료 조건**: 탈퇴 UI에서 삭제 후 즉시 API `401` 차단 확인 + `scheduled` 핸들러 단위 테스트 통과

### 2. Cloudflare Rate Limiting 전환
- **배경**: 현재 `daytwo-api/src/middleware/rate-limit.ts`의 인메모리 카운터는 Worker 요청마다 앱 인스턴스가 재생성되어 요청 간 유지되지 않습니다.
- **서버 작업** (`daytwo-api`):
  - Cloudflare Workers Rate Limiting 바인딩(`ratelimits` in `wrangler.jsonc`) 또는 Zone WAF Rate Limiting 규칙으로 전환
  - 인증(`/v1/auth/*`) · 초대(`/v1/invites/*`) · 미디어 업로드(`/v1/spaces/*/media/*`) 엔드포인트별 임계값 분리
  - Node 로컬 실행 시 폴백 유지
- **완료 조건**: 배포 Worker에서 연속 요청 시 `429` 응답 및 `Retry-After` 헤더 확인

---

## Stage 3 — 정식 오픈 · 스토어 배포 시점

### 3. 실서비스(`prod`) 인프라 환경 분리
- **배경**: 현재 앱은 개발용 Worker(`daytwo-api-dev`), 개발 R2 버킷(`daytwo-media-dev`), 개발 Neon DB에 연결되어 있습니다.
- **작업 범위**:
  - `daytwo-api`: `prod`용 Neon DB · Hyperdrive ID · R2 버킷(`daytwo-media-prod`) · Cloudflare Worker(`daytwo-api-prod`) 및 커스텀 도메인 구성
  - `daytwo`: `prod` 빌드 환경 변수(`EXPO_PUBLIC_API_BASE_URL` 등) 분리 및 `EXPO_PUBLIC_DEV_API_KEY` 의존 제거(운영 인증/CORS/WAF 기준)
  - API CI에서 배포 및 마이그레이션 적용 상태 추적 자동화
- **완료 조건**: `prod` Worker `/health`·`/ready` 200 확인 및 일반 빌드에서 `prod` API로 E2E 동기화 성공

### 4. Android AAB · iOS TestFlight 스토어 릴리스 자동화
- **배경**: 현재 CI는 Android APK(`latest` / 태그 릴리스)만 생성합니다. Play Store 제출에는 서명된 `.aab`가, iOS 배포에는 TestFlight 빌드가 필요합니다.
- **작업 범위**:
  - Android: 정식 태그 릴리스 시 `.aab` 빌드·서명·Play Console 내부 테스트 트랙 업로드 파이프라인 추가
  - iOS: EAS Build / Apple 서명 인증서 설정 및 TestFlight 자동 제출 워크플로 구성
  - GitHub `main` 브랜치 보호 규칙 활성화 및 `Release Please` PR CI 실행 권한 정상화
  - Playwright 웹 스모크(`test:demo`)를 PR/main CI 검증 단계에 편입
- **완료 조건**: 태그 릴리스 1회로 Android AAB + iOS TestFlight 아티팩트 생성 확인

---

## 기능 확장 TODO

### 5. 원격 푸시 알림 (파트너 활동 알림)
- **목표**: 커플 공간에서 파트너가 새 콘텐츠를 남겼을 때 상대방 기기로 실시간 푸시 알림을 발송하고, 알림을 탭하면 해당 화면으로 바로 이동한다.
- **발송 대상 이벤트 4종** (작성자 본인 제외, 같은 공간의 파트너 기기 토큰으로만 발송):
  1. **데이로그 등록** (`POST /v1/spaces/:spaceId/daylogs`): `"<이름>님이 새 데이로그를 올렸어요."` → 데이로그 상세/탭 이동
  2. **댓글 등록** (`POST /v1/spaces/:spaceId/daylogs/:id/comments`): `"<이름>님이 댓글을 남겼어요: <미리보기>"` → 해당 데이로그 댓글 시트 이동
  3. **캘린더 신규 일정 등록** (`POST /v1/spaces/:spaceId/schedules`): `"<이름>님이 새 일정을 추가했어요: <일정 제목>"` → 캘린더 해당 날짜 이동
  4. **신규 메모 추가** (`POST /v1/spaces/:spaceId/memos`): `"<이름>님이 새 메모를 추가했어요: <메모 제목>"` → 메모 탭/편집 이동
- **사전 준비물 (1회 설정)**:
  - **방식 A (직접 FCM v1, 권장 — EAS 불필요)**: Firebase Console에 `app.daytwo.mobile` 등록 → Android `google-services.json` (GitHub Secret `ANDROID_GOOGLE_SERVICES_JSON_BASE64`) + Firebase 서비스 계정 JSON (Cloudflare Worker Secret `FCM_SERVICE_ACCOUNT_JSON`). iOS는 추후 APNs `.p8` 키 추가.
  - **방식 B (Expo Push Service)**: Firebase `google-services.json` + Expo 대시보드에 FCM v1 키 등록 + `app.json` `extra.eas.projectId` 설정.
- **구현 범위**:
  - **서버 (`daytwo-api`)**: `push_tokens(id, user_id, platform, token, updated_at)` 테이블 마이그레이션, `POST/DELETE /v1/push-tokens` API, 4개 쓰기 라우트에서 `ctx.waitUntil()`로 비동기 파트너 푸시 발송(만료 토큰 `UNREGISTERED` 자동 정리)
  - **앱 (`도토리데이`)**: 로그인 후 알림 권한 요청·디바이스 토큰 등록(`POST /v1/push-tokens`), 로그아웃 시 토큰 해제, Android 알림 채널 설정, 알림 탭 시 딥링크 화면 이동, 설정 화면 내 푸시 알림 수신 토글
- **완료 조건**: Android 실기기 2대(계정 A·B)에서 4개 이벤트 발생 시 상대 기기 백그라운드 푸시 수신 및 알림 탭 화면 이동 확인

### 6. 휴대폰 홈 화면 위젯 (Android AppWidget · iOS WidgetKit)
- **목표**: 앱을 열지 않고도 휴대폰 바탕화면(홈 화면)에서 커플 디데이, 커플 아바타·말풍선 한마디, 즐겨찾기 메모를 바로 확인하고 탭 시 해당 화면으로 이동한다.
- **표시 후보 위젯**:
  - **디데이 · 커플 미니 위젯 (`2×2` / `4×2`)**: `N일째`, 커플 이름, 최신 말풍선 한마디, 합성된 커플 아바타 스냅샷 PNG
  - **메모 · 체크리스트 위젯 (`4×2`)**: 홈 고정 메모 1~2개 미리보기 및 탭 시 메모 편집 진입
- **구현 방향**:
  - **공유 스냅샷 브리지**: 앱에서 디데이·말풍선·아바타·고정 메모가 갱신될 때 경량 JSON과 합성 PNG를 네이티브 공유 저장소에 기록 (Android `SharedPreferences` + 파일 캐시 / iOS App Group `UserDefaults` + 공유 컨테이너)
  - **Android**: Expo Config Plugin + `AppWidgetProvider`(또는 Jetpack Glance)로 위젯 등록, 자정 디데이 자동 갱신(`AlarmManager` / `WorkManager`) 및 딥링크(`daytwo://home`, `daytwo://memo/<id>`) 연결
  - **iOS**: Expo Config Plugin + WidgetKit Extension 타깃 추가, `TimelineProvider` 자정 타임라인 갱신 및 App Group 동기화
- **완료 조건**: Android 실기기·에뮬레이터 홈 화면에 위젯 추가 후 앱 내 말풍선·디데이 변경 시 즉시 갱신되고 탭으로 앱 진입 확인 (iOS는 WidgetKit 타깃 빌드 및 시뮬레이터 확인)

---

## 참고 문서
- [프로젝트 현황 및 기술 리뷰 (2026-12-15)](project-review-2026-12-15.md)
- [릴리스 · CI 안내](release-ci.md)
