const { REST, Routes } = require('discord.js');
const { randomCharacterCommand, randomCharacterSubcommandName, randomPersonaSubcommandName, updateCommand, updateCommandName, channelCommand, statusCommand, notifyCommand } = require('./commands');

function registrationConfig(args, env) {
  if (args.length > 1 || (args.length === 1 && !['--global', '--guild'].includes(args[0]))) {
    throw new Error('사용법: npm run register-commands -- [--guild|--global]');
  }
  const global = args[0] === '--global';
  if (!env.DISCORD_TOKEN || !env.CLIENT_ID || (!global && !env.GUILD_ID)) {
    throw new Error(global
      ? 'DISCORD_TOKEN과 CLIENT_ID를 설정해 주세요.'
      : 'DISCORD_TOKEN, CLIENT_ID, GUILD_ID를 설정해 주세요.');
  }
  return {
    route: global ? Routes.applicationCommands(env.CLIENT_ID) : Routes.applicationGuildCommands(env.CLIENT_ID, env.GUILD_ID),
    global,
  };
}

async function registerCommands(config, rest) {
  // 동일한 이름의 명령만 갱신하고 다른 애플리케이션 명령은 유지합니다.
  await rest.post(config.route, { body: randomCharacterCommand });
  await rest.post(config.route, { body: updateCommand });
  await rest.post(config.route, { body: channelCommand });
  await rest.post(config.route, { body: statusCommand });
  await rest.post(config.route, { body: notifyCommand });
}

if (require.main === module) {
  require('dotenv').config();
  try {
    const config = registrationConfig(process.argv.slice(2), process.env);
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    registerCommands(config, rest)
      .then(() => console.log(`${config.global ? '전역' : '테스트 서버'}에 /${randomCharacterCommand.name} ${randomCharacterSubcommandName}, /${randomCharacterCommand.name} ${randomPersonaSubcommandName}, /${updateCommandName}, /${channelCommand.name}, /${statusCommand.name}, /${notifyCommand.name} 명령어를 등록했습니다.`))
      .catch((error) => {
        console.error('명령어 등록에 실패했습니다:', error.message);
        process.exitCode = 1;
      });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { registrationConfig, registerCommands };