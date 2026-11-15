require('dotenv').config();

const { REST, Routes } = require('discord.js');
const { randomCharacterCommand, randomCharacterSubcommandName, randomPersonaSubcommandName } = require('./commands');

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;

if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error('.env 파일에 DISCORD_TOKEN, CLIENT_ID, GUILD_ID를 모두 설정해 주세요.');
  process.exit(1);
}

const commands = [randomCharacterCommand];

const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands })
  .then(() => console.log(`테스트 서버에 /${randomCharacterCommand.name} ${randomCharacterSubcommandName}, /${randomCharacterCommand.name} ${randomPersonaSubcommandName} 명령어를 등록했습니다.`))
  .catch((error) => {
    console.error('명령어 등록에 실패했습니다:', error.message);
    process.exitCode = 1;
  });