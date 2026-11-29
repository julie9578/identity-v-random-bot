const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, ApplicationIntegrationType } = require('discord.js');

const randomCharacterSubcommandName = '캐릭터';
const randomPersonaSubcommandName = '인격';
const randomTeamSubcommandName = '팀';
const randomMapSubcommandName = '맵';
const updateCommandName = '업데이트';
const channelCommandName = '채널생성';
const statusCommandName = '상태';
const notifyCommandName = '알림';
const notifyOnSubcommandName = '켜기';
const notifyOffSubcommandName = '끄기';
const notifyStatusSubcommandName = '상태';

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
  .addSubcommand((subcommand) =>
    subcommand
      .setName(randomTeamSubcommandName)
      .setDescription('생존자 4명과 감시자 1명을 무작위로 추천합니다'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName(randomMapSubcommandName)
      .setDescription('제5인격 맵 하나를 무작위로 추천합니다')
      .addStringOption((option) => option
        .setName('모드')
        .setDescription('맵을 뽑을 모드(기본: 랭킹전)')
        .setRequired(false)
        .addChoices(
          { name: '랭킹전', value: 'ranked' },
          { name: '모든 맵', value: 'all' },
          { name: '연합 사냥', value: 'coop' },
        )),
  )
  .toJSON();

const updateCommand = new SlashCommandBuilder()
  .setName(updateCommandName)
  .setDescription('제5인격 공식 한국·일본·영어권 X 소식을 확인합니다')
  .toJSON();

const channelCommand = new SlashCommandBuilder()
  .setName(channelCommandName)
  .setDescription('제5인격 봇 전용 텍스트 채널을 만듭니다')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
  .setContexts(InteractionContextType.Guild)
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
  .toJSON();

const statusCommand = new SlashCommandBuilder()
  .setName(statusCommandName)
  .setDescription('봇의 버전, 가동 시간, 소식 조회 상태를 확인합니다(서버 관리자용)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .setContexts(InteractionContextType.Guild)
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
  .toJSON();

const notifyCommand = new SlashCommandBuilder()
  .setName(notifyCommandName)
  .setDescription('공식 X 계정의 새 게시글을 전용 채널에 자동으로 올리는 기능을 켜고 끕니다(서버 관리자용)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .setContexts(InteractionContextType.Guild)
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
  .addSubcommand((subcommand) => subcommand.setName(notifyOnSubcommandName).setDescription('소식판에 선택된 언어의 새 공식 게시글을 요약해 전용 채널에 자동으로 올립니다'))
  .addSubcommand((subcommand) => subcommand.setName(notifyOffSubcommandName).setDescription('새 공식 게시글을 전용 채널에 자동으로 올리는 기능을 끕니다'))
  .addSubcommand((subcommand) => subcommand.setName(notifyStatusSubcommandName).setDescription('새 공식 게시글 자동 게시 기능이 이 서버에서 켜져 있는지 확인합니다'))
  .toJSON();

module.exports = { notifyCommand, notifyCommandName, notifyOnSubcommandName, notifyOffSubcommandName, notifyStatusSubcommandName, statusCommand, statusCommandName, randomCharacterCommand, randomCharacterSubcommandName, randomPersonaSubcommandName, randomTeamSubcommandName, randomMapSubcommandName, updateCommand, updateCommandName, channelCommand, channelCommandName };