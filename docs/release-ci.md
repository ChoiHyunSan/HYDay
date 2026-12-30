# 릴리즈와 Android APK CI

하이데이는 GitHub Actions와 `release-please`를 사용해 버전을 관리하고 일반 Android APK를 자동으로 빌드한다.

## 워크플로 구성

| 워크플로 | 파일 | 동작 |
| --- | --- | --- |
| CI | [.github/workflows/ci.yml](../.github/workflows/ci.yml) | `main` 푸시와 PR마다 타입 검사, 테스트·커버리지, 일반 앱 Expo 설정과 아바타 자산 무결성 검증 실행 |
| Release Please | [.github/workflows/release-please.yml](../.github/workflows/release-please.yml) | Conventional Commits 기반으로 릴리즈 PR 생성·갱신, PR 머지 시 태그·GitHub Release 생성 후 APK 빌드 워크플로 호출 |
| Build Android APK | [.github/workflows/build-android-apk.yml](../.github/workflows/build-android-apk.yml) | 일반 코드 푸시·수동 실행 시 APK를 빌드하고 `latest`를 갱신한다. Release Please 릴리즈 PR 머지 시 해당 태그 빌드 한 번으로 `daytwo-vX.Y.Z.apk`와 `daytwo-latest.apk`를 게시한다. |

## 버전 관리 흐름 (`release-please`)

1. `main`에 Conventional Commits(`feat:`, `fix:`, `!` 등)로 커밋을 푸시한다.
2. `Release Please` 워크플로가 `package.json`, `package-lock.json`, `app.json`(`expo.version`), `CHANGELOG.md`를 갱신하는 Release PR을 자동으로 유지한다.
3. Release PR을 머지하면 `vX.Y.Z` 태그와 GitHub Release가 생성되고, Release Please가 호출한 빌드에서 `daytwo-vX.Y.Z.apk`를 릴리즈 에셋으로 첨부하고 같은 APK를 `latest`에 게시한다. 더 최신 APK가 이미 게시된 경우 태그 릴리즈만 유지한다.
4. Android `versionCode`는 [app.config.js](../app.config.js)에서 `major * 1_000_000 + minor * 1_000 + patch`로 자동 계산된다.

## 수동 APK 빌드

GitHub Actions의 **Build Android APK** 워크플로에서 `Run workflow`를 눌러 일반 APK를 수동 빌드하고 아티팩트를 내려받을 수 있다. ABI와 `latest` 게시 여부를 지정할 수 있다.

로컬에서는 아래 명령을 사용한다.

```sh
npm run build:android:apk
npm run build:android:apk:demo
```

데모 실행과 검증은 [로컬 데모 안내](demo-build.md)를 따른다. 이미 게시한 데모 APK는 기존 릴리즈에서 내려받을 수 있다.

## 반복 빌드 속도

2026-12-16~19 일반 APK 성공 빌드 4건의 전체 시간은 `5분 18초~6분 47초`, APK 생성 단계는 `3분 30초~4분 58초`였다. 2026-12-30 실측(`run 52659071180`, `52665193828`) 기준 `Build Android APK`는 `2분 31초~2분 45초`, 전체 푸시→`latest` 게시까지는 `4분 25초~4분 30초`였으며 세 가지 구조적 병목이 확인됐다: (1) `@react-native/gradle-plugin`이 릴리즈 빌드에도 매 러너마다 달라지는 호스트 IP를 `react_native_dev_server_ip` 리소스로 주입해 순수 JS 커밋에서도 `mergeReleaseResources`·`processReleaseResources`·`:app:minifyReleaseWithR8`(60~68초) 캐시가 매번 무효화됨, (2) `expo-modules-core` PCH 때문에 `ccache` 적중률이 `44.76%(47/105)`에 머무름, (3) 별도 `publish-latest` 잡이 ~35~45초의 추가 지연을 발생시킴.

- `setup-gradle`의 의존성·빌드 캐시와 Metro 변환 캐시를 재사용한다.
- `scripts/build-android-apk.sh`에서 릴리즈 빌드에 `reactNativeDevServerIp=localhost`·`reactNativeDevServerPort=8081`을 고정해 러너별 임시 IP로 인한 `generateReleaseResValues`→`mergeReleaseResources`→`processReleaseResources`→`minifyReleaseWithR8`(60~68초) 캐시 무효화와 ~96MB `gradle-build-cache` 재업로드를 제거했다.
- C++ 컴파일 캐시(`ccache-v3`)는 `pch_defines`, `CCACHE_NOHASHDIR=true`, `CCACHE_PCH_EXTSUM=true`를 활성화해 `expo-modules-core` 사전 컴파일 헤더(`ExpoHeader.pch`) 소비 파일 58건까지 캐시 적중시키고, 미스가 있을 때만 저장한다. 로컬 빌드 스크립트(`scripts/build-android-apk.sh`)도 `ccache`가 설치되어 있으면 `CCACHE_BASEDIR`와 동일한 설정을 자동 적용한다.
- Gradle/Kotlin 데몬에 `-XX:+UseParallelGC` 및 `org.gradle.vfs.watch=false`를 적용해 일회성 릴리즈 빌드(R8·Kotlin 컴파일) 처리량을 높였다.
- 단일 APK 체제에 맞춰 `latest` GitHub Release 갱신을 `build` 잡 직후 단계로 통합해 별도 러너 부팅·체크아웃·아티팩트 재다운로드 지연을 제거했다. `latest` 태그는 `compare/${BUILD_SHA}...${latest_sha}` 가드로 최신 커밋만 게시한다.
- 릴리즈 PR의 merge/squash 푸시에서는 일반 APK 빌드를 건너뛰고 Release Please가 호출하는 정식 빌드에서 단일 APK를 두 릴리즈에 사용한다.
- R8, 리소스 축소, 서명, APK 무결성 검사는 기존 배포 빌드와 동일하게 수행한다.

## 서명 키 시크릿

동일한 서명으로 기기 데이터를 유지하며 덮어쓰기 업데이트하려면 GitHub 저장소 Secrets에 아래 4개 값을 등록한다.

- `ANDROID_KEYSTORE_BASE64`: PKCS12 키스토어 파일의 base64 인코딩 문자열
- `ANDROID_KEYSTORE_PASSWORD`: 키스토어 비밀번호
- `ANDROID_KEY_ALIAS`: 키 별칭
- `ANDROID_KEY_PASSWORD`: 키 비밀번호

서명 설정은 [plugins/withAndroidReleaseSigning.js](../plugins/withAndroidReleaseSigning.js)가 `expo prebuild` 시 `android/app/build.gradle`에 주입한다.

## 실서비스 출시 전 CI TODO

### 1단계: 클로즈드 베타 직전
- [ ] `main` 브랜치 보호 규칙 적용(PR 필수·CI 통과 필수) 및 `release-please` GitHub App 토큰 전환(`action_required` 해소)
- [ ] 크래시 리포팅(Sentry 등) 연동 및 CI에서 R8 `mapping.txt`·Hermes JS sourcemap 자동 업로드
- [ ] ESLint/Prettier 검사, 의존성 취약점(`npm audit` / Dependabot), 시크릿 스캔(Gitleaks) 추가

### 2단계: 스토어 첫 출시
- [ ] Android Play Store용 AAB(`:app:bundleRelease`, 멀티 ABI `armeabi-v7a,arm64-v8a`) 빌드 및 Play App Signing(Upload Key) 분리
- [ ] AAB 전환 시 `expo.useLegacyPackaging=false`·`android.enableBundleCompression=false`(Hermes `mmap` TTI 최적화) 전환 검토
- [ ] iOS 릴리즈 빌드(`.ipa`) 및 App Store Connect API Key(`.p8`) 기반 서명 파이프라인 추가
- [ ] `dev` / `staging` / `production` 환경 분리 및 프로덕션 시크릿용 GitHub Environments 승인 게이트 구성
- [ ] Google Play Internal Testing / Apple TestFlight 자동 제출(Fastlane 또는 EAS Submit) 및 `CHANGELOG.md` 기반 릴리즈 노트 동기화
- [ ] 스토어 정책 점검 자동화(권한 문구, iOS `PrivacyInfo.xcprivacy`, 오픈소스 라이선스 고지 생성)

### 3단계: 실서비스 운영
- [ ] Play Store 단계적 롤아웃(10% → 50% → 100%) 및 크래시 프리 세션률 임계치 알림
- [ ] 긴급 JS/UI 패치용 `expo-updates`(EAS Update) 도입 및 `runtimeVersion` fingerprint 정책 적용
- [ ] 번들·APK/AAB 용량 회귀 임계치 경고 자동화
- [ ] 네이티브 E2E 스모크(Maestro 등) 및 `도토리데이-api` 연동 시 OpenAPI 계약 테스트 추가
