#!/usr/bin/env bash
# Turn a fresh Ubuntu/Debian host into an always-on OpenCode agent.
# Run as a normal user with sudo rights, from the repo root:
#   bash tools/cloud-agent-setup.sh
#
# What it does:
#   1. installs OpenCode (official installer) if it is missing
#   2. creates a server password in ~/.config/opencode/server.env (mode 600)
#   3. installs a systemd unit that runs `opencode serve` on 127.0.0.1:4096
#   4. starts it and checks /api/info
#
# It does NOT open any port to the internet. Reach the server with Tailscale or
# `opencode pair --remote`; see docs/cloud-agent.md.

set -euo pipefail

if [[ "${EUID}" -eq 0 ]]; then
  echo "Run this as your normal user, not root (it uses sudo where needed)." >&2
  exit 1
fi

if ! command -v systemctl >/dev/null 2>&1; then
  echo "systemd is required. On WSL, enable systemd in /etc/wsl.conf first." >&2
  exit 1
fi

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG_DIR="${HOME}/.config/opencode"
ENV_FILE="${CONFIG_DIR}/server.env"
UNIT=/etc/systemd/system/opencode.service
PORT=4096

echo "==> installing packages"
sudo apt-get update -qq
sudo apt-get install -y -qq curl git ca-certificates >/dev/null

if ! command -v opencode >/dev/null 2>&1; then
  echo "==> installing OpenCode"
  curl -fsSL https://opencode.ai/v2/install | bash
fi

# The installer drops the binary in one of these; add both for this shell.
export PATH="${HOME}/.opencode/bin:${HOME}/.local/bin:${PATH}"
if ! command -v opencode >/dev/null 2>&1; then
  echo "OpenCode was installed but is not on PATH. Open a new shell and re-run." >&2
  exit 1
fi
BIN="$(command -v opencode)"
echo "    $(${BIN} --version)"

echo "==> server password"
mkdir -p "${CONFIG_DIR}"
if [[ ! -s "${ENV_FILE}" ]]; then
  umask 077
  printf 'OPENCODE_PASSWORD=%s\n' "$(openssl rand -hex 24)" > "${ENV_FILE}"
fi
chmod 600 "${ENV_FILE}"
echo "    stored in ${ENV_FILE} (read it with: cat ${ENV_FILE})"

echo "==> systemd unit"
sudo tee "${UNIT}" >/dev/null <<UNIT
[Unit]
Description=OpenCode agent server (whatif-factory)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${USER}
WorkingDirectory=${REPO_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=${BIN} serve --hostname 127.0.0.1 --port ${PORT}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now opencode.service
sleep 2

echo "==> health check"
PASS="$(sed -n 's/^OPENCODE_PASSWORD=//p' "${ENV_FILE}")"
if curl -fsS -u "opencode:${PASS}" "http://127.0.0.1:${PORT}/api/info" >/dev/null; then
  echo "    server is up on http://127.0.0.1:${PORT}"
else
  echo "    server did not answer; check: journalctl -u opencode -n 50" >&2
  exit 1
fi

cat <<DONE

Next steps (see docs/cloud-agent.md):
  1. sign in to your model account once:
       opencode auth login
       sudo systemctl restart opencode
  2. reach it privately:
       curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up
       tailscale ip -4
     then open http://<that-ip>:${PORT} on the phone and sign in with the password.
  3. optional night shift: add the cron entry from docs/cloud-agent.md.
DONE
