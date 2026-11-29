require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { Client, Events, GatewayIntentBits } = require('discord.js');
const { createInteractionHandler, validateCharacterGroups } = require('./interactions');
const { createChannelCleanup, isDedicatedChannel } = require('./channel-cleanup');
const { createHeartbeat } = require('./heartbeat');
const { createAnnounceState } = require('./announce-state');

const NEWS_BOARD_REFRESH_MS = 60 * 60 * 1000;

const dataPath = path.join(__dirname, '..', 'characters.json');
let characterGroups;

try {
  characterGroups = validateCharacterGroups(JSON.parse(fs.readFileSync(dataPath, 'utf8')));
} catch (error) {
  console.error('캐릭터 데이터를 읽지 못했습니다. characters.json을 확인해 주세요.', error.message);
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });

const cleanup = createChannelCleanup();
// 선택 사항: ANNOUNCE_NEW_POSTS=1이면 전용 채널에 새 공식 게시글을 자동으로 올립니다(기본은 꺼짐).
// 마지막으로 알린 글 ID는 systemd의 STATE_DIRECTORY(없으면 프로젝트의 .state)에 저장합니다.
const announceState = process.env.ANNOUNCE_NEW_POSTS === '1'
  ? createAnnounceState(path.join(process.env.STATE_DIRECTORY || path.join(__dirname, '..', '.state'), 'announced.json'))
  : null;
const handleInteraction = createInteractionHandler(characterGroups, {
  announceState,
  // /상태 명령에 보여 줄 기능 켜짐 여부(heartbeat는 아래에서 만들어지므로 호출 시점에 읽습니다).
  statusFlags: () => ({ announce: Boolean(announceState), heartbeat: heartbeat.enabled }),
});

// 전용 채널 상단 소식판을 X 소식 캐시 주기(1시간)에 맞춰 갱신합니다.
const refreshBoards = () => handleInteraction.refreshNewsBoards(client.channels.cache.filter(isDedicatedChannel).values())
  .catch(() => console.error('전용 채널 소식판 갱신 중 오류가 발생했습니다.'));

// 선택 사항: HEALTHCHECK_URL을 설정하면 5분마다 외부 상태 확인 서비스에 신호를 보냅니다(봇이 꺼지면 그 서비스가 알려 줍니다).
const heartbeat = createHeartbeat({
  url: process.env.HEALTHCHECK_URL,
  isReady: () => client.isReady(),
  logError: (message) => console.error(message),
});

client.once(Events.ClientReady, (readyClient) => {
  console.log(`${readyClient.user.tag} 봇이 준비되었습니다.`);
  refreshBoards();
  setInterval(refreshBoards, NEWS_BOARD_REFRESH_MS);
  if (heartbeat.start()) console.log('외부 상태 확인 신호를 켰습니다.');
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    await handleInteraction(interaction);
  } catch {
    console.error('명령어 처리 중 오류가 발생했습니다.');
  }
});
client.on(Events.MessageCreate, cleanup.onMessage);
client.on(Events.Error, () => console.error('Discord 연결 오류가 발생했습니다. 연결 상태를 확인해 주세요.'));

if (!process.env.DISCORD_TOKEN) {
  console.error('.env 파일에 DISCORD_TOKEN을 설정해 주세요.');
  process.exitCode = 1;
} else {
  client.login(process.env.DISCORD_TOKEN).catch(() => {
    console.error('디스코드 로그인에 실패했습니다. 토큰과 연결 상태를 확인해 주세요.');
    process.exitCode = 1;
  });
}