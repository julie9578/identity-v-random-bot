const { ChannelType, PermissionFlagsBits } = require('discord.js');

const CHANNEL_NAME = '제5인격-봇';
const DELETE_DELAY_MS = 5000;

function isDedicatedChannel(channel) {
  return channel?.type === ChannelType.GuildText && channel.name === CHANNEL_NAME;
}

function createChannelCleanup({ schedule = setTimeout, logError = () => console.error('전용 채널 메시지 정리에 실패했습니다. 권한을 확인해 주세요.') } = {}) {
  const latestInteractions = new Map();
  const cleanupQueues = new Map();
  const updateResponses = new Map();

  function onMessage(message) {
    if (!message.guildId || !isDedicatedChannel(message.channel) || message.author?.bot || message.webhookId || message.system) return;
    schedule(async () => {
      try {
        if (message.deletable) await message.delete();
        else logError();
      } catch {
        logError();
      }
    }, DELETE_DELAY_MS);
  }

  function beginInteraction(interaction) {
    if (!interaction.guildId || !isDedicatedChannel(interaction.channel) || !interaction.isChatInputCommand?.() || interaction.commandName !== '업데이트') return null;
    const key = interaction.channelId;
    const current = latestInteractions.get(key);
    if (!current || BigInt(interaction.id) > BigInt(current)) latestInteractions.set(key, interaction.id);
    return key;
  }

  async function finishInteraction(interaction, key) {
    if (!key || !interaction.replied && !interaction.deferred || interaction.ephemeral) return;
    let response;
    try {
      response = await interaction.fetchReply();
    } catch {
      return;
    }
    const knownResponses = updateResponses.get(key) || new Set();
    knownResponses.add(response.id);
    updateResponses.set(key, knownResponses);
    const previous = cleanupQueues.get(key) || Promise.resolve();
    const task = previous.then(async () => {
      const newest = latestInteractions.get(key);
      if (newest !== interaction.id) {
        try { await response.delete(); knownResponses.delete(response.id); } catch { logError(); }
        return;
      }
      const channel = interaction.channel;
      const permissions = channel.permissionsFor(interaction.client.user);
      if (!permissions?.has(PermissionFlagsBits.ReadMessageHistory)) {
        logError();
        return;
      }
      const messages = await channel.messages.fetch({ limit: 100 });
      for (const message of messages.values()) {
        if (latestInteractions.get(key) !== interaction.id) break;
        if (message.id === response.id || BigInt(message.id) >= BigInt(response.id) || message.author?.id !== interaction.client.user.id) continue;
        const commandName = message.interaction?.commandName;
        if (commandName !== '업데이트' && !knownResponses.has(message.id)) continue;
        try { await message.delete(); knownResponses.delete(message.id); } catch { logError(); }
      }
    }).catch(logError);
    cleanupQueues.set(key, task);
    await task;
    if (cleanupQueues.get(key) === task) cleanupQueues.delete(key);
  }

  return { onMessage, beginInteraction, finishInteraction };
}

module.exports = { CHANNEL_NAME, DELETE_DELAY_MS, createChannelCleanup, isDedicatedChannel };