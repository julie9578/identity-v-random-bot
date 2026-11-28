const { OAuth2Scopes, PermissionFlagsBits, PermissionsBitField } = require('discord.js');

function inviteUrl(clientId, guildId) {
  if (typeof clientId !== 'string' || !/^\d{17,20}$/.test(clientId)) {
    throw new Error('올바른 CLIENT_ID를 설정해 주세요.');
  }
  const url = new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('scope', [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands].join(' '));
  url.searchParams.set('permissions', new PermissionsBitField([
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.AttachFiles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.PinMessages,
  ]).bitfield.toString());
  if (guildId !== undefined) {
    if (typeof guildId !== 'string' || !/^\d{17,20}$/.test(guildId)) {
      throw new Error('올바른 서버 ID가 필요합니다.');
    }
    url.searchParams.set('guild_id', guildId);
    url.searchParams.set('disable_guild_select', 'true');
  }
  return url.toString();
}

if (require.main === module) {
  require('dotenv').config();
  try {
    console.log(inviteUrl(process.env.CLIENT_ID));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { inviteUrl };