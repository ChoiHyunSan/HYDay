# 10. QA · 빌드 · CI/CD 스펙

| 항목 | 내용 |
| --- | --- |
| **문서 ID** | `OPS` |
| **관련 코드** | `package.json`, `app.json`, `app.config.js`, `plugins/withAndroidReleaseSigning.js`, `scripts/`, `.github/workflows/` |
| **참고 문서** | [docs/release-ci.md](../release-ci.md), [docs/demo-build.md](../demo-build.md) |
| **최종 갱신** | `2026-12-22` |

---

## 1. 자동화 검증 기준 (`OPS-01`)

| 검증 항목 | 명령 | 통과 기준 |
| --- | --- | --- |
| 타입 검사 | `npm run typecheck` | TypeScript 오류 0건 |
| 도메인 테스트 + 커버리지 | `npm run test:coverage` | `model.ts`, `holidays.ts`, `media-types.ts`, `coupleJournal.ts` 대상 Lines ≥ 90%, Functions ≥ 90%, Branches ≥ 85% |
| 네이티브 어댑터 커버리지 | `npm run test:coverage:native` | `src/services/**/*.native.ts` 대상 Lines/Functions/Branches ≥ 90% |
| 아바타 자산 무결성 | `npm run assets:wardrobe:check` | 여성·남성 매니페스트, 카탈로그, PNG 경계 일치 |
| 공백 검사 | `git diff --check` | 경고 0건 |

웹 데모의 4해상도 스모크는 [로컬 데모 검증 절차](../demo-build.md#웹-스모크-테스트)를 따른다.

---

## 2. Android APK 최적화 · 서명 빌드 (`OPS-02` ~ `OPS-03`)

| ID | 영역 | 규칙 |
| --- | --- | --- |
| `OPS-02` | 용량 · 빌드 속도 최적화 (`scripts/build-android-apk.sh`, `build-demo.sh`) | `android.enableMinifyInReleaseBuilds=true` (R8), `android.enableShrinkResourcesInReleaseBuilds=true`, `android.enablePngCrunchInReleaseBuilds=true`, `android.enableBundleCompression=true`, `expo.useLegacyPackaging=true`, `expo.gif.enabled=false`, 기본 ABI `arm64-v8a`. 또한 `org.gradle.caching=true`, `org.gradle.parallel=true`, `lintVitalRelease` 생략, GitHub Actions의 Gradle·`ccache`·`/tmp/metro-cache` 캐시로 반복 빌드 속도를 개선한다. `ccache`는 컴파일러 내용 해시, 체크아웃 기준 경로, 새 컴파일 결과가 생긴 커밋의 캐시 갱신과 빌드별 적중률을 적용한다. 프로덕션 빌드는 `coupleDemoMedia` 정적 제거로 데모 샘플 사진(~1.2MB)을 제외한다. |
| `OPS-03` | 버전 코드 · 서명 · 무결성 | `app.config.js`에서 `versionCode = major * 1_000_000 + minor * 1_000 + patch` 자동 산출(`ANDROID_VERSION_CODE` 오버라이드 가능). `withAndroidReleaseSigning.js`로 키스토어 서명 주입. 산출물은 `unzip -tq` 무결성, `apksigner verify`(릴리즈 서명 강제 확인), `zipalign -c -P 16`(16KB 페이지 정렬) 검증 및 `.sha256` 체크섬 생성. |

### 로컬 빌드 명령

- 일반 릴리즈 APK: `npm run build:android:apk` → `artifacts/android/daytwo-v<version>.apk`
- 데모 릴리즈 APK: `npm run build:android:apk:demo` → `artifacts/android/daytwo-demo-v<version>.apk`
- 배포용 데모 APK+ZIP: `npm run build:demo:android` → `artifacts/demo/android/daytwo-demo.apk` & `daytwo-demo.apk.zip`

---

## 3. GitHub Actions 워크플로 (`OPS-04`)

| 워크플로 | 파일 | 트리거 | 동작 |
| --- | --- | --- | --- |
| CI | `.github/workflows/ci.yml` | `main` push / PR | `typecheck`, `test:coverage`, `test:coverage:native`, 일반 앱 `expo config --type introspect`, `assets:wardrobe:check` |
| Release Please | `.github/workflows/release-please.yml` | `main` push | Conventional Commits 기반 Release PR 유지, 머지 시 태그·Release 생성 후 APK 빌드 호출 |
| Build Android APK | `.github/workflows/build-android-apk.yml` | `main` 코드 push(Release Please merge/squash 릴리즈 제외) / 수동(`workflow_dispatch`) / 릴리즈 호출 | 일반 앱 APK를 빌드하고 `latest`에는 `daytwo-latest.apk`, 정식 태그 릴리즈에는 `daytwo-vX.Y.Z.apk`를 게시한다. `main`의 정식 릴리즈 빌드는 하나의 APK를 태그와 `latest`에 공유하고 이전 빌드의 `latest` 덮어쓰기를 방지한다. 세부 운영은 [릴리즈 안내](../release-ci.md)를 따른다. |

---

## 4. 변경 이력

| 날짜 | 규칙 ID | 변경 요약 |
| --- | --- | --- |
| `2026-12-11` | `OPS-01` ~ `OPS-04` | 19MB R8 최적화, 4해상도 Playwright, GitHub Actions 3종 워크플로 기준 초안 작성 |
| `2026-12-11` | `OPS-04` | `main` 코드 푸시·수동 빌드 시 GitHub Releases `latest`에 직접 다운로드 가능한 `.apk` 자동 게시 추가 |
| `2026-12-12` | `OPS-02` ~ `OPS-04` | GitHub Release 에셋을 일반·데모 `.apk` 2종으로 정리(`.apk.zip`/`.sha256`/중복 버전 에셋 제거, 구 에셋 자동 삭제), Actions Node 24 최신화, 공유 `ccache`·`/tmp/metro-cache` 경로 수정, 릴리즈 PR 중복 빌드 방지, `apksigner`·`zipalign -P 16` 검증 추가 |
| `2026-12-16` | `OPS-01`, `OPS-04` | GitHub Actions는 일반 앱을 검증·빌드하고 데모 빌드와 스모크는 로컬에서 실행 |
| `2026-12-22` | `OPS-02`, `OPS-04` | 기존 C++ 캐시 적중률 0% 및 릴리즈 PR 머지의 중복 빌드를 확인하고 캐시 갱신·컴파일러 해시 기준과 단일 APK 게시 경로를 개선 |
