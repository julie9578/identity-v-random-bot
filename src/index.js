require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { Client, Events, GatewayIntentBits } = require('discord.js');
const { createInteractionHandler, validateCharacterGroups } = require('./interactions');
const { createChannelCleanup } = require('./channel-cleanup');

const dataPath = path.join(__dirname, '..', 'characters.json');
let characterGroups;

try {
  characterGroups = validateCharacterGroups(JSON.parse(fs.readFileSync(dataPath, 'utf8')));
} catch (error) {
  console.error('캐릭터 데이터를 읽지 못했습니다. characters.json을 확인해 주세요.', error.message);
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });

client.once(Events.ClientReady, (readyClient) => {
  console.log(`${readyClient.user.tag} 봇이 준비되었습니다.`);
});

const cleanup = createChannelCleanup();
const handleInteraction = createInteractionHandler(characterGroups);
client.on(Events.InteractionCreate, async (interaction) => {
  try {
    const key = cleanup.beginInteraction(interaction);
    await handleInteraction(interaction);
    await cleanup.finishInteraction(interaction, key);
  } catch {
    console.error('명령어 정리 중 오류가 발생했습니다.');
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