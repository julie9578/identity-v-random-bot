#!/usr/bin/env bash
# Oracle VM에 현재 커밋(HEAD)을 배포합니다. Git Bash나 Linux 셸에서 프로젝트 루트에서 실행합니다.
#
#   bash scripts/deploy-vm.sh              테스트 → 아카이브 → 전송 → 백업 → 교체 → 재시작 → 확인(실패 시 자동 복구)
#   bash scripts/deploy-vm.sh --dry-run    아무것도 바꾸지 않고 사전 점검(테스트, 아카이브, SSH, VM 상태)만 합니다
#   bash scripts/deploy-vm.sh --rollback   VM의 가장 최근 백업으로 되돌립니다
#
# 접속 정보는 환경변수나 저장소에 없는 `.deploy.env`(Git에서 제외됨)에서 읽습니다.
#   DEPLOY_HOST=ubuntu@<VM_PUBLIC_IP>     DEPLOY_KEY=<SSH 개인키 경로>
# 비밀값(.env, 토큰)은 전송하지 않습니다. 아카이브에는 Git에 추적되는 파일만 들어갑니다.

set -euo pipefail

MODE="deploy"
for arg in "$@"; do
  case "$arg" in
    --dry-run) MODE="dry-run" ;;
    --rollback) MODE="rollback" ;;
    *) echo "알 수 없는 옵션: $arg" >&2; exit 2 ;;
  esac
done

cd "$(dirname "${BASH_SOURCE[0]}")/.."
[[ -f .deploy.env ]] && set -a && . ./.deploy.env && set +a
: "${DEPLOY_HOST:?DEPLOY_HOST가 필요합니다(예: ubuntu@VM_IP). .deploy.env에 적어 두세요.}"
: "${DEPLOY_KEY:?DEPLOY_KEY가 필요합니다(SSH 개인키 경로). .deploy.env에 적어 두세요.}"

SSH=(ssh -i "$DEPLOY_KEY" -o BatchMode=yes -o ConnectTimeout=15 "$DEPLOY_HOST")
APP_DIR="/opt/identity-v-random-bot"
BACKUP_DIR="/var/backups/identity-v-random-bot"

# 원격에서 실행할 공통 함수(백업 복구). 인자: 동작 이름, 시각표지, 커밋
read -r -d '' REMOTE <<'REMOTE_EOF' || true
set -uo pipefail
ACTION="$1"; STAMP="$2"; COMMIT="$3"
APP_DIR="/opt/identity-v-random-bot"
BACKUP_DIR="/var/backups/identity-v-random-bot"
SERVICE="identity-v-random-bot.service"

ready() {
  # 최근 로그에 준비 완료 메시지가 있고 서비스가 active인지 확인합니다(최대 40초 대기).
  for _ in $(seq 1 20); do
    if systemctl is-active --quiet "$SERVICE" && sudo journalctl -u "$SERVICE" --since "-60sec" --no-pager | grep -q "봇이 준비되었습니다"; then return 0; fi
    sleep 2
  done
  return 1
}

restore() {
  local file="$1"
  echo "== 복구: $file"
  sudo systemctl stop "$SERVICE" || true
  sudo tar -xzf "$file" -C "$APP_DIR"
  (cd "$APP_DIR" && sudo npm ci --omit=dev >/dev/null 2>&1)
  sudo chown -R identitybot:identitybot "$APP_DIR"
  sudo systemctl start "$SERVICE"
  if ready; then echo "복구 완료: 봇이 준비되었습니다."; else echo "복구 후에도 봇이 준비되지 않았습니다. 수동 확인이 필요합니다." >&2; return 1; fi
}

sudo install -d -m 700 -o root -g root "$BACKUP_DIR"

# 백업 파일을 새것부터 나열합니다(글롭을 root 셸 안에서 펼쳐야 root 전용 폴더에서도 동작합니다).
backups() { sudo sh -c 'ls -1t "$0"/*.tar.gz 2>/dev/null' "$BACKUP_DIR"; }

case "$ACTION" in
  dry-run)
    echo "VM 사전 점검"
    echo "node: $(node --version)  디스크 여유: $(df -h / | awk 'NR==2 {print $4}')  봇: $(systemctl is-active "$SERVICE")"
    echo "백업 보관 위치: $BACKUP_DIR (아카이브 백업 $(sudo sh -c "ls -1 '$BACKUP_DIR'/*.tar.gz 2>/dev/null | wc -l")개, 최근 5개 유지)"
    ;;
  rollback)
    LATEST="$(backups | head -1 || true)"
    [[ -n "$LATEST" ]] || { echo "복구할 백업이 없습니다." >&2; exit 1; }
    restore "$LATEST"
    ;;
  deploy)
    BACKUP="$BACKUP_DIR/identity-v-random-bot-$STAMP.tar.gz"
    echo "== 백업: $BACKUP"
    sudo tar -czf "$BACKUP" -C "$APP_DIR" --exclude=node_modules .
    # 백업은 최근 5개만 보관합니다.
    backups | tail -n +6 | xargs -r sudo rm -f
    echo "== 교체"
    sudo systemctl stop "$SERVICE"
    sudo tar -xzf /tmp/identity-v-random-bot.tar.gz -C "$APP_DIR"
    sudo sed -i 's/\r$//' "$APP_DIR"/deploy/oracle/*.sh "$APP_DIR"/deploy/oracle/*.service "$APP_DIR"/deploy/oracle/*.timer
    if ! (cd "$APP_DIR" && sudo npm ci --omit=dev 2>&1 | tail -1); then echo "npm ci 실패" >&2; restore "$BACKUP"; exit 1; fi
    sudo chown -R identitybot:identitybot "$APP_DIR"
    echo "$COMMIT $(date -u +%Y-%m-%dT%H:%M:%SZ) node $(node --version)" | sudo tee "$APP_DIR/VERSION" >/dev/null
    sudo chown identitybot:identitybot "$APP_DIR/VERSION"
    # 봇 서비스 유닛이 바뀌었으면(예: StateDirectory 추가) 교체하고 다시 읽습니다.
    if ! sudo cmp -s "$APP_DIR/deploy/oracle/identity-v-random-bot.service" /etc/systemd/system/identity-v-random-bot.service; then
      echo "봇 서비스 유닛이 바뀌어 다시 설치합니다."
      sudo install -o root -g root -m 644 "$APP_DIR/deploy/oracle/identity-v-random-bot.service" /etc/systemd/system/identity-v-random-bot.service
      sudo systemctl daemon-reload
    fi
    sudo systemctl start "$SERVICE"
    if ! ready; then
      echo "새 버전이 정상 시작되지 않아 이전 백업으로 되돌립니다." >&2
      sudo journalctl -u "$SERVICE" -n 8 --no-pager >&2
      restore "$BACKUP"
      exit 1
    fi
    # 번역 점검 타이머 유닛이 바뀌었을 수 있으므로 다시 설치합니다(이미 설치돼 있으면 같은 내용으로 덮어씁니다).
    sudo bash "$APP_DIR/deploy/oracle/install-translation-scan.sh" >/dev/null 2>&1 || echo "번역 점검 타이머 설치 확인 필요(토큰이 비어 있을 수 있음)"
    echo "== 확인"
    echo "버전: $(cat "$APP_DIR/VERSION")"
    echo "봇: $(systemctl is-active "$SERVICE")  타이머: $(systemctl is-enabled identity-v-translation-scan.timer 2>/dev/null)"
    ;;
esac
REMOTE_EOF

COMMIT="$(git rev-parse --short HEAD)"
STAMP="$(date +%Y%m%d%H%M%S)"

if [[ "$MODE" == "rollback" ]]; then
  "${SSH[@]}" bash -s -- rollback "$STAMP" "$COMMIT" <<<"$REMOTE"
  exit 0
fi

echo "== 사전 점검"
if [[ -n "$(git status --porcelain)" ]]; then echo "작업 트리에 커밋되지 않은 변경이 있습니다. 먼저 커밋하세요." >&2; exit 1; fi
git fetch -q origin
if [[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]]; then echo "HEAD가 origin/main과 다릅니다. 푸시하거나 동기화한 뒤 다시 실행하세요." >&2; exit 1; fi
npm test >/dev/null 2>&1 || { echo "npm test가 실패했습니다. 배포하지 않습니다." >&2; npm test 2>&1 | tail -5 >&2; exit 1; }
echo "테스트 통과, 커밋 $COMMIT"

ARCHIVE="$(mktemp -t idv-deploy-XXXXXX).tar.gz"
trap 'rm -f "$ARCHIVE"' EXIT
git archive --format=tar.gz -o "$ARCHIVE" HEAD

if [[ "$MODE" == "dry-run" ]]; then
  "${SSH[@]}" bash -s -- dry-run "$STAMP" "$COMMIT" <<<"$REMOTE"
  echo "사전 점검 완료(변경 없음). 아카이브 크기: $(wc -c <"$ARCHIVE") bytes"
  exit 0
fi

echo "== 전송"
scp -i "$DEPLOY_KEY" -o BatchMode=yes "$ARCHIVE" "$DEPLOY_HOST:/tmp/identity-v-random-bot.tar.gz"
"${SSH[@]}" bash -s -- deploy "$STAMP" "$COMMIT" <<<"$REMOTE"
echo "배포 완료: $COMMIT"
