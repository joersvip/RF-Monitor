"""
Unit tests for the SdrDeviceDetector class in rfmonitor_src/device_detector.py.
"""

import unittest
from unittest.mock import patch, MagicMock, mock_open
import sys
import os

# Adjust path to import local modules
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from device_detector import SdrDeviceDetector


class TestSdrDeviceDetector(unittest.TestCase):
    """
    Test suite verifying standard API behavior, driver scanning,
    permission checks, and ctypes loader wrappers.
    """

    def setUp(self) -> None:
        self.detector = SdrDeviceDetector()

    def test_get_device_count_no_lib(self) -> None:
        """Verifies device count returns 0 if librtlsdr is not present."""
        self.detector.librtlsdr = None
        self.assertEqual(self.detector.get_device_count(), 0)

    @patch('platform.system')
    def test_check_driver_conflict_non_linux(self, mock_system: MagicMock) -> None:
        """Checks that driver conflicts are skipped on non-Linux platforms."""
        mock_system.return_value = "Windows"
        conflict, msg = self.detector.check_driver_conflict()
        self.assertFalse(conflict)
        self.assertIn("Not running on Linux", msg)

    @patch('os.path.exists')
    @patch('platform.system')
    def test_check_driver_conflict_with_conflict(self, mock_system: MagicMock, mock_exists: MagicMock) -> None:
        """Tests detection when the blacklisted dvb_usb_rtl28xxu module is active."""
        mock_system.return_value = "Linux"
        mock_exists.return_value = True
        
        # Mock reading /proc/modules and finding the conflicting driver
        m_open = mock_open(read_data="dvb_usb_rtl28xxu 24576 0 - Live 0xffffffff\n")
        with patch('builtins.open', m_open):
            conflict, msg = self.detector.check_driver_conflict()
            self.assertTrue(conflict)
            self.assertIn("blacklist", msg.lower())

    @patch('os.path.exists')
    @patch('platform.system')
    def test_check_usb_permissions_rules_exist(self, mock_system: MagicMock, mock_exists: MagicMock) -> None:
        """Checks if permissions are verified when udev rules are present."""
        mock_system.return_value = "Linux"
        mock_exists.side_effect = lambda p: p in [
            "/etc/udev/rules.d/20-rtlsdr.rules",
            "/lib/udev/rules.d/60-librtlsdr0.rules"
        ]
        ok, msg = self.detector.check_usb_permissions()
        self.assertTrue(ok)
        self.assertIn("udev rules", msg)

    def test_get_device_details_no_lib(self) -> None:
        """Checks that device details degrade gracefully when librtlsdr is missing."""
        self.detector.librtlsdr = None
        details = self.detector.get_device_details(0)
        self.assertEqual(details["status"], "Driver Missing")
        self.assertEqual(details["index"], 0)


if __name__ == '__main__':
    unittest.main()
