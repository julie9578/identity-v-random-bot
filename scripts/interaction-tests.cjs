const assert = require('node:assert/strict');
const { PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { createInteractionHandler, validateCharacterGroups } = require('../src/interactions');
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
    assert.deepEqual(calls, [{ path: route, name: '랜덤' }, { path: route, name: '업데이트' }]);
  }
  validateCharacterGroups(groups);
  for (const bad of [null, {}, { survivor: [], hunter: groups.hunter }, { survivor: [{ name: '', image: '' }], hunter: groups.hunter }]) {
    assert.throws(() => validateCharacterGroups(bad));
  }
  const silent = () => {};
  const fakeImage = { attachment: Buffer.from('test'), name: 'test.png' };
  const handler = createInteractionHandler(groups, { random: () => 0, personaImage: () => fakeImage, logError: silent });
  for (const group of ['survivor', 'hunter']) {
    const character = mockInteraction('캐릭터', group);
    await handler(character);
    assert.equal(character.calls[0][0], 'defer');
    assert.match(character.calls[1][1].embeds[0].data.description, new RegExp(groups[group][0].name));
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
  const noImage = createInteractionHandler(groups, { random: () => 0, personaImage: () => { throw Error('broken'); }, logError: silent });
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
  const cacheDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'character-images-'));
  try {
    const url = groups.survivor[0].image;
    fs.writeFileSync(path.join(cacheDirectory, cacheName(url)), Buffer.from('89504e470d0a1a0a00000000000000000000000000000000', 'hex'));
    const cached = createInteractionHandler(groups, { random: () => 0, characterImage: (value) => characterImage(value, cacheDirectory), logError: silent });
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
  console.log('PASS interaction handling and fallback tests');
}

main().catch((error) => {
  console.error('FAIL interaction handling and fallback tests:', error.message);
  process.exitCode = 1;
});