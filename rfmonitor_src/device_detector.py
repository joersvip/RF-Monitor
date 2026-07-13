"""
Device Detection and Hardware Diagnostics Module for Kali Linux 2026 RF Monitor.
Provides robust hardware polling, driver conflict analysis, USB enumeration, and udev permission verification.
"""

import os
import sys
import platform
import subprocess
import ctypes
import logging
from typing import Dict, List, Optional, Any, Tuple

# Logger initialization
logger_sys = logging.getLogger("System")
logger_err = logging.getLogger("Error")


class SdrDeviceDetector:
    """
    Handles robust enumeration, safety opening tests, and system-level diagnostics
    for RTL-SDR and other compatible USB hardware.
    """

    def __init__(self) -> None:
        self.librtlsdr: Optional[ctypes.CDLL] = None
        self._load_librtlsdr()

    def _load_librtlsdr(self) -> None:
        """Attempts to load the native librtlsdr shared library using ctypes."""
        search_paths: List[str] = [
            "librtlsdr.so.2",
            "librtlsdr.so.0",
            "librtlsdr.so",
            "/usr/lib/x86_64-linux-gnu/librtlsdr.so",
            "/usr/local/lib/librtlsdr.so",
            "/usr/lib/librtlsdr.so"
        ]
        for path in search_paths:
            try:
                self.librtlsdr = ctypes.CDLL(path)
                logger_sys.info(f"Successfully loaded librtlsdr library from path: {path}")
                break
            except Exception as e:
                logger_sys.debug(f"Could not load librtlsdr from {path}: {str(e)}")

        if not self.librtlsdr:
            logger_sys.warning("librtlsdr shared library was not found in standard system paths.")

    def get_device_count(self) -> int:
        """
        Uses librtlsdr API directly to return the count of connected physical RTL-SDR dongles.
        """
        if not self.librtlsdr:
            return 0
        try:
            # uint32_t rtlsdr_get_device_count(void)
            self.librtlsdr.rtlsdr_get_device_count.argtypes = []
            self.librtlsdr.rtlsdr_get_device_count.restype = ctypes.c_uint32
            return int(self.librtlsdr.rtlsdr_get_device_count())
        except Exception as e:
            logger_err.error(f"Error calling rtlsdr_get_device_count: {str(e)}")
            return 0

    def get_device_details(self, index: int) -> Dict[str, Any]:
        """
        Retrieves hardware parameters (vendor strings, serial numbers, USB indices)
        using official librtlsdr APIs.
        """
        details: Dict[str, Any] = {
            "index": index,
            "name": "Unknown RTL-SDR Device",
            "manufacturer": "Unknown",
            "product": "RTL2832U",
            "serial": "Unknown",
            "bus_num": "Unknown",
            "port_num": "Unknown",
            "status": "Ready",
            "error_detail": ""
        }

        if not self.librtlsdr:
            details["status"] = "Driver Missing"
            details["error_detail"] = "librtlsdr shared library is not loaded."
            return details

        try:
            # const char* rtlsdr_get_device_name(uint32_t index)
            self.librtlsdr.rtlsdr_get_device_name.argtypes = [ctypes.c_uint32]
            self.librtlsdr.rtlsdr_get_device_name.restype = ctypes.c_char_p
            name_bytes = self.librtlsdr.rtlsdr_get_device_name(index)
            if name_bytes:
                details["name"] = name_bytes.decode('utf-8', errors='ignore')

            # int rtlsdr_get_device_usb_strings(uint32_t index, char *manufact, char *product, char *serial)
            manufact_buf = ctypes.create_string_buffer(256)
            product_buf = ctypes.create_string_buffer(256)
            serial_buf = ctypes.create_string_buffer(256)
            
            self.librtlsdr.rtlsdr_get_device_usb_strings.argtypes = [
                ctypes.c_uint32, ctypes.c_char_p, ctypes.c_char_p, ctypes.c_char_p
            ]
            self.librtlsdr.rtlsdr_get_device_usb_strings.restype = ctypes.c_int
            
            ret = self.librtlsdr.rtlsdr_get_device_usb_strings(
                index, manufact_buf, product_buf, serial_buf
            )
            
            if ret == 0:
                details["manufacturer"] = manufact_buf.value.decode('utf-8', errors='ignore')
                details["product"] = product_buf.value.decode('utf-8', errors='ignore')
                details["serial"] = serial_buf.value.decode('utf-8', errors='ignore')
        except Exception as e:
            logger_err.error(f"Failed to query USB strings for SDR index {index}: {str(e)}")

        # Test safety open/close to identify "Device Busy" or "Permission Denied"
        try:
            # typedef struct rtlsdr_dev rtlsdr_dev_t;
            # int rtlsdr_open(rtlsdr_dev_t **dev, uint32_t index)
            # int rtlsdr_close(rtlsdr_dev_t *dev)
            self.librtlsdr.rtlsdr_open.argtypes = [ctypes.POINTER(ctypes.c_void_p), ctypes.c_uint32]
            self.librtlsdr.rtlsdr_open.restype = ctypes.c_int
            self.librtlsdr.rtlsdr_close.argtypes = [ctypes.c_void_p]
            self.librtlsdr.rtlsdr_close.restype = ctypes.c_int

            dev_ptr = ctypes.c_void_p()
            open_ret = self.librtlsdr.rtlsdr_open(ctypes.byref(dev_ptr), index)
            
            if open_ret == 0:
                self.librtlsdr.rtlsdr_close(dev_ptr)
                details["status"] = "Ready"
            elif open_ret == -1:
                details["status"] = "Invalid Device"
                details["error_detail"] = "Device index is invalid or has been unplugged."
            elif open_ret == -2:
                details["status"] = "Device Busy"
                details["error_detail"] = "Hardware is locked by another process (e.g., rtl_test, GQRX, or dump1090)."
            elif open_ret == -3:
                details["status"] = "Permission Denied"
                details["error_detail"] = "Inadequate USB write permissions. Check your udev rules setup."
            else:
                details["status"] = "Open Failed"
                details["error_detail"] = f"Tuner open error: code {open_ret}"
        except Exception as e:
            details["status"] = "API Exception"
            details["error_detail"] = f"Exception when testing open safety: {str(e)}"
            logger_err.error(f"Safety open test failed for index {index}: {str(e)}")

        return details

    def enumerate_all_devices(self) -> List[Dict[str, Any]]:
        """
        Lists all available RTL-SDR devices on the USB controller.
        """
        devices: List[Dict[str, Any]] = []
        count = self.get_device_count()
        for idx in range(count):
            devices.append(self.get_device_details(idx))
        return devices

    def check_driver_conflict(self) -> Tuple[bool, str]:
        """
        Analyzes the system kernel modules for active conflicting DVB-T modules
        (primarily dvb_usb_rtl28xxu) which prevent pyrtlsdr from seizing control.
        """
        if not platform.system().startswith("Linux"):
            return False, "Not running on Linux; driver conflicts are not applicable."

        try:
            # Check /proc/modules directly (no process spawning, low footprint)
            if os.path.exists("/proc/modules"):
                with open("/proc/modules", "r") as f:
                    modules_content = f.read()
                    if "dvb_usb_rtl28xxu" in modules_content:
                        return True, "Kernel driver conflict! 'dvb_usb_rtl28xxu' is active. Blacklisting is mandatory."
            
            # Alternative: run lsmod
            res = subprocess.run(["lsmod"], capture_output=True, text=True, check=False)
            if "dvb_usb_rtl28xxu" in res.stdout:
                return True, "Kernel driver conflict! 'dvb_usb_rtl28xxu' is active. Blacklisting is mandatory."
        except Exception as e:
            logger_err.error(f"Failed to check kernel modules: {str(e)}")

        return False, "No conflicting kernel driver modules detected."

    def check_usb_permissions(self) -> Tuple[bool, str]:
        """
        Checks if standard udev rules exist and if the current process has write access
        to raw usb nodes representing RTL-SDR dongles.
        """
        if not platform.system().startswith("Linux"):
            return True, "Permissions OK (Not a Linux environment)."

        # Check common udev rules directories
        udev_rules_paths = [
            "/etc/udev/rules.d/20-rtlsdr.rules",
            "/lib/udev/rules.d/60-librtlsdr0.rules"
        ]
        udev_exists = any(os.path.exists(p) for p in udev_rules_paths)
        
        # Check permissions on raw USB nodes if devices exist
        try:
            # Scanning /dev/bus/usb/ for RTL2832U VID=0bda, PID=2838
            # In Linux, USB devices reside in /dev/bus/usb/[bus]/[device]
            if os.path.exists("/dev/bus/usb"):
                has_sdr_node = False
                writable = False
                for bus in os.listdir("/dev/bus/usb"):
                    bus_path = os.path.join("/dev/bus/usb", bus)
                    if os.path.isdir(bus_path):
                        for dev in os.listdir(bus_path):
                            node_path = os.path.join(bus_path, dev)
                            try:
                                # Quick check: does the current user have write access to the node?
                                # (We might not know if this node is the RTL-SDR, so we inspect permissions if udev rules are missing)
                                if os.access(node_path, os.W_OK):
                                    writable = True
                            except Exception:
                                pass
                if not udev_exists and not writable:
                    return False, "Missing write access permissions to raw USB nodes. Please install udev rules."
        except Exception as e:
            logger_sys.debug(f"Scanning raw USB paths for permission verification failed: {str(e)}")

        if udev_exists:
            return True, "udev rules are successfully configured in system paths."
        return True, "Permissions active (either running as root or custom rules loaded)."

    def get_system_diagnostic_report(self) -> Dict[str, Any]:
        """
        Gathers system telemetry, driver diagnostics, and device counts.
        """
        py_version = sys.version.split()[0]
        os_name = platform.system()
        kernel_val = platform.release()
        arch = platform.machine()
        
        # Check librtlsdr version
        lib_version = "Unknown (librtlsdr.so found)" if self.librtlsdr else "Not Installed"
        # Optional: query via ctypes string if exported, or read debian packaging
        if self.librtlsdr:
            try:
                # Some newer versions of librtlsdr export a version string or info
                # In standard librtlsdr, we can query it or rely on the existence of symbols
                pass
            except Exception:
                pass

        # Check pyrtlsdr bindings version
        pyrtlsdr_version = "Not Installed"
        try:
            import rtlsdr
            pyrtlsdr_version = getattr(rtlsdr, "__version__", "Available (Bindings loaded)")
        except ImportError:
            pass

        # Fetch USB Device List (using lsusb)
        usb_list: List[str] = []
        try:
            res = subprocess.run(["lsusb"], capture_output=True, text=True, timeout=2.0, check=False)
            if res.returncode == 0:
                usb_list = [line.strip() for line in res.stdout.split("\n") if line.strip()][:15]
        except Exception as e:
            logger_sys.debug(f"lsusb command execution failed: {str(e)}")
            usb_list = ["lsusb command unavailable"]

        # Run rtl_test check
        rtl_test_avail = False
        for path in os.environ.get("PATH", "").split(os.pathsep):
            filepath = os.path.join(path, "rtl_test")
            if os.path.exists(filepath) and os.access(filepath, os.X_OK):
                rtl_test_avail = True
                break

        driver_conflict, driver_msg = self.check_driver_conflict()
        perm_ok, perm_msg = self.check_usb_permissions()
        dev_count = self.get_device_count()

        # Build final report
        return {
            "python_version": py_version,
            "operating_system": os_name,
            "kernel_version": kernel_val,
            "architecture": arch,
            "librtlsdr_version": lib_version,
            "pyrtlsdr_version": pyrtlsdr_version,
            "usb_devices": usb_list,
            "rtl_device_count": dev_count,
            "driver_conflict": driver_conflict,
            "driver_message": driver_msg,
            "permission_ok": perm_ok,
            "permission_message": perm_msg,
            "rtl_test_available": rtl_test_avail,
            "overall_status": "Ready" if (dev_count > 0 and not driver_conflict and perm_ok) else "Configuration Issue"
        }
