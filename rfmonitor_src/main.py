#!/usr/bin/env python3
"""
Kali Linux 2026 RF Monitor - Main Application
A high-performance spectrum analyzer and waterfall visualization suite.
Utilizes PySide6 (Qt6), NumPy, SciPy, pyqtgraph, and librtlsdr.
"""

import os
import sys
import time
import math
import logging
from pathlib import Path
import numpy as np

# Ensure clean directory for logs
LOG_DIR = Path.home() / ".config" / "rfmonitor"
LOG_DIR.mkdir(parents=True, exist_ok=True)

# Define separate log outputs
def setup_logging():
    formatter = logging.Formatter('%(asctime)s - %(levelname)s - [%(filename)s:%(lineno)d] - %(message)s')
    
    # System Log
    sys_handler = logging.FileHandler(LOG_DIR / "system.log")
    sys_handler.setFormatter(formatter)
    logger_sys = logging.getLogger("System")
    logger_sys.setLevel(logging.INFO)
    logger_sys.addHandler(sys_handler)
    
    # Performance Log
    perf_handler = logging.FileHandler(LOG_DIR / "performance.log")
    perf_handler.setFormatter(formatter)
    logger_perf = logging.getLogger("Performance")
    logger_perf.setLevel(logging.INFO)
    logger_perf.addHandler(perf_handler)
    
    # RF Events Log
    rf_handler = logging.FileHandler(LOG_DIR / "rf.log")
    rf_handler.setFormatter(formatter)
    logger_rf = logging.getLogger("RF")
    logger_rf.setLevel(logging.INFO)
    logger_rf.addHandler(rf_handler)
    
    # Error Log
    err_handler = logging.FileHandler(LOG_DIR / "error.log")
    err_handler.setFormatter(formatter)
    logger_err = logging.getLogger("Error")
    logger_err.setLevel(logging.ERROR)
    logger_err.addHandler(err_handler)

    return logger_sys, logger_perf, logger_rf, logger_err

logger_sys, logger_perf, logger_rf, logger_err = setup_logging()

# Import PySide6 and pyqtgraph with graceful error reporting
PYSIDE_AVAILABLE = False
PYQTGRAPH_AVAILABLE = False

try:
    from PySide6.QtWidgets import (QApplication, QMainWindow, QWidget, QVBoxLayout, 
                                 QHBoxLayout, QGridLayout, QLabel, QSlider, QPushButton, 
                                 QComboBox, QStatusBar, QTabWidget, QTextEdit)
    from PySide6.QtCore import QThread, Signal, Slot, QTimer, Qt
    from PySide6.QtGui import QFont, QIcon, QPalette, QColor
    PYSIDE_AVAILABLE = True
except ImportError as e:
    logger_err.error(f"PySide6 (Qt6) import failed: {str(e)}")
    print("Error: PySide6 (Qt6) is required to run the GUI. Install it with: pip3 install PySide6")

try:
    import pyqtgraph as pg
    PYQTGRAPH_AVAILABLE = True
except ImportError as e:
    logger_err.error(f"pyqtgraph import failed: {str(e)}")
    print("Error: pyqtgraph is required for real-time plotting. Install it with: pip3 install pyqtgraph")

# Import local modules
try:
    from sdr_receiver import SdrReceiver
    from performance_monitor import PerformanceTracker
    from device_detector import SdrDeviceDetector
except ImportError:
    # Handle if run directly or as a module
    from rfmonitor_src.sdr_receiver import SdrReceiver
    from rfmonitor_src.performance_monitor import PerformanceTracker
    from rfmonitor_src.device_detector import SdrDeviceDetector


class SdrWorker(QThread):
    """
    Background worker thread that streams high-rate raw IQ samples from the SDR,
    performs DSP calculations (Windowing, Fast Fourier Transform, Power Calibration),
    and sends frequency data directly to the UI thread via Qt Signals.
    """
    data_ready = Signal(np.ndarray, float)  # Emits PSD array (dBm) and current center frequency
    hardware_status = Signal(bool, str)     # Emits connection state and message

    def __init__(self, sdr_receiver: SdrReceiver, fft_size=2048):
        super().__init__()
        self.sdr = sdr_receiver
        self.fft_size = fft_size
        self.running = True
        self.window = np.blackman(self.fft_size)  # Blackman window to prevent spectral leakage
        
    def run(self):
        logger_sys.info("DSP background worker thread started.")
        last_hotplug_check = time.time()
        was_connected = self.sdr.sdr is not None
        
        while self.running:
            # Perform periodic hotplug check (every 2 seconds)
            now = time.time()
            if now - last_hotplug_check > 2.0:
                last_hotplug_check = now
                has_hardware = self.sdr.recheck_hardware()
                if not was_connected and has_hardware:
                    was_connected = True
                    self.hardware_status.emit(True, "RTL-SDR dongle connected successfully on USB bus.")
                    logger_rf.info("Physical RTL-SDR dongle detected and initiated.")
                elif was_connected and not has_hardware:
                    was_connected = False
                    self.hardware_status.emit(False, "RTL-SDR hardware unplugged or disconnected.")
                    logger_err.error("RTL-SDR hardware disconnected unexpectedly.")

            try:
                # Read raw IQ complex values (I = real, Q = imag)
                iq_samples = self.sdr.read_samples(self.fft_size)
                
                # Perform DSP: apply windowing function to reduce spectral leakage
                windowed_samples = iq_samples * self.window
                
                # Calculate FFT
                fft_output = np.fft.fft(windowed_samples)
                fft_shifted = np.fft.fftshift(fft_output)  # Align zero-frequency component to center
                
                # Compute absolute magnitude squared, convert to relative Power Spectral Density (dB)
                psd = 10 * np.log10(np.abs(fft_shifted) ** 2 + 1e-15)
                
                # Scale signal slightly for graphical headroom
                psd_normalized = psd - 10 * np.log10(self.fft_size)
                
                # Emit result safely to PySide GUI Thread
                self.data_ready.emit(psd_normalized, self.sdr.center_freq)
            except Exception as e:
                # Only log read issues if we thought we were connected to prevent spam
                if was_connected:
                    logger_err.error(f"Error in DSP calculation loop: {str(e)}")
                    was_connected = False
                    self.hardware_status.emit(False, "RTL-SDR signal acquisition failure. Device reset required.")
                time.sleep(0.2)

    def stop(self):
        self.running = False
        self.wait()


class MainWindow(QMainWindow):
    """
    The main GUI Window matching Kali Linux 2026 requirements:
    Responsive 60FPS UI, Dark Cyber Styling, real-time waterfall and FFT spectrum.
    """

    def __init__(self, sdr: SdrReceiver, tracker: PerformanceTracker):
        super().__init__()
        self.sdr = sdr
        self.tracker = tracker
        
        self.fft_size = 2048
        self.fps_counter = 0
        self.last_fps_time = time.time()
        self.current_fps = 0.0
        
        self.init_ui()
        
        # Instantiate and start the DSP processor thread
        self.worker = SdrWorker(self.sdr, self.fft_size)
        self.worker.data_ready.connect(self.update_charts)
        self.worker.hardware_status.connect(self.handle_hardware_notification)
        self.worker.start()

        # Timer for telemetry stats update
        self.stats_timer = QTimer(self)
        self.stats_timer.timeout.connect(self.update_telemetry)
        self.stats_timer.start(1000)  # Refresh performance numbers every 1s

    def init_ui(self):
        self.setWindowTitle("Kali Linux 2026 - RF Monitor (librtlsdr / Qt6)")
        self.resize(1150, 780)
        self.setup_dark_theme()

        # Main layouts
        central_widget = QWidget()
        self.setCentralWidget(central_widget)
        main_layout = QHBoxLayout(central_widget)
        
        # Left Panel (Controls & Parameters)
        left_panel = QVBoxLayout()
        left_panel.setContentsMargins(10, 10, 10, 10)
        left_panel.addWidget(self.create_control_card())
        left_panel.addWidget(self.create_diagnostic_card())
        left_panel.addStretch()
        
        # Right Panel (Charts & Logs)
        right_panel = QVBoxLayout()
        
        # Plot container
        plot_container = QVBoxLayout()
        if PYQTGRAPH_AVAILABLE:
            # Spectrum chart
            self.spectrum_plot = pg.PlotWidget(title="Power Spectral Density (PSD)")
            self.spectrum_plot.setYRange(-90, 10)
            self.spectrum_plot.setLabel('left', 'Relative Power', units='dBm')
            self.spectrum_plot.setLabel('bottom', 'Frequency Offset', units='MHz')
            self.spectrum_plot.showGrid(x=True, y=True, alpha=0.3)
            self.curve = self.spectrum_plot.plot(pen=pg.mkPen('#ff3333', width=1.5))
            
            # Waterfall item
            self.waterfall_plot = pg.PlotWidget(title="Real-Time Spectrogram (Waterfall)")
            self.waterfall_image = pg.ImageItem()
            self.waterfall_plot.addItem(self.waterfall_image)
            
            # Waterfall circular buffer setup (e.g. historical log of 150 spectral lines)
            self.waterfall_rows = 150
            self.waterfall_buffer = np.ones((self.waterfall_rows, self.fft_size)) * -90
            
            # Configure custom color lookup map (Dark Indigo/Blue -> Red/White)
            cmap = pg.colormap.get('plasma')
            self.waterfall_image.setLookupTable(cmap.getLookupTable(0.0, 1.0, 256))
            
            plot_container.addWidget(self.spectrum_plot, stretch=3)
            plot_container.addWidget(self.waterfall_plot, stretch=2)
        else:
            fallback_lbl = QLabel("PyQtGraph not available. Install to view graphics.")
            fallback_lbl.setAlignment(Qt.AlignCenter)
            plot_container.addWidget(fallback_lbl)

        # Tab Console for Log output
        tabs = QTabWidget()
        self.log_console = QTextEdit()
        self.log_console.setReadOnly(True)
        self.log_console.setFont(QFont("JetBrains Mono", 10))
        self.log_console.append("[SYSTEM] Interface compiled under Qt6. Waiting for hardware pipeline...")
        tabs.addTab(self.log_console, "System Logs")
        
        right_panel.addLayout(plot_container, stretch=4)
        right_panel.addWidget(tabs, stretch=1)
        
        main_layout.addLayout(left_panel, stretch=1)
        main_layout.addLayout(right_panel, stretch=3)

        # Status Bar / Telemetry Metrics
        self.status_bar = QStatusBar()
        self.setStatusBar(self.status_bar)
        
        self.status_lbl = QLabel("HW Status: Initializing...")
        self.telemetry_lbl = QLabel("FPS: 0 | CPU: 0% | RAM: 0 MB | GPU: ON")
        self.status_bar.addWidget(self.status_lbl, stretch=1)
        self.status_bar.addPermanentWidget(self.telemetry_lbl, stretch=1)

    def setup_dark_theme(self):
        """Sets up a highly-polished Kali Red & Charcoal design system."""
        palette = QPalette()
        palette.setColor(QPalette.Window, QColor("#121417"))
        palette.setColor(QPalette.WindowText, QColor("#eaeaea"))
        palette.setColor(QPalette.Base, QColor("#1a1d22"))
        palette.setColor(QPalette.AlternateBase, QColor("#22272e"))
        palette.setColor(QPalette.ToolTipBase, QColor("#ffffff"))
        palette.setColor(QPalette.ToolTipText, QColor("#ffffff"))
        palette.setColor(QPalette.Text, QColor("#ffffff"))
        palette.setColor(QPalette.Button, QColor("#242a32"))
        palette.setColor(QPalette.ButtonText, QColor("#ffffff"))
        palette.setColor(QPalette.Highlight, QColor("#ff3333"))
        palette.setColor(QPalette.HighlightedText, QColor("#ffffff"))
        self.setPalette(palette)
        
        self.setStyleSheet("""
            QMainWindow { background-color: #121417; }
            QLabel { font-family: 'Inter', 'Segoe UI', sans-serif; font-size: 11pt; color: #cbd5e1; }
            QPushButton { 
                background-color: #331515; border: 1px solid #ff3333; 
                padding: 6px 12px; border-radius: 4px; font-weight: bold; color: #fecaca;
            }
            QPushButton:hover { background-color: #581c1c; }
            QSlider::groove:horizontal { border: 1px solid #334155; height: 8px; background: #1e293b; border-radius: 4px; }
            QSlider::handle:horizontal { background: #ff3333; width: 16px; margin: -4px 0; border-radius: 8px; }
            QComboBox { background-color: #1a1d22; border: 1px solid #334155; border-radius: 4px; padding: 4px; color: white; }
            QTabWidget::pane { border: 1px solid #334155; background: #1a1d22; }
            QTabBar::tab { background: #242a32; padding: 6px 12px; border-top-left-radius: 4px; border-top-right-radius: 4px; }
            QTabBar::tab:selected { background: #331515; border: 1px solid #ff3333; border-bottom: none; }
        """)

    def create_control_card(self) -> QWidget:
        widget = QWidget()
        layout = QVBoxLayout(widget)
        
        header = QLabel("RECEIVER HARDWARE")
        header.setFont(QFont("Inter", 12, QFont.Bold))
        header.setStyleSheet("color: #ff3333; margin-bottom: 8px;")
        layout.addWidget(header)

        # Center Frequency Tuning
        layout.addWidget(QLabel("Tuning Center Frequency (Hz):"))
        self.freq_combo = QComboBox()
        self.freq_combo.addItems(["98.0 MHz (FM Radio)", "120.5 MHz (Airband)", "446.0 MHz (Walkie-Talkie)", "935.0 MHz (GSM Base)"])
        self.freq_combo.currentIndexChanged.connect(self.change_preset_frequency)
        layout.addWidget(self.freq_combo)
        
        # Gain Slider
        layout.addWidget(QLabel("RF Gain (dB):"))
        self.gain_slider = QSlider(Qt.Horizontal)
        self.gain_slider.setRange(0, 50)
        self.gain_slider.setValue(20)
        self.gain_slider.valueChanged.connect(self.change_gain)
        layout.addWidget(self.gain_slider)
        
        # Sample Rate Combo
        layout.addWidget(QLabel("Sample Rate (S/s):"))
        self.rate_combo = QComboBox()
        self.rate_combo.addItems(["2.40 MSPS", "1.02 MSPS", "0.25 MSPS"])
        self.rate_combo.currentIndexChanged.connect(self.change_sample_rate)
        layout.addWidget(self.rate_combo)

        # Bias Tee Toggle
        self.bias_btn = QPushButton("Enable 4.5V Bias-Tee")
        self.bias_btn.setCheckable(True)
        self.bias_btn.clicked.connect(self.toggle_bias_t)
        layout.addWidget(self.bias_btn)

        return widget

    def create_diagnostic_card(self) -> QWidget:
        widget = QWidget()
        layout = QVBoxLayout(widget)
        
        header = QLabel("KALI DIAGNOSTICS")
        header.setFont(QFont("Inter", 12, QFont.Bold))
        header.setStyleSheet("color: #ff3333; margin-top: 10px; margin-bottom: 8px;")
        layout.addWidget(header)
        
        self.diag_lbl = QLabel("Running system verification...")
        self.diag_lbl.setWordWrap(True)
        self.diag_lbl.setStyleSheet("font-family: 'JetBrains Mono'; font-size: 9pt; color: #a1a1aa;")
        layout.addWidget(self.diag_lbl)
        
        # Quick-trigger check
        run_btn = QPushButton("Scan USB & SDR Bus")
        run_btn.clicked.connect(self.run_diagnostics)
        layout.addWidget(run_btn)
        
        return widget

    @Slot(np.ndarray, float)
    def update_charts(self, psd_data: np.ndarray, current_freq: float):
        # Calculate true render FPS
        self.fps_counter += 1
        now = time.time()
        if now - self.last_fps_time >= 1.0:
            self.current_fps = self.fps_counter / (now - self.last_fps_time)
            self.fps_counter = 0
            self.last_fps_time = now

        if PYQTGRAPH_AVAILABLE:
            # Update line chart with absolute spacing matching frequency bounds
            f_offset = np.linspace(-self.sdr.sample_rate / 2e6, self.sdr.sample_rate / 2e6, len(psd_data))
            self.curve.setData(f_offset, psd_data)
            
            # Roll waterfall buffer & draw visualizer row
            self.waterfall_buffer = np.roll(self.waterfall_buffer, -1, axis=0)
            self.waterfall_buffer[-1, :] = psd_data
            
            # Scale visual bounds
            self.waterfall_image.setImage(self.waterfall_buffer.T, autoLevels=False)
            self.waterfall_image.setRect(f_offset[0], 0, f_offset[-1] - f_offset[0], self.waterfall_rows)

    @Slot()
    def update_telemetry(self):
        """Updates statusbar indicators with actual runtime performance."""
        cpu = self.tracker.get_cpu_usage()
        ram = self.tracker.get_ram_usage_mb()
        gpu = "ON" if self.tracker.get_gpu_status() else "OFF"
        
        # Update labels safely
        self.telemetry_lbl.setText(f"FPS: {self.current_fps:.1f} | CPU: {cpu:.1f}% | RAM: {ram:.1f} MB | GPU: {gpu}")
        
        # Log periodically to performance log file
        logger_perf.info(f"Telemetry Status: Redraw-Rate={self.current_fps:.2f}fps, ProcCPU={cpu:.2f}%, ProcRAM={ram:.2f}MB, GPUActive={gpu}")

    @Slot(bool, str)
    def handle_hardware_notification(self, state: bool, message: str):
        """Handles background notifications emitted by SDR worker regarding USB hotplugging."""
        is_connected = self.sdr.sdr is not None
        self.status_lbl.setText(f"HW Status: {'PHYSICAL SDR' if is_connected else 'DISCONNECTED'}")
        color = "#10b981" if is_connected else "#ef4444"
        self.status_lbl.setStyleSheet(f"color: {color}; font-weight: bold;")
        self.log_console.append(f"[{'SDR' if state else 'WARNING'}] {message}")

    def run_diagnostics(self):
        """Runs the complete suite of system-level CLI diagnostics and logs them."""
        try:
            detector = SdrDeviceDetector()
            report = detector.get_system_diagnostic_report()
            devices = detector.enumerate_all_devices()
        except Exception as e:
            self.log_console.append(f"[ERROR] Failed to run diagnostics: {str(e)}")
            logger_err.error(f"Failed to run diagnostics: {str(e)}")
            return

        log_text = "[DIAGNOSTICS] Starting Hardware & OS Integration Check:\n"
        log_text += f"  - OS/Kernel: {report['operating_system']} {report['kernel_version']} ({report['architecture']})\n"
        log_text += f"  - Python Version: {report['python_version']}\n"
        log_text += f"  - librtlsdr C Driver: {report['librtlsdr_version']}\n"
        log_text += f"  - pyrtlsdr Bindings: {report['pyrtlsdr_version']}\n"
        log_text += f"  - Driver Conflict State: {'CRITICAL CONFLICT' if report['driver_conflict'] else 'OK (Blacklisted/Inactive)'}\n"
        log_text += f"  - Driver Msg: {report['driver_message']}\n"
        log_text += f"  - USB Permissions: {'OK' if report['permission_ok'] else 'DENIED'}\n"
        log_text += f"  - Permission Msg: {report['permission_message']}\n"
        log_text += f"  - Connected SDR count: {report['rtl_device_count']}\n"
        
        if report["usb_devices"]:
            log_text += "  - Active USB Nodes on Bus:\n"
            for node in report["usb_devices"][:5]:
                log_text += f"    * {node}\n"

        if devices:
            log_text += "  - Connected RTL-SDR hardware details:\n"
            for d in devices:
                log_text += f"    * Index {d['index']}: {d['name']} (S/N: {d['serial']}) | Status: {d['status']}\n"
                if d['error_detail']:
                    log_text += f"      Error: {d['error_detail']}\n"

        self.log_console.append(log_text)
        
        # UI updates based on results
        if report['rtl_device_count'] == 0:
            self.diag_lbl.setText("⚠ No SDR devices found. Please check USB connection.")
            self.diag_lbl.setStyleSheet("color: #fca5a5;")
        elif report['driver_conflict']:
            self.diag_lbl.setText("⚠ Kernel driver conflict detected! Blacklist dvb_usb_rtl28xxu.")
            self.diag_lbl.setStyleSheet("color: #f87171;")
        elif not report['permission_ok']:
            self.diag_lbl.setText("⚠ USB Permissions denied! Install udev rules and replug.")
            self.diag_lbl.setStyleSheet("color: #fbbf24;")
        else:
            active_names = ", ".join([d['name'] for d in devices])
            self.diag_lbl.setText(f"✓ Ready: {len(devices)} device(s) detected ({active_names})")
            self.diag_lbl.setStyleSheet("color: #4ade80;")

    def change_preset_frequency(self, index):
        presets = [98.0e6, 120.5e6, 446.0e6, 935.0e6]
        freq = presets[index]
        self.sdr.set_center_freq(freq)
        self.log_console.append(f"[TUNER] Recalibrated PLL local oscillator to {freq/1e6:.1f} MHz")
        logger_rf.info(f"Tuner Center Frequency retuned to {freq} Hz")

    def change_gain(self, value):
        # Scale 0-50 to appropriate gain db settings or auto
        if value == 0:
            self.sdr.set_gain('auto')
            self.log_console.append("[TUNER] Switched LNA stage to automatic gain control (AGC)")
            logger_rf.info("Tuner gain mode switched to Automatic AGC")
        else:
            self.sdr.set_gain(float(value))
            self.log_console.append(f"[TUNER] Static RF amplifier state set to {value} dB")
            logger_rf.info(f"Tuner gain level modified to {value} dB")

    def change_sample_rate(self, index):
        rates = [2.4e6, 1.024e6, 0.25e6]
        rate = rates[index]
        self.sdr.set_sample_rate(rate)
        self.log_console.append(f"[SDR] Baseband decimation sample rate altered to {rate/1e6:.2f} MSPS")
        logger_sys.info(f"IQ sample rate altered to {rate} S/s")

    def toggle_bias_t(self, checked):
        self.sdr.set_bias_t(checked)
        if checked:
            self.bias_btn.setText("Disable 4.5V Bias-Tee (ACTIVE)")
            self.bias_btn.setStyleSheet("background-color: #ff3333; color: white;")
            self.log_console.append("[WARNING] 4.5V DC Bias-T is active. Verifying DC block filters...")
            logger_rf.warning("Bias-T 4.5V DC injection triggered.")
        else:
            self.bias_btn.setText("Enable 4.5V Bias-Tee")
            self.bias_btn.setStyleSheet("")
            self.log_console.append("[SDR] 4.5V DC feed deactivated.")
            logger_rf.info("Bias-T deactivated.")

    def closeEvent(self, event):
        """Saves config and stops thread upon window close."""
        self.worker.stop()
        self.sdr.close()
        logger_sys.info("Application shut down cleanly. Thread pools released.")
        event.accept()


def main():
    logger_sys.info("Initializing Kali Linux 2026 RF Monitor core engine...")
    app = QApplication(sys.argv)
    
    # Initialize Core SDR and performance subsystems
    sdr = SdrReceiver()
    tracker = PerformanceTracker()
    
    # Render Main Window
    window = MainWindow(sdr, tracker)
    window.show()
    
    sys.exit(app.exec())


if __name__ == "__main__":
    if not PYSIDE_AVAILABLE or not PYQTGRAPH_AVAILABLE:
        print("Required dependencies not met. Exiting core launcher.")
        sys.exit(1)
    main()
