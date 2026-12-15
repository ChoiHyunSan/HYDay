# DayTwo 프로젝트 현황과 기술 리뷰

2026-12-15 KST 기준. 모바일 `cc34153`과 API `3422476`이 각각 GitHub `main`과 일치했다. 두 작업 트리 모두 분석 시작 시 깨끗했다. 작업 기록에는 최근 변경의 담당자가 Antigravity로 적혀 있다. Git에는 사용자 작성자로 기록되어 있어 세부 작업을 Gemini 모델별로 귀속할 근거는 없다. [작업 기록](agents/ledger.md) · [모바일 커밋](https://github.com/ChoiHyunSan/daytwo/commit/cc34153e9e71e4ecf87ebb209798e8274b08b410) · [API 커밋](https://github.com/ChoiHyunSan/daytwo-api/commit/34224765fe737d8681ef383affca2e430e1c8dcb)

## 지금 사용할 수 있는 것

- **Android 설치본**은 GitHub `latest`에서 1.0.0 일반·데모 APK를 내려받을 수 있다. 최신 앱 커밋의 빌드다. 정식 버전 1.1.0은 릴리스 PR이 열려 있다. [APK 릴리스](https://github.com/ChoiHyunSan/daytwo/releases/tag/latest) · [릴리스 PR #1](https://github.com/ChoiHyunSan/daytwo/pull/1)
- **서버 연동 앱**에는 Google 로그인과 두 사람의 커플 공간, 초대, 공유 기록, 미디어, 코디 저장 API가 연결되어 있다. 앱 설정이 가리키는 Cloudflare Worker의 상태와 DB 준비 점검은 둘 다 200을 반환했다. 실제 Google 로그인과 두 계정 간 동기화는 배포 앱에서 별도 확인이 필요하다. [앱 초기화](../App.tsx) · [서버 진입점](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/worker.ts)
- **데모와 로컬 모드**는 기기 저장소를 쓴다. 데모는 샘플 사진과 기록을 포함한다. 일반 앱도 빌드 시 API 주소가 비어 있으면 로컬 모드에서 빈 상태로 시작한다. [실행 분기](../src/config/appVariant.ts) · [빌드 변형](../app.config.js) · [로컬 저장소](../src/services/repository/localJournalRepository.ts)

## 최근 변경 흐름

- **12월 10–11일**에는 로컬 앱을 Figma 31개 프레임 기준으로 재구성했다. 메모 탭, 드래그 및 크기 조절 위젯, 캘린더와 데이로그 제스처, Android APK 자동 빌드를 추가했다. [작업 기록](agents/ledger.md)
- **12월 12일**에는 API를 Hono·Drizzle 기반으로 재작성하고 앱에 Google OIDC와 원격 저장소를 연결했다. Worker와 R2 배포, Neon Hyperdrive, 서명 미디어 URL, 최신 APK 배포 정리가 이어졌다. [앱 연동 커밋](https://github.com/ChoiHyunSan/daytwo/commit/a6601aa) · [API 재작성 커밋](https://github.com/ChoiHyunSan/daytwo-api/commit/328f69d) · [DB 연결 커밋](https://github.com/ChoiHyunSan/daytwo-api/commit/b2af9fd)
- **12월 14일**에는 최종 아바타 의상과 합성 PNG, 배경 두 종 및 저장 코디의 양방향 연동, 커플 공용 말풍선과 캐릭터 역할이 반영됐다. [아바타 커밋](https://github.com/ChoiHyunSan/daytwo/commit/f3daeba) · [코디 API 커밋](https://github.com/ChoiHyunSan/daytwo-api/commit/2b6faea) · [공용 말풍선 커밋](https://github.com/ChoiHyunSan/daytwo-api/commit/3422476)

## 모바일 기능과 구현

Expo SDK 57, React Native 0.86.3, React 19.2.3, TypeScript 5.9.3이 설치되어 있다. `App.tsx`가 홈·캘린더·사진·메모 탭, 인증 상태, 프로필 및 설정 진입을 관리한다. 화면별 코드와 공통 UI, 저장·인증·미디어 서비스로 나뉘어 있다. Android·iOS는 같은 화면 코드를 사용하며 파일 저장, 알림, SecureStore, Google 로그인은 플랫폼별 구현이 있다. [의존성](../package.json) · [앱 진입점](../App.tsx) · [Expo SDK 57 문서](https://docs.expo.dev/versions/v57.0.0/)

| 영역 | 현재 구현 |
| --- | --- |
| 홈 | 디데이·기념일, 두 아바타, 커플 공용 말풍선과 작성자 방향, 즐겨찾기 메모 위젯, 데이로그 피드. 12월 14일 변경에서 `maleSlot`이 말풍선 방향과 꾸미기 기본 캐릭터를 결정한다. [홈 스펙](specs/03-home.md) |
| 메모 | 카테고리, 메모·체크리스트 통합 편집, 이미지·서식·색상, 위젯 크기·순서·홈 표시·접기. 홈 위젯 순서와 접힘 상태는 기기 설정이다. [메모 스펙](specs/04-memo-checklist.md) |
| 캘린더 | 월별 달력, 공휴일, 다일 일정, 압축 보기와 목록, 텍스트 검색, 일정·기념일 기기 알림. [캘린더 스펙](specs/05-calendar-schedule.md) · [알림 연결](../App.tsx#L123) |
| 데이로그 | 본인·파트너·커플 갤러리, 사진·영상과 코멘트, 여러 사진 넘기기·핀치 확대. 제목과 기분은 앱 입력에서 제거됐고 기존 API 필드는 호환을 위해 빈 문자열과 `null`로 보낸다. [데이로그 스펙](specs/06-daylog-photos.md) · [저장 매핑](../src/services/repository/remoteJournalRepository.ts#L323) |
| 아바타 | 남 74·여 93개 원본 파츠, 5개 그룹, 레이어·가리기·복원 규칙, 랜덤·80단계 실행 취소/다시 실행, 배경 없음·사과나무 언덕·우주, 합성 PNG `1080×555`, 계정별 저장 코디 20개. [아바타 스펙](specs/07-avatar-studio.md) · [배경 목록](../src/features/avatar/avatarBackgrounds.ts) |
| 프로필과 검색 | 이름, 캐릭터 역할, 상징색, 파트너 초대 코드, 캘린더·데이로그 검색, 로그아웃. 문의 화면은 작성한 내용을 클립보드에 복사한다. [프로필 스펙](specs/08-profile-search-settings.md) · [프로필·문의 시트](../src/features/couple-journal/shared/JournalSheets.tsx) |

디자인 기준은 Figma 원본, 구현 스펙, 정적 화면 보드와 공통 UI다. 아바타 원본·썸네일과 생성 카탈로그는 버전 관리하며 Pretendard·IBM Plex Mono 글꼴은 앱에 포함한다. Drive에는 SHA-256 매니페스트 기반의 버전별 리소스 백업 스크립트가 있고, 작업 기록에는 12월 12일 `v1.0.0` 업로드가 남아 있다. 12월 14일 자산 변경 후의 Drive 내용은 확인하지 않았다. [화면 보드](../design/daytwo-app-board.html) · [디자인 기준](../DESIGN.md) · [Drive 동기화 스크립트](../scripts/sync-drive-resources.cjs)

### 데이터가 오가는 방식

1. Google ID 토큰으로 API 세션을 발급받는다. 네이티브 세션은 SecureStore에 기록하며 API 클라이언트는 만료 응답을 받으면 한 번에 하나의 갱신 요청을 진행한다. [인증 클라이언트](../src/services/api/daytwoApi.ts) · [세션 저장](../src/services/auth/tokenStore.native.ts)
2. 처음 로그인하면 기존 공간의 스냅샷을 읽거나 새 공간을 만든다. 새로고침 시 `ETag`와 `304`를 사용한다. 메모·일정·데이로그·댓글·프로필 수정은 화면에 먼저 반영되고, 직전 스냅샷과 비교해 필요한 API 쓰기를 앱에서 순차 처리한다. 일부 도메인의 동시 수정은 `version`으로 검사한다. [앱 상태 훅](../src/features/couple-journal/useCoupleJournal.ts) · [원격 저장소](../src/services/repository/remoteJournalRepository.ts)
3. 미디어는 업로드 발급 → 바이너리 전송 → 완료 확인을 거친다. 읽기는 여러 미디어 ID를 묶어 15분 서명 URL을 발급받는다. 검색 이력, 알림 선택, 홈 배치 등 일부 환경설정은 기기 저장소에 남는다. 앱 시작·수동 새로고침이 공유 데이터의 주된 갱신 경로이며 실시간 구독과 서버 푸시 전송은 현 소스에서 확인되지 않았다. [미디어 라우트](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/routes/media.ts) · [기기 설정 매핑](../src/services/repository/snapshotMapper.ts)

## API와 배포

| 구간 | 구성과 확인 결과 |
| --- | --- |
| API 런타임 | Node 24, TypeScript, Hono, Zod/OpenAPI 3.1. 로컬 Node 진입점과 Cloudflare Workers 진입점이 있다. [API 패키지](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/package.json) · [Worker](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/worker.ts) |
| DB와 파일 | Drizzle, Neon PostgreSQL, Workers의 Hyperdrive 연결과 R2 미디어 저장소. 로컬 테스트는 인메모리 PGlite에 마이그레이션을 적용한다. Worker에는 Smart Placement와 관측 설정이 있고 이미지 25 MiB·영상 100 MiB 업로드 한도가 설정돼 있다. [DB 스키마](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/db/schema.ts) · [Worker 설정](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/wrangler.jsonc) |
| 서비스 계약 | Google 인증·토큰 갱신·로그아웃·계정 삭제, 공간·프로필·초대·멤버십, 메모·카테고리·일정·데이로그·댓글, 스냅샷, 미디어, 사용자별 코디 목록·생성·삭제. 초대 수락 시 기존 개인 공간의 데이터를 새 공간으로 합치지 않는다. [OpenAPI](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/openapi.json) · [초대 수락](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/routes/space.ts#L424) |
| 연결된 배포 | `/health` 200, `/ready` 200과 `db: up`, `/openapi.json` 200. 배포 명세의 27개 경로·34개 작업은 로컬 명세에서 비활성화된 개발 로그인을 제외하면 일치한다. 저장 코디와 `maleSlot`을 확인했다. 상태 조회로 확인된 DB 동작은 연결과 `SELECT 1`이다. |
| 운영 경로 | 현재 저장소의 Worker는 개발 환경으로 설정돼 있고 R2도 개발 버킷이다. 추적된 배포 명령은 `deploy:dev`이며 API CI는 검증까지만 수행한다. GitHub의 CI 성공과 Worker 배포·Neon 마이그레이션 적용은 각각 별도 확인이 필요하다. [Worker 설정](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/wrangler.jsonc) · [API CI](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/.github/workflows/ci.yml) |

## CI와 릴리스

| 파이프라인 | 현재 상태 |
| --- | --- |
| 앱 `CI` | `cc34153`의 `main` 실행 성공. 타입·테스트·도메인/네이티브 어댑터 커버리지·두 Expo 설정·아바타 생성 자산을 검사한다. 웹 UI 스모크와 네이티브 기기 테스트는 이 파이프라인 밖에 있다. [실행 결과](https://github.com/ChoiHyunSan/daytwo/actions/runs/49315342058) |
| `Build Android APK` | 일반·데모 병렬 빌드와 `latest` 게시 성공. 기본 ABI `arm64-v8a`, Java 17·Gradle, R8 및 리소스 최적화, 암호화된 CI 변수로 서명 키 주입, APK 무결성·서명·정렬 점검. `latest` 태그는 `cc34153`을 가리킨다. 일반 APK 22.26 MB, 데모 APK 23.45 MB. [실행 결과](https://github.com/ChoiHyunSan/daytwo/actions/runs/49315341868) · [릴리스 에셋](https://github.com/ChoiHyunSan/daytwo/releases/tag/latest) · [로컬 빌드 스크립트](../scripts/build-android-apk.sh) |
| `Release Please` | `main` 실행은 성공했고 1.1.0 PR은 열려 있다. PR 이벤트의 CI는 `action_required`이고 시작된 job이 없다. 조회된 앱 Release는 `latest` 사전 릴리스 한 건이다. [워크플로 실행](https://github.com/ChoiHyunSan/daytwo/actions/runs/49315341946) · [PR CI](https://github.com/ChoiHyunSan/daytwo/actions/runs/49315446270) · [릴리스 PR #1](https://github.com/ChoiHyunSan/daytwo/pull/1) |
| API `CI` | `3422476`의 `main` 실행 성공. 타입 검사, 빌드, PGlite 기반 테스트, OpenAPI 파일 변경 검사를 수행한다. [실행 결과](https://github.com/ChoiHyunSan/daytwo-api/actions/runs/49314489831) |
| iOS와 스토어 | 저장소에는 iOS 시뮬레이터·기기용 데모 EAS 설정과 로컬 빌드 명령이 있다. 정식 iOS 서명 빌드·TestFlight와 Android 스토어용 AAB 자동화는 릴리스 문서의 후속 작업이다. [EAS 설정](../eas.json) · [릴리스 스펙](release-ci.md#실서비스-출시-전-ci-todo) |

GitHub 브랜치 조회에서 두 저장소의 `main`은 `protected: false`였다. [앱 브랜치](https://github.com/ChoiHyunSan/daytwo/branches) · [API 브랜치](https://github.com/ChoiHyunSan/daytwo-api/branches)

## 우선순위별 발견 사항

| 우선 | 항목 | 관찰과 영향 |
| --- | --- | --- |
| 높음 | 오프라인 코디 저장·삭제가 복구 후 사라짐 | 실패한 쓰기는 기기 목록에만 반영되고 재시도 대기 상태가 없다. 연결 복구 후 서버 목록이 기기 목록을 덮어쓴다. 모의 서버와 기기 저장소로 오프라인 추가 후 항목 소실, 오프라인 삭제 후 항목 재등장을 모두 재현했다. [코디 저장 및 폴백](../src/features/avatar/savedOutfitsStore.ts#L111) |
| 높음 | 원격 저장의 일부 요청만 성공했을 때 복구가 불완전 | 여러 REST 쓰기와 미디어 업로드가 한 저장에 포함된다. 파일이 먼저 업로드되면 임시 로컬 ID의 원본이 제거된다. 그 뒤 메모·데이로그 쓰기가 실패하면 UI는 이전 상태로 되돌아가지만 이미 반영된 서버 쓰기와 미디어 파일 ID는 그대로 남을 수 있다. 네트워크 오류 후 재시도와 서버 재조회 흐름을 다루는 테스트가 필요하다. 코드 검토 결과. [파일 ID 치환](../src/services/repository/remoteJournalRepository.ts#L157) · [저장 실패 처리](../src/services/repository/remoteJournalRepository.ts#L404) · [UI 되돌리기](../src/features/couple-journal/useCoupleJournal.ts#L75) |
| 높음 | 디데이·색상·역할 동시 수정이 성공으로 잘못 보일 수 있음 | 공간 PATCH는 버전을 조회한 뒤 조건부 UPDATE를 한다. 두 쓰기가 겹쳐 UPDATE 대상이 0행이 된 경우를 검사하지 않고 200을 반환해, 한 기기에서는 저장이 끝난 것처럼 보일 수 있다. 코드 검토 결과. [공간 PATCH](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/routes/space.ts#L277) |
| 높음 | Worker의 요청 제한 카운터가 요청 사이에 유지되지 않음 | Worker가 요청마다 Hono 앱을 만들고, 요청 제한 미들웨어의 카운터는 앱 생성 시 초기화된다. 현재 서버 테스트는 하나의 앱 인스턴스를 재사용하므로 Worker 수명주기 차이를 다루지 않는다. 배포에서는 Cloudflare 쪽 요청 제한을 쓰거나 요청 간 유지되는 카운터로 옮겨야 한다. `EXPO_PUBLIC_DEV_API_KEY`는 빌드에 포함되는 개발용 값이므로 접근 제어의 비밀로 사용할 수 없다. 코드와 구성 검토 결과. [Worker 진입점](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/worker.ts#L48) · [미들웨어](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/middleware/rate-limit.ts#L29) · [Expo 환경 변수](https://docs.expo.dev/guides/environment-variables/#reading-environment-variables-from-env-files) |
| 높음 | 탈퇴 UI와 만료 데이터 정리 작업 공백 | 서버에 계정 삭제가 있고 30일 정리 시각을 저장한다. 현재 앱에는 탈퇴 동작을 호출하는 화면이 없고 두 저장소에서 만료 레코드나 R2 객체를 삭제하는 배치·스케줄을 찾지 못했다. 테스트는 삭제 뒤 접근이 즉시 차단되는 동작을 확인한다. 코드와 구성 검토 결과. [서버 계정 삭제](https://github.com/ChoiHyunSan/daytwo-api/blob/3422476/src/routes/auth.ts#L276) · [앱 API 클라이언트](../src/services/api/daytwoApi.ts#L371) |
| 중간 | 코디 캐시와 검색 이력 키가 기기에서 계정 공용 | 원격 코디 목록은 사용자 단위지만 로컬 폴백은 하나의 AsyncStorage 키를 사용한다. 같은 기기에서 계정을 바꾼 뒤 서버 목록을 불러오지 못하면 이전 계정의 캐시가 보일 가능성이 있다. 원격 환경설정의 검색 이력도 단일 키에 기록된다. 코드 검토 결과. [코디 캐시](../src/features/avatar/savedOutfitsStore.ts#L81) · [원격 환경설정](../src/services/repository/remoteJournalRepository.ts#L102) |
| 중간 | 일반 배포가 개발 설정 누락을 조기에 잡지 못함 | API 주소가 없으면 로컬 모드로, 일반 APK의 서명 키가 없으면 정식 태그 빌드를 제외한 경로는 디버그 서명으로 넘어갈 수 있다. 일반 APK 게시 전에 기대한 실행 모드와 서명을 검사하면 설치 후 발견되는 빌드 오류를 줄일 수 있다. 구성 검토 결과. [앱 모드 선택](../src/config/appVariant.ts) · [CI 서명 및 앱 설정](../.github/workflows/build-android-apk.yml#L151) |
| 중간 | 최신 동작과 문서 사이의 시차 | 기준 README·구조 문서는 API 연동을 예정으로 설명하고, 자산 README는 이전 배경 4종을 적고 있다. 12월 12일 전체 코드 리뷰가 `진행 중`으로 남아 있다. 최신 코드·스펙·배포 기준으로 설명을 갱신하고 검증한 커밋을 기록할 필요가 있다. [README](../README.md#실행-및-검증) · [구조 문서](architecture.md) · [자산 README](../assets/README.md) · [작업 기록](agents/ledger.md) |

## 검증 기록

| 범위 | 실행 결과 |
| --- | --- |
| 모바일 로직 | `npm run typecheck` 통과. `npm run test:coverage` 23/23, 지정 도메인 파일 줄 100%·분기 93.43%. `npm run test:coverage:native` 4/4, 지정 어댑터 줄 96.25%·분기 98.63%. [커버리지 설정](../package.json) |
| 웹 UI | 데모 내보내기 성공. `npm run test:demo` 393×852, 320×568, 568×320, 820×1180에서 통과. 홈·메모·캘린더·사진·설정과 새로고침 후 저장 유지 흐름을 검사했다. 설치된 Chromium을 `BROWSER_EXECUTABLE`로 지정했다. [웹 스모크](../scripts/couple-demo-smoke.cjs) |
| 아바타 | `npm run assets:wardrobe:check` 통과. `npm run test:wardrobe`에서 크기 3종마다 남 82·여 98개 선택 항목, 총 540개 선택 확인 통과. 선택 항목에는 파츠 외 토글과 배경 등이 포함된다. [아바타 테스트](../scripts/wardrobe-audit.cjs) |
| API 로직과 계약 | 임시 복사본에서 타입 검사·빌드·Vitest 테스트 16/16·OpenAPI 재생성 비교 통과. 빌드 출력과 도구 캐시를 임시 경로에 기록했다. [API 테스트](https://github.com/ChoiHyunSan/daytwo-api/tree/3422476/test) |
| 배포와 기기 | GitHub 앱 3개 워크플로와 서버 CI의 성공, `latest` APK 2개, API 상태·준비·명세 응답을 읽기 전용으로 확인했다. Android 연결 기기와 실행 중인 iOS 시뮬레이터가 없었다. 네이티브 설치와 양쪽 Google 로그인, 두 계정의 초대·공유 동기화, 인증된 R2 업로드·재생, 스토어 배포 이력과 운영 계정 설정은 확인 범위에 남아 있다. |

## 다음 작업 순서

1. 코디 오프라인 변경과 첨부 저장 부분 실패를 먼저 다룬다. 오프라인 추가·삭제 후 서버 복구, 여러 기기의 버전 충돌, 업로드 이후 API 실패를 회귀 테스트에 넣는다.
2. Worker 요청 제한과 계정 탈퇴·30일 정리의 운영 경로를 닫고, 앱 코디 캐시와 검색 기록을 계정 단위로 격리한다. 개발·배포 환경 설정과 DB 마이그레이션 적용을 CI 결과에서 추적할 수 있도록 한다.
3. 릴리스 PR의 실행 권한과 체크를 정상화한다. 웹 스모크를 CI에 추가하고, Android 설치본과 iOS 기기에서 두 테스트 계정으로 로그인 → 초대 → 공유 수정 → 미디어 → 재연결까지 확인한다.
