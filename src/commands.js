const { SlashCommandBuilder } = require('discord.js');

const randomCharacterSubcommandName = '캐릭터';
const randomPersonaSubcommandName = '인격';
const updateCommandName = '업데이트';

function addFactionOption(option, description) {
  return option
    .setName('진영')
    .setDescription(description)
    .setRequired(true)
    .addChoices(
      { name: '생존자', value: 'survivor' },
      { name: '감시자', value: 'hunter' },
    );
}

const randomCharacterCommand = new SlashCommandBuilder()
  .setName('랜덤')
  .setDescription('제5인격에서 무작위로 추천합니다')
  .addSubcommand((subcommand) =>
    subcommand
      .setName(randomCharacterSubcommandName)
      .setDescription('제5인격 캐릭터를 진영별로 무작위 추천합니다')
      .addStringOption((option) => addFactionOption(option, '캐릭터를 뽑을 진영을 선택하세요')),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName(randomPersonaSubcommandName)
      .setDescription('제5인격 인격 두 개를 진영별로 무작위 추천합니다')
      .addStringOption((option) => addFactionOption(option, '인격을 뽑을 진영을 선택하세요')),
  )
  .toJSON();

const updateCommand = new SlashCommandBuilder()
  .setName(updateCommandName)
  .setDescription('제5인격 위키에 게시된 최근 패치 내용을 확인합니다')
  .toJSON();

module.exports = { randomCharacterCommand, randomCharacterSubcommandName, randomPersonaSubcommandName, updateCommand, updateCommandName };