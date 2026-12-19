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

## 참고 문서
- [프로젝트 현황 및 기술 리뷰 (2026-12-15)](project-review-2026-12-15.md)
- [릴리스 · CI 안내](release-ci.md)
