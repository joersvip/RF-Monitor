"""
SDR Receiver Module for Kali Linux 2026 RF Monitor.
Handles real-time interfacing with physical RTL-SDR dongles via pyrtlsdr.
Simulation mode and mock DSP synthesis have been completely removed for pure hardware deployment.
"""

import sys
import time
import math
import numpy as np

# Try to import pyrtlsdr
RTLSDR_AVAILABLE = False
try:
    from rtlsdr import RtlSdr
    RTLSDR_AVAILABLE = True
except ImportError:
    RtlSdr = None


class SdrReceiver:
    """
    Manages RTL-SDR configuration, sample acquisition, and automatic device hotplugging.
    Designed exclusively for physical hardware; simulation fallbacks are removed.
    """

    def __init__(self, sample_rate=2.4e6, center_freq=98.0e6, gain='auto', bandwidth=2.4e6, device_index=0):
        self.sample_rate = sample_rate
        self.center_freq = center_freq
        self.gain = gain
        self.bandwidth = bandwidth
        self.bias_t = False
        self.device_index = device_index
        
        self.sdr = None
        self.last_hardware_check = 0
        
        self.connect_hardware()

    def connect_hardware(self) -> bool:
        """
        Attempts to initialize the physical RTL-SDR hardware.
        Returns True if successful, False otherwise.
        """
        if not RTLSDR_AVAILABLE:
            self.sdr = None
            return False

        try:
            # RtlSdr(device_index) will throw an Exception if no dongle is plugged in or busy
            self.sdr = RtlSdr(device_index=self.device_index)
            self.sdr.sample_rate = self.sample_rate
            self.sdr.center_freq = self.center_freq
            self.sdr.gain = self.gain
            if hasattr(self.sdr, 'set_bandwidth'):
                self.sdr.set_bandwidth(self.bandwidth)
            
            return True
        except Exception as e:
            # Direct hardware initialization failed
            self.sdr = None
            return False

    def recheck_hardware(self) -> bool:
        """
        Scans for physical RTL-SDR devices on USB bus.
        Used to handle hardware re-connection / hot-plugging.
        """
        current_time = time.time()
        if current_time - self.last_hardware_check < 3.0:
            return self.sdr is not None  # Rate limit scans to every 3 seconds
        
        self.last_hardware_check = current_time
        if self.sdr is None:
            return self.connect_hardware()
        return True

    def set_center_freq(self, freq):
        """Sets receiver tuning frequency (in Hz)."""
        self.center_freq = freq
        if self.sdr:
            try:
                self.sdr.center_freq = freq
            except Exception as e:
                # Connection might have dropped
                self.close()

    def set_sample_rate(self, rate):
        """Sets SDR sampling rate (samples/sec)."""
        self.sample_rate = rate
        if self.sdr:
            try:
                self.sdr.sample_rate = rate
            except Exception as e:
                self.close()

    def set_gain(self, gain):
        """Sets tuner gain ('auto' or specific dB value)."""
        self.gain = gain
        if self.sdr:
            try:
                self.sdr.gain = gain
            except Exception as e:
                self.close()

    def set_bandwidth(self, bw):
        """Sets internal IF filters (in Hz)."""
        self.bandwidth = bw
        if self.sdr:
            try:
                if hasattr(self.sdr, 'set_bandwidth'):
                    self.sdr.set_bandwidth(bw)
            except Exception as e:
                self.close()

    def set_bias_t(self, state: bool):
        """Toggles 4.5V DC Bias-T for active LNA/antennas."""
        self.bias_t = state
        if self.sdr:
            try:
                if hasattr(self.sdr, 'set_bias_tee'):
                    self.sdr.set_bias_tee(state)
            except Exception as e:
                pass

    def read_samples(self, num_samples=1024) -> np.ndarray:
        """
        Acquires complex IQ samples from physical SDR.
        Throws a ConnectionError if hardware is not connected.
        """
        if self.sdr:
            try:
                samples = self.sdr.read_samples(num_samples)
                return np.asarray(samples, dtype=np.complex64)
            except Exception as e:
                self.close()  # Reset on physical read error
                raise ConnectionError("Physical RTL-SDR read error or hardware disconnected.") from e
        else:
            # Avoid high-frequency CPU spinning when disconnected
            time.sleep(0.1)
            raise ConnectionError("No physical RTL-SDR device connected.")

    def close(self):
        """Cleanly releases physical SDR device resources."""
        if self.sdr:
            try:
                self.sdr.close()
            except Exception:
                pass
            self.sdr = None

