# 하이데이 (HY DAY)

함께한 날, 메모·체크리스트, 캘린더 일정과 데이로그를 기록하고 두 캐릭터를 꾸미는 Expo 앱입니다.
Figma의 ‘디데이 어플 (핑크색)’ 페이지(31개 프레임)를 기준으로 홈, 캘린더, 데이로그, 프로필을 구성했습니다.

- [앱 화면 보드](design/daytwo-app-board.html)
- [구현 스펙](docs/implementation-spec.md)
- [디자인 시스템](DESIGN.md)
- [모바일과 API 구조](docs/architecture.md)
- [릴리즈와 Android APK CI](docs/release-ci.md)

## 실행 및 검증

Node.js 24에서 `npm ci`로 설치합니다. 1단계는 기기 로컬 저장소(`LocalJournalRepository`)를 사용하며 API 서버 없이 실행됩니다.

- 일반 프로토타입: `npm start -- --clear`
- 샘플 데이터 데모: `npm run start:demo`
- 로컬 데모 빌드: `npm run build:demo:android` / `npm run build:demo:ios`
- 로직 검증: `npm run typecheck`, `npm run test:coverage`, `npm run test:coverage:native`
- 웹 UI 스모크: `npm run export:demo:web` 후 `http://127.0.0.1:4784/`에서 열고 `npm run test:demo` 실행
