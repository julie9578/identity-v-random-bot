const { EmbedBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { randomCharacterCommand, randomCharacterSubcommandName, randomPersonaSubcommandName, updateCommandName } = require('./commands');
const { pickPersonaPair } = require('./personas');
const { personaImage } = require('./persona-images');
const { characterImage, validImageUrl } = require('./character-images');
const { fetchLatestUpdate } = require('./updates');

function validateCharacterGroups(groups) {
  for (const group of ['survivor', 'hunter']) {
    const characters = groups?.[group];
    if (!Array.isArray(characters) || characters.length === 0 || characters.some((character) =>
      !character || typeof character.name !== 'string' || !character.name.trim() || typeof character.image !== 'string')) {
      throw new Error(`characters.json의 ${group} 캐릭터 목록이 비어 있거나 유효하지 않습니다.`);
    }
  }
  return groups;
}

function canUse(interaction, permission) {
  return !interaction.appPermissions || interaction.appPermissions.has(permission);
}

function createInteractionHandler(characterGroups, options = {}) {
  const random = options.random || Math.random;
  const chooseImage = options.personaImage || personaImage;
  const chooseCharacterImage = options.characterImage || characterImage;
  const logError = options.logError || ((message) => console.error(message));
  const fetchUpdate = options.fetchUpdate || fetchLatestUpdate;

  return async function handleInteraction(interaction) {
    if (!interaction.isChatInputCommand() || ![randomCharacterCommand.name, updateCommandName].includes(interaction.commandName)) return;

    try {
      if (interaction.commandName === updateCommandName) {
        if (!options.testGuildId || interaction.guildId !== options.testGuildId) {
          await interaction.reply({ content: '이 명령어는 현재 테스트 서버에서만 사용할 수 있어요.', flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.deferReply();
        const update = await fetchUpdate();
        const text = `🛠️ 위키 최신 패치 (${update.date})\n${update.bullets.map((item) => `• ${item}`).join('\n') || '표시할 항목이 없습니다.'}\n출처: ${update.source}\n※ 비공식 위키의 영문 발췌이며 실제 게임 업데이트와 차이가 있을 수 있습니다.`;
        if (!canUse(interaction, PermissionFlagsBits.EmbedLinks)) {
          await interaction.editReply({ content: text, allowedMentions: { parse: [] } });
          return;
        }
        const embed = new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle('🛠️ 위키 최근 패치 업데이트')
          .setDescription(`**${update.date}**\n${update.bullets.map((item) => `• ${item}`).join('\n') || '표시할 항목이 없습니다.'}\n\n[위키 원문 보기](${update.source})`)
          .setFooter({ text: '비공식 위키의 영문 발췌 · 실제 게임 업데이트와 차이가 있을 수 있습니다.' })
          .setURL(update.source);
        try {
          await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
        } catch {
          await interaction.editReply({ content: text, embeds: [], allowedMentions: { parse: [] } });
        }
        return;
      }
      const subcommand = interaction.options.getSubcommand(false);
      const group = interaction.options.getString('진영', true);
      if (![randomCharacterSubcommandName, randomPersonaSubcommandName].includes(subcommand) || !['survivor', 'hunter'].includes(group)) {
        await interaction.reply({ content: '올바른 명령과 진영을 선택해 주세요.', flags: MessageFlags.Ephemeral });
        return;
      }

      // 이미지 생성이나 네트워크가 느려져도 Discord의 최초 응답 제한 시간을 넘기지 않도록 합니다.
      await interaction.deferReply();
      const factionName = group === 'survivor' ? '생존자' : '감시자';
      const useEmbeds = canUse(interaction, PermissionFlagsBits.EmbedLinks);
      let description;
      let title;
      let footer;
      let image;
      let thumbnail;

      if (subcommand === randomPersonaSubcommandName) {
        const personas = pickPersonaPair(group, random);
        if (!personas) throw new Error('인격 조합을 찾을 수 없습니다.');
        title = `🎲 ${factionName} 인격 추천`;
        description = personas.map((persona) => `**${persona.clock} (${persona.name})**`).join(' + ');
        footer = `다시 뽑으려면 /${randomCharacterCommand.name} ${randomPersonaSubcommandName} 명령어를 사용하세요.`;
        if (useEmbeds && canUse(interaction, PermissionFlagsBits.AttachFiles)) {
          try {
            image = chooseImage(group, personas);
          } catch {
            // 이미지에 문제가 있어도 추천 텍스트는 계속 표시합니다.
          }
        }
        if (image) thumbnail = `attachment://${image.name}`;
      } else {
        const characters = characterGroups[group];
        if (!Array.isArray(characters) || characters.length === 0) throw new Error('캐릭터 목록이 비어 있습니다.');
        const character = characters[Math.floor(random() * characters.length)];
        if (!character || typeof character.name !== 'string' || !character.name.trim()) throw new Error('캐릭터 데이터가 유효하지 않습니다.');
        title = `🎲 ${factionName} 추천`;
        description = `이번에 선택된 캐릭터는 **${character.name}** 입니다!`;
        footer = `다시 뽑으려면 /${randomCharacterCommand.name} ${randomCharacterSubcommandName} 명령어를 사용하세요.`;
        const url = validImageUrl(character.image);
        if (url) {
          if (useEmbeds && canUse(interaction, PermissionFlagsBits.AttachFiles)) {
            try {
              image = chooseCharacterImage(url);
            } catch {
              // 캐시 오류는 이미지 URL로 대체합니다.
            }
          }
          thumbnail = image ? `attachment://${image.name}` : url;
        }
      }

      const text = `${title}\n${description}\n${footer}`;
      if (!useEmbeds) {
        await interaction.editReply({ content: text, allowedMentions: { parse: [] } });
        return;
      }
      const embed = new EmbedBuilder()
        .setColor(group === 'survivor' ? 0x4caf50 : 0xe53935)
        .setTitle(title)
        .setDescription(description)
        .setFooter({ text: footer });
      if (thumbnail) embed.setThumbnail(thumbnail);
      try {
        await interaction.editReply({ embeds: [embed], ...(image ? { files: [image] } : {}), allowedMentions: { parse: [] } });
      } catch {
        // 파일 또는 임베드 권한이 변경되었거나 전송이 실패한 경우 텍스트로 한 번 더 시도합니다.
        await interaction.editReply({ content: text, embeds: [], attachments: [], allowedMentions: { parse: [] } });
      }
    } catch (error) {
      // Discord API 오류 객체에는 요청 정보가 포함될 수 있으므로 내용을 로그에 남기지 않습니다.
      logError('명령어 처리에 실패했습니다. 권한과 봇 상태를 확인해 주세요.');
      try {
        const content = '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply({ content, embeds: [], attachments: [], allowedMentions: { parse: [] } });
        } else {
          await interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        }
      } catch {
        logError('오류 안내도 전송하지 못했습니다. Discord 연결과 채널 권한을 확인해 주세요.');
      }
    }
  };
}

module.exports = { createInteractionHandler, validateCharacterGroups };