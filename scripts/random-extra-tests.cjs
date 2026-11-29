// /랜덤 팀 과 /랜덤 맵(src/maps.js)을 Discord 접속 없이 확인합니다.
const assert = require('node:assert/strict');
const { MessageFlags } = require('discord.js');
const { createInteractionHandler } = require('../src/interactions');
const { ALL_MAPS, COOP_MAPS, MAP_MODES, pickMap } = require('../src/maps');
const { randomCharacterCommand, randomTeamSubcommandName, randomMapSubcommandName } = require('../src/commands');

const survivors = ['의사', '변호사', '도둑', '정원사', '마술사', '모험가'].map((name) => ({ name, image: '' }));
const hunters = ['리퍼', '광대', '사냥터지기'].map((name) => ({ name, image: '' }));
const groups = { survivor: survivors, hunter: hunters };

function interaction(subcommand, mode = null) {
  const calls = [];
  return {
    calls,
    commandName: '랜덤',
    isChatInputCommand: () => true,
    isButton: () => false,
    options: { getSubcommand: () => subcommand, getString: (name) => (name === '모드' ? mode : null) },
    async deferReply() { calls.push(['defer']); },
    async editReply(payload) { calls.push(['edit', payload]); },
    async reply(payload) { calls.push(['reply', payload]); },
  };
}

// 주어진 순서대로 값을 돌려주는 가짜 난수(0 이상 1 미만)
const sequence = (values) => { let i = 0; return () => values[i++ % values.length]; };

(async () => {
  // 명령 정의
  const team = randomCharacterCommand.options.find((option) => option.name === randomTeamSubcommandName);
  const map = randomCharacterCommand.options.find((option) => option.name === randomMapSubcommandName);
  assert.equal(team?.type, 1);
  assert.ok(!team.options || team.options.length === 0, 'the team subcommand has no options');
  assert.equal(map?.type, 1);
  assert.equal(map.options.length, 1);
  assert.equal(map.options[0].name, '모드');
  assert.ok(!map.options[0].required, 'the map mode is optional');
  assert.deepEqual(map.options[0].choices.map((choice) => choice.value), ['ranked', 'all', 'coop']);

  // 맵 데이터: 12개, 랭킹전은 두 맵 제외, 연합 사냥은 4개
  assert.equal(ALL_MAPS.length, 12);
  assert.equal(new Set(ALL_MAPS).size, 12, 'map names must be unique');
  assert.deepEqual(MAP_MODES.ranked.maps.filter((name) => ['화이트샌드가 정신병원', '황금 석굴'].includes(name)), [], 'ranked excludes two maps');
  assert.equal(MAP_MODES.ranked.maps.length, 10);
  assert.ok(COOP_MAPS.every((name) => ALL_MAPS.includes(name)));
  assert.equal(MAP_MODES.coop.maps.length, 4);

  // pickMap: 각 맵이 같은 확률(균등 구간)로 나오고, 경계 값도 범위를 벗어나지 않습니다.
  const counts = new Map();
  const size = MAP_MODES.all.maps.length;
  for (let i = 0; i < size; i += 1) {
    const picked = pickMap('all', () => (i + 0.5) / size);
    counts.set(picked.name, (counts.get(picked.name) || 0) + 1);
  }
  assert.equal(counts.size, size);
  assert.ok([...counts.values()].every((count) => count === 1), 'every map must be equally likely');
  assert.equal(pickMap('all', () => 0.9999999999).name, ALL_MAPS.at(-1));
  assert.throws(() => pickMap('nope'), /맵 목록/);
  assert.throws(() => pickMap('constructor'), /맵 목록/, 'prototype keys must not be treated as modes');

  // /랜덤 팀: 생존자 4명은 서로 다르고 감시자는 1명
  const timers = [];
  const handler = createInteractionHandler(groups, { random: sequence([0.0, 0.0, 0.0, 0.0, 0.0]), schedule: (callback, delay) => timers.push({ callback, delay }), logError: () => {} });
  const teamInteraction = interaction(randomTeamSubcommandName);
  await handler(teamInteraction);
  const description = teamInteraction.calls.find((call) => call[0] === 'edit')[1].embeds[0].data.description;
  const survivorLines = description.split('**감시자**')[0].split('\n').filter((line) => /^\S+ \S/.test(line) && !line.startsWith('**'));
  assert.equal(survivorLines.length, 4, 'four survivors');
  assert.equal(new Set(survivorLines).size, 4, 'survivors must not repeat');
  assert.match(description, /\*\*감시자\*\*\n\S+ 리퍼/, 'one hunter');
  assert.ok(survivorLines[0].includes('의사'), 'a first pick of 0 takes the first candidate');
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, 90 * 1000, 'the result is compacted after 90 seconds like other random results');

  // 균등 확률 전수 확인: 후보 6명에서 4명을 순서까지 뽑는 경우는 6*5*4*3 = 360가지이고,
  // 각 단계의 난수를 같은 폭의 구간 가운데 값으로 모두 돌려 보면 360가지가 정확히 한 번씩 나와야 합니다.
  const orders = new Map();
  for (let a = 0; a < 6; a += 1) {
    for (let b = 0; b < 5; b += 1) {
      for (let c = 0; c < 4; c += 1) {
        for (let d = 0; d < 3; d += 1) {
          const h = createInteractionHandler(groups, { random: sequence([(a + 0.5) / 6, (b + 0.5) / 5, (c + 0.5) / 4, (d + 0.5) / 3, 0]), schedule: () => {}, logError: () => {} });
          const call = interaction(randomTeamSubcommandName);
          await h(call);
          const text = call.calls.find((entry) => entry[0] === 'edit')[1].embeds[0].data.description;
          const key = text.split('**감시자**')[0].split('\n').filter((line) => /^\S+ \S/.test(line)).map((line) => line.split(' ')[1]).join(',');
          orders.set(key, (orders.get(key) || 0) + 1);
        }
      }
    }
  }
  assert.equal(orders.size, 360, 'every ordered team must appear');
  assert.ok([...orders.values()].every((count) => count === 1), 'every ordered team must be equally likely');

  // 후보가 부족하면 팀을 만들지 않고, 오류를 로그에 남기고 사용자에게 알립니다.
  const failures = [];
  const tiny = createInteractionHandler({ survivor: survivors.slice(0, 3), hunter: hunters }, { random: () => 0, schedule: () => {}, logError: (message) => failures.push(message) });
  const tooFew = interaction(randomTeamSubcommandName);
  tooFew.deferred = true;
  await tiny(tooFew);
  assert.equal(failures.length, 1, 'the failure must be logged');
  const edits = tooFew.calls.filter((entry) => entry[0] === 'edit');
  assert.equal(edits.length, 1);
  assert.match(edits[0][1].content, /요청을 처리하지 못했어요/);
  assert.equal(edits[0][1].embeds?.length ?? 0, 0, 'no partial team may be shown');

  // /랜덤 맵: 기본은 랭킹전, 모드 선택, 임베드 권한이 없으면 텍스트
  const mapHandler = createInteractionHandler(groups, { random: () => 0, schedule: () => {}, logError: () => {} });
  const defaultMap = interaction(randomMapSubcommandName);
  await mapHandler(defaultMap);
  const defaultEmbed = defaultMap.calls.find((call) => call[0] === 'edit')[1].embeds[0].data;
  assert.match(defaultEmbed.title, /랭킹전/);
  assert.match(defaultEmbed.description, /\*\*군수 공장\*\*/);
  const coopMap = interaction(randomMapSubcommandName, 'coop');
  await mapHandler(coopMap);
  assert.match(coopMap.calls.find((call) => call[0] === 'edit')[1].embeds[0].data.title, /연합 사냥/);
  const noEmbed = interaction(randomMapSubcommandName, 'all');
  noEmbed.appPermissions = { has: () => false };
  await mapHandler(noEmbed);
  assert.match(noEmbed.calls.find((call) => call[0] === 'edit')[1].content, /🗺️ 맵 추천 \(모든 맵\)/);

  console.log('PASS random team and map tests');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
