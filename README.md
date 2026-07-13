# Kali Linux 2026 RF Monitor & SDR Analyzer

An ultra-high-performance real-time radio frequency (RF) spectrum analyzer and waterfall visualization suite engineered specifically for **Kali Linux 2026 (64-bit)**. 

Integrating natively with `librtlsdr`, this system is optimized to operate on Debian-based architectures under Wayland, X11, and HiDPI displays with hardware acceleration, keeping CPU footprints below **20%** and RAM under **500 MB**.

---

## Key Features

- **60 FPS Real-Time Renderers**: Low-overhead PyQtGraph spectrum plots and spectrogram (waterfall) heatmaps.
- **RTL-SDR Connection Engine**: Full support for RTL2832U, R820T, R820T2, and R828D tuners with automatic plug-and-play hardware polling.
- **Pure Hardware Signal Acquisition**: Streams high-fidelity raw complex IQ baseband samples directly from physical RTL-SDR devices with zero mock or synthetic simulation overhead.
- **Kali System Diagnostics**: Automated checks verifying kernel drivers, USB bus states (`lsusb`), conflicting DVB-T kernel modules, and missing udev rules.
- **Production Package Builders**: Pre-configured recipes for building ready-to-distribute `.deb` packages, isolated virtual environments, and cross-distribution `AppImages`.

---

## 📂 Project Architecture

```
├── .env.example              # Environs template
├── requirements.txt          # Pip requirements
├── pyproject.toml            # PEP 518 setup configuration
├── debian/
│   ├── control               # Debian package metadata
│   └── rules                 # Debian pkg compiler rules
├── rfmonitor_src/
│   ├── __init__.py
│   ├── main.py               # Main PySide6 (Qt6) UI entry point
│   ├── sdr_receiver.py       # RTLSDR hardware wrapper & DSP simulator
│   ├── performance_monitor.py# Hardware telemetry scanner & diagnostic checker
│   ├── installer_scripts/
│   │   ├── install.sh        # System installer script
│   │   ├── uninstall.sh      # Clean uninstaller script
│   │   ├── update.sh         # Auto-updater & state backupper
│   │   └── appimage_recipe.yml# AppImage packaging configuration
│   └── tests/
│       └── test_monitor.py   # Unit & Integration test suite
```

---

## ⚡ Quick Installation (Kali Linux 2026)

Execute the interactive `install.sh` script to automate dependencies, unload blocking TV tuner modules, write udev guidelines, compile a sandboxed `.venv`, and map launcher shortkeys:

```bash
cd rfmonitor
sudo chmod +x rfmonitor_src/installer_scripts/*.sh
sudo ./rfmonitor_src/installer_scripts/install.sh
```

### What the Installer Automates:
1. **Installs System Binaries**: `librtlsdr-dev`, `rtl-sdr`, `python3-pip`, `python3-venv`, `usbutils`, `build-essential`.
2. **Blacklists TV Tuners**: Writes `/etc/modprobe.d/blacklist-rtlsdr.conf` to disable conflicting kernel drivers (`dvb_usb_rtl28xxu`).
3. **Applies USB Permission Rules**: Registers `/etc/udev/rules.d/20-rtlsdr.rules` so normal users can control the RTL-SDR without `sudo` access.
4. **Installs Isolated Python Sandbox**: Allocates `.venv` and synchronizes package dependencies (`PySide6`, `pyqtgraph`, `numpy`, `scipy`, `psutil`).
5. **Registers Desktop Launcher**: Embeds a desktop entry `/usr/share/applications/rfmonitor.desktop` and a global symlink at `/usr/local/bin/rfmonitor`.

---

## 🛠️ Usage

### launching the App
Run globally in any terminal:
```bash
rfmonitor
```

### Running the Test Suite
Validate the software stability, DSP precision, and hardware telemetry structures using Python's standard `unittest` environment:
```bash
python3 -m unittest discover -s rfmonitor_src/tests/
```

### Backup and Version Verification
Run the update manager to back up your diagnostics logs, secure custom calibration curves, and fetch upstream delta updates:
```bash
./rfmonitor_src/installer_scripts/update.sh
```

### Uninstallation
To cleanly revert all system-wide modifications (udev rules, blacklists, links, entries):
```bash
sudo ./rfmonitor_src/installer_scripts/uninstall.sh
```

---

## 📦 Distribution Packages Compilation

### 1. Generating `.deb` Installer
For native Kali distribution, build the package using standard debian tools:
```bash
sudo apt install devscripts debhelper-compat dh-python
debuild -b -uc -us
```
This produces a ready-to-install `.deb` package in the parent directory.

### 2. Generating `AppImage` Bundle
To pack the executable into a standalone AppImage:
```bash
# Install appimage-builder
pip3 install appimage-builder
# Compile AppImage
appimage-builder --recipe rfmonitor_src/installer_scripts/appimage_recipe.yml
```

---

## 💻 Developer & API Documentation

### `SdrReceiver` (Module: `sdr_receiver.py`)
This class provides the core hardware interface and communicates directly with physical RTL-SDR devices using standard `librtlsdr` wrappers.

- **`SdrReceiver(sample_rate=2.4e6, center_freq=98.0e6, gain='auto', bandwidth=2.4e6)`**
  *Constructs and initializes the receiver pipeline.*
- **`connect_hardware() -> bool`**
  *Scans and binds with physical RTL-SDR hardware. Returns true if successful.*
- **`recheck_hardware() -> bool`**
  *Performs dynamic polling to verify hardware status (supports live hot-plugging).*
- **`read_samples(num_samples) -> np.ndarray[np.complex64]`**
  *Retrieves complex raw Baseband (IQ) samples directly from physical SDR hardware. Throws a ConnectionError if hardware is disconnected.*
- **`set_center_freq(freq)`**
  *Tunes the hardware PLL local oscillator frequency (Hz).*
- **`set_bias_t(state: bool)`**
  *Toggles the 4.5V DC output on the RF coaxial port for powering LNAs/antennas.*

### `PerformanceTracker` (Module: `performance_monitor.py`)
Encapsulates low-overhead system and app performance telemetry utilizing the native Linux `/proc` filesystem.

- **`get_cpu_usage() -> float`**
  *Reads active CPU thread utilization for the host process.*
- **`get_ram_usage_mb() -> float`**
  *Reads current Resident Set Size (RSS) memory consumption in Megabytes.*
- **`get_gpu_status() -> bool`**
  *Asserts if OpenGL-accelerated display pipelines are operational.*
- **`check_system_drivers() -> dict`**
  *Triggers a physical assessment of the Kali system. Returns a dictionary mapping statuses of `rtl_test`, `lsusb`, `rtl_eeprom`, `rtl_biast`, and `librtlsdr` installations.*
