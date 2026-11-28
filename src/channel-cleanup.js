const { ChannelType, MessageType } = require('discord.js');

const CHANNEL_NAME = '제5인격-봇';
const DELETE_DELAY_MS = 5000;

function isDedicatedChannel(channel) {
  return channel?.type === ChannelType.GuildText && channel.name === CHANNEL_NAME;
}

function createChannelCleanup({ schedule = setTimeout, logError = () => console.error('전용 채널 메시지 정리에 실패했습니다. 권한을 확인해 주세요.') } = {}) {
  async function remove(message) {
    try {
      if (message.deletable) await message.delete();
      else logError();
    } catch {
      logError();
    }
  }

  function onMessage(message) {
    if (!message.guildId || !isDedicatedChannel(message.channel)) return;
    // 봇이 소식판을 고정하며 생긴 "메시지를 고정했습니다" 안내는 바로 지워 소식판이 채널 상단에 남도록 합니다.
    if (message.type === MessageType.ChannelPinnedMessage && message.author?.id && message.author.id === message.client?.user?.id) {
      remove(message);
      return;
    }
    if (message.author?.bot || message.webhookId || message.system) return;
    schedule(() => remove(message), DELETE_DELAY_MS);
  }

  return { onMessage };
}

module.exports = { CHANNEL_NAME, DELETE_DELAY_MS, createChannelCleanup, isDedicatedChannel };
