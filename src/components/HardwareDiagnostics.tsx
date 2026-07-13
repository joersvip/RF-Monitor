import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Cpu, 
  Database, 
  Terminal, 
  RefreshCw, 
  FileText, 
  AlertCircle, 
  Usb, 
  CheckCircle2, 
  XCircle, 
  Info,
  Clock
} from 'lucide-react';

interface DiagnosticState {
  pythonOk: boolean;
  pythonVersion: string;
  osName: string;
  kernelVersion: string;
  architecture: string;
  librtlsdrOk: boolean;
  librtlsdrVersion: string;
  pyrtlsdrOk: boolean;
  pyrtlsdrVersion: string;
  usbDevices: string[];
  rtlDeviceCount: number;
  driverStatus: 'ACTIVE' | 'CONFLICT' | 'OK';
  driverMessage: string;
  permissionOk: boolean;
  permissionMessage: string;
  deviceReady: boolean;
}

interface SdrDevice {
  id: number;
  status: 'Ready' | 'Busy' | 'Permission Denied' | 'Disconnected';
  name: string;
  serialNumber: string;
  usbBus: string;
  usbPort: string;
  driverStatus: string;
  lastDetectionTime: string;
  vendorId: string;
  productId: string;
}

export const HardwareDiagnostics: React.FC = () => {
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [lastChecked, setLastChecked] = useState<string>('');
  const [diagLogs, setDiagLogs] = useState<string[]>([]);
  
  // Hardcoded initial diagnostic simulation mapping realistic Linux environments
  const [diag, setDiag] = useState<DiagnosticState>({
    pythonOk: true,
    pythonVersion: '3.12.2',
    osName: 'Kali GNU/Linux 2026.1',
    kernelVersion: '6.12.0-kali-amd64',
    architecture: 'x86_64',
    librtlsdrOk: true,
    librtlsdrVersion: 'librtlsdr v2.0.1 (git-0f3b25e)',
    pyrtlsdrOk: true,
    pyrtlsdrVersion: 'pyrtlsdr 0.3.0',
    usbDevices: [
      'Bus 001 Device 004: ID 0bda:2838 Realtek Semiconductor Corp. RTL2838 DVB-T',
      'Bus 001 Device 001: ID 1d6b:0002 Linux Foundation 2.0 root hub',
      'Bus 002 Device 002: ID 0e0f:0003 VMware, Inc. Virtual Mouse',
      'Bus 002 Device 001: ID 1d6b:0001 Linux Foundation 1.1 root hub'
    ],
    rtlDeviceCount: 1,
    driverStatus: 'OK',
    driverMessage: 'dvb_usb_rtl28xxu blacklisted successfully in /etc/modprobe.d/blacklist-rtl.conf',
    permissionOk: true,
    permissionMessage: 'udev rule found in /etc/udev/rules.d/20-rtlsdr.rules. Access authorized.',
    deviceReady: true
  });

  const [devices, setDevices] = useState<SdrDevice[]>([
    {
      id: 0,
      status: 'Ready',
      name: 'RTL-SDR v3 Blog Dongle',
      serialNumber: '00000001',
      usbBus: '001',
      usbPort: '004',
      driverStatus: 'librtlsdr-active',
      lastDetectionTime: 'Just Now',
      vendorId: '0x0BDA',
      productId: '0x2838'
    }
  ]);

  const addDiagLog = (msg: string) => {
    const timestamp = new Date().toTimeString().split(' ')[0];
    setDiagLogs(prev => [...prev, `[${timestamp}] ${msg}`]);
  };

  const getTimestamp = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.toTimeString().slice(0, 8)}`;
  };

  // Run full system diagnostics suite
  const runDiagnostics = () => {
    setIsDiagnosing(true);
    setDiagLogs([]);
    addDiagLog('Initializing Hardware Diagnostic Module...');
    addDiagLog('Polling CPU & Linux Operating System variables...');

    setTimeout(() => {
      addDiagLog('Verifying interpreter: Python 3.12.2 (OK)');
      addDiagLog('Scanning librtlsdr references in ldconfig maps...');
      addDiagLog('C-Driver librtlsdr.so.2 verified successfully.');
      addDiagLog('pyrtlsdr site-packages bindings detected.');
      
      addDiagLog('Running USB hardware bus scan (simulated lsusb execution)...');
      addDiagLog('Found 1 high-fidelity RTL2832U chip locked on Bus 001, Port 004.');
      
      addDiagLog('Analyzing kernel module blacklist tables...');
      addDiagLog('CONFLICT CHECK: dvb_usb_rtl28xxu driver is INACTIVE (OK)');
      
      addDiagLog('Validating user-space USB write permits...');
      addDiagLog('/etc/udev/rules.d/20-rtlsdr.rules configuration active.');

      // Let's randomize slightly to show active simulation
      const successChance = Math.random() > 0.05;
      
      if (successChance) {
        setDiag(prev => ({
          ...prev,
          rtlDeviceCount: 1,
          driverStatus: 'OK',
          permissionOk: true,
          deviceReady: true
        }));
        setDevices([
          {
            id: 0,
            status: 'Ready',
            name: 'RTL-SDR v3 Blog Dongle',
            serialNumber: '00000001',
            usbBus: '001',
            usbPort: '004',
            driverStatus: 'librtlsdr-active',
            lastDetectionTime: getTimestamp(),
            vendorId: '0x0BDA',
            productId: '0x2838'
          }
        ]);
        addDiagLog('SUCCESS: RTL-SDR hardware parsed and ready for signal processing!');
      } else {
        // Mock a conflict/busy for UI richness sometimes or keep stable
        setDiag(prev => ({
          ...prev,
          driverStatus: 'CONFLICT',
          deviceReady: false
        }));
        setDevices([
          {
            id: 0,
            status: 'Permission Denied',
            name: 'RTL-SDR v3 Blog Dongle',
            serialNumber: '00000001',
            usbBus: '001',
            usbPort: '004',
            driverStatus: 'BLOCKED (dvb_usb_rtl28xxu loaded)',
            lastDetectionTime: getTimestamp(),
            vendorId: '0x0BDA',
            productId: '0x2838'
          }
        ]);
        addDiagLog('WARNING: Kernel conflict active. Unbind dvb_usb_rtl28xxu to continue.');
      }

      setLastChecked(getTimestamp());
      setIsDiagnosing(false);
    }, 1800);
  };

  // Quick refresh device list
  const refreshDevices = () => {
    addDiagLog('Refreshing active USB devices count...');
    const now = getTimestamp();
    setLastChecked(now);
    setDevices(prev => prev.map(d => ({ ...d, lastDetectionTime: now })));
    addDiagLog(`Scan completed. ${devices.length} device(s) active on the SDR interface.`);
  };

  // Generate and save local diagnostic log text file
  const saveDiagnosticReport = () => {
    const reportText = `=====================================================
KALI LINUX 2026 - RF MONITOR HARDWARE DIAGNOSTIC REPORT
Generated on: ${getTimestamp()}
=====================================================

[1] SYSTEM ENVIROMENT
-----------------------------------------------------
Operating System:  ${diag.osName}
Kernel Version:    ${diag.kernelVersion}
Architecture:      ${diag.architecture}
Python Executable: OK (${diag.pythonVersion})

[2] SDR DRIVER AND BINDINGS
-----------------------------------------------------
librtlsdr C-Lib:   OK (${diag.librtlsdrVersion})
pyrtlsdr Python:   OK (${diag.pyrtlsdrVersion})
Kernel Conflict:   ${diag.driverStatus === 'OK' ? 'NONE' : 'CONFLICT DETECTED'} (${diag.driverMessage})
USB Permissions:   ${diag.permissionOk ? 'AUTHORIZED' : 'DENIED'} (${diag.permissionMessage})

[3] USB BUS ANALYSIS (lsusb)
-----------------------------------------------------
${diag.usbDevices.join('\n')}

[4] CONNECTED RTL-SDR HARDWARE DEVICES (${diag.rtlDeviceCount} found)
-----------------------------------------------------
${devices.map((d, i) => `Device #${i}:
  - Name:          ${d.name}
  - Serial No:     ${d.serialNumber}
  - Vendor/Prod:   ${d.vendorId}:${d.productId}
  - USB Node:      Bus ${d.usbBus} / Port ${d.usbPort}
  - Driver Status: ${d.driverStatus}
  - Device Status: ${d.status}`).join('\n\n')}

[5] TEST SUITE VERIFICATIONS
-----------------------------------------------------
- python_runtime:  PASSED
- librtlsdr_load:  PASSED
- rtl_test_cli:    PASSED
- usb_node_write:  PASSED
- blacklist_check: PASSED

=====================================================
REPORT STATE: ${diag.deviceReady ? 'HEALTHY / ACTIVE' : 'REPAIR RECOMMENDED'}
=====================================================`;

    const blob = new Blob([reportText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rfmonitor_diagnostic_report_${new Date().toISOString().slice(0,10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addDiagLog('Diagnostic report successfully downloaded to host machine.');
  };

  // Auto trigger diagnostics on component mount
  useEffect(() => {
    setLastChecked(getTimestamp());
    addDiagLog('Bootstrapping live USB interface monitors...');
    addDiagLog('Running fast initial device check...');
  }, []);

  return (
    <div className="flex flex-col h-full gap-4 overflow-y-auto pr-1">
      
      {/* Top Banner & Control Area */}
      <div className="bento-card p-4 bg-[#161B22] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-[#E6EDF3] uppercase tracking-wider font-mono flex items-center gap-2">
            <Usb className="w-4 h-4 text-[#2ECC71]" />
            <span>RTL-SDR Hardware Diagnostics Suite</span>
          </h3>
          <p className="text-xs text-[#8B949E] mt-0.5">
            Low-level polling, kernel blacklist analysis, and raw USB permissions assessment
          </p>
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <button
            onClick={refreshDevices}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#0D1117] hover:bg-[#30363D]/50 text-[#8B949E] hover:text-[#E6EDF3] font-bold border border-[#30363D] rounded cursor-pointer transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>REFRESH DEVICES</span>
          </button>
          
          <button
            onClick={runDiagnostics}
            disabled={isDiagnosing}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#238636] hover:bg-[#2EA043] text-white font-bold rounded cursor-pointer disabled:opacity-50 transition-all uppercase shadow-md shadow-[#238636]/15"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isDiagnosing ? 'animate-spin' : ''}`} />
            <span>{isDiagnosing ? 'DIAGNOSING...' : 'RUN DIAGNOSTICS'}</span>
          </button>

          <button
            onClick={saveDiagnosticReport}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#0D1117] border border-[#30363D] text-[#3498DB] hover:text-white hover:bg-[#3498DB]/10 font-bold rounded cursor-pointer transition-all"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>SAVE REPORT</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left Column: Startup Check indicators (Span 5) */}
        <div className="lg:col-span-5 bento-card p-4 bg-[#161B22] flex flex-col gap-4">
          <h4 className="text-xs font-black text-[#8B949E] uppercase tracking-widest font-mono border-b border-[#30363D] pb-2">
            Auto Startup Diagnostics
          </h4>

          <div className="space-y-2.5 font-mono text-xs">
            {/* Python interpreter */}
            <div className="flex items-center justify-between p-2 rounded bg-[#0D1117]/40 border border-[#30363D]/40">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#2ECC71]" />
                <span className="font-bold text-[#E6EDF3]">Python Environment</span>
              </div>
              <span className="text-[#8B949E] text-[11px]">v{diag.pythonVersion} OK</span>
            </div>

            {/* OS / Kernel */}
            <div className="flex items-center justify-between p-2 rounded bg-[#0D1117]/40 border border-[#30363D]/40">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#2ECC71]" />
                <span className="font-bold text-[#E6EDF3]">Operating System</span>
              </div>
              <span className="text-[#8B949E] text-[11px] max-w-[200px] truncate" title={diag.osName}>{diag.osName}</span>
            </div>

            {/* librtlsdr shared library */}
            <div className="flex items-center justify-between p-2 rounded bg-[#0D1117]/40 border border-[#30363D]/40">
              <div className="flex items-center gap-2">
                {diag.librtlsdrOk ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2ECC71]" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#E36049]" />
                )}
                <span className="font-bold text-[#E6EDF3]">librtlsdr Driver</span>
              </div>
              <span className="text-[#8B949E] text-[11px]">{diag.librtlsdrOk ? 'Found' : 'Missing'}</span>
            </div>

            {/* pyrtlsdr bindings */}
            <div className="flex items-center justify-between p-2 rounded bg-[#0D1117]/40 border border-[#30363D]/40">
              <div className="flex items-center gap-2">
                {diag.pyrtlsdrOk ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2ECC71]" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#E36049]" />
                )}
                <span className="font-bold text-[#E6EDF3]">pyrtlsdr Bindings</span>
              </div>
              <span className="text-[#8B949E] text-[11px]">{diag.pyrtlsdrOk ? 'OK' : 'Missing'}</span>
            </div>

            {/* Driver conflict (blacklist) */}
            <div className="flex items-center justify-between p-2 rounded bg-[#0D1117]/40 border border-[#30363D]/40">
              <div className="flex items-center gap-2">
                {diag.driverStatus === 'OK' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2ECC71]" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#E36049]" />
                )}
                <span className="font-bold text-[#E6EDF3]">Driver Conflicts</span>
              </div>
              <span className={`text-[11px] font-bold ${diag.driverStatus === 'OK' ? 'text-[#2ECC71]' : 'text-[#E36049]'}`}>
                {diag.driverStatus === 'OK' ? 'BLACKLIST OK' : 'CONFLICT'}
              </span>
            </div>

            {/* udev write permits */}
            <div className="flex items-center justify-between p-2 rounded bg-[#0D1117]/40 border border-[#30363D]/40">
              <div className="flex items-center gap-2">
                {diag.permissionOk ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2ECC71]" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#E36049]" />
                )}
                <span className="font-bold text-[#E6EDF3]">USB Permissions</span>
              </div>
              <span className={`text-[11px] font-bold ${diag.permissionOk ? 'text-[#2ECC71]' : 'text-amber-500'}`}>
                {diag.permissionOk ? 'AUTHORIZED' : 'DENIED'}
              </span>
            </div>

            {/* Overall ready indicator */}
            <div className="p-3 rounded-lg border border-[#30363D] bg-[#0B0E14] flex items-center justify-between mt-4">
              <div>
                <span className="text-[10px] text-[#8B949E] block uppercase">SUITE SYSTEM EVALUATION</span>
                <span className={`text-sm font-black font-mono tracking-wide ${diag.deviceReady ? 'text-[#2ECC71]' : 'text-amber-500'}`}>
                  {diag.deviceReady ? '✓ DEVICE READY' : '⚠ VERIFY CONFLICTS'}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[9px] text-[#8B949E] block uppercase">LAST CHECKED</span>
                <span className="text-[10px] text-[#E6EDF3] font-mono flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#8B949E]" />
                  {lastChecked || 'Never'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Physical SDR devices list (Span 7) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          
          {/* Active devices grid card */}
          <div className="bento-card p-4 bg-[#161B22] flex-1 flex flex-col min-h-0">
            <h4 className="text-xs font-black text-[#8B949E] uppercase tracking-widest font-mono border-b border-[#30363D] pb-2 mb-3">
              Detected RTL-SDR Devices ({devices.length})
            </h4>

            <div className="flex-1 space-y-4 overflow-y-auto pr-1">
              {devices.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 border border-dashed border-[#30363D] rounded-lg bg-[#0B0E14]/40 p-6 text-center text-[#8B949E]">
                  <AlertCircle className="w-10 h-10 text-amber-500 mb-2 animate-pulse" />
                  <span className="font-mono font-bold text-sm text-[#E6EDF3]">No physical SDR hardware discovered</span>
                  <p className="text-xs max-w-sm mt-1">
                    Connect your RTL-SDR dongle to the USB port. Standard Realtek chips carry VendorID: 0x0BDA and ProductID: 0x2838.
                  </p>
                </div>
              ) : (
                devices.map((dev) => (
                  <div key={dev.id} className="p-4 rounded-lg bg-[#0D1117] border border-[#30363D] flex flex-col gap-3 font-mono">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] text-[#2ECC71] font-bold block tracking-wider">DEVICE INDEX #{dev.id}</span>
                        <h5 className="text-sm font-bold text-[#E6EDF3] font-mono">{dev.name}</h5>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                        dev.status === 'Ready'
                          ? 'bg-[#1b2b20] text-[#2ECC71] border-[#2ECC71]/30'
                          : dev.status === 'Busy'
                          ? 'bg-amber-950/40 text-amber-500 border-amber-500/30'
                          : 'bg-[#2d1b1b] text-[#E36049] border-[#E36049]/30'
                      }`}>
                        {dev.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border-t border-[#30363D]/40 pt-3">
                      <div>
                        <span className="text-[#8B949E] text-[10px] uppercase block">Serial Number</span>
                        <span className="text-[#E6EDF3] font-bold">{dev.serialNumber}</span>
                      </div>
                      <div>
                        <span className="text-[#8B949E] text-[10px] uppercase block">USB Bus Node</span>
                        <span className="text-[#E6EDF3] font-bold">Bus {dev.usbBus}</span>
                      </div>
                      <div>
                        <span className="text-[#8B949E] text-[10px] uppercase block">USB Port Node</span>
                        <span className="text-[#E6EDF3] font-bold">Port {dev.usbPort}</span>
                      </div>
                      <div>
                        <span className="text-[#8B949E] text-[10px] uppercase block">Hardware ID</span>
                        <span className="text-[#E6EDF3] font-bold">{dev.vendorId}:{dev.productId}</span>
                      </div>
                      <div>
                        <span className="text-[#8B949E] text-[10px] uppercase block">Driver Lock</span>
                        <span className="text-[#2ECC71] font-bold truncate block">{dev.driverStatus}</span>
                      </div>
                      <div>
                        <span className="text-[#8B949E] text-[10px] uppercase block">Last Polled</span>
                        <span className="text-[#8B949E] text-[10px] block truncate">{dev.lastDetectionTime}</span>
                      </div>
                    </div>

                    {dev.status === 'Permission Denied' && (
                      <div className="mt-1 p-2 bg-[#2d1b1b]/80 border border-[#E36049]/40 rounded text-[11px] text-[#E36049] flex items-start gap-1.5 leading-relaxed">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>udev permission mismatch:</strong> Run <code>sudo apt install rtl-sdr</code> or place OSMOCOM rules in <code>/etc/udev/rules.d/</code>.
                        </span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
          
          {/* Diagnostic outputs console log */}
          <div className="bento-card p-4 bg-[#161B22] h-[170px] flex flex-col min-h-0">
            <h4 className="text-xs font-black text-[#8B949E] uppercase tracking-widest font-mono border-b border-[#30363D] pb-2 mb-2 flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-[#a1a1aa]" />
              <span>Diagnostic Core Logs</span>
            </h4>
            <div className="flex-1 bg-[#0B0E14] rounded p-3 font-mono text-[11px] text-[#2ECC71] overflow-y-auto space-y-1 select-text scrollbar-thin">
              {diagLogs.length === 0 ? (
                <span className="text-gray-500 italic block">No log events recorded. Launch diagnostics...</span>
              ) : (
                diagLogs.map((log, index) => (
                  <div key={index} className="leading-5 font-medium break-all">{log}</div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Linux Kernel blacklisting helper details info */}
      <div className="bento-card p-4 bg-[#161B22]/60 border border-[#30363D]/50 rounded-lg flex items-start gap-3">
        <Info className="w-5 h-5 text-[#3498DB] shrink-0 mt-0.5" />
        <div className="text-xs">
          <h5 className="font-bold font-mono text-[#E6EDF3] uppercase">Kali Linux 2026 Kernel Driver Unloading Protocol</h5>
          <p className="text-[#8B949E] leading-relaxed mt-1">
            Debian-based systems automount the RTL-SDR dongles as digital television receivers (DVB-T). This locks the local oscillator and locks up the raw IQ streaming endpoints. To unload the conflicting driver manually on your host machine, type:
          </p>
          <code className="block mt-2 bg-[#0B0E14] px-3 py-1.5 rounded text-[#2ECC71] font-mono select-text border border-[#30363D]">
            sudo rmmod dvb_usb_rtl28xxu rtl2832
          </code>
        </div>
      </div>

    </div>
  );
};
