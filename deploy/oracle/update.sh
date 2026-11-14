#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/identity-v-random-bot"
SERVICE_NAME="identity-v-random-bot"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script with sudo: sudo bash deploy/oracle/update.sh" >&2
  exit 1
fi

cd "${APP_DIR}"
git pull --ff-only origin main
npm ci --omit=dev
chown -R identitybot:identitybot "${APP_DIR}"
systemctl restart "${SERVICE_NAME}.service"
systemctl --no-pager --full status "${SERVICE_NAME}.service"