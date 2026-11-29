const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { randomCharacterCommand, randomCharacterSubcommandName, randomPersonaSubcommandName, randomTeamSubcommandName, randomMapSubcommandName, notifyCommandName, notifyOnSubcommandName, notifyOffSubcommandName, notifyStatusSubcommandName, updateCommandName, channelCommandName, statusCommandName } = require('./commands');
const { pickPersonaPair } = require('./personas');
const { personaImage } = require('./persona-images');
const { characterImage, validImageUrl } = require('./character-images');
const { X_PROFILES, profileTranslation, createCachedXPostsFetcher, fetchLatestXPosts, formatNotice } = require('./updates');
const { inviteUrl } = require('./invite');
const { boardLanguage, findNewsBoard } = require('./news-board');
const { CHANNEL_NAME, isDedicatedChannel } = require('./channel-cleanup');
const { buildStatus, readVersion } = require('./status');
const { pickMap } = require('./maps');

const RANDOM_COMPACT_DELAY_MS = 90 * 1000;
// /알림 응답은 모두 실행한 사람에게만 보이고, 이 닫기 버튼(또는 Discord의 "메시지 닫기")으로 닫을 수 있습니다.
const DISMISS_BUTTON_ID = 'notify:dismiss';
const dismissRow = () => [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(DISMISS_BUTTON_ID).setLabel('닫기').setStyle(ButtonStyle.Secondary))];
// /알림이 어떤 기능인지 설명하는 문구(켜기·끄기·상태 응답에 함께 보여 줍니다).
const NOTIFY_EXPLANATION = '이 기능은 공식 X 계정(채널 상단 소식판에 선택된 언어)에 새 게시글이 올라오면 전용 채널에 요약(일본어·영어는 부분 번역)과 원본 링크를 자동으로 올려 줘요. 새 글이 올라온 뒤 최대 1~2시간 안에 도착하고, 한 번에 최대 3개까지 올라와요.';
const UPDATE_NOTICE_DELETE_MS = 5 * 1000;

const characterEmojis = new Map([
  ['행운아', '🍀'], ['의사', '💉'], ['변호사', '⚖️'], ['도둑', '🔦'], ['정원사', '🌱'], ['마술사', '🎩'], ['모험가', '🗺️'], ['용병', '🛡️'], ['공군', '✈️'], ['샤먼', '🔮'], ['기계공', '⚙️'], ['포워드', '🏈'], ['맹인', '🦯'], ['조향사', '🌸'], ['카우보이', '🤠'], ['무희', '💃'], ['선지자', '🦉'], ['납관사', '⚰️'], ['탐사원', '🧲'], ['주술사', '🪄'], ['야만인', '🐗'], ['곡예사', '🎪'], ['항해사', '⚓'], ['바텐더', '🍸'], ['우편 배달부', '✉️'], ['묘지기', '🪦'], ['죄수', '⚡'], ['곤충학자', '🦋'], ['화가', '🎨'], ['타자', '🏏'], ['장난감 상인', '🧸'], ['심리학자', '🧠'], ['환자', '🪝'], ['소설가', '📖'], ['여자아이', '👧'], ['우는 광대', '🤡'], ['교수', '🦎'], ['골동품 상인', '🏺'], ['작곡가', '🎼'], ['기자', '📰'], ['항공 전문가', '🛩️'], ['치어리더', '📣'], ['인형사', '🧵'], ['화재조사관', '🔥'], ['파로 부인', '🪶'], ['기사', '⚔️'], ['기상학자', '🌦️'], ['궁수', '🏹'], ['탈출 마스터', '💨'], ['환등사', '🎞️'], ['투우사', '🐂'], ['무언극 아티스트', '🎭'], ['신동', '🐹'],
  ['공장장', '🏭'], ['광대', '🤡'], ['사냥터지기', '🪝'], ['리퍼', '🌫️'], ['거미', '🕷️'], ['붉은 나비', '🦋'], ['노란 옷의 왕', '🐙'], ['우산의 영혼', '☂️'], ['사진사', '📷'], ['광기의 눈', '👁️'], ['꿈의 마녀', '🐍'], ['울보', '😢'], ['재앙의 도마뱀', '🦎'], ['블러디 퀸', '👑'], ['수위 26호', '🤖'], ['사도', '🐈'], ['바이올리니스트', '🎻'], ['조각가', '🗿'], ['박사', '🧟'], ['파멸의 바퀴', '🎡'], ['나이아스', '🌊'], ['밀랍인형사', '🕯️'], ['악몽', '🐦'], ['서기관', '📜'], ['은둔자', '⚡'], ['나이트 워치', '🌬️'], ['오페라 가수', '🎶'], ['파이라이트', '⛏️'], ['시공의 그림자', '🌀'], ['절름발이 판', '🪓'], ['훌라발루', '🎪'], ['잡화상', '🛒'], ['당구 선수', '🎱'], ['여왕벌', '🐝'], ['치과의사', '🦷'], ['마음의 짐승', '🐺'],
]);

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
  const schedule = options.schedule || setTimeout;
  const fetchUpdate = createCachedXPostsFetcher(options.fetchUpdate || fetchLatestXPosts);
  const channelName = CHANNEL_NAME;
  const pendingChannelCreates = new Set();
  // 선택 사항: 새 공식 게시글을 전용 채널에 자동으로 올립니다. 마지막으로 알린 게시글 ID를 저장하는 저장소(get/set)가 있을 때만 켜집니다.
  const announceState = options.announceState || null;
  // 서버마다 자동 알림을 켜고 끄는 설정(기본은 꺼짐)을 같은 저장소에 `settings:<서버 ID>`로 둡니다.
  const settingsKey = (guildId) => `settings:${guildId}`;
  const announcementsEnabled = (guildId) => Boolean(guildId && announceState?.get(settingsKey(guildId))?.enabled);

  const buttons = (selected) => [new ActionRowBuilder().addComponents(
    ...Object.entries(X_PROFILES).map(([code, profile]) => new ButtonBuilder()
      .setCustomId(`news:${code}`)
      .setLabel(profile.label)
      .setStyle(code === selected ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(code === selected)),
  )];

  async function newsPayload(language, useEmbeds) {
    const updates = await fetchUpdate(language);
    const profile = X_PROFILES[language];
    const translation = profileTranslation(language);
    const excerpt = (update) => translation === 'kr' ? update.summary : formatNotice(update.text || update.summary, translation).summary;
    const heading = `📢 제5인격 최신 소식 · ${profile.title || `공식 ${profile.label} X 계정`}${translation === 'kr' ? '' : ' · 규칙 기반 부분 번역 (일부 원문 포함)'}${profile.emoji ? ` ${profile.emoji}` : ''}`;
    const text = `${heading}\n${updates.map((update) => `${update.date}\n${excerpt(update).slice(0, 430)}\n${update.video ? '🎬 동영상은 원본 게시글에서 확인해 주세요.\n' : update.media.length ? '🖼️ 이미지 세부 내용은 원본 게시글에서 확인해 주세요.\n' : ''}${update.source}`).join('\n\n')}`;
    const components = buttons(language);
    const plain = { content: text, embeds: [], components, allowedMentions: { parse: [] } };
    if (!useEmbeds) return { payload: plain, plain };
    const embeds = updates.map((update, index) => {
      const mediaNote = update.video ? '\n\n🎬 동영상은 원본 게시글에서 확인해 주세요.' : update.media.length ? '\n\n🖼️ 이미지 세부 내용은 원본 게시글에서 확인해 주세요.' : '';
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`${index + 1}. ${update.date}`)
        .setDescription(`${excerpt(update)}${mediaNote}\n\n[원본 게시글 보기](${update.source})`)
        .setURL(update.source);
      if (update.media[0]) embed.setThumbnail(update.media[0]);
      return embed;
    });
    return { payload: { content: heading, embeds, components, allowedMentions: { parse: [] } }, plain };
  }

  // 후보에서 중복 없이 count개를 같은 확률로 뽑습니다(앞에서부터 하나씩 골라 빼는 방식).
  function sampleWithoutReplacement(list, count) {
    const pool = [...list];
    const picked = [];
    for (let i = 0; i < count; i += 1) {
      const index = Math.min(Math.floor(random() * pool.length), pool.length - 1);
      picked.push(pool.splice(index, 1)[0]);
    }
    return picked;
  }

  const withEmoji = (name) => {
    const clean = name.replace(/\s+/g, ' ').trim();
    return `${characterEmojis.get(clean) || '🎲'} ${clean}`;
  };

  // /랜덤 팀(생존자 4 + 감시자 1)과 /랜덤 맵. 일정 시간 뒤 한 줄 텍스트로 줄이는 방식은 다른 /랜덤 응답과 같습니다.
  async function replyRandomExtra(interaction, subcommand) {
    let title;
    let description;
    let compactText;
    let footer;
    if (subcommand === randomTeamSubcommandName) {
      const { survivor, hunter } = characterGroups;
      if (!Array.isArray(survivor) || survivor.length < 4 || !Array.isArray(hunter) || hunter.length === 0) throw new Error('팀을 뽑을 캐릭터가 부족합니다.');
      const survivors = sampleWithoutReplacement(survivor, 4).map((character) => character.name);
      const [hunterName] = sampleWithoutReplacement(hunter, 1).map((character) => character.name);
      title = '🎲 팀 추천';
      description = `**생존자**\n${survivors.map(withEmoji).join('\n')}\n\n**감시자**\n${withEmoji(hunterName)}`;
      compactText = `🎲 팀: 생존자 ${survivors.map(withEmoji).join(' · ')} / 감시자 ${withEmoji(hunterName)}`;
      footer = `다시 뽑으려면 /${randomCharacterCommand.name} ${randomTeamSubcommandName} 명령어를 사용하세요.`;
    } else {
      const mode = interaction.options.getString('모드') || 'ranked';
      const picked = pickMap(mode, random);
      title = `🗺️ 맵 추천 (${picked.modeLabel})`;
      description = `이번 맵은 **${picked.name}** 입니다!`;
      compactText = `🗺️ 맵(${picked.modeLabel}): ${picked.name}`;
      footer = `다시 뽑으려면 /${randomCharacterCommand.name} ${randomMapSubcommandName} 명령어를 사용하세요.`;
    }
    const compactLater = () => {
      schedule(async () => {
        try {
          await interaction.editReply({ content: compactText, embeds: [], attachments: [], components: [], allowedMentions: { parse: [] } });
        } catch {
          logError('랜덤 결과를 간단히 표시하지 못했습니다. 기존 결과는 그대로 유지됩니다.');
        }
      }, RANDOM_COMPACT_DELAY_MS);
    };
    if (!canUse(interaction, PermissionFlagsBits.EmbedLinks)) {
      await interaction.editReply({ content: `${title}\n${description}\n${footer}`, allowedMentions: { parse: [] } });
      compactLater();
      return;
    }
    const embed = new EmbedBuilder().setColor(0x5865f2).setTitle(title).setDescription(description).setFooter({ text: footer });
    try {
      await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
    } catch {
      await interaction.editReply({ content: `${title}\n${description}\n${footer}`, embeds: [], allowedMentions: { parse: [] } });
    }
    compactLater();
  }

  // 새 게시글 알림 한 건의 메시지(임베드 + 임베드를 못 쓸 때의 텍스트)를 만듭니다.
  function announcementPayload(language, update, useEmbeds) {
    const profile = X_PROFILES[language];
    const translation = profileTranslation(language);
    const excerpt = (translation === 'kr' ? update.summary : formatNotice(update.text || update.summary, translation).summary).slice(0, 430);
    const heading = `🆕 새 소식 · ${profile.label}${profile.emoji ? ` ${profile.emoji}` : ''}`;
    const plain = { content: `${heading}\n${update.date}\n${excerpt}\n${update.source}`, embeds: [], allowedMentions: { parse: [] } };
    if (!useEmbeds) return { payload: plain, plain };
    const embed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle(`${heading} · ${update.date}`)
      .setDescription(`${excerpt}${update.video ? '\n\n🎬 동영상은 원본 게시글에서 확인해 주세요.' : ''}\n\n[원본 게시글 보기](${update.source})`)
      .setURL(update.source);
    if (update.media?.[0]) embed.setThumbnail(update.media[0]);
    return { payload: { content: '', embeds: [embed], allowedMentions: { parse: [] } }, plain };
  }

  // 소식판에 선택된 언어의 계정에서 마지막으로 알린 이후의 새 게시글을 채널에 올립니다(한 번에 최대 3개).
  // 처음 보는 채널·언어는 현재 최신 게시글을 기준으로 조용히 저장만 해서, 켜자마자 지난 글이 쏟아지지 않게 합니다.
  async function announceNewPosts(channel, language, { baselineOnly = false } = {}) {
    if (!announceState || !channel?.id) return 0;
    // 서버 관리자가 켜 둔 서버에서만 알립니다. 켜는 순간(baselineOnly)에는 설정과 무관하게 기준만 저장합니다.
    if (!baselineOnly && !announcementsEnabled(channel.guildId)) return 0;
    const updates = (await fetchUpdate(language)).filter((update) => /^\d+$/.test(String(update.id)));
    if (!updates.length) return 0;
    const newest = updates.reduce((best, update) => (BigInt(update.id) > BigInt(best) ? update.id : best), updates[0].id);
    const saved = announceState.get(channel.id) || {};
    const last = saved[language];
    const remember = () => announceState.set(channel.id, { ...saved, [language]: newest });
    if (baselineOnly || !last || !/^\d+$/.test(String(last))) {
      remember();
      return 0;
    }
    const fresh = updates.filter((update) => BigInt(update.id) > BigInt(last)).sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1)).slice(-3);
    if (!fresh.length) return 0;
    const permissions = typeof channel.permissionsFor === 'function' ? channel.permissionsFor(channel.client?.user) : null;
    const useEmbeds = !permissions || permissions.has(PermissionFlagsBits.EmbedLinks);
    for (const update of fresh) {
      await sendWithFallback((payload) => channel.send(payload), announcementPayload(language, update, useEmbeds));
    }
    remember();
    return fresh.length;
  }

  // 임베드 전송이 실패하면 텍스트로 한 번 더 시도합니다.
  async function sendWithFallback(send, { payload, plain }) {
    if (payload === plain) return send(plain);
    try {
      return await send(payload);
    } catch {
      return send(plain);
    }
  }

  async function showNews(interaction, language) {
    const news = await newsPayload(language, canUse(interaction, PermissionFlagsBits.EmbedLinks));
    await sendWithFallback((payload) => interaction.editReply(payload), news);
  }

  // 전용 채널 상단(고정 메시지 또는 첫 메시지)의 소식판을 갱신하고, 없으면 새로 올려 고정합니다.
  async function refreshNewsBoard(channel, { language, create = true } = {}) {
    const botId = channel?.client?.user?.id;
    if (!botId || typeof channel.send !== 'function') throw new Error('소식판을 올릴 채널을 확인할 수 없습니다.');
    const board = await findNewsBoard(channel, botId);
    if (!board && !create) return null;
    const selected = language || (board ? boardLanguage(board, Object.keys(X_PROFILES)) : 'kr');
    const permissions = typeof channel.permissionsFor === 'function' ? channel.permissionsFor(channel.client.user) : null;
    const news = await newsPayload(selected, !permissions || permissions.has(PermissionFlagsBits.EmbedLinks));
    if (board) {
      await sendWithFallback((payload) => board.edit(payload), news);
      return { message: board, created: false, pinned: Boolean(board.pinned), language: selected };
    }
    const message = await sendWithFallback((payload) => channel.send(payload), news);
    let pinned = false;
    try {
      await message.pin('제5인격 봇 소식판을 채널 상단에 고정');
      pinned = true;
    } catch {
      logError('소식판을 고정하지 못했습니다. 봇의 메시지 고정 권한을 확인해 주세요.');
    }
    return { message, created: true, pinned, language: selected };
  }

  // 전용 채널 관리에 필요한 봇 권한 중 빠진 것을 안내 문구로 돌려줍니다.
  function permissionWarning(channel) {
    const permissions = typeof channel?.permissionsFor === 'function' ? channel.permissionsFor(channel.client?.user) : null;
    if (!permissions) return '';
    const missing = [
      [PermissionFlagsBits.ManageMessages, '메시지 관리(일반 메시지 자동 삭제)'],
      [PermissionFlagsBits.PinMessages, '메시지 고정(소식판 고정)'],
    ].filter(([flag]) => !permissions.has(flag)).map(([, name]) => name);
    return missing.length ? `\n⚠️ 봇에 이 채널의 ${missing.join(', ')} 권한이 없어요. 서버 관리자가 아래 **봇 권한 승인하기** 버튼을 눌러 승인해 주세요.` : '';
  }

  // 봇이 필요한 권한을 요청하는 승인 링크 버튼입니다. ID가 올바르지 않으면 버튼을 생략합니다.
  function approvalButtons(interaction) {
    try {
      return [new ActionRowBuilder().addComponents(new ButtonBuilder()
        .setLabel('봇 권한 승인하기')
        .setStyle(ButtonStyle.Link)
        .setURL(inviteUrl(interaction.applicationId, interaction.guildId)))];
    } catch {
      return [];
    }
  }

  // 주기적 갱신은 이미 있는 소식판만 수정하고 새 메시지를 보내지 않습니다.
  async function refreshNewsBoards(channels) {
    for (const channel of channels) {
      if (!isDedicatedChannel(channel)) continue;
      try {
        const refreshed = await refreshNewsBoard(channel, { create: false });
        // 소식판이 있는 채널에서만, 소식판에 선택된 언어의 새 게시글을 알립니다.
        if (refreshed && announceState && announcementsEnabled(channel.guildId)) await announceNewPosts(channel, refreshed.language);
      } catch {
        logError('전용 채널 소식판을 갱신하거나 새 소식을 알리지 못했습니다. 권한과 연결 상태를 확인해 주세요.');
      }
    }
  }

  // 소식판 처리 결과 문구와, 권한 문제가 있으면 승인 버튼을 돌려줍니다.
  async function boardNote(interaction, channel) {
    try {
      const result = await refreshNewsBoard(channel);
      const warning = permissionWarning(channel);
      const components = warning || (result.created && !result.pinned) ? approvalButtons(interaction) : [];
      if (!result.created) return { note: `\n채널 상단 소식판을 최신 내용으로 갱신했어요.${warning}`, components };
      return {
        note: result.pinned
          ? `\n채널 상단에 /업데이트 소식판을 올려 고정했어요.${warning}`
          : `\n채널에 소식판을 올렸지만 고정하지 못했어요.${warning || ' 서버 관리자가 아래 **봇 권한 승인하기** 버튼을 눌러 승인해 주세요.'}`,
        components,
      };
    } catch {
      logError('전용 채널 소식판을 올리지 못했습니다. 권한과 연결 상태를 확인해 주세요.');
      return {
        note: '\n소식판을 올리지 못했어요. 서버 관리자가 아래 **봇 권한 승인하기** 버튼을 눌러 승인한 뒤 채널에서 /업데이트를 실행해 주세요.',
        components: approvalButtons(interaction),
      };
    }
  }

  const handleInteraction = async function handleInteraction(interaction) {
    const isNewsButton = interaction.isButton?.() && interaction.customId?.startsWith('news:') && Object.hasOwn(X_PROFILES, interaction.customId.slice(5));
    const isDismissButton = Boolean(interaction.isButton?.() && interaction.customId === DISMISS_BUTTON_ID);
    if (!isNewsButton && !isDismissButton && (!interaction.isChatInputCommand?.() || ![randomCharacterCommand.name, updateCommandName, channelCommandName, statusCommandName, notifyCommandName].includes(interaction.commandName))) return;

    try {
      if (isDismissButton) {
        // 나만 볼 수 있는 응답을 지웁니다. 지우지 못하면 Discord의 "메시지 닫기"를 쓰라고 안내합니다.
        try {
          await interaction.deferUpdate();
          await interaction.deleteReply();
        } catch {
          try {
            await interaction.followUp({ content: '메시지를 닫지 못했어요. 메시지 아래의 "메시지 닫기"를 눌러 주세요.', flags: MessageFlags.Ephemeral });
          } catch {
            // 이미 닫혔거나 시간이 지났다면 할 일이 없습니다.
          }
        }
        return;
      }
      if (isNewsButton) {
        await interaction.deferUpdate();
        await showNews(interaction, interaction.customId.slice(5));
        return;
      }
      if (interaction.commandName === notifyCommandName) {
        // 켜져 있는지 보는 상태 확인은 서버의 누구나 할 수 있고, 켜기·끄기는 서버 관리 권한이 있는 사람(서버장 포함)만 할 수 있습니다.
        // Discord는 하위 명령마다 기본 권한을 걸 수 없어서 여기서 확인합니다.
        // 모든 응답은 실행한 사람에게만 보이며, 닫기 버튼(또는 Discord의 "메시지 닫기")으로 나중에 닫을 수 있습니다.
        const ephemeral = { flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } };
        const say = (content) => (interaction.deferred || interaction.replied
          ? interaction.editReply({ content, components: dismissRow() })
          : interaction.reply({ content, components: dismissRow(), ...ephemeral }));
        if (!interaction.inGuild?.() || !interaction.guild) {
          await say('이 명령어는 서버에서만 사용할 수 있어요.');
          return;
        }
        const action = interaction.options.getSubcommand(false);
        if (action !== notifyStatusSubcommandName && !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
          await say('알림을 켜고 끄는 것은 서버 관리 권한이 있는 사람만 할 수 있어요. 서버 관리자에게 요청해 주세요. 켜져 있는지는 `/알림 상태`로 누구나 확인할 수 있어요.');
          return;
        }
        if (!announceState) {
          await say('이 봇에서는 새 소식 자동 알림을 쓸 수 없어요(설정을 저장할 곳이 없어요).');
          return;
        }
        const guildId = interaction.guildId || interaction.guild.id;
        const enabled = announcementsEnabled(guildId);
        const channels = await interaction.guild.channels.fetch();
        const dedicated = channels.find((channel) => channel && isDedicatedChannel(channel));
        const where = dedicated ? `<#${dedicated.id}>` : `#${channelName}`;
        if (action === notifyStatusSubcommandName) {
          await say(`새 소식 자동 알림은 이 서버에서 **${enabled ? '켜져' : '꺼져'} 있어요.** ${enabled ? `새 공식 게시글이 ${where}에 올라와요.` : '서버 관리자가 `/알림 켜기`로 켤 수 있어요.'}\n${NOTIFY_EXPLANATION}`);
          return;
        }
        if (action !== notifyOnSubcommandName && action !== notifyOffSubcommandName) {
          await say('켜기, 끄기, 상태 중에서 선택해 주세요.');
          return;
        }
        // 이미 원하는 상태이면 아무것도 바꾸지 않고 알려 줍니다.
        if (action === notifyOnSubcommandName && enabled) {
          await say(`새 소식 자동 알림은 **이미 켜져 있는 상태**예요. 새 공식 게시글이 ${where}에 올라와요. 끄려면 \`/알림 끄기\`를 사용해 주세요.`);
          return;
        }
        if (action === notifyOffSubcommandName && !enabled) {
          await say('새 소식 자동 알림은 **이미 꺼져 있는 상태**예요. 켜려면 `/알림 켜기`를 사용해 주세요.');
          return;
        }
        if (action === notifyOffSubcommandName) {
          const saved = announceState.set(settingsKey(guildId), { enabled: false });
          await say(saved === false
            ? '설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.'
            : '새 소식 자동 알림을 껐어요. 이제 새 공식 게시글이 전용 채널에 자동으로 올라오지 않아요. `/업데이트`로는 언제든 직접 확인할 수 있어요.');
          return;
        }
        if (!dedicated) {
          await say(`알림을 올릴 전용 채널(#${channelName})이 없어요. 먼저 \`/채널생성\`으로 만들어 주세요.`);
          return;
        }
        await interaction.deferReply(ephemeral);
        // 켜는 순간의 최신 게시글을 기준으로 삼아, 지난 글이 한꺼번에 올라오지 않게 합니다.
        const board = await refreshNewsBoard(dedicated, { create: false }).catch(() => null);
        const language = board?.language || 'kr';
        await announceNewPosts(dedicated, language, { baselineOnly: true }).catch(() => logError('새 소식 알림의 기준 게시글을 저장하지 못했습니다.'));
        const saved = announceState.set(settingsKey(guildId), { enabled: true });
        if (saved === false) {
          await say('설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
          return;
        }
        const permissions = typeof dedicated.permissionsFor === 'function' ? dedicated.permissionsFor(dedicated.client?.user) : null;
        const cannotSend = permissions && !permissions.has(PermissionFlagsBits.SendMessages);
        await say([
          `새 소식 자동 알림을 켰어요. 이제부터 ${where}에 소식판에 선택된 언어(**${X_PROFILES[language].label}**)의 새 공식 게시글이 올라와요.`,
          board ? '' : '⚠️ 채널 상단 소식판이 없어서 알림이 올라오지 않아요. 채널에서 `/업데이트`를 실행해 소식판을 만들어 주세요.',
          cannotSend ? '⚠️ 봇에 이 채널의 메시지 보내기 권한이 없어요. 권한을 확인해 주세요.' : '',
          NOTIFY_EXPLANATION,
          '올라오는 계정의 언어는 소식판의 언어 버튼으로 바꿀 수 있어요.',
        ].filter(Boolean).join('\n'));
        return;
      }
      if (interaction.commandName === statusCommandName) {
        // 서버 관리 권한이 있는 사람에게만, 본인에게만 보이게 응답합니다.
        if (!interaction.inGuild?.() || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
          await interaction.reply({ content: '이 명령어는 서버 관리 권한이 있는 사람만 사용할 수 있어요.', flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.reply({
          content: buildStatus({
            version: options.versionText || readVersion(),
            uptimeSeconds: options.uptimeSeconds ? options.uptimeSeconds() : process.uptime(),
            ping: interaction.client?.ws?.ping,
            guilds: interaction.client?.guilds?.cache?.size,
            stats: fetchUpdate.stats(),
            flags: { ...(options.statusFlags ? options.statusFlags() : {}), announce: announcementsEnabled(interaction.guildId) },
          }),
          flags: MessageFlags.Ephemeral,
          allowedMentions: { parse: [] },
        });
        return;
      }
      if (interaction.commandName === channelCommandName) {
        if (!interaction.inGuild() || !interaction.guild) {
          await interaction.reply({ content: '이 명령어는 서버에서만 사용할 수 있어요.', flags: MessageFlags.Ephemeral });
          return;
        }
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels)) {
          await interaction.reply({ content: '채널을 만들려면 채널 관리 권한이 필요해요.', flags: MessageFlags.Ephemeral });
          return;
        }
        if (pendingChannelCreates.has(interaction.guildId)) {
          await interaction.reply({ content: '이미 채널을 확인하고 있어요. 잠시 후 다시 시도해 주세요.', flags: MessageFlags.Ephemeral });
          return;
        }
        pendingChannelCreates.add(interaction.guildId);
        try {
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          const channels = await interaction.guild.channels.fetch();
          const existing = channels.find((channel) => channel && channel.type === ChannelType.GuildText && channel.name === channelName);
          if (existing) {
            const { note, components } = await boardNote(interaction, existing);
            await interaction.editReply({ content: `이미 전용 채널이 있어요: <#${existing.id}>${note}`, components });
            return;
          }
          const me = await interaction.guild.members.fetchMe();
          if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) {
            const components = approvalButtons(interaction);
            await interaction.editReply({
              content: '봇에 **채널 관리** 권한이 필요해요. 서버 관리자가 아래 버튼에서 요청 권한을 확인하고 승인해 주세요. 승인 후 `/채널생성`을 다시 실행해 주세요.\n승인 후에도 작동하지 않으면 서버 설정 → 역할에서 봇 역할의 채널 관리 권한을 확인해 주세요.',
              components,
            });
            return;
          }
          const channel = await interaction.guild.channels.create({
            name: channelName,
            type: ChannelType.GuildText,
            topic: '제5인격 봇 소식 및 명령어 채널 · /업데이트로 나라별 소식 확인 · 이 채널에 쓴 글은 5초 뒤 자동 삭제',
            reason: '서버 관리자가 제5인격 봇 전용 채널 생성 요청',
          });
          const { note, components } = await boardNote(interaction, channel);
          await interaction.editReply({ content: `전용 채널을 만들었어요: <#${channel.id}>${note}`, components });
        } catch {
          if (!interaction.deferred && !interaction.replied) throw new Error('채널 생성 응답을 시작하지 못했습니다.');
          await interaction.editReply({ content: '채널을 만들지 못했어요. 봇의 채널 관리 권한과 서버 채널 개수를 확인한 뒤 다시 시도해 주세요.' });
        } finally {
          pendingChannelCreates.delete(interaction.guildId);
        }
        return;
      }
      if (interaction.commandName === updateCommandName) {
        if (interaction.inGuild?.() && isDedicatedChannel(interaction.channel)) {
          // 전용 채널에서는 새 메시지를 쌓지 않고 상단 소식판을 갱신합니다.
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          const result = await refreshNewsBoard(interaction.channel, { language: 'kr' });
          const link = result.message?.url ? ` ${result.message.url}` : '';
          const warning = permissionWarning(interaction.channel);
          const pinNote = result.created && !result.pinned ? `\n소식판을 고정하지 못했어요.${warning ? '' : ' 서버 관리자가 아래 **봇 권한 승인하기** 버튼을 눌러 승인해 주세요.'}` : '';
          const willDelete = !warning && !pinNote;
          const deleteNote = willDelete ? '\n이 메시지는 5초 뒤 사라져요.' : '';
          const content = !result.created
            ? `채널 상단 소식판을 최신 내용으로 갱신했어요.${link}${warning}${deleteNote}`
            : `채널 상단에 소식판을 올렸어요.${link}${pinNote}${warning}${deleteNote}`;
          const components = warning || pinNote ? approvalButtons(interaction) : [];
          await interaction.editReply({ content, components });
          // 권한 경고가 없으면 안내는 잠시 뒤 지워 채널 화면을 깔끔하게 유지합니다.
          if (willDelete) {
            schedule(async () => {
              try {
                await interaction.deleteReply();
              } catch {
                // 이미 닫힌 개인 응답은 지울 필요가 없습니다.
              }
            }, UPDATE_NOTICE_DELETE_MS);
          }
          return;
        }
        await interaction.deferReply();
        await showNews(interaction, 'kr');
        return;
      }
      const subcommand = interaction.options.getSubcommand(false);
      if (subcommand === randomTeamSubcommandName || subcommand === randomMapSubcommandName) {
        await interaction.deferReply();
        await replyRandomExtra(interaction, subcommand);
        return;
      }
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
      let compactText;

      if (subcommand === randomPersonaSubcommandName) {
        const personas = pickPersonaPair(group, random);
        if (!personas) throw new Error('인격 조합을 찾을 수 없습니다.');
        title = `🎲 ${factionName} 인격 추천`;
        description = personas.map((persona) => `**${persona.clock} (${persona.name})**`).join(' + ');
        compactText = `🎲 ${factionName} 인격: ${personas.map((persona) => `${persona.clock} (${persona.name})`).join(' + ')}`;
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
        const characterName = character.name.replace(/\s+/g, ' ').trim();
        compactText = `🎲 ${factionName} 캐릭터: ${characterName} ${characterEmojis.get(characterName) || '🎲'}`;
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
      const compactLater = () => {
        schedule(async () => {
          try {
            await interaction.editReply({ content: compactText, embeds: [], attachments: [], components: [], allowedMentions: { parse: [] } });
          } catch {
            logError('랜덤 결과를 간단히 표시하지 못했습니다. 기존 결과는 그대로 유지됩니다.');
          }
        }, RANDOM_COMPACT_DELAY_MS);
      };
      if (!useEmbeds) {
        await interaction.editReply({ content: text, allowedMentions: { parse: [] } });
        compactLater();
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
      compactLater();
    } catch (error) {
      // Discord API 오류 객체에는 요청 정보가 포함될 수 있으므로 내용을 로그에 남기지 않습니다.
      logError('명령어 처리에 실패했습니다. 권한과 봇 상태를 확인해 주세요.');
      try {
        const content = '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
        if (isNewsButton && interaction.deferred) {
          await interaction.followUp({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        } else if (interaction.deferred || interaction.replied) {
          await interaction.editReply({ content, embeds: [], attachments: [], allowedMentions: { parse: [] } });
        } else {
          await interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        }
      } catch {
        logError('오류 안내도 전송하지 못했습니다. Discord 연결과 채널 권한을 확인해 주세요.');
      }
    }
  };
  handleInteraction.refreshNewsBoards = refreshNewsBoards;
  return handleInteraction;
}

module.exports = { RANDOM_COMPACT_DELAY_MS, UPDATE_NOTICE_DELETE_MS, characterEmojis, createInteractionHandler, validateCharacterGroups };