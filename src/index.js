require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { Client, Events, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const { randomCharacterCommand, randomCharacterSubcommandName, randomPersonaSubcommandName } = require('./commands');
const { pickPersonaPair } = require('./personas');
const { personaImage } = require('./persona-images');

const dataPath = path.join(__dirname, '..', 'characters.json');
let characterGroups;

try {
  characterGroups = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
} catch (error) {
  console.error('characters.json을 읽지 못했습니다. JSON 문법을 확인해 주세요.', error.message);
  process.exit(1);
}

for (const group of ['survivor', 'hunter']) {
  if (!Array.isArray(characterGroups[group]) || characterGroups[group].length === 0) {
    console.error(`characters.json에 ${group} 캐릭터 목록이 없거나 비어 있습니다.`);
    process.exit(1);
  }
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, (readyClient) => {
  console.log(`${readyClient.user.tag} 봇이 준비되었습니다.`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== randomCharacterCommand.name) return;
  const subcommand = interaction.options.getSubcommand(false);
  if (![randomCharacterSubcommandName, randomPersonaSubcommandName].includes(subcommand)) return;

  const group = interaction.options.getString('진영', true);
  const factionName = group === 'survivor' ? '생존자' : '감시자';

  if (subcommand === randomPersonaSubcommandName) {
    const personas = pickPersonaPair(group);
    if (!personas) {
      await interaction.reply({ content: '해당 진영의 인격 조합을 찾을 수 없어요.', ephemeral: true });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(group === 'survivor' ? 0x4caf50 : 0xe53935)
      .setTitle(`🎲 ${factionName} 인격 추천`)
      .setDescription(personas.map((persona) => `**${persona.clock} (${persona.name})**`).join(' + '))
      .setFooter({ text: `다시 뽑으려면 /${randomCharacterCommand.name} ${randomPersonaSubcommandName} 명령어를 사용하세요.` });

    const image = personaImage(group, personas);
    if (image) embed.setThumbnail(`attachment://${image.name}`);
    await interaction.reply(image ? { embeds: [embed], files: [image] } : { embeds: [embed] });
    return;
  }

  const characters = characterGroups[group];

  if (!Array.isArray(characters) || characters.length === 0) {
    await interaction.reply({
      content: '해당 진영의 캐릭터 목록이 비어 있어요. `characters.json`을 확인해 주세요.',
      ephemeral: true,
    });
    return;
  }

  const character = characters[Math.floor(Math.random() * characters.length)];
  const embed = new EmbedBuilder()
    .setColor(group === 'survivor' ? 0x4caf50 : 0xe53935)
    .setTitle(`🎲 ${factionName} 추천`)
    .setDescription(`이번에 선택된 캐릭터는 **${character.name}** 입니다!`)
    .setFooter({ text: `다시 뽑으려면 /${randomCharacterCommand.name} ${randomCharacterSubcommandName} 명령어를 사용하세요.` });

  if (typeof character.image === 'string' && character.image.trim()) {
    try {
      const imageUrl = new URL(character.image);
      if (imageUrl.protocol === 'https:' || imageUrl.protocol === 'http:') {
        embed.setThumbnail(imageUrl.toString());
      }
    } catch {
      // 유효하지 않은 이미지 주소는 무시하고 캐릭터 이름만 표시합니다.
    }
  }

  await interaction.reply({ embeds: [embed] });
});

if (!process.env.DISCORD_TOKEN) {
  console.error('.env 파일에 DISCORD_TOKEN을 설정해 주세요.');
  process.exitCode = 1;
} else {
  client.login(process.env.DISCORD_TOKEN).catch((error) => {
    console.error('디스코드 로그인에 실패했습니다. 토큰을 확인해 주세요.', error.message);
    process.exitCode = 1;
  });
}