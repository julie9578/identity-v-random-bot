require('dotenv').config();

const { REST, Routes, SlashCommandBuilder } = require('discord.js');

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;

if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error('.env 파일에 DISCORD_TOKEN, CLIENT_ID, GUILD_ID를 모두 설정해 주세요.');
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder()
    .setName('랜덤')
    .setDescription('제5인격 캐릭터를 진영별로 무작위 추천합니다')
    .addStringOption((option) =>
      option
        .setName('진영')
        .setDescription('캐릭터를 뽑을 진영을 선택하세요')
        .setRequired(true)
        .addChoices(
          { name: '생존자', value: 'survivor' },
          { name: '감시자', value: 'hunter' },
        ),
    )
    .toJSON(),
];

const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands })
  .then(() => console.log('테스트 서버에 /랜덤 명령어를 등록했습니다.'))
  .catch((error) => {
    console.error('명령어 등록에 실패했습니다:', error.message);
    process.exitCode = 1;
  });