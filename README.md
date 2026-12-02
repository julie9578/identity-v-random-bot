# 제5인격 랜덤 캐릭터 봇

한국어 슬래시 명령어 `/랜덤 캐릭터`와 `/랜덤 인격`으로 생존자 또는 감시자를 선택해 무작위 추천을 받는 디스코드 봇입니다. `/랜덤`은 상위 명령이고 `캐릭터`와 `인격`은 하위 명령입니다. 캐릭터 결과는 이미지 URL이 설정되어 있으면 작은 이미지도 함께 표시됩니다.

### `/업데이트`

`/업데이트`는 제5인격 공식 한국 X 계정 [`@identity5kr`](https://x.com/identity5kr)의 최근 게시글 3개를 발췌해 보여줍니다. 아래의 **한국어 / 일본어 / 영어 / 엠마 소식** 버튼으로 [일본 공식 계정](https://x.com/IdentityVJP), [영어 공식 계정](https://x.com/GameIdentityV), 일본 공식 계정이 운영하는 콜라보·굿즈 소식 계정 [`@EmmaIdentityVJP`](https://x.com/EmmaIdentityVJP)의 최근 소식으로 전환할 수 있습니다. 엠마 소식은 일본어 번역 규칙을 사용합니다. 중국어 공식 X 계정은 확인되지 않아 제공하지 않습니다. 일본어·영어는 외부 API 키 없이 정해진 단어 치환으로 부분 번역하므로 번역되지 않은 원문이 남을 수 있습니다. 전체 내용과 정확한 의미는 원문 링크를 확인하세요.

`/업데이트` 응답의 제목 줄(`📢 제5인격 최신 소식 · …`) 끝에는 어느 계정의 소식인지 한눈에 보이도록 이모지가 붙습니다: 한국어 🇰🇷, 일본어 🇯🇵, 영어(글로벌) 🌐, 엠마 소식 🌱(엠마는 게임 속 정원사 캐릭터라서 새싹 이모지를 씁니다). 국기 이모지는 Discord에서 그림으로 보이지만 Windows 터미널·메모장 같은 곳에서는 "KR", "JP" 글자로 보일 수 있습니다. 이모지는 `src/updates.js`의 `X_PROFILES.<계정>.emoji`에서 바꿉니다.

### `/채널생성`

서버에서 **채널 관리** 권한이 있는 사람이 `/채널생성`을 실행하면 `#제5인격-봇` 텍스트 채널을 만듭니다. 이미 같은 이름의 텍스트 채널이 있으면 새로 만들지 않고 기존 채널을 알려줍니다. 봇에도 서버의 **채널 관리** 권한이 필요하며, 새 서버에 봇을 추가할 때 기본 설치 설정과 초대 링크에서 이 권한을 요청합니다. 서버 관리자가 권한을 확인하고 승인해야 합니다. 이미 추가된 봇의 권한이 부족하면 관리자에게 **봇 권한 승인하기** 버튼을 개인 응답으로 표시하며, 관리자가 승인한 뒤 명령을 다시 실행할 수 있습니다. 재승인만으로 기존 역할 권한이 바뀌지 않는 경우 서버 설정에서 봇 역할의 권한을 직접 수정해야 합니다. 새 채널은 기본 서버 권한을 따르는 일반 채널이며 메시지 전송을 봇으로 제한하지 않습니다. 기존 채널의 권한은 변경하지 않습니다.

**상단 소식판:** `/채널생성`으로 채널을 만들면 `/업데이트`와 같은 내용(한국어 소식과 언어 버튼)을 채널의 첫 메시지로 올리고 고정합니다. 봇이 고정하면서 생기는 "메시지를 고정했습니다" 안내는 바로 지웁니다. 이미 채널이 있으면 기존 소식판을 갱신하고, 소식판이 없으면 새로 올려 고정합니다(기존 메시지가 있는 채널에서는 첫 메시지가 될 수 없으므로 고정 메시지로 상단에서 확인합니다). 전용 채널에서 `/업데이트`를 실행하면 새 응답을 쌓지 않고 소식판을 한국어 최신 소식으로 갱신한 뒤, 실행한 사람에게만 결과를 알려줍니다. 소식판의 언어 버튼은 소식판 자체를 바꾸므로 채널의 모든 사람에게 같은 언어가 보입니다. 봇은 시작할 때와 1시간마다 이미 있는 소식판을 현재 선택된 언어로 갱신하며, 소식판이 없는 채널에는 새 메시지를 보내지 않습니다. 소식판은 봇이 보낸 고정 메시지 또는 채널의 첫 메시지 중 언어 버튼이 있는 것을 찾습니다. 소식판 메시지를 삭제하면 다음 `/업데이트` 또는 `/채널생성` 때 다시 올립니다. 고정에는 봇의 **메시지 고정** 권한, 소식판 확인에는 **메시지 기록 보기** 권한이 필요합니다. 전용 채널에서 `/업데이트`를 실행하면 결과 안내는 약 5초 뒤 사라지며, 봇에 메시지 관리·메시지 고정 권한이 없으면 사라지지 않는 경고와 함께 **봇 권한 승인하기** 버튼을 보여줍니다. 서버 관리자가 버튼을 눌러 승인하면 봇 역할에 필요한 권한이 요청됩니다. `/채널생성` 응답에서도 같은 버튼을 보여줍니다.

`/랜덤` 응답은 모든 채널에서 처음에는 이미지와 함께 표시하고 약 90초 뒤 이미지와 임베드를 없애 한 줄 텍스트 기록으로 바꿉니다. 캐릭터 추천 기록에는 캐릭터 이름 뒤에 관련 이모지 하나를 붙입니다(예: `의사 💉`). 매핑되지 않은 새 캐릭터는 기본 이모지 `🎲`를 사용합니다. 메시지는 삭제하지 않으며, 봇이 90초가 되기 전에 재시작되거나 Discord 응답 수정이 실패하면 원래 표시가 남을 수 있습니다.

`#제5인격-봇`에서는 새로 작성된 일반 사용자 메시지를 약 5초 후 삭제합니다. 이전 버전에서 채널에 남은 `/업데이트` 응답은 자동으로 지우지 않으므로 필요하면 직접 삭제하세요. 기존 일반 메시지, 다른 봇의 메시지 및 다른 채널의 사용자 메시지는 건드리지 않습니다. 전용 채널에서 `/업데이트`를 실행하면 "이 메시지는 5초 뒤 사라져요." 안내가 함께 표시되고, `/채널생성`으로 새로 만든 채널의 설명에는 "이 채널에 쓴 글은 5초 뒤 자동 삭제" 문구가 들어갑니다(이미 만들어진 채널의 설명은 직접 수정하세요). Discord의 슬래시 명령 입력 표시는 일반 메시지가 아니므로 별도로 삭제하지 못할 수 있습니다. 봇에는 해당 채널의 **메시지 관리**와 **메시지 기록 보기** 권한이 필요하며, 권한 부족이나 Discord 오류가 있으면 삭제가 실패할 수 있습니다. 봇이 중지된 동안 작성된 메시지는 자동 삭제하지 않습니다.

- **캐시:** 성공적으로 가져온 결과를 봇 프로세스의 메모리에 1시간 동안 저장하고 모든 서버에서 공유합니다. 동시 요청도 하나의 X 요청으로 합칩니다. 새 글은 최대 1시간 늦게 반영될 수 있으며, 봇을 재시작하면 캐시가 초기화됩니다. 1시간이 지난 후 다음 명령에서 갱신하고, 갱신에 실패하면 오래된 결과 대신 오류를 안내합니다. 정상적인 캐시 사용 여부는 응답에 별도로 표시하지 않습니다.
- **표시:** 한국어·일본어·영어 원문의 점검·업데이트·패치 키워드가 있으면 최대 두 줄, 그 밖의 글은 최대 세 줄로 발췌합니다. 일본어·영어는 제한적인 단어 치환만 수행하며 완전한 번역이 아닙니다. 번역 규칙은 `src/translations.js`에 있고 일본어 동사 활용형은 `src/verb-forms.js`의 동사 표에서 만들며, 캐릭터 이름(한국 서버 명칭), 게임 용어, 자주 쓰는 공지 표현(예: 출시 안내·로그인 안내)을 바꿉니다. 점검·버그 수정·사과 문구, 랭크·시즌·당첨자·사전 등록 같은 공지 용어를 추가로 바꾸고 영어 `10:30 AM`·`3 PM` 시각은 `오전 10:30`·`오후 3시`로, 일본어 `日本時間`은 `일본 시간`으로 바꿉니다. 공식 일본어·영어·엠마 소식 계정의 실제 게시글(계정당 최근 5개)을 점검해 `エマ`→엠마, `衣装プレビュー`→스킨 프리뷰, `〜でも`·`〜けど`·`」が` 같은 조사·어미, 영어 `On Dec 10,`→`12월 10일에`, `is coming soon`, 곱슬 따옴표 소유격(`’s`) 등을 보강했습니다. 영어 글의 `Dear Visitors` 인사말은 생략하고 모든 월 이름(약어 포함)과 일본어 `M月D日` 날짜를 `M월 D일`로 바꿉니다. 일본어는 번역된 단어 뒤의 조사(を·は·が·の 등)와 동사 어미(する·できる·です 등)를 받침에 맞는 한국어로 바꾸고, 줄은 띄어쓰기 없이 이어 붙인 뒤 빈 줄과 `。！？♪…` 등에서 문장을 나눕니다. 사전에 없는 단어와 문장 구조는 원문 그대로 남습니다. 단독 인사말을 제외하고 자주 쓰는 안내 어미와 이벤트 임무 표현을 정해진 규칙으로 바꾸지만 AI 요약은 사용하지 않습니다. 키워드에 따라 잘못 분류되거나 발췌에서 정보가 빠질 수 있습니다. 원문의 줄바꿈을 합치고 긴 줄은 240자 단위로 나누며, Discord 화면 크기에 따라 실제 표시 줄 수는 달라질 수 있습니다.
- **미디어:** 사용할 수 있는 대표 이미지는 작은 썸네일로 표시합니다. 이미지 세부 내용이나 동영상은 원본 게시글에서 확인해야 하며, 임베드를 사용할 수 없으면 텍스트와 원본 링크를 표시합니다.
- **출처 및 제한:** X 공개 HTML을 직접 읽으므로 접근 차단이나 X 페이지 구조 변경 시 작동하지 않을 수 있습니다. X의 자동 수집 이용 조건 및 게시물·이미지 사용 조건은 별도 확인이 필요하며 캐시로 해결되지 않습니다. 이벤트 조건과 정확한 내용은 항상 원본에서 확인하세요.

### 인격 조합

`/랜덤 인격`은 선택한 진영의 네 가지 인격 중 서로 다른 두 개를 뽑습니다. 가능한 여섯 조합은 모두 같은 확률입니다. 결과에는 선택된 두 방향에 실제 인격 아이콘을 배치한 도식이 표시됩니다. 아이콘을 사용할 수 없으면 기존 숫자 도식으로 대체하고, 도식도 없으면 텍스트만 표시합니다.

- 생존자: 3시(마지막 희망), 6시(위기 모면), 9시(무릎 반사), 12시(플라이휠 효과)
- 감시자: 3시(히든카드), 6시(만류), 9시(요란법석), 12시(밀폐 공간)

#### 실제 인격 아이콘 출처

`assets/personas/icons/`에 포함된 이미지는 [Identity V Wiki의 인격 문서](https://id5.fandom.com/wiki/Persona_Web)에서 확인한 게임 아이콘을 PNG로 변환한 것입니다. 게임 자산의 재사용 및 재배포 조건은 각 사용자가 확인해야 합니다. 위키의 커뮤니티 콘텐츠 라이선스가 게임 이미지의 사용 허락을 의미한다고 가정하지 마세요.

다음 표는 사용 중인 파일과 원본 출처입니다. 이미지를 교체할 때는 **8비트 RGB 또는 RGBA, 비인터레이스 PNG**로 저장하세요. 브라우저에서 저장한 파일이 WebP라면 확장자만 바꾸지 말고 이미지 편집기로 PNG로 변환해야 합니다.

| 진영 | 인격 | 저장할 파일명 | 위키 이미지 출처 |
| --- | --- | --- | --- |
| 생존자 | 3시 마지막 희망 | `borrowed-time.png` | [Borrowedtime.png](https://images.wikia.com/id5/images/c/c9/Borrowedtime.png) |
| 생존자 | 6시 위기 모면 | `tide-turner.png` | [TideTurner.png](https://images.wikia.com/id5/images/5/53/TideTurner.png) |
| 생존자 | 9시 무릎 반사 | `knee-jerk-reflex.png` | [Knee_Jerk_Reflex.png](https://images.wikia.com/id5/images/d/d0/Knee_Jerk_Reflex.png) |
| 생존자 | 12시 플라이휠 효과 | `flywheel-effect.png` | [FlywheelEffect.png](https://images.wikia.com/id5/images/d/d9/FlywheelEffect.png) |
| 감시자 | 3시 히든카드 | `trump-card.png` | [TrumpCard.png](https://images.wikia.com/id5/images/4/45/TrumpCard.png) |
| 감시자 | 6시 만류 | `detention.png` | [Detention.png](https://images.wikia.com/id5/images/5/5c/Detention.png) |
| 감시자 | 9시 요란법석 | `insolence.png` | [Insolence.png](https://images.wikia.com/id5/images/8/8b/Insolence.png) |
| 감시자 | 12시 밀폐 공간 | `confined-space.png` | [ConfinedSpace.png](https://images.wikia.com/id5/images/7/7d/ConfinedSpace.png) |

선택된 두 아이콘이 모두 있을 때만 아이콘 도식을 생성합니다. 봇이 실행되는 컴퓨터나 VM에도 `assets/personas/icons/`를 배포해야 합니다. Docker 배포에서는 이미지를 다시 빌드하세요.

응답 전에 Discord에 처리 중임을 알리므로 이미지 생성이 조금 오래 걸려도 응답 시간 초과를 줄입니다. 채널에서 이미지 첨부 또는 임베드가 허용되지 않거나 이미지 전송이 실패하면 가능한 경우 텍스트로 결과를 표시합니다. 봇이 해당 채널에서 응답할 권한이 없거나 Discord 연결에 장애가 있으면 텍스트 안내도 전송하지 못할 수 있습니다.

캐릭터 썸네일은 Discord가 매번 외부 서버에서 가져오지 않도록 `assets/characters/`에 미리 저장해 첨부합니다. 이미지 목록을 변경한 뒤에는 다음 명령으로 캐시를 갱신하세요. 캐시를 만들 수 없는 이미지는 원래 HTTP(S) 주소로 대체됩니다. 자동 다운로드는 공식 이미지 서버(`id5.res.netease.com`)의 HTTPS PNG만 허용하며, 다른 주소는 URL 방식으로 표시됩니다. 이미지의 사용·재배포 조건은 별도로 확인해야 합니다.

```powershell
npm.cmd run cache-character-images
```

## 디스코드 개발자 포털 설정

1. [Discord Developer Portal](https://discord.com/developers/applications)에서 **New Application**을 눌러 애플리케이션을 만듭니다.
2. 애플리케이션의 **Bot** 메뉴에서 봇을 추가하고 봇 토큰을 생성합니다. 토큰은 비밀번호처럼 취급하고 GitHub나 채팅에 올리지 마세요.
3. **OAuth2 → General**에서 `Application ID`를 복사합니다. 이것이 `CLIENT_ID`입니다.
4. 봇을 넣을 Discord 서버에서 개발자 모드를 켠 후 서버를 우클릭해 **서버 ID 복사**를 선택합니다. 이것이 `GUILD_ID`입니다.
5. **Installation → Default Install Settings → Guild Install**에서 `bot`과 `applications.commands` 범위를 추가하고 `View Channels`, `Send Messages`, `Embed Links`, `Attach Files` 권한을 선택합니다. 이렇게 하면 Discord의 기본 앱 추가 링크도 봇 계정을 서버에 초대합니다. 사용자 설치 설정은 별도로 유지할 수 있습니다.

## 준비물

- Node.js 22 이상(운영은 Node 24 LTS 권장)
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

3. `.env.example`을 같은 폴더에 `.env`로 복사하고, `DISCORD_TOKEN`, `CLIENT_ID`를 입력합니다. `GUILD_ID`는 테스트 서버 전용 명령을 등록할 때만 필요합니다.

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

4. 테스트 서버에서 즉시 확인하려면 서버 전용 명령어를 등록합니다.

   ```powershell
   npm.cmd run register-commands
   ```

   모든 서버에서 사용할 명령어를 등록하려면 전역 명령어를 등록합니다. `/랜덤`과 `/업데이트`가 전역 등록됩니다. Discord 전파에 시간이 걸릴 수 있습니다.

   ```powershell
   npm.cmd run register-commands -- --global
   ```

5. 봇을 실행합니다. 이 터미널을 닫으면 봇도 종료되므로, 사용하는 동안 실행 상태로 두세요.

   ```powershell
   npm.cmd start
   ```

6. Discord 서버에서 `/랜덤`을 입력한 뒤 `캐릭터` 또는 `인격` 하위 명령과 `생존자` 또는 `감시자` 진영을 선택하거나 `/업데이트`를 입력합니다.

`/랜덤 캐릭터`가 바로 보이지 않으면 봇이 초대된 서버인지 확인하세요. 전역 명령어는 등록 직후 모든 서버에 즉시 나타나지 않을 수 있지만, 테스트 서버 명령어는 즉시 반영됩니다.

## 다른 서버에 앱 추가하기

봇을 다른 서버에 추가하려면 프로젝트 폴더에서 초대 링크를 생성합니다.

```powershell
npm.cmd run invite
```

출력된 링크를 브라우저에서 열고 대상 서버를 선택하면 됩니다. 링크에는 다음 권한만 포함됩니다.

- `bot`, `applications.commands` 범위
- 채널 보기
- 메시지 보내기
- 링크 미리보기(Embed Links)
- 파일 첨부(아이콘 조합 이미지)
- 채널 관리(`/채널생성` 사용 시 필요)
- 메시지 관리 및 메시지 기록 보기(전용 채널의 일반 메시지 자동 삭제와 소식판 갱신용)
- 메시지 고정(전용 채널 상단 소식판 고정용. Discord에서 메시지 관리와 별도 권한입니다)

**봇이 멤버 목록에 없거나 오프라인으로 보이는 경우:** 명령어만 설치되었고 봇 계정은 서버에 초대되지 않았을 수 있습니다. 위 링크를 다시 열어 **서버에 추가**를 선택하고 같은 서버에서 권한을 승인하세요. 서버 관리자가 각 서버에서 직접 승인해야 합니다. 서버에 봇이 들어간 뒤에도 채널 보기 권한이 없거나 멤버 목록이 필터링되어 있으면 해당 채널에서는 보이지 않을 수 있습니다. 실제 봇이 오프라인이면 운영 서버의 systemd 서비스와 Discord 연결 상태를 확인하세요.

초대하는 Discord 계정은 대상 서버에서 앱을 추가할 권한(일반적으로 서버 관리 권한)이 있어야 합니다. 앱을 추가한 뒤 `/랜덤` 명령이 보이지 않으면 먼저 `npm.cmd run register-commands -- --global`을 실행하고 Discord에서 잠시 기다려 주세요.

토큰은 비밀번호와 같으므로 다른 사람에게 공유하거나 공개 저장소에 올리지 마세요. `.env`는 Git에서 제외됩니다. 토큰이 노출되었다면 개발자 포털에서 재발급하세요. 봇을 계속 온라인으로 두려면 항상 켜져 있는 컴퓨터나 별도 호스팅 서비스에서 실행해야 합니다.

## Oracle Cloud Always Free VM에 배포하기 (완전 무료 우선)

Oracle Cloud의 Always Free compute는 할당량과 지역별 자원 여유가 있을 때 무료 VM을 제공하므로, 완전 무료를 우선하는 선택지입니다. Oracle의 현재 안내에 따르면 무료 체험은 최대 30일/US$300이며, 체험 뒤에도 적격 Always Free 자원은 계속 사용할 수 있습니다. 가입 시 대부분 휴대전화 번호와 신용카드가 필요하고, 무료 VM은 계정의 **Home region**에서만 만들 수 있습니다. Arm Ampere A1은 tenancy 전체 합계 2 OCPU/12 GB RAM 범위 내로 맞추세요. 지역에 따라 용량 부족으로 VM 생성이 거절될 수 있고, Oracle이 무료 자원을 보장하는 것은 아닙니다. 참고: [Oracle Free Tier 공식 문서](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm). 가입 화면의 최신 무료 할당량과 조건을 다시 확인하세요.

### 현재 배포 상태

- Oracle Cloud Osaka 리전의 Ubuntu 24.04 `VM.Standard.E2.1.Micro` 인스턴스에 배포했습니다.
- 앱 경로는 `/opt/identity-v-random-bot`, 서비스는 `identity-v-random-bot.service`, 서비스 사용자는 `identitybot`입니다.
- Discord 설정은 서버의 root 전용 `/etc/identity-v-random-bot.env`에 보관하며 Git에 포함하지 않습니다.
- 2026-11-28 Git 커밋 `55791bf`(엠마 소식 버튼·번역 규칙 확장)를 아카이브 전송 방식으로 배포했습니다. 배포 전 VM 파일은 커밋 `8aacc67`과 일치했고 VM에서 별도로 수정한 파일은 없었습니다. 배포 전 상태는 VM의 `/tmp/identity-v-random-bot-backup-*.tar.gz`에 백업했습니다(재부팅 시 삭제될 수 있음).
- 배포 후 서비스가 `active`였고 Discord 로그인 로그를 확인했습니다. `src/translations.js`, `src/updates.js`, `src/interactions.js`의 SHA-256이 배포 아카이브와 일치했고, VM에서 일본어·영어·엠마 소식 계정의 게시글 조회가 성공했습니다. 슬래시 명령 정의와 의존성은 바뀌지 않아 명령 재등록과 `npm ci`는 생략했습니다. 이는 확인 당시 상태이며 계속 실행 중이라는 보장은 아닙니다. 이후 변경은 별도로 배포해야 합니다.

PC를 꺼도 VM과 네트워크가 정상인 동안 봇이 실행됩니다. 한 봇 토큰으로 로컬과 VM 프로세스를 동시에 실행하지 말고, 필요할 때 하나만 실행하세요. 서비스 확인과 재시작은 VM에서 다음 명령을 사용합니다.

```bash
sudo systemctl is-enabled identity-v-random-bot.service
sudo systemctl --no-pager --full status identity-v-random-bot.service
sudo journalctl -u identity-v-random-bot.service -n 50 --no-pager
sudo systemctl restart identity-v-random-bot.service
```

systemd의 `status=217/USER` 오류는 서비스에 지정된 `identitybot` 계정이 없거나 사용자 설정을 적용하지 못했을 때 발생할 수 있습니다. `id identitybot`으로 확인하고, 최초 설치 시 제공된 `setup.sh`가 이 계정을 생성하도록 합니다. 로그와 진단 결과에 토큰을 출력하거나 공유하지 마세요.

### 1. Oracle 계정과 Always Free VM 만들기

1. [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/)에서 계정을 만듭니다. 결제수단 확인이 요청될 수 있지만, 유료 계정으로 업그레이드하지 않는 한 Oracle 문서상 카드는 청구되지 않습니다.
2. Home region을 선택합니다. 이 선택은 Always Free VM을 만들 수 있는 지역과 연결되므로 신중히 고르세요.
3. Oracle Cloud Console에서 **Compute → Instances → Create instance**를 선택합니다.
4. Always Free로 표시된 Linux 이미지(예: Ubuntu)와 무료 shape를 고릅니다. Arm `VM.Standard.A1.Flex`를 선택하면 총합이 2 OCPU 및 12 GB RAM을 넘지 않게 구성하고, `Always Free eligible` 표시를 확인하세요. 용량 부족이 계속되면 다른 무료 shape가 보이는지 확인하거나 나중에 다시 시도합니다. 요금이 표시되는 유료 shape는 선택하지 마세요.
5. SSH 키 쌍을 생성해 **공개 키만** Oracle에 등록합니다. 개인 키 파일은 안전한 위치에 보관하고 GitHub에 올리지 마세요. VM 생성 후 공인 IP를 기록합니다.
6. 인스턴스의 VCN/Subnet 보안 목록 또는 Network Security Group에서 **SSH TCP 22**를 신뢰하는 본인 IP 주소에서만 허용합니다. Discord 봇은 outbound Gateway 연결만 하므로 봇을 위해 공개 inbound 포트를 열 필요가 없습니다.

### 2. VM에 프로젝트 배포

Windows PowerShell에서 SSH 공개키의 사용자명과 VM 공인 IP를 사용해 접속합니다. Ubuntu 이미지에서는 보통 `ubuntu` 사용자입니다.

```powershell
ssh -i "$HOME\.ssh\oracle_identity_bot" ubuntu@<VM_PUBLIC_IP>
```

VM에 접속한 다음 Node.js 22+, Git, `systemd`를 설치합니다. Oracle Linux나 Ubuntu에 맞는 설치 절차를 사용하세요. `node --version`이 v22 이상인지 확인합니다. 아래 명령은 **private 저장소 읽기 인증이 이미 준비된 경우에만** 실행합니다.

```bash
sudo apt-get update
sudo apt-get install -y git
sudo git clone https://github.com/julie9578/identity-v-random-bot.git /opt/identity-v-random-bot
```

저장소가 private이므로 clone 시 GitHub 인증이 필요합니다. HTTPS 비밀번호 대신 적절히 보호된 읽기 전용 배포 인증을 사용하고 토큰을 명령줄이나 Git URL에 넣지 마세요. 현재 VM은 PC에서 소스 아카이브를 전송하는 방식으로 배포했으므로 `git pull` 또는 `update.sh`가 자동으로 작동한다고 가정하지 마세요. GitHub에 푸시해도 VM은 자동으로 업데이트되지 않습니다.

#### 배포 스크립트(권장)

`scripts/deploy-vm.sh`가 아래 수동 절차를 한 번에 실행합니다: 테스트 → `git archive HEAD` → 전송 → VM에 백업(`/var/backups/identity-v-random-bot/*.tar.gz`, 최근 5개 유지) → 봇 중지·교체·`npm ci` → 재시작 → 로그에 "봇이 준비되었습니다."가 나오는지 확인합니다. **새 버전이 정상 시작되지 않으면 방금 만든 백업으로 자동 복구**하고 실패로 끝납니다. 접속 정보는 Git에서 제외되는 `.deploy.env`(`DEPLOY_HOST=ubuntu@<VM_PUBLIC_IP>`, `DEPLOY_KEY=<SSH 개인키 경로>`)나 환경변수로 줍니다.

```bash
bash scripts/deploy-vm.sh --dry-run    # 아무것도 바꾸지 않고 사전 점검(테스트·아카이브·SSH·VM 상태)
bash scripts/deploy-vm.sh              # 배포(커밋·푸시가 끝나 HEAD가 origin/main과 같아야 함)
bash scripts/deploy-vm.sh --rollback   # VM의 가장 최근 백업으로 되돌리기
```

배포하면 VM의 `/opt/identity-v-random-bot/VERSION`에 배포한 커밋과 시각, Node 버전이 기록됩니다. Windows에서는 Git Bash에서 실행하세요.

#### 로컬 PC에서 새 버전 전송하기(수동)

Windows PowerShell에서 Git에 추적되는 현재 `HEAD`만 임시 아카이브로 만듭니다. 변경 사항은 먼저 검사·커밋하고 필요한 경우 GitHub에 푸시하세요. `.env`, SSH 키와 `node_modules`는 아카이브에 포함하지 않습니다.

```powershell
cd "C:\Users\user\Documents\제5인격-랜덤봇"
npm.cmd test
git status --short
git archive --format=tar.gz -o "$env:TEMP\identity-v-random-bot.tar.gz" HEAD
scp -i "$HOME\.ssh\idv-oracle-vm.key" "$env:TEMP\identity-v-random-bot.tar.gz" ubuntu@<VM_PUBLIC_IP>:/tmp/identity-v-random-bot.tar.gz
```

IP와 키 경로는 실제 VM 설정에 맞게 지정합니다. VM의 `/opt/identity-v-random-bot`에 별도로 수정한 파일이 있다면 덮어쓰기 전 백업하거나 비교하세요. 이어서 VM에서 다음을 실행해 반영합니다. 이 방식은 기존 파일에 덮어쓰므로 Git에서 삭제된 파일은 자동으로 제거하지 않습니다. 배포 중 봇이 잠시 오프라인이 되며, 설치가 실패하면 원인을 확인하고 재시작해야 합니다.

```bash
sudo systemctl stop identity-v-random-bot.service
sudo tar -xzf /tmp/identity-v-random-bot.tar.gz -C /opt/identity-v-random-bot
cd /opt/identity-v-random-bot
sudo npm ci --omit=dev
sudo chown -R identitybot:identitybot /opt/identity-v-random-bot
sudo systemctl start identity-v-random-bot.service
sudo systemctl --no-pager --full status identity-v-random-bot.service
```

슬래시 명령 정의를 추가하거나 수정한 경우, 서비스 재시작과 별도로 전역 명령을 다시 등록합니다. 전역 명령 등록은 모든 서버에 영향을 줍니다. root 전용 환경 파일은 일반 사용자가 직접 `source`할 수 없으며, `DOTENV_CONFIG_PATH`만 지정하는 방식에 의존하지 않습니다.

```bash
cd /opt/identity-v-random-bot
sudo bash -c 'set -a; source /etc/identity-v-random-bot.env; set +a; node src/register-commands.js --global'
```

등록 명령은 같은 이름의 `/랜덤`과 `/업데이트`만 생성하거나 갱신하며 다른 명령은 지우지 않습니다. 테스트 서버에 같은 이름의 기존 서버 전용 명령이 남아 있으면 전역 명령과 중복 표시될 수 있습니다. 테스트용 명령이 더 이상 필요 없으면 해당 서버 전용 명령만 별도로 삭제하세요. 토큰과 실제 환경 파일 내용을 출력하거나 채팅·저장소에 올리지 마세요.

현재 테스트 서버에서는 중복된 서버 전용 `/랜덤`과 `/업데이트`를 제거하고 전역 명령만 유지하고 있습니다. 기본 등록 명령을 테스트 서버에 다시 실행하면 서버 전용 명령이 다시 만들어져 중복 표시될 수 있습니다. 다른 서버의 명령이나 전역 명령은 삭제하지 마세요.

프로젝트를 `/opt/identity-v-random-bot`에 두고 다음을 실행합니다.

```bash
sudo bash /opt/identity-v-random-bot/deploy/oracle/setup.sh
sudoedit /etc/identity-v-random-bot.env
```

환경 파일에는 아래 형식으로 값을 입력하고 저장합니다. 비밀 토큰을 공개 터미널 명령으로 입력하거나 Git에 추가하지 마세요.

```dotenv
DISCORD_TOKEN=Discord_봇_토큰
CLIENT_ID=Discord_애플리케이션_ID
GUILD_ID=테스트_서버_ID
```

`setup.sh`는 `identitybot` 시스템 사용자를 만들고 production 의존성을 설치한 뒤 systemd 서비스를 등록합니다. 환경변수가 저장된 후 서비스를 시작/재시작합니다. 상태와 로그 확인:

```bash
sudo systemctl status identity-v-random-bot
sudo journalctl -u identity-v-random-bot -f
```

VM을 재부팅해도 systemd가 봇을 다시 시작합니다. 배포 후에는 Discord 테스트 서버에서 `/랜덤 캐릭터`를 호출해 확인하세요. `update.sh`는 VM에 Git 저장소와 private 저장소 읽기 인증이 준비된 경우에만 사용할 수 있습니다. PC에서 아카이브로 배포한 현재 환경에서는 위의 전송 절차를 사용합니다. 비밀 환경파일은 `/etc/identity-v-random-bot.env`에 남아 있고 저장소에 포함되지 않습니다.

Oracle 무료 자원은 지역 용량, 사용량 정책, 계정 상태 등에 따라 생성 불가·회수·중단될 수 있어 상용 서비스의 가동시간 보장과 같지 않습니다. Oracle Console에서 유료 리소스나 유료 계정 업그레이드 안내가 나오면 비용 조건을 확인하기 전에는 승인하지 마세요.

## Render에 상시 배포하기 (유료 대안)

이 저장소에는 Render의 Docker 기반 백그라운드 워커 설정(`render.yaml`, `Dockerfile`)이 포함되어 있습니다. Discord 봇은 HTTP 요청을 받지 않고 Gateway 연결을 유지하므로 **Background Worker** 유형으로 배포합니다. Render Background Worker는 현재 유료 서비스입니다. 배포 직전에 [가격 안내](https://render.com/pricing)를 확인하고, 무료 웹 서비스는 유휴 시 잠들 수 있으므로 이 봇의 상시 실행 용도로 선택하지 마세요.

1. GitHub에 로그인한 상태로 [Render](https://dashboard.render.com/)에 가입/로그인하고 GitHub 계정을 연결합니다.
2. **New → Blueprint**를 선택하고 `julie9578/identity-v-random-bot` 저장소를 연결합니다. Blueprint가 `render.yaml`의 `identity-v-random-bot` 워커를 인식해야 합니다.
3. 워커의 환경변수에 다음 값을 입력합니다. `DISCORD_TOKEN`은 Discord Developer Portal의 Bot 토큰, `CLIENT_ID`는 Application ID, `GUILD_ID`는 테스트 서버 ID입니다. 토큰은 Render의 환경변수/Secret UI에만 입력하고 GitHub 파일이나 채팅에 기록하지 마세요.
4. Render 대시보드에서 표시되는 인스턴스 유형과 예상 비용을 확인한 뒤 워커를 생성합니다. 설정된 빌드 방식은 Docker이며, Render가 `Dockerfile`로 이미지를 빌드하고 `node src/index.js`를 실행합니다.
5. 첫 배포가 완료되면 Render 대시보드의 **Logs**에서 `봇이 준비되었습니다` 메시지를 확인합니다. Discord의 `제5인격 봇 테스트` 서버에서 `/랜덤 캐릭터`를 호출해 봅니다.
6. `render.yaml`의 `autoDeploy: true`에 따라 GitHub `main` 브랜치에 새 커밋을 푸시하면 다시 배포됩니다. 로그가 없으면 Render 대시보드에서 배포 상태와 최근 로그를 확인하세요.

Render 호스팅을 구성하려면 Render 계정으로 GitHub에 로그인하고 저장소에 접근 권한을 승인해야 합니다. 이 단계는 사용자가 직접 완료해야 하며, 봇 토큰은 Render의 비밀 환경변수 입력란에 붙여넣으세요. `.env` 파일은 Render에 업로드하지 않습니다. 다른 호스팅 업체를 사용한다면 Dockerfile의 컨테이너 실행 방식을 선택하고 동일한 환경변수를 Secret으로 등록하세요.

## 로컬 검증

```powershell
npm.cmd ci
npm.cmd test
```

GitHub Actions도 push 및 pull request마다 동일한 harness를 실행합니다.

### 번역 규칙 자동 점검

`scripts/translation-scan.cjs`는 공식 일본어·영어·엠마 소식 X 계정의 최근 게시글을 읽고, 번역 후에도 남은 일본어 덩어리와 영어 고유 용어를 찾습니다. `--dry-run`은 이슈를 생성하거나 닫지 않고 결과만 출력하고, 옵션 없이 실행하면(`gh` 로그인 필요) 놓친 표현이 있는 게시글마다 `translation-gap` 라벨 이슈를 한 번만 만듭니다(제목의 `[post:ID]`로 중복 방지). 봇 토큰이나 Secret은 쓰지 않습니다. 매일 점검은 같은 라벨의 열린 이슈 원문도 현재 규칙으로 다시 검사해 잔여 표현이 없어진 이슈를 자동으로 닫습니다. `needs-info`가 붙었거나 자동 생성 원문 형식이 아닌 이슈는 사람 확인을 위해 열어 둡니다. GitHub Actions 서버의 IP는 X가 접속을 막아(HTTP 403) Actions에서 실행할 수 없습니다. 항상 켜져 있는 Oracle VM에서는 접속되므로 `deploy/oracle/install-translation-scan.sh`가 설치하는 systemd 타이머(`identity-v-translation-scan.timer`, 한국 시간 매일 오전 7시 7분, 꺼져 있던 실행은 켜질 때 보충)가 PC와 무관하게 이 스크립트를 실행합니다. 서비스는 이 저장소의 Issues 쓰기 권한만 가진 fine-grained 토큰을 `/etc/identity-v-translation-scan.env`(root 전용, `GITHUB_TOKEN=`)에서 읽으며 Discord 토큰은 읽지 않습니다. 토큰은 저장소에 넣지 마세요. 이슈를 해결(`src/translations.js` 규칙과 `scripts/harness.cjs` 테스트 추가)하는 일은 Claude Code의 일일 작업이 맡습니다. X가 로그인하지 않은 방문자에게 계정당 최근 5개만 보여 주므로, `--archive FILE` 옵션으로 읽은 게시글을 JSONL에 중복 없이 누적합니다. VM 타이머는 `/var/lib/identity-v-translation-scan/post-archive.jsonl`에 쌓고, 저장소의 `data/post-archive.jsonl`(공식 게시글 원문 모음)에는 일일 작업이 `--merge`로 VM 파일을 합쳐 커밋합니다. 하네스는 이 누적 게시글이 번역 중 내부 경계 표시를 남기지 않는지 매번 확인합니다. 번역은 URL과 문장 속 해시태그를 가렸다가 되돌려 링크와 태그가 깨지지 않게 하고, 점검 스크립트는 봇과 같은 정리(`cleanPostText`)를 거친 글로 번역 누락을 찾으며 `--archive` 실행 때 누적 게시글의 번역 완료율(한자·가나나 확인이 필요한 용어가 남지 않은 글의 비율)을 출력합니다. 한국어 화면의 X는 외국어 게시글을 자동 번역해 보여 주므로(`lang="ko"`, "원본 보기" 버튼) 브라우저로 수집할 때는 원본 보기를 눌러 원문을 읽어야 하며, 누적 스크립트는 한글 비율이 높은 글을 건너뜁니다. 한국어 표기는 나무위키 등에서 확인한 것만 규칙에 넣습니다(예: 맹인 헬레나, 투우사 에르난도 로메로, 광기의 눈 발크, 회귀 시리즈, 연역의 별, 편집자, 돌아올 수 없는 숲). 확인하지 못한 이름은 임의로 번역하지 않고 이슈에 `needs-info`로 남깁니다. 번역 완료율은 두 가지로 봅니다: 번역 후 일본어(가나·한자)나 확인이 필요한 용어가 한 글자도 남지 않은 글의 비율, 그리고 일본어 문자 번역률(원문의 가나·한자 중 번역된 비율)입니다. 규칙은 특정 문장을 외우지 않고 어느 글에나 나오는 일반 어휘·문법(`JAPANESE_VOCABULARY`)을 늘리는 방식이며, 가장 오래된 30% 게시글을 검증용으로 따로 재서 일반화되는지 확인했습니다. 2026-11-29 기준 누적 원문 204개에서 일본어 문자 번역률은 46%에서 82%로, 영어는 완전 번역 글 비율이 56%에서 97%로 올랐습니다(영어 점검은 따옴표 안의 영문 제목·소유격·일반 단어를 오탐하지 않도록 고쳤습니다). 일본어는 어휘와 문장 구조가 다양해 규칙만으로 글 전체를 번역하는 데 한계가 있어, 일본어에서 한 글자도 남지 않은 글의 비율은 16% 안팎에 머뭅니다. 마지막 반복에서는 남은 단어를 전체 게시글에서 골라 추가했으므로 이 204개에 대한 수치는 학습에 쓴 글의 수치이며(검증용 30%도 더 이상 별도 검증이 아님), 새 게시글에서는 이보다 낮게 나옵니다. 새 게시글은 매일 누적되므로 앞으로의 새 글이 진짜 검증 자료가 됩니다. VM 배포는 자동으로 하지 않습니다.

### `/랜덤 팀`, `/랜덤 맵`

- `/랜덤 팀`: 생존자 4명(서로 다름)과 감시자 1명을 무작위로 뽑아 이모지와 함께 보여 줍니다. 생존자는 순서까지 모든 경우가 같은 확률입니다. 다른 `/랜덤` 응답처럼 약 90초 뒤 한 줄 텍스트로 줄어듭니다.
- `/랜덤 맵 [모드]`: 맵 하나를 같은 확률로 뽑습니다. 모드는 `랭킹전`(기본, 화이트샌드가 정신병원과 황금 석굴 제외 10개), `모든 맵`(12개, 돌아올 수 없는 숲 포함), `연합 사냥`(호수 마을·달빛강 공원·에버슬리핑 타운·레오의 기억)입니다. 맵 이름과 모드별 구분은 나무위키 `제5인격/맵` 문서 기준이라 업데이트로 바뀌면 `src/maps.js`를 고쳐야 합니다.
- 새 하위 명령이라 코드 배포 뒤에 `npm run register-commands -- --global`로 다시 등록해야 보입니다.

### `/상태`

`/상태`는 서버 관리 권한이 있는 사람만 쓸 수 있고, 응답은 실행한 사람에게만 보입니다. 배포된 버전(커밋·배포 시각·Node 버전, 배포 스크립트가 `VERSION` 파일에 기록), 가동 시간, Discord 지연, 참여 서버 수, 계정별 마지막 X 소식 조회 결과(성공·실패 시각과 실패 원인), 새 소식 자동 알림·외부 상태 확인 신호의 켜짐 여부를 보여 줍니다. 토큰과 신호 주소 같은 비밀값은 보여 주지 않습니다. 새 슬래시 명령이라 코드 배포 뒤에 `npm run register-commands -- --global`로 등록해야 보입니다.

### 새 소식 자동 알림 (`/알림`)

서버 관리 권한이 있는 사람(서버장 포함)이 서버마다 켜고 끌 수 있고, 켜져 있는지는 서버의 누구나 확인할 수 있습니다. 기본은 **꺼짐**입니다. `/알림` 명령은 모두에게 보이며(Discord는 하위 명령별 기본 권한을 지원하지 않습니다), 관리 권한이 없는 멤버가 켜기·끄기를 실행하면 설정은 바뀌지 않고 서버 관리자에게 요청하라는 안내만 나옵니다. **모든 `/알림` 응답은 실행한 사람에게만 보이고, 응답 아래의 `닫기` 버튼(또는 Discord의 "메시지 닫기")으로 나중에 닫을 수 있습니다.**

- `/알림 켜기`: 켭니다. 이미 켜져 있으면 아무것도 바꾸지 않고 "이미 켜져 있는 상태"라고만 알려 줍니다. 전용 채널(`#제5인격-봇`)이 있어야 하며, 켜는 순간의 최신 공식 게시글을 기준으로 저장하므로 지난 글이 한꺼번에 올라오지 않습니다. 채널 상단 소식판이 없거나 봇에 메시지 보내기 권한이 없으면 경고를 함께 보여 줍니다.
- `/알림 끄기`: 끕니다. 이미 꺼져 있으면 "이미 꺼져 있는 상태"라고만 알려 줍니다.
- `/알림 상태`: 이 서버에서 켜져 있는지 보여 줍니다(누구나 사용 가능, `/상태`에도 이 서버의 설정이 나옵니다).

켜진 서버에서는 봇이 1시간마다 소식판을 갱신할 때 소식판에 선택된 언어의 공식 계정에서 새 게시글을 찾아 전용 채널에 `🆕 새 소식 · <계정> <이모지>` 메시지로 올립니다(오래된 것부터, 한 번에 최대 3개). 마지막으로 알린 게시글 ID와 서버별 설정은 `/var/lib/identity-v-random-bot/announced.json`에 저장되어 재시작해도 같은 글을 다시 올리지 않고 설정이 유지됩니다. 소식판 언어를 바꾼 직후에는 지난 글을 올리지 않고 현재 최신 글을 기준으로만 저장합니다. 소식판이 없는 채널에는 올리지 않고, 올리기에 실패하면 기준을 옮기지 않아 다음 주기에 다시 시도합니다. X 조회가 1시간 캐시이므로 알림은 새 게시글이 올라온 뒤 최대 1~2시간 안에 도착합니다. 새 슬래시 명령이라 코드 배포 뒤에 `npm run register-commands -- --global`로 등록해야 보입니다.

### 운영 알림

- **점검 실패·토큰 만료 알림(자동)**: 번역 점검이 X 게시글을 전혀 읽지 못하거나 오류로 끝나면 `ops-alert` 라벨 이슈를 올립니다(같은 제목의 열린 이슈가 있으면 다시 만들지 않습니다). 점검용 GitHub 토큰이 14일 안에 만료되면 갱신 방법과 함께 이슈로 알립니다. GitHub 자체에 닿지 못하면 알릴 방법이 없습니다.
- **봇 다운 알림(선택)**: `HEALTHCHECK_URL`(봇용, `/etc/identity-v-random-bot.env`)과 `HEALTHCHECK_SCAN_URL`(점검용, `/etc/identity-v-translation-scan.env`)에 [Healthchecks.io](https://healthchecks.io) 같은 외부 상태 확인 서비스의 신호 주소를 넣으면 봇은 Discord에 연결된 동안 5분마다, 점검은 실행이 끝날 때(실패 시 `/fail`) 신호를 보냅니다. 신호가 끊기면 그 서비스가 이메일 등으로 알립니다. 봇이나 VM이 꺼진 것은 봇 스스로 알릴 수 없어서 외부 서비스가 필요합니다. 주소는 비밀이므로 저장소에 넣지 않고 로그에도 남기지 않습니다. 설정하지 않으면 아무것도 보내지 않습니다.

## 캐릭터 이름과 이미지 수정

`characters.json`의 `survivor`와 `hunter` 배열을 수정하면 됩니다. 각 항목은 아래 형식입니다.

```json
{ "name": "표시할 캐릭터 이름", "image": "https://이미지-주소" }
```

이미지 주소를 모르면 `image`를 빈 문자열로 두세요. 직접 사용할 권리가 있는 HTTPS 이미지 주소를 넣는 것을 권장합니다. 기본 명단과 한국어 캐릭터 표기는 나무위키의 [생존자 문서](https://namu.wiki/w/제5인격/생존자)와 [감시자 문서](https://namu.wiki/w/제5인격/감시자)를 참고했습니다. 나무위키 문서의 내용은 편집에 따라 달라질 수 있으며, 이 프로젝트는 목록을 자동 동기화하지 않습니다.