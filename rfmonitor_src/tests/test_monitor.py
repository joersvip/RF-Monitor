"""
Unit and Integration Test Suite for Kali Linux 2026 RF Monitor.
Verifies SDR simulation layers, DSP sample formats, and performance metrics.
Run with: python3 -m unittest discover -s rfmonitor_src/tests/
"""

import unittest
import numpy as np
import os
import sys
from pathlib import Path

# Add source directory to Python path to ensure local imports find them
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

try:
    from sdr_receiver import SdrReceiver
    from performance_monitor import PerformanceTracker
except ImportError:
    from rfmonitor_src.sdr_receiver import SdrReceiver
    from rfmonitor_src.performance_monitor import PerformanceTracker


class TestSdrReceiver(unittest.TestCase):
    """Verifies that the SDR hardware abstraction and DSP simulation layer function correctly."""

    def setUp(self):
        self.sdr = SdrReceiver(
            sample_rate=2.4e6, 
            center_freq=98.0e6, 
            gain='auto', 
            bandwidth=2.4e6
        )

    def tearDown(self):
        self.sdr.close()

    def test_initialization(self):
        """Validates baseline SDR parameters after bootstrap."""
        self.assertEqual(self.sdr.sample_rate, 2.4e6)
        self.assertEqual(self.sdr.center_freq, 98.0e6)
        self.assertEqual(self.sdr.gain, 'auto')
        self.assertEqual(self.sdr.bandwidth, 2.4e6)
        self.assertFalse(self.sdr.bias_t)

    def test_setters(self):
        """Ensures setters update internal target registers."""
        self.sdr.set_center_freq(102.1e6)
        self.assertEqual(self.sdr.center_freq, 102.1e6)

        self.sdr.set_sample_rate(1.024e6)
        self.assertEqual(self.sdr.sample_rate, 1.024e6)

        self.sdr.set_gain(42.0)
        self.assertEqual(self.sdr.gain, 42.0)

        self.sdr.set_bandwidth(1.5e6)
        self.assertEqual(self.sdr.bandwidth, 1.5e6)

        self.sdr.set_bias_t(True)
        self.assertTrue(self.sdr.bias_t)

    def test_read_samples_format(self):
        """Verifies that complex IQ sample buffers meet format and size expectations."""
        if self.sdr.sdr is None:
            self.skipTest("No physical RTL-SDR hardware connected. Skipping hardware test.")
        num_samples = 1024
        samples = self.sdr.read_samples(num_samples)
        
        # Verify shape
        self.assertEqual(len(samples), num_samples)
        
        # Verify type is complex numbers
        self.assertTrue(np.iscomplexobj(samples))
        
        # Verify standard precision complex data type
        self.assertEqual(samples.dtype, np.complex64)

    def test_simulation_coherence(self):
        """Ensures actual hardware samples are bounded and valid."""
        if self.sdr.sdr is None:
            self.skipTest("No physical RTL-SDR hardware connected. Skipping hardware test.")
        samples = self.sdr.read_samples(2048)
        mean_power = np.mean(np.abs(samples) ** 2)
        
        # Mean power should not be zero, infinity, or nan
        self.assertTrue(mean_power > 0)
        self.assertFalse(np.isnan(mean_power))
        self.assertFalse(np.isinf(mean_power))


class TestPerformanceTracker(unittest.TestCase):
    """Verifies that the performance monitor tracks telemetry reliably without overhead."""

    def setUp(self):
        self.tracker = PerformanceTracker()

    def test_cpu_usage_reading(self):
        """Checks if process CPU returns a valid percentage range."""
        cpu = self.tracker.get_cpu_usage()
        self.assertIsInstance(cpu, float)
        self.assertTrue(0.0 <= cpu <= 100.0)

    def test_ram_usage_reading(self):
        """Checks if memory RSS returns a realistic memory footprint."""
        ram = self.tracker.get_ram_usage_mb()
        self.assertIsInstance(ram, float)
        # Process memory must be positive
        self.assertTrue(ram > 0.0)

    def test_gpu_acceleration_boolean(self):
        """Checks if GPU state returns a boolean value."""
        gpu = self.tracker.get_gpu_status()
        self.assertIsInstance(gpu, bool)

    def test_driver_check_keys(self):
        """Ensures directory / driver scan maps all mandatory shell commands."""
        drivers = self.tracker.check_system_drivers()
        mandatory_keys = [
            "rtl_test", 
            "lsusb_found", 
            "rtl_eeprom", 
            "rtl_biast", 
            "librtlsdr_installed"
        ]
        for key in mandatory_keys:
            self.assertIn(key, drivers)
            self.assertIsInstance(drivers[key], bool)


if __name__ == "__main__":
    unittest.main()
