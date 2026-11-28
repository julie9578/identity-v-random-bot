const assert = require('node:assert/strict');
const { ChannelType, MessageType } = require('discord.js');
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
  cleanup.onMessage({ ...message, system: true });
  cleanup.onMessage({ ...message, channel: { ...channel, name: '일반' } });
  cleanup.onMessage({ ...message, channel: { ...channel, type: ChannelType.PublicThread } });
  assert.equal(timers.length, 1);
  cleanup.onMessage({ ...message, deletable: false });
  await timers[1].callback();
  assert.equal(errors.length, 1);

  // 봇이 소식판을 고정할 때 생긴 안내 메시지는 바로 삭제하고, 다른 사람이 고정한 안내는 그대로 둡니다.
  const client = { user: { id: 'bot' } };
  const pinNotice = { ...message, type: MessageType.ChannelPinnedMessage, system: true, client, author: { id: 'bot', bot: true } };
  cleanup.onMessage(pinNotice);
  await Promise.resolve();
  assert.equal(deleted, 2, 'bot pin notice must be deleted immediately');
  assert.equal(timers.length, 2, 'pin notice must not be scheduled');
  cleanup.onMessage({ ...pinNotice, author: { id: 'admin', bot: false } });
  cleanup.onMessage({ ...pinNotice, channel: { ...channel, name: '일반' } });
  await Promise.resolve();
  assert.equal(deleted, 2, 'other pin notices must be kept');
  assert.equal(timers.length, 2);
  console.log('PASS dedicated channel cleanup tests');
}

main().catch((error) => {
  console.error('FAIL dedicated channel cleanup tests:', error.message);
  process.exitCode = 1;
});
