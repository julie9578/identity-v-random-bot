# AGENTS.md

## 프로젝트 개요

- 한국어 Discord 봇으로 `/랜덤 캐릭터`는 진영별 캐릭터 하나를, `/랜덤 인격`은 진영별 인격 두 개 조합을 무작위 추천합니다. `랜덤`은 상위 명령이며 `캐릭터`와 `인격`은 하위 명령입니다. `/랜덤 팀`은 생존자 4명과 감시자 1명을, `/랜덤 맵`은 맵 하나(모드: 랭킹전·모든 맵·연합 사냥)를 뽑습니다.
- 실행 환경: Node.js 22 이상(운영은 24 LTS, Node 20은 2026년 4월 지원 종료), CommonJS, `discord.js` v14, `dotenv`.
- 저장소: `julie9578/identity-v-random-bot` (private, 기본 브랜치 `main`).

## 구조

- `src/index.js`: Discord Gateway 연결과 랜덤 명령 응답 처리
- `src/commands.js`: 등록과 처리 코드에서 공유하는 슬래시 명령 정의
- `src/personas.js`: 진영별 인격 목록과 중복 없는 두 인격 조합 선택
- `src/persona-images.js` 및 `assets/personas/`: 진영·조합별 자체 제작 시계 도식과 첨부파일 선택
- `src/updates.js` 및 `src/translations.js`: `/업데이트`용 공식 X 게시글 파싱·발췌와 일본어·영어 규칙 기반 부분 번역
- `src/verb-forms.js`: 일본어 동사 사전형 표에서 て형·〜ている·〜ない·〜たら·관형형 등 활용 번역 규칙을 만들어 `src/translations.js`에 제공
- `src/news-board.js` 및 `src/channel-cleanup.js`: 전용 채널 상단 `/업데이트` 소식판 찾기와 전용 채널 메시지 정리
- `src/heartbeat.js`: 선택 사항인 외부 상태 확인 신호(HEALTHCHECK_URL)
- `src/maps.js`: `/랜덤 맵`이 쓰는 한국어 맵 이름과 모드별 목록(나무위키 기준)
- `src/status.js`: `/상태` 명령(서버 관리자용)의 버전·가동 시간·소식 조회 상태 문구
- `src/announce-state.js`: 새 공식 게시글 자동 알림의 서버별 켜짐 설정(`/알림`: 상태는 누구나, 켜기·끄기는 서버 관리 권한 확인)과 마지막으로 알린 게시글 ID를 저장하는 파일 저장소
- `src/register-commands.js`: 테스트 서버 슬래시 명령 등록
- `characters.json`: 생존자·감시자 이름과 선택적 이미지 URL 데이터
- `scripts/harness.cjs`: 오프라인 데이터·명령 구조·구문·비밀 제외·배포 설정 검사
- `Dockerfile` 및 `render.yaml`: Render 상시 실행 Background Worker 배포 설정
- `deploy/oracle/`: Oracle Cloud Linux VM용 systemd 서비스(봇, 번역 점검 타이머) 및 설치/업데이트 스크립트
- `scripts/deploy-vm.sh`: 테스트·백업·교체·재시작 확인·자동 복구를 하는 VM 배포 스크립트(접속 정보는 Git 제외 `.deploy.env`)
- `.github/workflows/ci.yml`: push/PR 시 Node 22·24에서 CI harness 실행
- `scripts/translation-scan.cjs` 및 `data/post-archive.jsonl`: 공식 일본어·영어·엠마 소식 게시글의 번역 누락을 찾아 `translation-gap` 이슈로 올리고 읽은 게시글을 누적하는 점검 스크립트와 그 누적 파일(X가 GitHub Actions IP를 막으므로 Oracle VM의 systemd 타이머나 로컬에서 실행)
- `.env.example`: 필요한 환경변수 이름의 템플릿
- `.env`: 실제 Discord 자격 증명. 로컬 전용이며 절대 읽어 출력하거나 커밋하지 않습니다.

## 개발 및 검증

PowerShell에서 프로젝트 루트로 이동한 다음:

```powershell
npm.cmd install
npm.cmd test
npm.cmd run check
```

`npm.cmd test`는 Discord 계정/네트워크에 접속하지 않는 로컬 harness입니다. 명령 정의와 캐릭터 JSON, 두 JS 파일 문법, `.gitignore`의 비밀/로그 제외를 확인합니다.

배포 컨테이너를 로컬에서 검증할 수 있으면 `docker build -t identity-v-random-bot .`를 사용합니다. 컨테이너 실행 시 `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`를 플랫폼의 secret 환경변수로 제공해야 하며, 실제 토큰을 Docker build 인수나 이미지에 포함하지 않습니다.

Oracle Cloud 배포 스크립트는 OS 패키지 설치를 수행하지 않으며 Node.js 22+(운영은 24 LTS)와 npm이 필요합니다. 현재 Ubuntu 24.04 VM은 `/opt/identity-v-random-bot`에서 `identitybot` 시스템 사용자 및 `identity-v-random-bot.service`로 실행됩니다. VM의 비밀값은 `/etc/identity-v-random-bot.env`(root 전용 권한)에 두고 저장소에 복사하지 않습니다. 현재 VM은 아카이브로 배포했으므로 Git 저장소나 GitHub 인증이 있다고 가정하지 말고 README의 전송 절차를 확인합니다. GitHub 푸시는 VM에 자동으로 배포되지 않습니다.

Discord 작업은 명시적으로 필요하고 사용자가 제공한 설정이 유효할 때만 수행합니다:

```powershell
npm.cmd run register-commands
npm.cmd start
```

실제 Discord 로그인을 할 필요가 없다면 봇 프로세스를 시작하지 않습니다. `.env`의 토큰은 명령줄 인수, 로그, 채팅, 테스트 산출물에 절대로 기록하지 않습니다.

## 변경 규칙

- 기존 CommonJS 스타일과 프로젝트 의존성을 유지합니다. 새 라이브러리는 먼저 필요성을 검토합니다.
- 캐릭터 데이터는 `characters.json`의 `{ "name": "...", "image": "" }` 구조를 유지합니다. 진영 키는 `survivor`, `hunter`입니다.
- 랜덤 동작은 입력된 진영의 배열만 대상으로 합니다. 인격 추천은 각 진영의 네 인격에서 중복 없이 두 개를 선택하며 여섯 조합이 같은 확률이어야 합니다. 사용자 데이터가 잘못되었거나 빈 경우 명확히 실패하도록 합니다.
- 이미지는 선택 사항입니다. 캐릭터 URL이 있으면 HTTP(S)만 허용하고, 없거나 잘못된 URL이면 이름 추천은 계속 작동하도록 유지합니다. 인격 도식 파일이 없을 때도 텍스트 추천이 작동해야 합니다. Discord 첨부파일과 Docker 배포에 `assets/personas/`를 포함합니다.
- 테스트 harness는 실제 Discord API나 비밀값 없이 실행 가능해야 합니다.
- README의 사용자용 단계와 harness 검증을 코드 변경에 맞춰 함께 갱신합니다.
- 배포 변경 시 `.env`와 토큰을 절대 컨테이너 이미지, workflow 로그, `render.yaml` 값에 넣지 않습니다. 플랫폼 Secret에만 입력합니다.
- `.env`, 토큰, `node_modules`, `bot.log`, `bot-error.log`를 스테이징하지 않습니다. 커밋 전 아래를 확인합니다.

```powershell
git status --short
git diff --cached --name-only
git diff --cached --check
```

- Discord 봇 토큰은 비밀번호처럼 취급합니다. 이미 노출됐을 가능성이 있으면 Developer Portal에서 폐기·재발급하고 안전하게 `.env`에만 저장합니다.

## 기본 작업 흐름

- 사용자가 별도로 커밋 또는 푸시하지 말라고 하지 않는 한, 코드 변경 작업은 완료 후 `npm.cmd test`와 필요한 검증을 실행하고 Git 커밋 및 `origin/main` 푸시까지 진행합니다.
- 커밋 전 `.env`, 토큰, `node_modules`, `bot.log`, `bot-error.log`가 스테이징되지 않았는지 확인하고, 푸시 후 작업 트리와 원격 브랜치 상태를 확인합니다.