#!/usr/bin/env bash
set -euo pipefail
# Scope Linux user-namespace authorization to the checksum-verified Electron
# executable in an ephemeral GitHub-hosted test runner. Do not disable Chromium's
# sandbox or change the operating system's global user-namespace policy.
test "${CI:-}" = true
test "${GITHUB_ACTIONS:-}" = true
cd "$(dirname "$0")/.."
binary="$(realpath node_modules/electron/dist/electron)"
test -x "$binary"
if test "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns 2>/dev/null || true)" = 1; then
  profile="/tmp/projecthub-desktop-ci-apparmor"
  printf 'abi <abi/4.0>,\ninclude <tunables/global>\nprofile projecthub-desktop-ci "%s" flags=(unconfined) {\n  userns,\n}\n' "$binary" > "$profile"
  sudo apparmor_parser -r "$profile"
fi
# Chromium also checks the bundled SUID sandbox on systems lacking user namespaces.
# Only the Electron-supplied helper is configured (never the app or Node binary).
helper="$(dirname "$binary")/chrome-sandbox"
if test -f "$helper"; then
  sudo chown root:root "$helper"
  sudo chmod 4755 "$helper"
fi
