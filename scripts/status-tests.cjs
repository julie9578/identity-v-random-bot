// /상태 명령(권한 확인, 응답 내용)과 상태 문구 계산을 Discord 접속 없이 확인합니다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { MessageFlags, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { createInteractionHandler } = require('../src/interactions');
const { buildStatus, formatUptime, readVersion } = require('../src/status');
const { statusCommand, statusCommandName } = require('../src/commands');

const groups = { survivor: [{ name: '의사', image: '' }], hunter: [{ name: '리퍼', image: '' }] };

function statusInteraction({ admin = true, inGuild = true } = {}) {
  const replies = [];
  return {
    replies,
    commandName: statusCommandName,
    guildId: 'g1',
    isChatInputCommand: () => true,
    isButton: () => false,
    inGuild: () => inGuild,
    memberPermissions: new PermissionsBitField(admin ? [PermissionFlagsBits.ManageGuild] : []),
    client: { ws: { ping: 41.7 }, guilds: { cache: { size: 3 } } },
    async reply(payload) { replies.push(payload); },
  };
}

(async () => {
  // 명령 정의: 서버 관리 권한 전용, 서버에서만 사용
  assert.equal(statusCommand.name, '상태');
  assert.equal(String(statusCommand.default_member_permissions), String(PermissionFlagsBits.ManageGuild), 'status must default to server managers only');
  assert.deepEqual(statusCommand.contexts, [0], 'status must be guild-only');

  // 소식 조회 결과(성공·실패)를 기록해 보여 줍니다.
  let calls = 0;
  const handler = createInteractionHandler(groups, {
    versionText: 'abc1234 (배포 테스트)',
    uptimeSeconds: () => 93784,
    announceState: { get: (key) => (key === 'settings:g1' ? { enabled: true } : undefined), set: () => true },
    statusFlags: () => ({ heartbeat: false }),
    logError: () => {},
    fetchUpdate: async (_fetch, _now, language) => {
      calls += 1;
      if (language === 'jp') throw new Error('X HTTP 403');
      return [{ id: '1', date: '2026년 11월 29일', text: 't', summary: 't', media: [], source: 'https://x.com/test/status/1' }];
    },
  });
  // 한국어 소식 버튼은 성공, 일본어는 실패하도록 한 번씩 누릅니다.
  for (const code of ['kr', 'jp']) {
    const button = {
      isChatInputCommand: () => false,
      isButton: () => true,
      customId: `news:${code}`,
      calls: [],
      guildId: 'g',
      async deferUpdate() {},
      async editReply(payload) { this.calls.push(payload); },
    };
    await handler(button).catch(() => {});
  }
  assert.ok(calls >= 2);

  const admin = statusInteraction();
  await handler(admin);
  assert.equal(admin.replies.length, 1);
  assert.equal(admin.replies[0].flags, MessageFlags.Ephemeral, 'status must only be visible to the requester');
  const text = admin.replies[0].content;
  assert.match(text, /버전: abc1234 \(배포 테스트\)/);
  assert.match(text, /가동 시간: 1일 2시간 3분/);
  assert.match(text, /Discord 지연: 42ms · 참여 서버 3개/);
  assert.match(text, /한국어: ✅ .* 조회 성공/);
  assert.match(text, /일본어: ⚠️ .* 조회 실패 \(X HTTP 403\)/);
  assert.match(text, /영어: 아직 조회한 적 없음/);
  assert.match(text, /새 소식 자동 알림: 켜짐 · 외부 상태 확인 신호: 꺼짐/);
  assert.ok(!/token|secret|hc-ping/i.test(text), 'status must not expose secrets');

  // 관리 권한이 없거나 서버 밖이면 거절합니다.
  for (const options of [{ admin: false }, { inGuild: false }]) {
    const denied = statusInteraction(options);
    await handler(denied);
    assert.match(denied.replies[0].content, /서버 관리 권한이 있는 사람만/);
    assert.equal(denied.replies[0].flags, MessageFlags.Ephemeral);
  }

  // 상태 문구 계산
  assert.equal(formatUptime(59), '0분');
  assert.equal(formatUptime(3700), '1시간 1분');
  assert.equal(formatUptime(90061), '1일 1시간 1분');
  assert.match(buildStatus({ version: 'v', uptimeSeconds: 0, ping: -1, guilds: undefined }), /Discord 지연: 측정 전 · 참여 서버 알 수 없음/);

  // VERSION 파일: 있으면 커밋·시각·Node를, 없으면 package.json 버전을 보여 줍니다.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'status-version-'));
  const file = path.join(dir, 'VERSION');
  fs.writeFileSync(file, 'c2151fd 2026-11-29T00:52:00Z node v24.22.3\n');
  assert.match(readVersion(file), /^c2151fd \(배포 .*, node v24\.22\.3\)$/);
  assert.match(readVersion(path.join(dir, 'missing')), /배포 기록 없음/);
  fs.rmSync(dir, { recursive: true, force: true });

  console.log('PASS status command tests');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
