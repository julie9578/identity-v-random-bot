#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/identity-v-random-bot"
SERVICE_NAME="identity-v-random-bot"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script with sudo: sudo bash deploy/oracle/setup.sh" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js 20+ and npm must be installed first." >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 20 )); then
  echo "Node.js 20+ is required; found $(node --version)." >&2
  exit 1
fi

if [[ ! -f "${APP_DIR}/package-lock.json" ]]; then
  echo "${APP_DIR} is missing. Clone the private GitHub repository there first." >&2
  exit 1
fi

if ! id identitybot >/dev/null 2>&1; then
  useradd --system --home-dir "${APP_DIR}" --shell /usr/sbin/nologin identitybot
fi

install -d -o identitybot -g identitybot "${APP_DIR}"
cd "${APP_DIR}"
npm ci --omit=dev
chown -R identitybot:identitybot "${APP_DIR}"

if [[ ! -f /etc/identity-v-random-bot.env ]]; then
  install -o root -g root -m 600 /dev/null /etc/identity-v-random-bot.env
  cat <<'NOTICE'
Created /etc/identity-v-random-bot.env (root-only, mode 600).
Add DISCORD_TOKEN, CLIENT_ID, and GUILD_ID there without quotes.
Do not put credentials into Git or shell history.
NOTICE
fi

install -o root -g root -m 644 "${APP_DIR}/deploy/oracle/${SERVICE_NAME}.service" \
  "/etc/systemd/system/${SERVICE_NAME}.service"
systemctl daemon-reload
systemctl enable "${SERVICE_NAME}.service"

if grep -qE '^(DISCORD_TOKEN|CLIENT_ID|GUILD_ID)=$' /etc/identity-v-random-bot.env; then
  echo "Service enabled but not started: fill /etc/identity-v-random-bot.env first." >&2
  exit 2
fi

systemctl restart "${SERVICE_NAME}.service"
systemctl --no-pager --full status "${SERVICE_NAME}.service"