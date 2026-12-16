# 02. 내비게이션 · 공통 UX 스펙

| 항목 | 내용 |
| --- | --- |
| **문서 ID** | `UX` |
| **관련 코드** | `App.tsx`, `src/features/couple-journal/JournalModalHost.tsx`, `src/shared/ui/haptics.ts` |
| **디자인 기준** | Figma v5 하단 4탭 구조 + 조작성 개선 6종 |
| **최종 갱신** | `2026-12-16` |

---

## 1. 하단 4탭 및 상단 헤더 (`UX-01` ~ `UX-03`)

| ID | 영역 | 규칙 | 비고 |
| --- | --- | --- | --- |
| `UX-01` | 하단 탭 바 | `홈` · `캘린더` · `메모` · `데이로그` 순서. 최대 너비 `432`, 흰색 불투명도 `86%`, 모서리 반경 `24`의 바를 스크롤 화면 위에 띄운다. 바에는 테두리를 두지 않고 콘텐츠는 하단 안전 영역까지 이어진다. | 아이콘 `23`, 터치 영역 높이 `48`. 선택과 누르기 효과는 아이콘 뒤의 지름 `34` SVG 원으로 표시한다. 스크롤 끝 여백과 고정 버튼 위치에 하단 바 높이와 안전 영역을 반영한다. |
| `UX-02` | 상단 헤더 그라데이션 | 홈은 높이 `161px`(`hero`→`white`), 타 탭은 `95px`(`header`→`white`) SVG 수직 그라데이션 적용. | `insets.top` 차감, 최소 `touchTarget` |
| `UX-03` | 탭별 상단 액션 | **홈**: 우측 `내 프로필`·`홈 설정`. **캘린더**: 좌측 `←` 홈 복귀, 우측 `일정 검색`·`설정`. **데이로그**: 좌측 `←` 복귀, 중앙 제목(`나`/`파트너`/`함께`), 우측 `데이로그 검색`. **메모**: 좌측 `←` 홈 복귀, 우측 `메모 위젯 설정`. | `데이로그` 탭 진입 시 본인(`mine`)·단독(`single`) 기본 초기화 |

---

## 2. 모달 · 시트 호스트 (`UX-04`)

`JournalModalHost`가 전역 모달/시트를 단일 지점에서 관리한다. 전체화면 시트 열람 시 하단 탭 바는 노출하지 않는다.

| 상태 키 | 컴포넌트 | 표시 형태 |
| --- | --- | --- |
| `panel === 'relationship'` | `RelationshipEditor` | 하단 시트 |
| `panel === 'bubble'` | `BubbleEditor` | 하단 시트 |
| `panel === 'profile'` | `NameEditor` | 하단 시트 |
| `panel === 'colors'` | `SymbolColorEditor` | 하단 시트 |
| `panel === 'settings'` | `SettingsSheet` | 하단 시트 |
| `panel === 'help'` | `SupportDraft` | 하단 시트 |
| `panel === 'memo'` | `QuickMemoEditor` | 전체화면 시트 |
| `panel === 'wardrobe'` | `AvatarDressing` | 전체화면 시트 |
| `schedule` | `ScheduleEditor` | 하단 시트 |
| `searchScope` | `JournalSearch` | 전체화면 시트 |
| `viewing` (`!composing`) | `PhotoDetail` (+ 내부 댓글 시트) | 전체화면 시트 |
| `composing` | `PhotoComposer` | 전체화면 시트 |

---

## 3. 공통 인터랙션 규칙 (`UX-05` ~ `UX-07`)

### `UX-05` Android 하드웨어 뒤로가기 (`BackHandler`) 우선순위

열려 있는 모달/시트는 `Modal.onRequestClose`가 우선 처리하며, 메인 화면에서는 아래 순서로 단계 복귀한다.

1. 열려 있는 팝오버 닫기 (`homeMenu`, `profileMenu`, `sortMenu`, `memoMenu`)
2. 현재 탭(`home` 또는 `memo`)의 위젯 편집 모드 종료
3. `photos` 탭에서 파트너 데이로그(`photoOwner === 'partner'`) 열람 중이면 내 데이로그 복원 + 진입 전 탭(`partnerReturnTab`) 복귀
4. `home` 이외 탭이면 `home` 탭으로 이동
5. `home` 기본 상태에서는 `false` 반환 (OS 기본 종료)

### `UX-06` 활성 하단 탭 재터치

| 현재 활성 탭 | 재터치 시 동작 | 햅틱 |
| --- | --- | --- |
| `홈` · `사진` · `메모` | `scrollTopTick` 증가 → 스크롤 최상단으로 부드럽게 이동 | 없음 |
| `캘린더` | `calendarFocus`를 `today`로 갱신 → 오늘 날짜 및 현재 월로 즉시 복귀 | 없음 |

### `UX-07` 촉각 햅틱 피드백 (`expo-haptics`) 매핑

웹에서는 자동 무동작(no-op), 미지원 기기 예외는 안전하게 무시한다.

| 강도 | 함수 | 트리거 지점 |
| --- | --- | --- |
| **Light** | `hapticLight()` | 체크리스트 완료 토글, 캘린더 월 스와이프, 캘린더 선택일 재탭 일정 추가, 메모 별(`★`) 토글 |
| **Medium** | `hapticMedium()` | 홈·메모 위젯 롱프레스(450ms) 위치 편집 진입, 캘린더 날짜 롱프레스(450ms) 일정 추가 |
| **Selection** | `hapticSelection()` | 위젯 하단 테두리 드래그 리사이즈 `sm ↔ md ↔ lg` 스냅 경계 통과, 리사이즈 핸들 탭 순환 |

### `UX-09` 탄성 당겨서 새로고침 (`PullToRefresh`)

- **적용 대상 4곳**: `홈` 탭 (`HomeScreen`), `데이로그` 탭 (`PhotoGallery`), `메모` 탭 (`MemoBoard`), 데이로그 게시물 상세 (`PhotoDetail`의 `Sheet` 스크롤 영역).
- **동작**: 제스처가 최상단(`scrollY <= 1`)에서 단일 손가락으로 시작해 `18px` 이상 아래로 당겨질 때만 활성화된다(중간 스크롤·핀치·미세 터치 오작동 방지, 드래그 중 리렌더/`pointerEvents` 토글 없이 네이티브 드라이버로만 이동). 러버밴드 저항 곡선(`maxPull: 104px`)으로 전체 화면 콘텐츠가 부드럽게 내려오며, 진동 없이 임계값(`58px`) 이상에서 손을 놓으면 `56px` 위치에 안정적으로 머물며 `useCoupleJournal.refresh()`를 수행한 뒤 부드럽게 복귀한다.
- **충돌 방지**: 홈·메모 탭에서 위젯 편집 모드 또는 드래그 중에는 비활성화되며, 수평 스와이프(`PhotoGallery` 좌우 전환)와 수직 방향 각도를 분리해 간섭하지 않는다.

---

## 4. 백그라운드 동기화 (`UX-08`)

- **날짜 갱신**: 30초 간격 타이머 및 `AppState === 'active'` 복귀 시 `today`(`localDate()`)를 자동 갱신한다.
- **로컬 알림 예약**: `data.schedules`, `data.firstDay`, `data.anniversaryReminder`, `today` 변경 시 `scheduleReminders`를 자동 호출한다(기념일 알림 + 오늘 이후 알림 설정 일정; 종일 `09:00`, 시간 지정은 시작 시각).

---

## 5. 변경 이력

| 날짜 | 규칙 ID | 변경 요약 |
| --- | --- | --- |
| `2026-12-11` | `UX-01` ~ `UX-08` | 하단 4탭, BackHandler 5단계, 햅틱 3단계, 활성 탭 재터치 기준 초안 작성 |
| `2026-12-12` | `UX-06`, `UX-07` | 활성 하단 탭 재터치 및 데이로그 좌우 스와이프 진동 제거 |
| `2026-12-12` | `UX-07`, `UX-09` | 당겨서 새로고침 중 `pointerEvents` 토글·이중 진동 제거 및 최상단 시작(`onBegin`)·`22px` 데드존·단일 포인터 적용 |
| `2026-12-11` | `UX-07`, `UX-09` | 4개 화면 당겨서 새로고침(`RefreshControl`) 및 햅틱 매핑 추가 |
| `2026-12-11` | `UX-09` | 화면이 실제로 당겨졌다가 스프링으로 복귀하는 탄성 `PullToRefresh` 래퍼로 고도화 |
| `2026-12-15` | `UX-01` | 메모와 데이로그 순서 교체, 낮은 흰색 하단 바와 활성 아이콘 원형 배경 적용 |
| `2026-12-16` | `UX-01` | 선택·누르기 배경을 SVG 원으로 그리고, 스크롤 콘텐츠를 하단 안전 영역까지 표시 |
