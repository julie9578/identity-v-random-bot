// 외부 상태 확인 서비스(Healthchecks.io 같은 곳)로 주기적으로 신호를 보냅니다.
// 신호가 끊기면 그 서비스가 알림을 보내므로, 봇이나 VM이 꺼진 것을 봇 스스로는 알릴 수 없어도 알 수 있습니다.
// HEALTHCHECK_URL이 없거나 올바른 http(s) 주소가 아니면 아무것도 하지 않습니다. 주소 자체가 비밀이므로 로그에 남기지 않습니다.

const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;
const HEARTBEAT_TIMEOUT_MS = 10 * 1000;

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function createHeartbeat({ url, isReady = () => true, fetcher = fetch, intervalMs = HEARTBEAT_INTERVAL_MS, schedule = setInterval, logError = () => {} } = {}) {
  if (!url || !isHttpUrl(url)) return { enabled: false, ping: async () => false, start: () => false };

  // Discord 연결이 준비된 동안만 신호를 보내, 연결이 끊긴 채 살아 있는 프로세스를 정상으로 보지 않게 합니다.
  async function ping() {
    if (!isReady()) return false;
    try {
      const response = await fetcher(url, { signal: AbortSignal.timeout(HEARTBEAT_TIMEOUT_MS) });
      return Boolean(response.ok);
    } catch {
      logError('상태 확인 신호를 보내지 못했습니다.');
      return false;
    }
  }

  return {
    enabled: true,
    ping,
    start() {
      ping();
      schedule(ping, intervalMs);
      return true;
    },
  };
}

module.exports = { HEARTBEAT_INTERVAL_MS, createHeartbeat, isHttpUrl };
