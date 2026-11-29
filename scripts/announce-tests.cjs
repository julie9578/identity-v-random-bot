// 새 공식 게시글 자동 알림(src/interactions.js의 announceNewPosts)과 상태 저장소(src/announce-state.js)를
// Discord나 X 접속 없이 확인합니다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Collection, MessageFlags, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { createInteractionHandler } = require('../src/interactions');
const { createAnnounceState } = require('../src/announce-state');

const groups = { survivor: [{ name: '의사', image: '' }], hunter: [{ name: '리퍼', image: '' }] };

const post = (id, text = '새 소식') => ({ id: String(id), date: '2026년 11월 29일', text, summary: text, media: [], source: `https://x.com/test/status/${id}` });

function memoryState(initial = {}) {
  // 기본은 서버 g1이 알림을 켠 상태입니다(꺼진 경우는 따로 시험합니다).
  const data = { 'settings:g1': { enabled: true }, ...initial };
  return { data, get: (id) => data[id], set(id, value) { data[id] = value; return true; } };
}

function boardMessage(selected) {
  return {
    id: 'board', author: { id: 'bot' }, pinned: true, edits: [],
    components: [{ components: ['kr', 'jp', 'en', 'emma'].map((code) => ({ customId: `news:${code}`, disabled: code === selected })) }],
    async edit(payload) { this.edits.push(payload); return this; },
  };
}

function channel({ selected = 'kr', withBoard = true, embeds = true, failSend = false } = {}) {
  const sent = [];
  const board = boardMessage(selected);
  const result = {
    id: 'channel-1', guildId: 'g1', type: 0, name: '제5인격-봇', client: { user: { id: 'bot' } }, sent,
    permissionsFor: () => new PermissionsBitField(embeds ? [PermissionFlagsBits.EmbedLinks] : []),
    messages: {
      fetchPins: async () => ({ items: withBoard ? [{ message: board }] : [] }),
      fetch: async () => new Map(),
    },
    async send(payload) {
      if (failSend) throw new Error('missing permissions');
      sent.push(payload);
      return { id: `m${sent.length}`, async pin() {} };
    },
  };
  return result;
}

function handlerWith(posts, state, extra = {}) {
  const fetches = [];
  const errors = [];
  const handler = createInteractionHandler(groups, {
    announceState: state,
    logError: (message) => errors.push(message),
    fetchUpdate: async (_fetch, _now, language) => { fetches.push(language); return typeof posts === 'function' ? posts(language) : posts; },
    ...extra,
  });
  return { handler, fetches, errors };
}

(async () => {
  // 1) 처음 보는 채널은 현재 최신 글을 기준으로만 저장하고 아무것도 올리지 않습니다.
  let state = memoryState();
  let { handler } = handlerWith([post(300), post(200), post(100)], state);
  let target = channel();
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 0, 'the first run must not announce old posts');
  assert.deepEqual(state.data['channel-1'], { kr: '300' }, 'the newest post id must be remembered');

  // 2) 새 글이 생기면 오래된 것부터 올리고, 기준을 가장 새 글로 옮깁니다.
  ({ handler } = handlerWith([post(500, '새 업데이트'), post(400), post(300), post(200)], state));
  target = channel();
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 2, 'only posts newer than the remembered id are announced');
  assert.match(target.sent[0].embeds[0].data.title, /🆕 새 소식 · 한국어 🇰🇷/, 'announcement title must name the account and its emoji');
  assert.ok(target.sent[0].embeds[0].data.description.includes('/status/400'), 'older new posts are announced first');
  assert.ok(target.sent[1].embeds[0].data.description.includes('/status/500'));
  assert.deepEqual(state.data['channel-1'], { kr: '500' });

  // 3) 새 글이 없으면 다시 올리지 않습니다(중복 방지).
  target = channel();
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 0, 'the same posts must not be announced twice');

  // 4) 새 글이 많아도 한 번에 최대 3개까지만 올립니다.
  state = memoryState({ 'channel-1': { kr: '100' } });
  ({ handler } = handlerWith([post(600), post(500), post(400), post(300), post(200)], state));
  target = channel();
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 3, 'at most three posts are announced at once');
  assert.deepEqual(state.data['channel-1'], { kr: '600' });

  // 5) 소식판에 선택된 언어의 계정 글을 알리고, 번역 글은 규칙 기반 번역을 거칩니다.
  state = memoryState({ 'channel-1': { jp: '100' } });
  const jpRun = handlerWith((language) => [post(200, language === 'jp' ? 'ログインしよう！' : 'other')], state);
  target = channel({ selected: 'jp' });
  await jpRun.handler.refreshNewsBoards([target]);
  assert.deepEqual(jpRun.fetches.filter((language) => language !== 'jp'), [], 'only the board language is fetched');
  assert.equal(target.sent.length, 1);
  assert.match(target.sent[0].embeds[0].data.description, /로그인하자/, 'Japanese posts must be partially translated');
  assert.match(target.sent[0].embeds[0].data.title, /일본어 🇯🇵/);

  // 6) 언어를 바꾸면 그 언어는 조용히 기준만 저장합니다(지난 글이 쏟아지지 않음).
  state = memoryState({ 'channel-1': { kr: '100' } });
  ({ handler } = handlerWith([post(900), post(800)], state));
  target = channel({ selected: 'en' });
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 0);
  assert.deepEqual(state.data['channel-1'], { kr: '100', en: '900' });

  // 7) 소식판이 없는 채널에는 알리지 않고, 저장소가 없으면(기능 꺼짐) 아무것도 올리지 않습니다.
  state = memoryState({ 'channel-1': { kr: '100' } });
  ({ handler } = handlerWith([post(500)], state));
  target = channel({ withBoard: false });
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 0, 'channels without a news board are skipped');
  ({ handler } = handlerWith([post(500)], null));
  target = channel();
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 0, 'announcements are off without a state store');

  // 8) 임베드를 못 쓰면 텍스트로 올립니다. 올리기에 실패하면 기준을 옮기지 않아 다음에 다시 시도합니다.
  state = memoryState({ 'channel-1': { kr: '100' } });
  ({ handler } = handlerWith([post(200)], state));
  target = channel({ embeds: false });
  await handler.refreshNewsBoards([target]);
  assert.match(target.sent[0].content, /🆕 새 소식 · 한국어 🇰🇷/);
  state = memoryState({ 'channel-1': { kr: '100' } });
  const failing = handlerWith([post(200)], state);
  target = channel({ failSend: true });
  await failing.handler.refreshNewsBoards([target]);
  assert.deepEqual(state.data['channel-1'], { kr: '100' }, 'a failed announcement must not advance the remembered id');
  assert.equal(failing.errors.length, 1);

  // 9) 상태 저장소는 파일에 저장하고 다시 읽으며, 깨진 파일은 빈 상태로 시작합니다.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'announce-state-'));
  const file = path.join(dir, 'nested', 'announced.json');
  const store = createAnnounceState(file);
  assert.equal(store.get('c'), undefined);
  assert.equal(store.set('c', { kr: '1' }), true);
  assert.deepEqual(createAnnounceState(file).get('c'), { kr: '1' }, 'saved ids must survive a restart');
  fs.writeFileSync(file, '{깨진 json');
  assert.equal(createAnnounceState(file).get('c'), undefined, 'a corrupted file must start empty');
  fs.rmSync(dir, { recursive: true, force: true });

  // 10) 서버가 알림을 꺼 두었으면(기본) 새 글이 있어도 올리지 않고 기준도 건드리지 않습니다.
  state = memoryState({ 'settings:g1': { enabled: false }, 'channel-1': { kr: '100' } });
  ({ handler } = handlerWith([post(500)], state));
  target = channel();
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 0, 'a server with announcements off must get nothing');
  assert.deepEqual(state.data['channel-1'], { kr: '100' });
  state = memoryState({ 'channel-1': { kr: '100' } });
  delete state.data['settings:g1'];
  ({ handler } = handlerWith([post(500)], state));
  target = channel();
  await handler.refreshNewsBoards([target]);
  assert.equal(target.sent.length, 0, 'announcements are off by default');

  // 11) /알림 명령: 서버 관리 권한이 있는 사람만 설정하고 응답은 본인에게만 보입니다.
  function notifyInteraction(subcommand, { admin = true, inGuild = true, channels = [] } = {}) {
    const replies = [];
    return {
      replies,
      commandName: '알림',
      guildId: 'g1',
      deferred: false,
      replied: false,
      isChatInputCommand: () => true,
      isButton: () => false,
      inGuild: () => inGuild,
      memberPermissions: new PermissionsBitField(admin ? [PermissionFlagsBits.ManageGuild] : []),
      guild: { id: 'g1', channels: { fetch: async () => new Collection(channels.map((entry) => [entry.id, entry])) } },
      options: { getSubcommand: () => subcommand },
      async reply(payload) { replies.push(['reply', payload]); this.replied = true; },
      async deferReply(payload) { replies.push(['defer', payload]); this.deferred = true; },
      async editReply(payload) { replies.push(['edit', payload]); },
    };
  }
  const lastText = (interaction) => interaction.replies.at(-1)[1].content;
  const startsOff = () => memoryState({ 'settings:g1': { enabled: false } });

  // 관리 권한이 없거나 서버 밖이면 거절
  state = startsOff();
  ({ handler } = handlerWith([post(300)], state));
  for (const subcommand of ['켜기', '끄기']) {
    const denied = notifyInteraction(subcommand, { admin: false });
    await handler(denied);
    assert.match(lastText(denied), /서버 관리 권한이 있는 사람만 할 수 있어요.*서버 관리자에게 요청/);
    assert.equal(denied.replies.at(-1)[1].flags, MessageFlags.Ephemeral);
    assert.deepEqual(state.data['settings:g1'], { enabled: false }, 'a member without Manage Server must not change the setting');
  }
  const outsideGuild = notifyInteraction('켜기', { inGuild: false });
  await handler(outsideGuild);
  assert.match(lastText(outsideGuild), /서버에서만/);
  // 상태 확인은 관리 권한이 없는 멤버도 할 수 있습니다.
  const memberStatus = notifyInteraction('상태', { admin: false, channels: [channel()] });
  await handler(memberStatus);
  assert.match(lastText(memberStatus), /꺼져 있어요/, 'any member can check whether announcements are on');
  assert.equal(memberStatus.replies.at(-1)[1].flags, MessageFlags.Ephemeral);

  // 상태 확인(꺼짐)
  const statusOff = notifyInteraction('상태', { channels: [channel()] });
  await handler(statusOff);
  assert.match(lastText(statusOff), /꺼져 있어요/);
  assert.match(lastText(statusOff), /새 게시글이 올라오면 전용 채널에 요약.*원본 링크를 자동으로 올려 줘요/, 'the status reply must explain what the feature does');

  // 전용 채널이 없으면 켜지 않고 /채널생성을 안내
  const noChannel = notifyInteraction('켜기');
  await handler(noChannel);
  assert.match(lastText(noChannel), /\/채널생성/);
  assert.deepEqual(state.data['settings:g1'], { enabled: false });

  // 켜기: 설정 저장, 현재 최신 글을 기준으로 저장(지난 글은 올리지 않음), 사용자에게는 본인만 보이는 안내
  const dedicated = channel();
  const turnOn = notifyInteraction('켜기', { channels: [dedicated] });
  ({ handler } = handlerWith([post(300), post(200)], state));
  await handler(turnOn);
  assert.deepEqual(state.data['settings:g1'], { enabled: true });
  assert.deepEqual(state.data['channel-1'], { kr: '300' }, 'turning on must record the current newest post as the baseline');
  assert.equal(dedicated.sent.length, 0, 'turning on must not post old posts');
  assert.equal(turnOn.replies[0][1].flags, MessageFlags.Ephemeral);
  assert.match(lastText(turnOn), /새 소식 자동 알림을 켰어요/);
  assert.match(lastText(turnOn), /한국어/);
  assert.match(lastText(turnOn), /원본 링크를 자동으로 올려 줘요.*최대 1~2시간.*최대 3개/, 'turning on must explain what will be posted and how often');

  // 켠 뒤 새 글이 생기면 올라오고, 끄면 올라오지 않음
  ({ handler } = handlerWith([post(400), post(300)], state));
  await handler.refreshNewsBoards([dedicated]);
  assert.equal(dedicated.sent.length, 1, 'new posts after enabling must be announced');
  const turnOff = notifyInteraction('끄기', { channels: [dedicated] });
  await handler(turnOff);
  assert.deepEqual(state.data['settings:g1'], { enabled: false });
  assert.match(lastText(turnOff), /껐어요/);
  assert.match(lastText(turnOff), /자동으로 올라오지 않아요/, 'turning off must say what stops');
  ({ handler } = handlerWith([post(500), post(400)], state));
  await handler.refreshNewsBoards([dedicated]);
  assert.equal(dedicated.sent.length, 1, 'no announcements after turning off');

  // 다시 켜면 꺼져 있던 동안의 글은 올리지 않고 현재 글을 기준으로 삼음
  ({ handler } = handlerWith([post(600), post(500)], state));
  await handler(notifyInteraction('켜기', { channels: [dedicated] }));
  assert.deepEqual(state.data['channel-1'], { kr: '600' });
  await handler.refreshNewsBoards([dedicated]);
  assert.equal(dedicated.sent.length, 1, 'posts made while off must not be announced after turning back on');

  // 소식판이 없으면 켜지만 경고, 저장 실패는 안내
  state = startsOff();
  ({ handler } = handlerWith([post(300)], state));
  const noBoard = notifyInteraction('켜기', { channels: [channel({ withBoard: false })] });
  await handler(noBoard);
  assert.match(lastText(noBoard), /소식판이 없어서/);
  const failingState = { ...startsOff(), set: () => false };
  ({ handler } = handlerWith([post(300)], failingState));
  const saveFails = notifyInteraction('켜기', { channels: [channel()] });
  await handler(saveFails);
  assert.match(lastText(saveFails), /저장하지 못했어요/);
  const failingOffState = { ...memoryState({ 'settings:g1': { enabled: true } }), set: () => false };
  ({ handler } = handlerWith([post(300)], failingOffState));
  const failingOff = notifyInteraction('끄기', { channels: [channel()] });
  await handler(failingOff);
  assert.match(lastText(failingOff), /저장하지 못했어요/);

  // 12) 모든 /알림 응답은 본인에게만 보이고 닫기 버튼이 있습니다.
  const hasDismiss = (interaction) => {
    const payload = interaction.replies.at(-1)[1];
    const button = payload.components?.[0]?.components?.[0]?.data;
    return button?.custom_id === 'notify:dismiss' && button.label === '닫기';
  };
  const everyReplyIsPrivate = (interaction) => interaction.replies.filter((entry) => entry[0] === 'reply' || entry[0] === 'defer').every((entry) => entry[1].flags === MessageFlags.Ephemeral);

  // 상태 확인(누구나)
  state = startsOff();
  ({ handler } = handlerWith([post(300)], state));
  for (const options of [{ admin: false }, { admin: true }]) {
    const check = notifyInteraction('상태', { ...options, channels: [channel()] });
    await handler(check);
    assert.ok(hasDismiss(check), 'the status reply must have a close button');
    assert.ok(everyReplyIsPrivate(check), 'the status reply must only be visible to the requester');
  }

  // 관리자가 아닌 사람이 켜기·끄기를 쓰면: 본인에게만 보이는 거절 + 닫기 버튼, 설정은 그대로
  for (const subcommand of ['켜기', '끄기']) {
    const denied = notifyInteraction(subcommand, { admin: false, channels: [channel()] });
    await handler(denied);
    assert.ok(hasDismiss(denied), 'the refusal must have a close button');
    assert.ok(everyReplyIsPrivate(denied), 'the refusal must only be visible to the requester');
    assert.match(lastText(denied), /서버 관리 권한이 있는 사람만/);
  }
  assert.deepEqual(state.data['settings:g1'], { enabled: false });

  // 서버 관리자가 켜기·끄기를 쓰면 그 상태로 바뀝니다(응답도 본인에게만, 닫기 버튼 포함).
  const adminOn = notifyInteraction('켜기', { channels: [channel()] });
  await handler(adminOn);
  assert.deepEqual(state.data['settings:g1'], { enabled: true }, 'an admin turning it on must switch it on');
  assert.ok(hasDismiss(adminOn) && everyReplyIsPrivate(adminOn));

  // 이미 켜져 있을 때 켜기: 이미 켜져 있다고만 알리고 아무것도 바꾸지 않습니다(본인에게만, 닫기 버튼 포함).
  state.data['channel-1'] = { kr: '777' };
  const sentBefore = state.data;
  const alreadyOn = notifyInteraction('켜기', { channels: [channel()] });
  await handler(alreadyOn);
  assert.match(lastText(alreadyOn), /이미 켜져 있는 상태/);
  assert.ok(hasDismiss(alreadyOn), 'the already-on reply must have a close button');
  assert.ok(everyReplyIsPrivate(alreadyOn), 'the already-on reply must only be visible to the requester');
  assert.equal(alreadyOn.replies.filter((entry) => entry[0] === 'defer').length, 0, 'nothing is processed when it is already on');
  assert.deepEqual(state.data['settings:g1'], { enabled: true });
  assert.deepEqual(sentBefore['channel-1'], { kr: '777' }, 'the baseline must not be touched when it is already on');
  // 관리자가 아닌 사람이 이미 켜진 상태에서 켜기를 쓰면 이미 켜졌다는 안내가 아니라 권한 안내가 나옵니다.
  const memberOn = notifyInteraction('켜기', { admin: false, channels: [channel()] });
  await handler(memberOn);
  assert.match(lastText(memberOn), /서버 관리 권한이 있는 사람만/);

  // 관리자가 끄기 → 꺼짐, 다시 끄기 → 이미 꺼져 있음
  const adminOff = notifyInteraction('끄기', { channels: [channel()] });
  await handler(adminOff);
  assert.deepEqual(state.data['settings:g1'], { enabled: false }, 'an admin turning it off must switch it off');
  assert.ok(hasDismiss(adminOff) && everyReplyIsPrivate(adminOff));
  const alreadyOff = notifyInteraction('끄기', { channels: [channel()] });
  await handler(alreadyOff);
  assert.match(lastText(alreadyOff), /이미 꺼져 있는 상태/);
  assert.ok(hasDismiss(alreadyOff) && everyReplyIsPrivate(alreadyOff));

  // 13) 닫기 버튼: 응답을 지웁니다. 지우지 못하면 Discord의 "메시지 닫기"를 쓰라고 안내합니다.
  function dismissButton({ failDelete = false, failFollowUp = false } = {}) {
    const calls = [];
    return {
      calls,
      isChatInputCommand: () => false,
      isButton: () => true,
      customId: 'notify:dismiss',
      async deferUpdate() { calls.push('deferUpdate'); },
      async deleteReply() { calls.push('deleteReply'); if (failDelete) throw new Error('unknown message'); },
      async followUp(payload) { calls.push(['followUp', payload]); if (failFollowUp) throw new Error('expired'); },
    };
  }
  const closing = dismissButton();
  await handler(closing);
  assert.deepEqual(closing.calls, ['deferUpdate', 'deleteReply'], 'the close button must delete the private reply');
  const closeFails = dismissButton({ failDelete: true });
  await handler(closeFails);
  assert.match(closeFails.calls.at(-1)[1].content, /메시지 닫기/);
  assert.equal(closeFails.calls.at(-1)[1].flags, MessageFlags.Ephemeral);
  await handler(dismissButton({ failDelete: true, failFollowUp: true })); // 모두 실패해도 예외를 던지지 않습니다.

  console.log('PASS announcement tests');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
