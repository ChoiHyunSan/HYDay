# 09. 데이터 모델 · 저장소 · API 경계 스펙

| 항목 | 내용 |
| --- | --- |
| **문서 ID** | `DATA` |
| **관련 코드** | `src/features/couple-journal/coupleJournal.ts`, `src/shared/domain/model.ts`, `src/services/repository/`, `src/features/couple-journal/useCoupleJournal.ts` |
| **연관 저장소** | `../daytwo-api` (HYDay-api) |
| **최종 갱신** | `2026-12-28` |

> **Single Source of Truth**: 데이터 구조, 정규화·마이그레이션 규칙, 저장소 인터페이스, 2단계 API 확장 계약은 이 문서에만 정의한다.

---

## 1. 루트 스키마 `CoupleJournal` (`DATA-01`)

| 필드 | 타입 | 기본값 / 제약 |
| --- | --- | --- |
| `name` | `string` | `''` (최대 40자) |
| `firstDay` | `string` | `''` (`YYYY-MM-DD`) |
| `includeFirstDay` | `boolean` | `true` |
| `anniversaryReminder` | `boolean` | `false` |
| `names` | `[string, string]` | `['', '']` (인덱스 `0`=파트너, `1`=나; 최대 30자) |
| `bubbles` | `[string, string]` | `['', '']` (최대 20자) |
| `active` | `0 \| 1` | `1` |
| `outfitSets` | `Partial<Record<0 \| 1, CoupleOutfitSet>>` | `{}` (`{ male?, female?, background? }`) |
| `looks` / `backgrounds` | `Partial<Record<0 \| 1, ...>>` | 레거시 호환 필드 (`normalizeJournal`에서 `outfitSets`로 이관) |
| `records` | `DaylogEntry[]` | `{ id, version, date, note, location, media[] }` (레거시 `title`은 `normalizeJournal`에서 `note`로 병합, `mood` 제거) |
| `authors` | `Record<string, 0 \| 1>` | `{}` (기록 ID → 작성자) |
| `comments` | `Record<string, PhotoComment[]>` | `{}` (`{ id, author, note }`) |
| `media` | `Record<string, string>` | `{}` (미디어 ID → MIME 타입) |
| `memos` | `MemoNote[]` | `{ id, title, body, owner, category?, pinned, collapsed?, size, height?, order, homeOrder, background, textColor?, checklist, items[], images[], bold?, underline?, italic?, fontSize? }` |
| `memoCategories` | `string[]` | `[]` (최대 20자, `'전체'`·중복 제외) |
| `symbolColors` | `[number, number, number]` | `[1, 0, 2]` (중복 불가, 범위 `0..5`) |
| `searchHistory` | `Partial<Record<'calendar' \| 'photos', string[]>>` | `{}` (스코프별 최대 8개) |
| `homeLayout` | `{ showFeed: boolean }` | `{ showFeed: true }` |
| `schedules` | `Schedule[]` | `{ id, title, date, endDate, start, end, allDay, note, location?, reminder, owner: 0\|1\|2\|3, color?: number, items?: MemoCheckItem[] }` |
| `stickers` | `Record<string, string>` | `{}` (날짜 `YYYY-MM-DD` → 스티커 ID, 1일 1개, 커플 공용) |

---

## 2. 정규화 · 마이그레이션 (`DATA-02`)

`normalizeJournal(raw)`은 저장소에서 읽은 모든 데이터에 대해 아래 보정을 보장한다.

1. **글씨색 레거시 매핑**: `#2B2B2B → #000000`, `#C57D09 → #8C5600`, `#2D6CB5 → #3874CE`, `#6B4EAA → #533B99`.
2. **위젯 크기 스냅**: 숫자 `height`를 `sm(46) / md(100) / lg(154)` 중 가장 가까운 스냅 높이로 정규화.
3. **상징색 중복 보정**: 범위 밖이거나 중복된 `symbolColors`는 미사용 팔레트 인덱스로 자동 치환.
4. **아바타 코디 통합**: 커플 단일 공용 코디 규약에 따라 `outfitSets[0]`·`outfitSets[1]`을 하나의 공용 `CoupleOutfitSet`으로 동기화(레거시 `looks`/`backgrounds` 포함 자동 마이그레이션). 서버 `PATCH /v1/space/member/me` 및 `/v1/saved-outfits`도 같은 커플 공간의 두 멤버가 단일 코디·저장 목록을 공유하도록 처리한다.
5. **순번 재정렬**: `memos`의 `order`를 `0..n-1` 연속 정수로 정규화, `homeOrder` 누락 시 `order` 승계.

---

## 3. 저장소 경계 · 낙관적 상태 갱신 (`DATA-03`)

- **인터페이스 (`JournalRepository`)**: `readonly mode: 'local' | 'remote'`, `load(): Promise<CoupleJournal>`, `save(journal: CoupleJournal): Promise<CoupleJournal | void>`.
- **데모/오프라인 구현 (`LocalJournalRepository`)**: `EXPO_PUBLIC_APP_VARIANT=demo` 또는 `EXPO_PUBLIC_API_BASE_URL` 미설정 시 `AsyncStorage`(`daytwo.demo.v1` / `daytwo.journal.v1`)로 동작.
- **실제 서비스 구현 (`RemoteJournalRepository`)**: `!isDemo && EXPO_PUBLIC_API_BASE_URL`일 때 자동 활성화.
  - 인증: Google OIDC(`@react-native-google-signin/google-signin` 네이티브 / GIS 웹) → `POST /v1/auth/google`, 토큰은 네이티브 `expo-secure-store`(웹 `AsyncStorage`)에 저장, `401` 발생 시 단일 비행(single-flight) `POST /v1/auth/refresh` 회전 후 재시도.
  - 공통 헤더: `EXPO_PUBLIC_DEV_API_KEY`가 있으면 모든 `/v1/*` 요청에 `X-Dev-Key` 자동 첨부.
  - 조회/동기화: `GET /v1/space/snapshot`(`ETag`/`304` 지원, `404` 시 `POST /v1/space` 자동 생성), 저장 시 이전 스냅샷과 차분 비교해 변경된 도메인만 REST 호출하며 서버가 발급한 UUID·`version`으로 낙관적 상태를 즉시 재조정한다.
  - 기기 전용 설정(`homeOrder`, `collapsed`, `homeLayout`, `searchHistory`, 알림 스위치)은 `AsyncStorage`(`daytwo.remote.prefs.v1`)에 분리 보관해 스냅샷과 병합한다.
  - 미디어: 신규 첨부 시 3단계(`upload-url` → `PUT` → `complete`) 업로드 후 서버 `mediaId`로 치환, 원격 조회 시 35ms 마이크로 배치(`POST /media/urls`, 50개 단위) + TTL 캐시로 서명/인증 소스를 제공한다.
  - 파트너 초대: `POST /v1/invites`(24시간 코드 발급) 및 `POST /v1/invites/accept`(코드 수락 후 공간 재조회).
- **낙관적 업데이트 (`useCoupleJournal.update`)**: 상태 변환 결과를 React 상태에 즉시 반영한 뒤 비동기 `save()` 호출 → 편집 직후 프레임 드랍·빈 화면 방지.
- **플랫폼 어댑터 분리**: 미디어(`src/services/media/media.ts` ↔ `media.native.ts`), 알림(`src/services/reminders/reminders.ts` ↔ `reminders.native.ts`).

---

## 4. 2단계(DayTwo API) 연동 매핑 (`DATA-04`)

| 앱 도메인 | 2단계 `RemoteJournalRepository` 확장 필요사항 |
| --- | --- |
| 디데이 · 커플 이름 · 말풍선 | 커플 공간 메타데이터 `GET/PATCH` 확장 |
| 상징 색상 (`symbolColors`) | 커플 공유 설정 동기화 + 서버 중복 충돌 검증(`409`) + 본인/함께 수정 권한 제어 |
| 메모 · 체크리스트 · 카테고리 | 메모·카테고리 CRUD + 기기별 `homeOrder` / 공유 `order` 분리 정책 확정 |
| 다일 일정 (`schedules`) | `endDate`, `owner(0/1/2/3)`, `color(0..5)`, `items[]`, `location` 필드 동기화 (`0004` 마이그레이션) |
| 캘린더 스티커 (`stickers`) | `PUT /v1/spaces/{spaceId}/stickers/{date}` upsert/delete 및 스냅샷 `stickers` 맵 동기화 (`calendar_stickers` 테이블) |
| 데이로그 · 코멘트 · 미디어 | 기존 기록·코멘트·미디어 API에 `location`, 최대 12개 첨부, 서명 URL 연결 (`title`/`mood` 미사용) |
| 커플 아바타 코디 세트 | 사용자별 `CoupleOutfitSet` JSON 저장·조회 |
| 충돌 · 재시도 | `도토리데이-api`의 멱등성 키 + 낙관적 버전 충돌(`version`) 처리 UI 연결 |

---

## 5. 변경 이력

| 날짜 | 규칙 ID | 변경 요약 |
| --- | --- | --- |
| `2026-12-11` | `DATA-01` ~ `DATA-04` | v5 스키마, 레거시 정규화, 낙관적 업데이트, 2단계 API 매핑 기준 초안 작성 |
| `2026-12-12` | `DATA-01`, `DATA-02` | `DaylogEntry`에서 미사용 `title`·`mood` 제거 및 레거시 `title` → `note` 정규화 마이그레이션 추가 |
| `2026-12-12` | `DATA-03`, `DATA-04` | 실제 서비스 모드(`!isDemo && EXPO_PUBLIC_API_BASE_URL`)에 `DayTwoApiClient` + `RemoteJournalRepository` + `SecureStore` + Google OIDC + 3단계 미디어 동기화 + 초대 API 연동 |
| `2026-12-28` | `DATA-01`, `DATA-04` | `Schedule`에 `owner: 3(기타)`·`color(0..5)`·`items[]` 체크리스트 추가 및 커플 공용 `stickers` (`calendar_stickers` 테이블·`PUT /v1/spaces/{spaceId}/stickers/{date}`) 스키마·마이그레이션(`0004`) 반영 |
