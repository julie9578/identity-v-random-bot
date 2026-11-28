#!/usr/bin/env bash
# 번역 점검 타이머를 설치합니다. 봇 서비스나 Discord 환경 파일은 건드리지 않습니다.
set -euo pipefail

APP_DIR="/opt/identity-v-random-bot"
ENV_FILE="/etc/identity-v-translation-scan.env"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script with sudo: sudo bash deploy/oracle/install-translation-scan.sh" >&2
  exit 1
fi

if [[ ! -f "${APP_DIR}/scripts/translation-scan.cjs" ]]; then
  echo "${APP_DIR}/scripts/translation-scan.cjs is missing. Deploy the latest archive first." >&2
  exit 1
fi

if [[ ! -f "${ENV_FILE}" ]]; then
  install -o root -g root -m 600 /dev/null "${ENV_FILE}"
  echo "GITHUB_TOKEN=" > "${ENV_FILE}"
  echo "Created ${ENV_FILE} (root-only, mode 600). Put the fine-grained GitHub token there with: sudoedit ${ENV_FILE}"
fi

install -o root -g root -m 644 "${APP_DIR}/deploy/oracle/identity-v-translation-scan.service" /etc/systemd/system/identity-v-translation-scan.service
install -o root -g root -m 644 "${APP_DIR}/deploy/oracle/identity-v-translation-scan.timer" /etc/systemd/system/identity-v-translation-scan.timer
systemctl daemon-reload

if grep -qE '^GITHUB_TOKEN=$' "${ENV_FILE}"; then
  echo "Timer installed but not enabled: fill GITHUB_TOKEN in ${ENV_FILE}, then run this script again." >&2
  exit 2
fi

systemctl enable --now identity-v-translation-scan.timer
systemctl --no-pager list-timers identity-v-translation-scan.timer
