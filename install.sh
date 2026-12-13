#!/usr/bin/env bash
# Fuenzer Lab installer for Linux and macOS servers.
#
#   curl -fsSL https://raw.githubusercontent.com/Yogs4R/fuenzer-lab/main/install.sh | bash
#   curl -fsSL …/install.sh | bash -s -- --version 0.1.0 --skip-onboard
#
# Installs Node.js 22 with fnm if needed (no sudo), installs `fuenzer-lab` from npm
# globally, then starts the setup wizard. Your keys stay in ~/.fuenzer-lab/.
set -euo pipefail

VERSION="latest"
ONBOARD=1
ALLOW_ROOT=0
UNINSTALL=0
NODE_MIN="22.19.0"

say() { printf '\033[36m▸\033[0m %s\n' "$*"; }
ok() { printf '\033[32m✔\033[0m %s\n' "$*"; }
warn() { printf '\033[33m!\033[0m %s\n' "$*" >&2; }
die() {
  printf '\033[31m✖\033[0m %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: install.sh [--version <x.y.z>] [--skip-onboard] [--allow-root] [--uninstall]

  --version <x>    install this version instead of the latest
  --skip-onboard   do not start the setup wizard afterwards
  --allow-root     allow running as root (a dedicated user is recommended)
  --uninstall      stop the service and remove the package (keeps ~/.fuenzer-lab)
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="${2:?--version needs a value}"; shift 2 ;;
    --skip-onboard) ONBOARD=0; shift ;;
    --allow-root) ALLOW_ROOT=1; shift ;;
    --uninstall) UNINSTALL=1; shift ;;
    -h | --help) usage; exit 0 ;;
    *) usage; die "Unknown option: $1" ;;
  esac
done

case "$(uname -s)" in
  Linux | Darwin) ;;
  *) die "This installer supports Linux and macOS. On Windows, use: npx fuenzer-lab" ;;
esac

if [ "$(id -u)" -eq 0 ] && [ "$ALLOW_ROOT" -eq 0 ]; then
  die "Running as root. Use a dedicated user (recommended) or pass --allow-root:
  curl -fsSL https://raw.githubusercontent.com/Yogs4R/fuenzer-lab/main/install.sh | bash -s -- --allow-root"
fi

# ── Uninstall ──────────────────────────────────────────────────────────────
if [ "$UNINSTALL" -eq 1 ]; then
  if command -v fuenzer-lab >/dev/null 2>&1; then
    say "Removing the background service (if any)…"
    fuenzer-lab service uninstall || true
    say "Removing the fuenzer-lab package…"
    npm rm -g fuenzer-lab
    ok "Uninstalled. Your config, keys and Lab registry remain in ~/.fuenzer-lab (delete it yourself if you want)."
    warn "Lab disks stay on your Archil account: run 'fuenzer-lab labs delete' before uninstalling to remove them."
  else
    warn "fuenzer-lab is not installed."
  fi
  exit 0
fi

# ── Node.js ≥ 22.19 ────────────────────────────────────────────────────────
version_ge() { # $1 >= $2 (x.y.z)
  [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n1)" = "$2" ]
}

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  version_ge "$(node -p 'process.versions.node')" "$NODE_MIN"
}

FNM_DIR="${FNM_DIR:-$HOME/.local/share/fnm}"
use_fnm() {
  export PATH="$FNM_DIR:$PATH"
  eval "$(fnm env --shell bash)"
}

if node_ok; then
  ok "Node.js $(node -v) found"
else
  if command -v node >/dev/null 2>&1; then
    warn "Node.js $(node -v) is too old; Fuenzer Lab needs $NODE_MIN or later."
  else
    warn "Node.js is not installed."
  fi
  say "Installing Node.js 22 with fnm into $FNM_DIR (no sudo)…"
  command -v curl >/dev/null 2>&1 || die "curl is required."
  command -v unzip >/dev/null 2>&1 || die "unzip is required by fnm: install it (e.g. sudo apt-get install -y unzip) and run again."
  if [ ! -x "$FNM_DIR/fnm" ]; then
    curl -fsSL https://fnm.vercel.app/install | bash -s -- --install-dir "$FNM_DIR" --skip-shell
  fi
  use_fnm
  fnm install 22
  fnm default 22
  use_fnm
  node_ok || die "Node.js installation failed."
  ok "Node.js $(node -v) installed"
  RC="$HOME/.bashrc"
  case "${SHELL:-}" in */zsh) RC="$HOME/.zshrc" ;; esac
  if ! grep -q 'fnm env' "$RC" 2>/dev/null; then
    printf '\n# fnm (Node.js), added by the Fuenzer Lab installer\nexport PATH="%s:$PATH"\neval "$(fnm env --shell %s)"\n' \
      "$FNM_DIR" "$(basename "${SHELL:-bash}")" >>"$RC"
    say "Added fnm to $RC"
  fi
fi

# ── npm global prefix ──────────────────────────────────────────────────────
PREFIX="$(npm prefix -g)"
if [ ! -w "$PREFIX/lib" ] && [ ! -w "$PREFIX" ]; then
  say "$PREFIX is not writable; using ~/.local as the npm prefix"
  npm config set prefix "$HOME/.local"
  export PATH="$HOME/.local/bin:$PATH"
  RC="$HOME/.bashrc"
  case "${SHELL:-}" in */zsh) RC="$HOME/.zshrc" ;; esac
  if ! grep -q '.local/bin' "$RC" 2>/dev/null; then
    printf '\n# npm global packages, added by the Fuenzer Lab installer\nexport PATH="$HOME/.local/bin:$PATH"\n' >>"$RC"
    say "Added ~/.local/bin to PATH in $RC"
  fi
fi

# ── Fuenzer Lab ────────────────────────────────────────────────────────────
say "Installing fuenzer-lab@$VERSION from npm…"
npm install -g --no-audit --no-fund "fuenzer-lab@$VERSION"
BIN="$(npm prefix -g)/bin/fuenzer-lab"
[ -x "$BIN" ] || die "Installed, but $BIN was not found."
ok "fuenzer-lab $("$BIN" --version) installed at $BIN"

if [ "$ONBOARD" -eq 0 ]; then
  say "Next: fuenzer-lab onboard   (open a new shell first if the command is not found)"
  exit 0
fi

if [ -r /dev/tty ]; then
  say "Starting the setup wizard…"
  exec "$BIN" onboard </dev/tty
else
  say "No terminal available. Run the wizard yourself: fuenzer-lab onboard"
fi
