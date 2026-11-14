# 제5인격 랜덤 캐릭터 봇

한국어 슬래시 명령어 `/랜덤`으로 생존자 또는 감시자를 선택해 캐릭터를 무작위 추천하는 디스코드 봇입니다. 결과는 임베드로 표시되고, 캐릭터별 이미지 URL을 설정하면 작은 이미지도 함께 표시됩니다.

## 디스코드 개발자 포털 설정

1. [Discord Developer Portal](https://discord.com/developers/applications)에서 **New Application**을 눌러 애플리케이션을 만듭니다.
2. 애플리케이션의 **Bot** 메뉴에서 봇을 추가하고 봇 토큰을 생성합니다. 토큰은 비밀번호처럼 취급하고 GitHub나 채팅에 올리지 마세요.
3. **OAuth2 → General**에서 `Application ID`를 복사합니다. 이것이 `CLIENT_ID`입니다.
4. 봇을 넣을 Discord 서버에서 개발자 모드를 켠 후 서버를 우클릭해 **서버 ID 복사**를 선택합니다. 이것이 `GUILD_ID`입니다.
5. **OAuth2 → URL Generator**에서 `bot`과 `applications.commands` 범위를 선택하고, `Send Messages`와 `Embed Links` 권한으로 생성된 초대 링크를 열어 봇을 서버에 초대합니다.

## 준비물

- Node.js 20 이상
- Discord 개발자 포털에서 만든 봇 애플리케이션과 봇 토큰
- 봇을 초대할 테스트 서버의 ID

## 설치 및 실행

1. PowerShell에서 프로젝트 폴더로 이동합니다.

   ```powershell
   cd "C:\Users\user\Documents\제5인격-랜덤봇"
   ```

2. 의존성 패키지를 설치합니다.

   ```powershell
   npm.cmd install
   ```

3. `.env.example`을 같은 폴더에 `.env`로 복사하고, `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`에 실제 값을 입력합니다.

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

4. 서버 전용 `/랜덤` 슬래시 명령어를 등록합니다.

   ```powershell
   npm.cmd run register-commands
   ```

5. 봇을 실행합니다. 이 터미널을 닫으면 봇도 종료되므로, 사용하는 동안 실행 상태로 두세요.

   ```powershell
   npm.cmd start
   ```

6. Discord 서버에서 `/랜덤`을 입력하고 `생존자` 또는 `감시자`를 선택합니다.

`/랜덤`이 바로 보이지 않으면 봇이 초대된 서버인지 확인하고 명령어 등록을 다시 실행하세요. 24시간 내에 실행했던 슬래시 명령어도 보이지 않는다면 봇 초대 링크에 `applications.commands` 범위가 포함됐는지 확인하세요.

토큰은 비밀번호와 같으므로 다른 사람에게 공유하거나 공개 저장소에 올리지 마세요. `.env`는 Git에서 제외됩니다. 토큰이 노출되었다면 개발자 포털에서 재발급하세요. 봇을 계속 온라인으로 두려면 항상 켜져 있는 컴퓨터나 별도 호스팅 서비스에서 실행해야 합니다.

## Render에 상시 배포하기

이 저장소에는 Render의 Docker 기반 백그라운드 워커 설정(`render.yaml`, `Dockerfile`)이 포함되어 있습니다. Discord 봇은 HTTP 요청을 받지 않고 Gateway 연결을 유지하므로 **Background Worker** 유형으로 배포합니다. Render Background Worker는 현재 유료 서비스입니다. 배포 직전에 [가격 안내](https://render.com/pricing)를 확인하고, 무료 웹 서비스는 유휴 시 잠들 수 있으므로 이 봇의 상시 실행 용도로 선택하지 마세요.

1. GitHub에 로그인한 상태로 [Render](https://dashboard.render.com/)에 가입/로그인하고 GitHub 계정을 연결합니다.
2. **New → Blueprint**를 선택하고 `julie9578/identity-v-random-bot` 저장소를 연결합니다. Blueprint가 `render.yaml`의 `identity-v-random-bot` 워커를 인식해야 합니다.
3. 워커의 환경변수에 다음 값을 입력합니다. `DISCORD_TOKEN`은 Discord Developer Portal의 Bot 토큰, `CLIENT_ID`는 Application ID, `GUILD_ID`는 테스트 서버 ID입니다. 토큰은 Render의 환경변수/Secret UI에만 입력하고 GitHub 파일이나 채팅에 기록하지 마세요.
4. Render 대시보드에서 표시되는 인스턴스 유형과 예상 비용을 확인한 뒤 워커를 생성합니다. 설정된 빌드 방식은 Docker이며, Render가 `Dockerfile`로 이미지를 빌드하고 `node src/index.js`를 실행합니다.
5. 첫 배포가 완료되면 Render 대시보드의 **Logs**에서 `봇이 준비되었습니다` 메시지를 확인합니다. Discord의 `제5인격 봇 테스트` 서버에서 `/랜덤`을 호출해 봅니다.
6. `render.yaml`의 `autoDeploy: true`에 따라 GitHub `main` 브랜치에 새 커밋을 푸시하면 다시 배포됩니다. 로그가 없으면 Render 대시보드에서 배포 상태와 최근 로그를 확인하세요.

Render 호스팅을 구성하려면 Render 계정으로 GitHub에 로그인하고 저장소에 접근 권한을 승인해야 합니다. 이 단계는 사용자가 직접 완료해야 하며, 봇 토큰은 Render의 비밀 환경변수 입력란에 붙여넣으세요. `.env` 파일은 Render에 업로드하지 않습니다. 다른 호스팅 업체를 사용한다면 Dockerfile의 컨테이너 실행 방식을 선택하고 동일한 환경변수를 Secret으로 등록하세요.

## 로컬 검증

```powershell
npm.cmd ci
npm.cmd test
```

GitHub Actions도 push 및 pull request마다 동일한 harness를 실행합니다.

## 캐릭터 이름과 이미지 수정

`characters.json`의 `survivor`와 `hunter` 배열을 수정하면 됩니다. 각 항목은 아래 형식입니다.

```json
{ "name": "표시할 캐릭터 이름", "image": "https://이미지-주소" }
```

이미지 주소를 모르면 `image`를 빈 문자열로 두세요. 직접 사용할 권리가 있는 HTTPS 이미지 주소를 넣는 것을 권장합니다. 기본 명단과 한국어 캐릭터 표기는 나무위키의 [생존자 문서](https://namu.wiki/w/제5인격/생존자)와 [감시자 문서](https://namu.wiki/w/제5인격/감시자)를 참고했습니다. 나무위키 문서의 내용은 편집에 따라 달라질 수 있으며, 이 프로젝트는 목록을 자동 동기화하지 않습니다.