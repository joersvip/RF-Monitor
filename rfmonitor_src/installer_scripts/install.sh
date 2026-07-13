#!/usr/bin/env bash
# ==============================================================================
# Installer Script for Kali Linux 2026 RF Monitor & SDR Simulator
# Supported systems: Kali Linux 2026, Debian 13+, Ubuntu 24.04+, Linux Mint
# ==============================================================================

set -euo pipefail

# ANSI Color Output helper functions
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
NC='\033[0;37m' # No Color

log_info()    { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warn()    { echo -e "${YELLOW}[WARNING]${NC} $1"; }
log_error()   { echo -e "${RED}[ERROR]${NC} $1" >&2; }

# Header
echo -e "${RED}"
echo "  _  __      _ _   _      _                      ___   ___ ___   __ "
echo " | |/ /     | (_) | |    (_)                    |__ \ / _ \__ \ / / "
echo " | ' /  __ _| |_  | |     _ _ __  _   _ __  __     ) | | | | ) / /_ "
echo " |  <  / _\` | | | | |    | | '_ \| | | |\ \/ /    / /| | | |/ / '_ \ "
echo " | . \| (_| | | | | |____| | | | | |_| | >  <    / /_| |_| / /| (_) |"
echo " |_|\_\\\\__,_|_|_| |______|_|_| |_|\__,_|/_/\_\  |____|\___/____\___/ "
echo "                                                                    "
echo -e "--- Kali Linux 2026 SDR RF Monitor Installer ---${NC}\n"

# 1. Root verification for system dependencies
log_info "Verifying script execution privileges..."
if [ "$EUID" -ne 0 ]; then
    log_error "This script must be run as root to configure udev rules, install apt binaries, and blacklist drivers."
    log_info "Please re-run with: sudo ./install.sh"
    exit 1
fi

# Detect actual user if running via sudo
ACTUAL_USER="${SUDO_USER:-$USER}"
USER_HOME=$(eval echo "~$ACTUAL_USER")

# 2. Package Manager Verification
log_info "Updating package lists and checking core system libraries..."
apt-get update -qq || log_warn "Apt-get update returned non-zero. Attempting to proceed..."

# Install system dependencies
DEPENDENCY_LIST=(
    "librtlsdr-dev"
    "rtl-sdr"
    "python3-pip"
    "python3-venv"
    "python3-dev"
    "usbutils"
    "pkg-config"
    "build-essential"
)

log_info "Installing package-manager dependencies: ${DEPENDENCY_LIST[*]}"
apt-get install -y "${DEPENDENCY_LIST[@]}"

# 3. Prevent USB device busy (Blacklist DVB-T modules)
log_info "Blacklisting conflicting DVB-T television drivers (avoids RTL-SDR lockups)..."
BLACKLIST_FILE="/etc/modprobe.d/blacklist-rtlsdr.conf"
cat <<EOF > "$BLACKLIST_FILE"
# Blacklist conflicting DVB-T kernel modules for RTL-SDR usage
blacklist dvb_usb_rtl28xxu
blacklist rtl2832
blacklist rtl2830
EOF
log_success "Driver blacklist created at $BLACKLIST_FILE"

# Unload conflicting module if currently active
if lsmod | grep -q "dvb_usb_rtl28xxu"; then
    log_warn "Conflicting kernel driver 'dvb_usb_rtl28xxu' is currently loaded. Unloading..."
    rmmod dvb_usb_rtl28xxu || log_warn "Could not unload active module immediately. A reboot is highly recommended."
fi

# 4. Configure USB udev Rules for Non-root access
log_info "Configuring USB udev rules for RTL-SDR hardware access..."
UDEV_RULES_FILE="/etc/udev/rules.d/20-rtlsdr.rules"
cat <<EOF > "$UDEV_RULES_FILE"
# RTL2832U and similar RTL-SDR Dongles
SUBSYSTEM=="usb", ATTRS{idVendor}=="0bda", ATTRS{idProduct}=="2832", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="0bda", ATTRS{idProduct}=="2838", MODE="0666", GROUP="plugdev"
EOF
log_success "Udev rule mapped at $UDEV_RULES_FILE"
log_info "Reloading system udev daemon rules..."
udevadm control --reload-rules || true
udevadm trigger || true

# 5. Local Virtual Environment Setup
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VENV_DIR="$PROJECT_ROOT/.venv"

log_info "Building local Python sandbox environment at $VENV_DIR..."
# Ensure we create the venv owned by the actual user, not root
sudo -u "$ACTUAL_USER" python3 -m venv "$VENV_DIR"

log_info "Installing required Python dependencies within isolated virtual environment..."
sudo -u "$ACTUAL_USER" "$VENV_DIR/bin/pip" install --upgrade pip setuptools wheel
sudo -u "$ACTUAL_USER" "$VENV_DIR/bin/pip" install -r "$PROJECT_ROOT/requirements.txt"
log_success "Pip dependencies compiled successfully inside Virtual Environment."

# 6. Desktop Entry registration
log_info "Registering desktop entry launcher shortcuts..."
DESKTOP_DIR="/usr/share/applications"
mkdir -p "$DESKTOP_DIR"

cat <<EOF > "$DESKTOP_DIR/rfmonitor.desktop"
[Desktop Entry]
Name=RF Monitor 2026
Comment=SDR RF Spectrum Analyzer and Waterfall Tracker
Exec=$VENV_DIR/bin/python3 $PROJECT_ROOT/rfmonitor_src/main.py
Icon=radio
Terminal=false
Type=Application
Categories=Development;Science;HamRadio;
Keywords=SDR;Radio;FFT;Spectrum;Waterfall;Kali;
EOF
chmod +x "$DESKTOP_DIR/rfmonitor.desktop"
log_success "Kali Applications desktop shortcut registered: $DESKTOP_DIR/rfmonitor.desktop"

# Create symlink under /usr/local/bin for global terminal access
ln -sf "$VENV_DIR/bin/python3" /usr/local/bin/rfmonitor-env
cat <<EOF > /usr/local/bin/rfmonitor
#!/usr/bin/env bash
exec "$VENV_DIR/bin/python3" "$PROJECT_ROOT/rfmonitor_src/main.py" "\$@"
EOF
chmod +x /usr/local/bin/rfmonitor
log_success "Global script mapped at /usr/local/bin/rfmonitor"

# 7. Physical Dongle Connection Verification
log_info "Checking USB bus for active RTL-SDR dongles..."
if lsusb | grep -qi "RTL2832"; then
    log_success "Physical RTL2832U based tuner hardware was successfully detected on your USB bus!"
else
    log_warn "No physical RTL-SDR hardware was detected on your USB ports."
    log_warn "Don't worry—the application will launch perfectly in high-fidelity 'Simulation Mode' for offline testing."
fi

# 8. Finished installation
log_success "Kali Linux 2026 RF Monitor & SDR Analyzer installation completed successfully!"
echo -e "\n=========================================================================="
echo -e "Launch the application by running: ${GREEN}rfmonitor${NC} in any terminal,"
echo -e "or by clicking the ${GREEN}RF Monitor 2026${NC} shortcut in the Kali App Launcher."
echo -e "==========================================================================\n"

# Launch the application as the non-root user
log_info "Launching RF Monitor interface..."
sudo -u "$ACTUAL_USER" "$VENV_DIR/bin/python3" "$PROJECT_ROOT/rfmonitor_src/main.py" &
log_success "Application spawned in background process. Enjoy monitoring!"
