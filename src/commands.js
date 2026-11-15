const { SlashCommandBuilder } = require('discord.js');

const randomCharacterCommand = new SlashCommandBuilder()
  .setName('랜덤-캐릭터')
  .setDescription('제5인격 캐릭터를 진영별로 무작위 추천합니다')
  .addStringOption((option) =>
    option
      .setName('진영')
      .setDescription('캐릭터를 뽑을 진영을 선택하세요')
      .setRequired(true)
      .addChoices(
        { name: '생존자', value: 'survivor' },
        { name: '감시자', value: 'hunter' },
      ),
  )
  .toJSON();

module.exports = { randomCharacterCommand };