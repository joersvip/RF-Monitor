#!/usr/bin/env bash
# ==============================================================================
# Uninstaller Script for Kali Linux 2026 RF Monitor
# Cleanly rolls back system-wide and user configuration artifacts.
# ==============================================================================

set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0;37m'

log_info() { echo -e "\033[0;34m[INFO]\033[0m $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1" >&2; }

echo -e "${RED}--- Kali Linux 2026 RF Monitor Uninstaller ---${NC}\n"

if [ "$EUID" -ne 0 ]; then
    log_error "This script must be run as root to remove system-wide desktop entries and rules."
    echo "Please re-run with: sudo ./uninstall.sh"
    exit 1
fi

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

# 1. Remove Symlinks and shortcuts
log_info "Removing terminal shortcuts and environment binaries..."
rm -f /usr/local/bin/rfmonitor
rm -f /usr/local/bin/rfmonitor-env

# 2. Remove Desktop shortcut
log_info "Removing desktop launch configuration..."
rm -f /usr/share/applications/rfmonitor.desktop

# 3. Clean up virtual environment
if [ -d "$PROJECT_ROOT/.venv" ]; then
    log_info "Decomposing Python virtual environment sandbox..."
    rm -rf "$PROJECT_ROOT/.venv"
fi

# 4. Remove rules and blacklists (optional prompt but we delete to be thorough)
log_info "Removing udev USB rules..."
rm -f /etc/udev/rules.d/20-rtlsdr.rules
udevadm control --reload-rules || true

log_info "Removing kernel blacklist entries..."
rm -f /etc/modprobe.d/blacklist-rtlsdr.conf

# 5. Done
log_success "Uninstallation completed successfully! RF Monitor is fully removed."
