// 외부 상태 확인 신호(src/heartbeat.js)와 점검 토큰 만료 계산을 실제 네트워크 없이 확인합니다.
const assert = require('node:assert/strict');
const { createHeartbeat, isHttpUrl } = require('../src/heartbeat');
const { tokenDaysLeft } = require('../scripts/translation-scan.cjs');

(async () => {
  // 주소가 없거나 올바르지 않으면 아무것도 하지 않습니다.
  for (const url of [undefined, '', 'not a url', 'ftp://example.com/x']) {
    const heartbeat = createHeartbeat({ url, fetcher: () => { throw new Error('must not fetch'); } });
    assert.equal(heartbeat.enabled, false);
    assert.equal(heartbeat.start(), false);
    assert.equal(await heartbeat.ping(), false);
  }
  assert.equal(isHttpUrl('https://hc-ping.com/abc'), true);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);

  // 연결이 준비된 동안만 신호를 보냅니다.
  const calls = [];
  let ready = false;
  const heartbeat = createHeartbeat({ url: 'https://hc-ping.com/secret', isReady: () => ready, fetcher: async (url) => { calls.push(url); return { ok: true }; } });
  assert.equal(await heartbeat.ping(), false, 'no signal while Discord is not ready');
  assert.equal(calls.length, 0);
  ready = true;
  assert.equal(await heartbeat.ping(), true);
  assert.deepEqual(calls, ['https://hc-ping.com/secret']);

  // 실패해도 예외를 던지지 않고, 오류 메시지에 주소를 담지 않습니다.
  const errors = [];
  const failing = createHeartbeat({ url: 'https://hc-ping.com/secret', fetcher: async () => { throw new Error('network down'); }, logError: (message) => errors.push(message) });
  assert.equal(await failing.ping(), false);
  assert.equal(errors.length, 1);
  assert.ok(!errors[0].includes('secret'), 'the health check URL is a secret and must not be logged');

  // start()는 한 번 보내고 주기 실행을 등록합니다.
  const scheduled = [];
  const started = createHeartbeat({ url: 'https://hc-ping.com/secret', fetcher: async () => ({ ok: true }), intervalMs: 1234, schedule: (fn, ms) => scheduled.push(ms) });
  assert.equal(started.start(), true);
  assert.deepEqual(scheduled, [1234]);

  // 토큰 만료까지 남은 일수
  const now = Date.parse('2027-02-12T00:00:00Z');
  assert.equal(Math.round(tokenDaysLeft('2027-02-26 00:00:00 UTC', now)), 14);
  assert.equal(tokenDaysLeft(null, now), null);
  assert.equal(tokenDaysLeft('날짜 아님', now), null);
  assert.ok(tokenDaysLeft('2027-02-01 00:00:00 UTC', now) < 0, 'an expired token must give a negative number');

  console.log('PASS heartbeat and token expiry tests');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
