const assert = require('node:assert/strict');
const { MessageFlags, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { RANDOM_COMPACT_DELAY_MS, UPDATE_NOTICE_DELETE_MS, createInteractionHandler, validateCharacterGroups } = require('../src/interactions');
const { registerCommands } = require('../src/register-commands');
const { createCachedXPostsFetcher } = require('../src/updates');
const { cacheName, characterImage } = require('../src/character-images');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const groups = {
  survivor: [{ name: '생존자 테스트', image: 'https://example.com/image.png' }],
  hunter: [{ name: '감시자 테스트', image: '' }],
};

function mockInteraction(subcommand, group, permissions = null) {
  const calls = [];
  return {
    calls,
    deferred: false,
    replied: false,
    commandName: '랜덤',
    appPermissions: permissions === null ? null : new PermissionsBitField(permissions),
    isChatInputCommand: () => true,
    options: { getSubcommand: () => subcommand, getString: () => group },
    async deferReply() { calls.push(['defer']); this.deferred = true; },
    async reply(payload) { calls.push(['reply', payload]); this.replied = true; },
    async editReply(payload) { calls.push(['edit', payload]); this.replied = true; },
  };
}

async function main() {
  const compactTimers = [];
  let time = 100000;
  let fetchCount = 0;
  let resolveFetch;
  const cachedPosts = createCachedXPostsFetcher(() => {
    fetchCount += 1;
    return new Promise((resolve) => { resolveFetch = resolve; });
  }, { now: () => time });
  const first = cachedPosts();
  const concurrent = cachedPosts();
  await Promise.resolve();
  assert.equal(fetchCount, 1, 'concurrent requests must share one fetch');
  resolveFetch([{ id: 'first' }]);
  assert.deepEqual(await first, [{ id: 'first' }]);
  assert.deepEqual(await concurrent, [{ id: 'first' }]);
  time += 3599999;
  assert.deepEqual(await cachedPosts(), [{ id: 'first' }]);
  assert.equal(fetchCount, 1, 'cached posts must be reused before one hour');
  time += 1;
  const refresh = cachedPosts();
  await Promise.resolve();
  assert.equal(fetchCount, 2, 'cache must expire exactly after one hour');
  resolveFetch([{ id: 'second' }]);
  assert.deepEqual(await refresh, [{ id: 'second' }]);

  let failCount = 0;
  const retry = createCachedXPostsFetcher(async () => {
    failCount += 1;
    if (failCount === 1 || failCount === 3) throw new Error('X unavailable');
    return [{ id: String(failCount) }];
  }, { now: () => time });
  await assert.rejects(retry(), /X unavailable/);
  assert.deepEqual(await retry(), [{ id: '2' }], 'failed requests must not be cached');
  time += 3600000;
  await assert.rejects(retry(), /X unavailable/, 'expired content must not be returned on failure');
  assert.deepEqual(await retry(), [{ id: '4' }], 'retry after refresh failure must succeed');

  for (const global of [true, false]) {
    const calls = [];
    const route = global ? 'global-route' : 'guild-route';
    await registerCommands({ global, route }, { post: async (path, options) => calls.push({ path, name: options.body.name }) });
    const expected = [{ path: route, name: '랜덤' }, { path: route, name: '업데이트' }, { path: route, name: '채널생성' }, { path: route, name: '상태' }, { path: route, name: '알림' }];
    assert.deepEqual(calls, expected);
  }
  validateCharacterGroups(groups);
  for (const bad of [null, {}, { survivor: [], hunter: groups.hunter }, { survivor: [{ name: '', image: '' }], hunter: groups.hunter }]) {
    assert.throws(() => validateCharacterGroups(bad));
  }
  const silent = () => {};
  const fakeImage = { attachment: Buffer.from('test'), name: 'test.png' };
  const handler = createInteractionHandler(groups, { random: () => 0, personaImage: () => fakeImage, logError: silent, schedule: (callback, delay) => compactTimers.push({ callback, delay }) });
  for (const group of ['survivor', 'hunter']) {
    const character = mockInteraction('캐릭터', group);
    await handler(character);
    assert.equal(character.calls[0][0], 'defer');
    assert.match(character.calls[1][1].embeds[0].data.description, new RegExp(groups[group][0].name));
    assert.equal(compactTimers.at(-1).delay, RANDOM_COMPACT_DELAY_MS, 'all channels must compact results');
    const persona = mockInteraction('인격', group);
    await handler(persona);
    assert.equal(persona.calls[0][0], 'defer');
    assert.equal(persona.calls[1][1].files[0], fakeImage);
    assert.match(persona.calls[1][1].embeds[0].data.description, /3시.*6시/);
  }
  const noEmbed = mockInteraction('인격', 'survivor', []);
  await handler(noEmbed);
  assert.match(noEmbed.calls[1][1].content, /3시.*6시/);
  assert.equal(noEmbed.calls[1][1].embeds, undefined);
  const noFiles = mockInteraction('인격', 'survivor', [PermissionFlagsBits.EmbedLinks]);
  await handler(noFiles);
  assert.equal(noFiles.calls[1][1].files, undefined);
  assert.equal(noFiles.calls[1][1].embeds[0].data.thumbnail, undefined);
  const noImage = createInteractionHandler(groups, { random: () => 0, personaImage: () => { throw Error('broken'); }, logError: silent, schedule: (callback, delay) => compactTimers.push({ callback, delay }) });
  const broken = mockInteraction('인격', 'hunter');
  await noImage(broken);
  assert.equal(broken.calls[1][1].files, undefined);
  const update = mockInteraction('캐릭터', 'survivor');
  update.commandName = '업데이트';
  update.guildId = 'test-guild';
  let updateFetchCount = 0;
  const updateHandler = createInteractionHandler(groups, { fetchUpdate: async () => { updateFetchCount += 1; return [{ date: '2026년 11월 5일', summary: 'Added a map summary', media: ['https://pbs.twimg.com/media/test.jpg'], source: 'https://x.com/identity5kr/status/123' }, { date: '2026년 11월 4일', summary: 'Fixed a bug summary', media: [], source: 'https://x.com/identity5kr/status/122' }, { date: '2026년 11월 3일', summary: 'New event summary', media: [], source: 'https://x.com/identity5kr/status/121' }]; }, logError: silent });
  await updateHandler(update);
  assert.equal(update.calls[1][1].embeds.length, 3);
  assert.match(update.calls[1][1].embeds[0].data.description, /Added a map summary/);
  assert.match(update.calls[1][1].embeds[0].data.description, /이미지 세부 내용/);
  assert.match(update.calls[1][1].embeds[0].data.thumbnail.url, /pbs\.twimg\.com/);
  const otherGuild = mockInteraction('캐릭터', 'survivor');
  otherGuild.commandName = '업데이트';
  otherGuild.guildId = 'other-guild';
  await updateHandler(otherGuild);
  assert.equal(otherGuild.calls[1][1].embeds.length, 3);
  assert.equal(updateFetchCount, 1, 'different guilds must share the update cache');
  assert.equal(update.calls[1][1].components[0].components.length, 4);
  const detailedFetches = [];
  const detailedHandler = createInteractionHandler(groups, { testGuildId: 'test-guild', fetchUpdate: async (_fetch, _now, language) => {
    detailedFetches.push(language);
    return [{ date: '2026년 11월 5일', text: `${language} detailed original`, summary: `${language} summary`, media: [], source: `https://x.com/test/status/123` }];
  }, logError: silent });
  const detailed = mockInteraction('캐릭터', 'survivor');
  detailed.commandName = '업데이트';
  await detailedHandler(detailed);
  assert.match(detailed.calls[1][1].content, /공식 한국어 X 계정 🇰🇷$/, 'Korean news heading must end with the Korean flag');
  assert.match(detailed.calls[1][1].embeds[0].data.description, /kr summary/);
  assert.equal(detailed.calls[1][1].components[0].components.length, 4);
  const button = mockInteraction('캐릭터', 'survivor');
  button.isChatInputCommand = () => false;
  button.isButton = () => true;
  button.customId = 'news:jp';
  button.guildId = 'test-guild';
  button.deferUpdate = async function deferUpdate() { this.calls.push(['deferUpdate']); this.deferred = true; };
  await detailedHandler(button);
  assert.match(button.calls[1][1].content, /\(일부 원문 포함\) 🇯🇵$/, 'Japanese news heading must end with the Japanese flag');
  assert.match(button.calls[1][1].embeds[0].data.description, /jp detailed original/);
  assert.deepEqual(detailedFetches, ['kr', 'jp']);
  const english = mockInteraction('캐릭터', 'survivor');
  english.isChatInputCommand = () => false;
  english.isButton = () => true;
  english.customId = 'news:en';
  english.deferUpdate = async function deferUpdate() { this.calls.push(['deferUpdate']); this.deferred = true; };
  await detailedHandler(english);
  assert.match(english.calls[1][1].content, /\(일부 원문 포함\) 🌐$/, 'English news heading must end with the globe emoji');
  assert.match(english.calls[1][1].embeds[0].data.description, /en detailed original/);
  const emma = mockInteraction('캐릭터', 'survivor');
  emma.isChatInputCommand = () => false;
  emma.isButton = () => true;
  emma.customId = 'news:emma';
  emma.deferUpdate = async function deferUpdate() { this.calls.push(['deferUpdate']); this.deferred = true; };
  await detailedHandler(emma);
  assert.equal(detailedFetches.at(-1), 'emma');
  assert.match(emma.calls[1][1].content, /엠마 소식/);
  assert.match(emma.calls[1][1].content, /부분 번역/);
  assert.match(emma.calls[1][1].content, /\(일부 원문 포함\) 🌱$/, 'Emma news heading must end with the gardener sprout emoji');
  const unknown = mockInteraction('캐릭터', 'survivor');
  unknown.isChatInputCommand = () => false;
  unknown.isButton = () => true;
  unknown.customId = 'news:constructor';
  await detailedHandler(unknown);
  assert.equal(unknown.calls.length, 0, 'unknown news buttons must be ignored');
  const buttonFailure = mockInteraction('캐릭터', 'survivor');
  buttonFailure.isChatInputCommand = () => false;
  buttonFailure.isButton = () => true;
  buttonFailure.customId = 'news:en';
  buttonFailure.guildId = 'test-guild';
  buttonFailure.deferUpdate = async function deferUpdate() { this.calls.push(['deferUpdate']); this.deferred = true; };
  buttonFailure.followUp = async function followUp(payload) { this.calls.push(['followUp', payload]); };
  const failHandler = createInteractionHandler(groups, { testGuildId: 'test-guild', fetchUpdate: async () => { throw new Error('offline'); }, logError: silent });
  await failHandler(buttonFailure);
  assert.equal(buttonFailure.calls[1][0], 'followUp');
  assert.match(buttonFailure.calls[1][1].content, /처리하지 못했어요/);
  assert.equal(buttonFailure.calls.filter((call) => call[0] === 'edit').length, 0);
  const makeChannelInteraction = ({ userCanManage = true, botCanManage = true, existing = null } = {}) => {
    const interaction = mockInteraction('캐릭터', 'survivor');
    interaction.commandName = '채널생성';
    interaction.guildId = '98765432109876543';
    interaction.inGuild = () => true;
    interaction.memberPermissions = new PermissionsBitField(userCanManage ? [PermissionFlagsBits.ManageChannels] : []);
    interaction.guild = {
      channels: {
        fetch: async () => ({ find: (predicate) => [existing].find(predicate) }),
        create: async (options) => { interaction.calls.push(['create', options]); return { id: '123' }; },
      },
      members: { fetchMe: async () => ({ permissions: new PermissionsBitField(botCanManage ? [PermissionFlagsBits.ManageChannels] : []) }) },
    };
    return interaction;
  };
  const deniedUser = makeChannelInteraction({ userCanManage: false });
  await handler(deniedUser);
  assert.match(deniedUser.calls[0][1].content, /채널 관리/);
  const deniedBot = makeChannelInteraction({ botCanManage: false });
  deniedBot.applicationId = '12345678901234567';
  await handler(deniedBot);
  assert.match(deniedBot.calls[1][1].content, /봇에.*채널 관리/);
  assert.match(deniedBot.calls[1][1].components[0].components[0].data.url, /guild_id=98765432109876543/);
  const exists = makeChannelInteraction({ existing: { id: '456', type: 0, name: '제5인격-봇' } });
  await handler(exists);
  assert.match(exists.calls[1][1].content, /456/);
  assert.equal(exists.calls.some((call) => call[0] === 'create'), false);
  const create = makeChannelInteraction();
  await handler(create);
  assert.equal(create.calls[1][0], 'create');
  assert.equal(create.calls[1][1].name, '제5인격-봇');
  assert.match(create.calls[2][1].content, /123/);
  assert.match(create.calls[2][1].content, /소식판을 올리지 못했어요/, 'board failure must still report the created channel');

  // 전용 채널 상단 소식판
  const boardFetches = [];
  const boardErrors = [];
  const boardTimers = [];
  const boardHandler = createInteractionHandler(groups, { schedule: (callback, delay) => boardTimers.push({ callback, delay }), logError: (message) => boardErrors.push(message), fetchUpdate: async (_fetch, _now, language) => {
    boardFetches.push(language);
    return [{ date: '2026년 11월 28일', text: `${language} original`, summary: `${language} summary`, media: [], source: 'https://x.com/test/status/1' }];
  } });
  const boardMessage = (selected, author = 'bot') => ({
    id: `board-${selected}`,
    url: `https://discord.com/channels/g/c/board-${selected}`,
    author: { id: author },
    pinned: true,
    edits: [],
    components: [{ components: ['kr', 'jp', 'en', 'emma'].map((code) => ({ customId: `news:${code}`, disabled: code === selected })) }],
    async edit(payload) { this.edits.push(payload); return this; },
  });
  const makeBoardChannel = ({ pins = [], first = null, pinFails = false, embedLinks = true, manage = true } = {}) => {
    const channel = {
      id: 'c', type: 0, name: '제5인격-봇',
      client: { user: { id: 'bot' } },
      sent: [],
      pinnedReasons: [],
      permissionsFor: () => new PermissionsBitField([
        ...(embedLinks ? [PermissionFlagsBits.EmbedLinks] : []),
        ...(manage ? [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.PinMessages] : []),
      ]),
      messages: {
        fetchPins: async () => ({ items: pins.map((message) => ({ message })) }),
        fetch: async (options) => { channel.fetchOptions = options; return new Map(first ? [[first.id, first]] : []); },
      },
      async send(payload) {
        const message = { id: 'new-board', url: 'https://discord.com/channels/g/c/new-board', author: { id: 'bot' }, payload,
          async pin(reason) { if (pinFails) throw new Error('missing permission'); channel.pinnedReasons.push(reason); } };
        channel.sent.push(message);
        return message;
      },
    };
    return channel;
  };
  const makeCreateBoardInteraction = (newChannel, existing = null) => {
    const interaction = makeChannelInteraction({ existing });
    interaction.applicationId = '12345678901234567';
    interaction.guild.channels.create = async (options) => { interaction.calls.push(['create', options]); return newChannel; };
    return interaction;
  };
  const freshChannel = makeBoardChannel();
  const createBoard = makeCreateBoardInteraction(freshChannel);
  await boardHandler(createBoard);
  assert.equal(freshChannel.sent.length, 1, 'channel creation must post the news board');
  assert.equal(freshChannel.sent[0].payload.embeds[0].data.description.includes('kr summary'), true);
  assert.equal(freshChannel.sent[0].payload.components[0].components.length, 4, 'board must keep language buttons');
  assert.equal(freshChannel.pinnedReasons.length, 1, 'board must be pinned');
  assert.deepEqual(freshChannel.fetchOptions, { after: '0', limit: 1 }, 'board lookup must check the oldest message');
  assert.match(createBoard.calls.at(-1)[1].content, /c>[\s\S]*소식판을 올려 고정/);
  assert.equal(createBoard.calls.at(-1)[1].content.includes('⚠️'), false, 'no warning when permissions are present');

  const noPinChannel = makeBoardChannel({ pinFails: true, embedLinks: false, manage: false });
  const noPin = makeCreateBoardInteraction(noPinChannel);
  await boardHandler(noPin);
  assert.equal(noPinChannel.sent.length, 1);
  assert.deepEqual(noPinChannel.sent[0].payload.embeds, [], 'board must use text without embed permission');
  assert.match(noPinChannel.sent[0].payload.content, /kr summary/);
  assert.match(noPin.calls.at(-1)[1].content, /고정하지 못했어요/);
  assert.match(noPin.calls.at(-1)[1].content, /메시지 관리[\s\S]*메시지 고정[\s\S]*권한이 없어요/, 'missing permissions must be explained');
  const noPinButton = noPin.calls.at(-1)[1].components[0].components[0].data;
  assert.equal(noPinButton.label, '봇 권한 승인하기', 'missing permissions must offer the approval button');
  const approval = new URL(noPinButton.url);
  const requested = BigInt(approval.searchParams.get('permissions'));
  for (const flag of [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.PinMessages, PermissionFlagsBits.ReadMessageHistory]) {
    assert.equal(requested & flag, flag, 'approval link must request board and cleanup permissions');
  }
  assert.equal(approval.searchParams.get('guild_id'), '98765432109876543');
  assert.deepEqual(createBoard.calls.at(-1)[1].components, [], 'no approval button when permissions are present');

  const pinnedJapanese = boardMessage('jp');
  const existingChannel = makeBoardChannel({ pins: [pinnedJapanese] });
  const existingBoard = makeCreateBoardInteraction(null, existingChannel);
  await boardHandler(existingBoard);
  assert.equal(existingChannel.sent.length, 0, 'existing board must be edited instead of posting another one');
  assert.equal(pinnedJapanese.edits.length, 1);
  assert.match(pinnedJapanese.edits[0].content, /일본/, 'existing board must keep its selected language');
  assert.match(existingBoard.calls.at(-1)[1].content, /이미 전용 채널[\s\S]*갱신/);

  const dedicatedUpdate = mockInteraction('캐릭터', 'survivor');
  dedicatedUpdate.commandName = '업데이트';
  dedicatedUpdate.guildId = 'g';
  dedicatedUpdate.inGuild = () => true;
  const firstBoard = boardMessage('en');
  firstBoard.pinned = false;
  dedicatedUpdate.channel = makeBoardChannel({ first: firstBoard });
  dedicatedUpdate.deferReply = async function deferReply(options) { this.calls.push(['defer', options]); this.deferred = true; };
  dedicatedUpdate.deleteReply = async function deleteReply() { this.calls.push(['delete']); };
  boardTimers.length = 0;
  await boardHandler(dedicatedUpdate);
  assert.equal(dedicatedUpdate.calls[0][1].flags, MessageFlags.Ephemeral, 'dedicated channel update reply must be private');
  assert.equal(dedicatedUpdate.channel.sent.length, 0);
  assert.equal(firstBoard.edits.length, 1, 'first bot board message must be refreshed');
  assert.match(firstBoard.edits[0].embeds[0].data.description, /kr summary/, '/업데이트 must switch the board to Korean');
  assert.match(dedicatedUpdate.calls[1][1].content, /갱신했어요.*board-en/);
  assert.match(dedicatedUpdate.calls[1][1].content, /5초 뒤 사라져요/, 'update notice must mention auto deletion');
  assert.equal(boardTimers.length, 1, 'update notice must be scheduled for deletion');
  assert.equal(boardTimers[0].delay, UPDATE_NOTICE_DELETE_MS);
  assert.equal(UPDATE_NOTICE_DELETE_MS, 5000);
  await boardTimers[0].callback();
  assert.deepEqual(dedicatedUpdate.calls.at(-1), ['delete'], 'update notice must be deleted after the delay');

  const warnedUpdate = mockInteraction('캐릭터', 'survivor');
  warnedUpdate.commandName = '업데이트';
  warnedUpdate.inGuild = () => true;
  warnedUpdate.applicationId = '12345678901234567';
  warnedUpdate.guildId = '98765432109876543';
  warnedUpdate.channel = makeBoardChannel({ first: boardMessage('kr'), manage: false });
  boardTimers.length = 0;
  await boardHandler(warnedUpdate);
  assert.match(warnedUpdate.calls.at(-1)[1].content, /⚠️[\s\S]*메시지 관리/);
  assert.equal(warnedUpdate.calls.at(-1)[1].components[0].components[0].data.label, '봇 권한 승인하기');
  assert.deepEqual(dedicatedUpdate.calls[1][1].components, [], 'successful updates must not show the approval button');
  assert.equal(boardTimers.length, 0, 'permission warnings must stay visible');
  assert.doesNotMatch(warnedUpdate.calls.at(-1)[1].content, /5초 뒤 사라져요/, 'persistent warnings must not claim deletion');

  const strangerFirst = boardMessage('kr', 'someone-else');
  const strangerChannel = makeBoardChannel({ first: strangerFirst });
  const strangerUpdate = mockInteraction('캐릭터', 'survivor');
  strangerUpdate.commandName = '업데이트';
  strangerUpdate.inGuild = () => true;
  strangerUpdate.channel = strangerChannel;
  await boardHandler(strangerUpdate);
  assert.equal(strangerFirst.edits.length, 0, 'other authors messages must not be edited');
  assert.equal(strangerChannel.sent.length, 1);
  assert.match(strangerUpdate.calls.at(-1)[1].content, /올렸어요.*new-board/);

  const refreshedEnglish = boardMessage('en');
  const periodicChannel = makeBoardChannel({ pins: [refreshedEnglish] });
  const emptyChannel = makeBoardChannel();
  const ordinaryBoardChannel = { ...makeBoardChannel({ pins: [boardMessage('kr')] }), name: '일반' };
  boardFetches.length = 0;
  await boardHandler.refreshNewsBoards([periodicChannel, emptyChannel, ordinaryBoardChannel]);
  assert.equal(refreshedEnglish.edits.length, 1, 'periodic refresh must update existing boards');
  assert.deepEqual(boardFetches, ['en'], 'periodic refresh must keep the selected language and skip other channels');
  assert.equal(emptyChannel.sent.length, 0, 'periodic refresh must not post new boards');
  const brokenChannel = makeBoardChannel();
  brokenChannel.messages.fetchPins = async () => { throw new Error('denied'); };
  brokenChannel.messages.fetch = async () => { throw new Error('denied'); };
  boardErrors.length = 0;
  await boardHandler.refreshNewsBoards([brokenChannel]);
  assert.equal(boardErrors.length, 1, 'periodic refresh errors must be logged without throwing');
  const dedicated = mockInteraction('캐릭터', 'survivor');
  dedicated.channel = { type: 0, name: '제5인격-봇' };
  dedicated.guildId = 'g';
  await handler(dedicated);
  const compactTimer = compactTimers.at(-1);
  assert.equal(compactTimer.delay, RANDOM_COMPACT_DELAY_MS);
  await compactTimer.callback();
  assert.match(dedicated.calls.at(-1)[1].content, /생존자 캐릭터/);
  assert.deepEqual(dedicated.calls.at(-1)[1].embeds, []);
  assert.deepEqual(dedicated.calls.at(-1)[1].attachments, []);
  const ordinaryChannel = mockInteraction('캐릭터', 'hunter');
  ordinaryChannel.channel = { type: 0, name: '일반' };
  ordinaryChannel.guildId = 'other-guild';
  const directMessage = mockInteraction('인격', 'survivor');
  directMessage.channel = { type: 1 };
  await Promise.all([handler(ordinaryChannel), handler(directMessage)]);
  const ordinaryTimer = compactTimers.at(-2);
  const directTimer = compactTimers.at(-1);
  assert.equal(ordinaryTimer.delay, RANDOM_COMPACT_DELAY_MS);
  assert.equal(directTimer.delay, RANDOM_COMPACT_DELAY_MS);
  await directTimer.callback();
  await ordinaryTimer.callback();
  assert.match(ordinaryChannel.calls.at(-1)[1].content, /감시자 캐릭터: 감시자 테스트/);
  assert.equal(ordinaryChannel.calls.at(-1)[1].content, '🎲 감시자 캐릭터: 감시자 테스트 🎲');
  assert.match(directMessage.calls.at(-1)[1].content, /생존자 인격: 3시.*6시/);
  assert.equal(ordinaryChannel.calls.at(-1)[1].content.includes('\n'), false);
  assert.deepEqual(directMessage.calls.at(-1)[1].attachments, []);
  const emojiGroups = { survivor: [{ name: '의사', image: '' }], hunter: [{ name: '사진사', image: '' }] };
  const emojiHandler = createInteractionHandler(emojiGroups, { random: () => 0, logError: silent, schedule: (callback, delay) => compactTimers.push({ callback, delay }) });
  const emojiCharacter = mockInteraction('캐릭터', 'survivor');
  await emojiHandler(emojiCharacter);
  assert.equal(emojiCharacter.calls[1][1].embeds[0].data.description.includes('💉'), false, 'initial response must not be changed');
  await compactTimers.at(-1).callback();
  assert.equal(emojiCharacter.calls.at(-1)[1].content, '🎲 생존자 캐릭터: 의사 💉');
  const emojiHunter = mockInteraction('캐릭터', 'hunter');
  await emojiHandler(emojiHunter);
  await compactTimers.at(-1).callback();
  assert.equal(emojiHunter.calls.at(-1)[1].content, '🎲 감시자 캐릭터: 사진사 📷');
  const { characterEmojis } = require('../src/interactions');
  for (const [name, emoji] of Object.entries({
    '타자': '🏏', '탈출 마스터': '💨', '환등사': '🎞️', '신동': '🐹',
    '노란 옷의 왕': '🐙', '수위 26호': '🤖', '나이트 워치': '🌬️', '파이라이트': '⛏️',
    '의사': '💉', '탐사원': '🧲', '환자': '🪝', '도둑': '🔦', '마음의 짐승': '🐺',
  })) assert.equal(characterEmojis.get(name), emoji, `${name} emoji mismatch`);
  const dedicatedPersona = mockInteraction('인격', 'hunter');
  dedicatedPersona.channel = { type: 0, name: '제5인격-봇' };
  dedicatedPersona.guildId = 'g';
  await handler(dedicatedPersona);
  const personaTimer = compactTimers.at(-1);
  assert.equal(personaTimer.delay, RANDOM_COMPACT_DELAY_MS);
  await personaTimer.callback();
  assert.match(dedicatedPersona.calls.at(-1)[1].content, /감시자 인격: 3시.*6시/);
  assert.match(dedicated.calls.at(-1)[1].content, /생존자 캐릭터/);
  const failedCompact = mockInteraction('캐릭터', 'survivor');
  failedCompact.channel = { type: 0, name: '제5인격-봇' };
  failedCompact.guildId = 'g';
  await handler(failedCompact);
  failedCompact.editReply = async () => { throw new Error('message deleted'); };
  await compactTimers.at(-1).callback();
  const cacheDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'character-images-'));
  try {
    const url = groups.survivor[0].image;
    fs.writeFileSync(path.join(cacheDirectory, cacheName(url)), Buffer.from('89504e470d0a1a0a00000000000000000000000000000000', 'hex'));
    const cached = createInteractionHandler(groups, { random: () => 0, characterImage: (value) => characterImage(value, cacheDirectory), logError: silent, schedule: (callback, delay) => compactTimers.push({ callback, delay }) });
    const cachedInteraction = mockInteraction('캐릭터', 'survivor');
    await cached(cachedInteraction);
    assert.equal(cachedInteraction.calls[1][1].files[0].name, 'character.png');
    assert.match(cachedInteraction.calls[1][1].embeds[0].data.thumbnail.url, /^attachment:/);
  } finally {
    fs.rmSync(cacheDirectory, { recursive: true, force: true });
  }
  const rejected = mockInteraction('인격', 'hunter');
  let attempts = 0;
  rejected.editReply = async function editReply(payload) {
    this.calls.push(['edit', payload]);
    if (attempts++ === 0) throw Error('missing permissions');
    this.replied = true;
  };
  await handler(rejected);
  assert.match(rejected.calls[2][1].content, /인격 추천/);
  const invalid = mockInteraction('인격', 'invalid');
  await handler(invalid);
  assert.equal(invalid.calls[0][0], 'reply');
  assert.match(invalid.calls[0][1].content, /진영/);
  const unavailable = mockInteraction('캐릭터', 'hunter');
  unavailable.deferReply = async () => { throw Error('network failure'); };
  unavailable.reply = async () => { throw Error('network failure'); };
  await handler(unavailable);
  const ignored = mockInteraction('캐릭터', 'hunter');
  ignored.commandName = '다른명령';
  await handler(ignored);
  assert.equal(ignored.calls.length, 0);
  await handler({ isButton: () => true, customId: 'other:button' });
  console.log('PASS interaction handling and fallback tests');
}

main().catch((error) => {
  console.error('FAIL interaction handling and fallback tests:', error.message);
  process.exitCode = 1;
});