# 개발 및 기여 안내

## 개발 환경

Expo SDK 57과 Node.js 24를 사용한다. 설치 버전은 `package-lock.json`을 따르고, 설치는 `npm ci`를 사용한다. `npx expo start --go`로 개발 서버를 열고 `a` 또는 `i`로 시뮬레이터를 연결한다.

- Android는 Android SDK를 갖춘 에뮬레이터나 실제 기기에서 먼저 확인한다.
- iOS는 Xcode 시뮬레이터나 실제 기기에서 확인한다.
- 1단계 프로토타입은 API 서버 없이 기기 로컬 저장소(`LocalJournalRepository`)로 동작한다. 추후 2단계에서 `JournalRepository` 경계를 통해 HYDay API를 연결한다.

## 프로젝트 스킬

공식 Expo 스킬 및 프로젝트 UI/아바타 검수 스킬을 `.agents/skills`에 둔다.

- Expo 작업은 `expo-overview`로 시작하고 화면·컴포넌트는 `expo-native-ui`, `expo-design-system`을 참고한다.
- [daytwo-ui-review](.agents/skills/daytwo-ui-review/SKILL.md): 반응형, 긴 텍스트 말줄임, 자간·정렬 균형, 접근성과 웹 스모크 검증을 다룬다.
- [daytwo-avatar-assets](.agents/skills/daytwo-avatar-assets/SKILL.md): 1080 × 1337 캐릭터 코디 파츠 좌표·마스크·PNG 저장 검증을 다룬다.

## 변경 검증

1. `npm run typecheck`와 `npm run test:coverage`를 실행한다.
2. 변경한 흐름을 Android에서 실행하고, 공통 UI는 iOS와 웹에서도 확인한다.
3. 웹 데모 스모크는 아래와 같이 실행한다.

```sh
npm run export:demo:web
python3 -m http.server 4784 --bind 127.0.0.1 --directory artifacts/demo/web
npm run test:demo
```

4. 기능 단위로 변경을 스테이징하고 [Git 커밋 컨벤션](docs/git-commit-conventions.md)을 따른다.

## Markdown 작성

- 문서마다 `#` 제목 하나를 쓰고 `##`, `###` 순으로 절을 구성한다.
- 문서 본문은 한국어로 쓰고 명령, 코드 식별자, 파일 이름은 실제 표기를 사용한다.
- 저장소 안의 문서는 상대 경로로 연결한다.
