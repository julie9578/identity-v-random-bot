const assert = require('node:assert/strict');
const { ChannelType } = require('discord.js');
const { createChannelCleanup, DELETE_DELAY_MS } = require('../src/channel-cleanup');

async function main() {
  const timers = [];
  const errors = [];
  const cleanup = createChannelCleanup({ schedule: (callback, delay) => timers.push({ callback, delay }), logError: () => errors.push('error') });
  const channel = { type: ChannelType.GuildText, name: '제5인격-봇' };
  let deleted = 0;
  const message = { guildId: 'g', channel, author: { bot: false }, deletable: true, delete: async () => { deleted += 1; } };
  cleanup.onMessage(message);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, DELETE_DELAY_MS);
  await timers[0].callback();
  assert.equal(deleted, 1);
  cleanup.onMessage({ ...message, author: { bot: true } });
  cleanup.onMessage({ ...message, webhookId: 'hook' });
  cleanup.onMessage({ ...message, channel: { ...channel, name: '일반' } });
  cleanup.onMessage({ ...message, channel: { ...channel, type: ChannelType.PublicThread } });
  assert.equal(timers.length, 1);
  cleanup.onMessage({ ...message, deletable: false });
  await timers[1].callback();
  assert.equal(errors.length, 1);

  const removed = [];
  const older = { id: '100', author: { id: 'bot' }, interactionMetadata: {}, delete: async () => removed.push('100') };
  const unrelated = { id: '101', author: { id: 'other' }, interactionMetadata: {}, delete: async () => removed.push('101') };
  const ordinary = { id: '102', author: { id: 'bot' }, delete: async () => removed.push('102') };
  const response = { id: '103', author: { id: 'bot' }, interactionMetadata: {}, delete: async () => removed.push('103') };
  channel.permissionsFor = () => ({ has: () => true });
  channel.messages = { fetch: async () => new Map([[older.id, older], [unrelated.id, unrelated], [ordinary.id, ordinary], [response.id, response]]) };
  const makeInteraction = (id, result) => ({ id, channelId: 'c', guildId: 'g', channel, client: { user: { id: 'bot' } }, replied: true, deferred: true, ephemeral: false, commandName: '랜덤', isChatInputCommand: () => true, fetchReply: async () => result });
  const first = makeInteraction('1000', response);
  const key = cleanup.beginInteraction(first);
  await cleanup.finishInteraction(first, key);
  assert.deepEqual(removed, ['100']);
  const oldResult = { id: '104', delete: async () => removed.push('104') };
  const earlier = makeInteraction('1001', oldResult);
  const later = makeInteraction('1002', response);
  cleanup.beginInteraction(earlier);
  cleanup.beginInteraction(later);
  await cleanup.finishInteraction(earlier, key);
  assert.equal(removed.at(-1), '104');
  const excluded = makeInteraction('1003', response);
  excluded.commandName = '채널생성';
  assert.equal(cleanup.beginInteraction(excluded), null);
  console.log('PASS dedicated channel cleanup tests');
}

main().catch((error) => {
  console.error('FAIL dedicated channel cleanup tests:', error.message);
  process.exitCode = 1;
});