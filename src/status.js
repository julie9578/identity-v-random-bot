// /상태 명령의 응답 문구를 만듭니다. 서버 관리 권한이 있는 사람에게만, 본인에게만 보이는 메시지로 보여 줍니다.
// 비밀값(토큰, 신호 주소)은 절대 넣지 않고 켜짐/꺼짐만 보여 줍니다.

const fs = require('node:fs');
const path = require('node:path');
const { X_PROFILES } = require('./updates');

const SEOUL_TIME = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

// 배포 스크립트가 기록한 VERSION 파일("<커밋> <배포 시각> node <버전>")을 읽습니다. 없으면 package.json 버전만 보여 줍니다.
function readVersion(file = path.join(__dirname, '..', 'VERSION')) {
  try {
    const [commit, deployedAt, ...rest] = fs.readFileSync(file, 'utf8').trim().split(/\s+/);
    if (commit) return `${commit} (배포 ${deployedAt ? SEOUL_TIME.format(new Date(deployedAt)) : '시각 미상'}${rest.length ? `, ${rest.join(' ')}` : ''})`;
  } catch {
    // VERSION이 없으면 아래 문구를 씁니다.
  }
  return `${require('../package.json').version} (배포 기록 없음)`;
}

function formatUptime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return [days ? `${days}일` : '', hours || days ? `${hours}시간` : '', `${minutes}분`].filter(Boolean).join(' ');
}

function formatTime(milliseconds) {
  return SEOUL_TIME.format(new Date(milliseconds));
}

// 계정마다 마지막 X 소식 조회 결과를 한 줄로 만듭니다.
function newsLine(code, stat) {
  const profile = X_PROFILES[code];
  const name = `${profile.emoji ? `${profile.emoji} ` : ''}${profile.label}`;
  if (!stat) return `${name}: 아직 조회한 적 없음`;
  const failedLast = stat.failedAt && (!stat.okAt || stat.failedAt > stat.okAt);
  if (failedLast) return `${name}: ⚠️ ${formatTime(stat.failedAt)} 조회 실패 (${stat.error || '원인 불명'})${stat.okAt ? `, 마지막 성공 ${formatTime(stat.okAt)}` : ''}`;
  return `${name}: ✅ ${formatTime(stat.okAt)} 조회 성공`;
}

function buildStatus({ version, uptimeSeconds, ping, guilds, stats = new Map(), flags = {}, nodeVersion = process.version }) {
  const on = (value) => (value ? '켜짐' : '꺼짐');
  return [
    '📊 **봇 상태** (서버 관리자에게만 보입니다)',
    `버전: ${version}`,
    `가동 시간: ${formatUptime(uptimeSeconds)} · Node ${nodeVersion}`,
    `Discord 지연: ${Number.isFinite(ping) && ping >= 0 ? `${Math.round(ping)}ms` : '측정 전'} · 참여 서버 ${Number.isInteger(guilds) ? `${guilds}개` : '알 수 없음'}`,
    '',
    '**X 소식 조회(마지막 결과)**',
    ...Object.keys(X_PROFILES).map((code) => newsLine(code, stats.get(code))),
    '',
    `새 소식 자동 알림: ${on(flags.announce)} · 외부 상태 확인 신호: ${on(flags.heartbeat)}`,
  ].join('\n');
}

module.exports = { buildStatus, formatUptime, readVersion };
