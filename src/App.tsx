import React, { useState, useEffect } from 'react';
import { RfChannel, Telemetry, DependencyItem, LogEntry } from './types';
import { SdrSpectrumCanvas } from './components/SdrSpectrumCanvas';
import { DependencyChecks } from './components/DependencyChecks';
import { HardwareDiagnostics } from './components/HardwareDiagnostics';
import { LogConsole } from './components/LogConsole';
import { CodeViewer } from './components/CodeViewer';
import { ScannerControls } from './components/ScannerControls';
import { SigintConsole } from './components/SigintConsole';
import { sourceFiles } from './codeData';
import {
  Radio,
  Cpu,
  Shield,
  Activity,
  FileCode,
  Terminal,
  Database,
  Layers,
  HelpCircle,
  HardDrive,
  Copy,
  Sliders,
  ExternalLink,
  PlusCircle,
  Clock
} from 'lucide-react';

// Default simulated active radio bands (Demo signals)
const DEFAULT_SIMULATION_CHANNELS: RfChannel[] = [
  {
    name: '98.1 MHz FM Radio Broadcast',
    frequencyHz: 98100000,
    powerDb: -15,
    modulation: 'FM',
    description: 'High-power wideband FM commercial radio broadcast station',
    audioFreq: 330
  },
  {
    name: '97.5 MHz FM Radio Broadcast',
    frequencyHz: 97500000,
    powerDb: -22,
    modulation: 'FM',
    description: 'Local wideband FM commercial radio broadcast station',
    audioFreq: 512
  },
  {
    name: '120.5 MHz Aviation Tower AM',
    frequencyHz: 120500000,
    powerDb: -18,
    modulation: 'AM',
    description: 'VHF Air Traffic Control voice transmission channel (AM modulated)',
    audioFreq: 880
  },
  {
    name: '446.0 MHz PMR Walkie-Talkie',
    frequencyHz: 446000000,
    powerDb: -12,
    modulation: 'FM',
    description: 'Narrowband UHF PMR446 license-free walkie-talkie carrier',
    audioFreq: 1100
  },
  {
    name: '935.2 MHz GSM Cellular Tower',
    frequencyHz: 935200000,
    powerDb: -10,
    modulation: 'CW',
    description: 'GSM-900 base station continuous downlink beacon',
    audioFreq: 440
  }
];

// Initial status dependencies
const INITIAL_DEPENDENCIES: DependencyItem[] = [
  {
    name: 'Python Runtime',
    status: 'installed',
    category: 'System Core',
    versionRequired: '>=3.12.0',
    description: 'Core programming interpreter framework for modern Linux applications.',
    installCmd: 'sudo apt update && sudo apt install -y python3 python3-pip python3-venv',
    verifyCmd: 'python3 --version'
  },
  {
    name: 'PySide6 (Qt6 GUI)',
    status: 'installed',
    category: 'Python & Qt',
    versionRequired: '>=6.5.0',
    description: 'High-performance cross-platform GUI layout engine supporting hardware styling.',
    installCmd: 'sudo apt install -y python3-pyside6',
    verifyCmd: 'python3 -c "import PySide6; print(PySide6.__version__)"'
  },
  {
    name: 'librtlsdr (C drivers)',
    status: 'installed',
    category: 'SDR Subsystem',
    versionRequired: '>=0.6.0',
    description: 'Native Linux drivers that decode digital IQ baseband streams from RTL2832U USB chips.',
    installCmd: 'sudo apt install -y librtlsdr-dev rtl-sdr',
    verifyCmd: 'ldconfig -p | grep librtlsdr'
  },
  {
    name: 'pyrtlsdr (Python bindings)',
    status: 'installed',
    category: 'SDR Subsystem',
    versionRequired: '>=0.3.0',
    description: 'Python library wrapper connecting Python interpreters to native librtlsdr files.',
    installCmd: 'pip3 install pyrtlsdr',
    verifyCmd: 'python3 -c "import rtlsdr; print(\'pyrtlsdr OK\')"'
  },
  {
    name: 'NumPy Vector Library',
    status: 'installed',
    category: 'DSP Algorithms',
    versionRequired: '>=1.24.0',
    description: 'High-performance mathematical library processing rapid complex number transforms.',
    installCmd: 'sudo apt install -y python3-numpy',
    verifyCmd: 'python3 -c "import numpy as np; print(np.__version__)"'
  },
  {
    name: 'SciPy signal Library',
    status: 'installed',
    category: 'DSP Algorithms',
    versionRequired: '>=1.10.0',
    description: 'Handles DSP operations: filters, decimation, downsampling, and AM/FM demodulation.',
    installCmd: 'sudo apt install -y python3-scipy',
    verifyCmd: 'python3 -c "import scipy; print(scipy.__version__)"'
  },
  {
    name: 'PyQtGraph (Plotting)',
    status: 'installed',
    category: 'Python & Qt',
    versionRequired: '>=0.13.0',
    description: 'Hardware accelerated real-time charting library for fast 60FPS UI redraws.',
    installCmd: 'pip3 install pyqtgraph',
    verifyCmd: 'python3 -c "import pyqtgraph as pg; print(pg.__version__)"'
  },
  {
    name: 'pyFFTW FFT Library',
    status: 'installed',
    category: 'DSP Algorithms',
    versionRequired: '>=0.13.0',
    description: 'C-linked Fast Fourier Transform engine accelerating calculations (FFTW3 bindings).',
    installCmd: 'sudo apt install -y python3-pyfftw',
    verifyCmd: 'python3 -c "import pyfftw; print(\'pyfftw OK\')"'
  },
  {
    name: 'Numba JIT Compiler',
    status: 'installed',
    category: 'DSP Algorithms',
    versionRequired: '>=0.58.0',
    description: 'Just-In-Time compiler optimizing Python loops into raw machine bytecode.',
    installCmd: 'sudo apt install -y python3-numba',
    verifyCmd: 'python3 -c "import numba; print(numba.__version__)"'
  },
  {
    name: 'udev USB Permission Rules',
    status: 'installed',
    category: 'System Core',
    versionRequired: 'Rule 20-rtlsdr',
    description: 'Hardware access directives permitting non-root processes to access raw SDR USB dongles.',
    installCmd: 'sudo curl -o /etc/udev/rules.d/20-rtlsdr.rules https://raw.githubusercontent.com/osmocom/rtl-sdr/master/rtl-sdr.rules && sudo udevadm control --reload-rules',
    verifyCmd: 'ls -l /etc/udev/rules.d/*rtlsdr*'
  }
];

export default function App() {
  // Telemetry status
  const [telemetry, setTelemetry] = useState<Telemetry>({
    fps: 60,
    cpu: 4.2,
    ram: 42.5,
    gpuActive: true,
    frequencyHz: 98100000, // Starts at 98.1 MHz
    gain: 'auto',
    bandwidthHz: 2400000, // 2.4 MHz
    sampleRateSps: 2400000,
    biasT: false,
    hardwareAttached: true, // Physical SDR starts connected
  });

  const [channels, setChannels] = useState<RfChannel[]>(() => {
    try {
      const saved = localStorage.getItem('sdr_channels');
      return saved ? JSON.parse(saved) : []; // Starts empty (no simulation data)
    } catch {
      return [];
    }
  });

  const [isAddingPreset, setIsAddingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  // Persist presets changes to localStorage
  useEffect(() => {
    localStorage.setItem('sdr_channels', JSON.stringify(channels));
  }, [channels]);

  const [activePanel, setActivePanel] = useState<'monitor' | 'dependencies' | 'code' | 'sigint'>('monitor');
  const [diagSubTab, setDiagSubTab] = useState<'system' | 'hardware'>('hardware');
  const [sdrModel, setSdrModel] = useState<string>('RTL-SDR v3 (RTL2832U)');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [dependencies, setDependencies] = useState<DependencyItem[]>(INITIAL_DEPENDENCIES);
  const [isCheckingDeps, setIsCheckingDeps] = useState(false);
  const [copiedInstallCmd, setCopiedInstallCmd] = useState<string | null>(null);

  // Time formatter
  const getTimestamp = () => {
    const d = new Date();
    return `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, '0')}`;
  };

  // Log Appending function
  const addLog = (level: LogEntry['level'], source: string, message: string) => {
    setLogs((prev) => [
      ...prev,
      {
        timestamp: getTimestamp(),
        level,
        message,
        source,
      },
    ]);
  };

  // Seed baseline startup logs once
  useEffect(() => {
    addLog('INFO', 'Bootstrap', 'Initializing Kali Linux 2026 RF Monitor core engine...');
    addLog('INFO', 'Bootstrap', 'Searching system registers for hardware dependencies...');
    addLog('INFO', 'Bootstrap', 'System check completed: Python 3.12, Qt6, NumPy, and SciPy linked.');
    addLog('INFO', 'Bootstrap', 'Connecting to RTL-SDR hardware bus (USB VendorID=0bda, ProductID=2838)...');
    addLog('INFO', 'System', 'RTL-SDR R820T2 hardware detected and locked successfully.');
    addLog('RF', 'Tuner', 'PLL local oscillator tuned to 98.100 MHz (WBFM Broadcast Preset).');
    addLog('INFO', 'SDR', 'Calibration complete: offset frequency stabilized at +15 PPM.');
    addLog('INFO', 'Monitor', 'Rendering pipeline initialized under OpenGL context: Target Refresh Rate=60FPS.');
  }, []);

  // Performance stats jitter simulation (making telemetry active and organic)
  useEffect(() => {
    const timer = setInterval(() => {
      setTelemetry((prev) => {
        // CPU load scales slightly higher if the waterfall monitor tab is active
        const baseCpu = activePanel === 'monitor' ? 5.5 : 2.1;
        const cpuJitter = Math.random() * 2.8 - 1.4;
        const currentCpu = Math.max(1.2, parseFloat((baseCpu + cpuJitter).toFixed(1)));

        // RAM load drifts slightly
        const ramJitter = Math.random() * 0.4 - 0.2;
        const currentRam = Math.max(38.0, parseFloat((prev.ram + ramJitter).toFixed(1)));

        // Write a performance telemetry line to the logs console periodically (every 10 seconds)
        if (Math.random() < 0.1) {
          addLog(
            'INFO',
            'Performance',
            `Telemetry: Draw FPS=${prev.fps.toFixed(1)} | CPU=${currentCpu}% | RAM=${currentRam}MB | GPUActive=${prev.gpuActive ? 'TRUE' : 'FALSE'}`
          );
        }

        return {
          ...prev,
          cpu: currentCpu,
          ram: currentRam,
        };
      });
    }, 1200);

    return () => clearInterval(timer);
  }, [activePanel]);

  // Handle SDR presets tuning
  const handlePresetChange = (freqHz: number) => {
    const matchedChan = channels.find((c) => c.frequencyHz === freqHz);
    setTelemetry((prev) => ({
      ...prev,
      frequencyHz: freqHz,
    }));

    if (matchedChan) {
      addLog(
        'RF',
        'Tuner',
        `PLL Synthesizer tuned to ${(freqHz / 1e6).toFixed(3)} MHz (${matchedChan.modulation} modulation). Squelch open.`
      );
    }
  };

  // Save current frequency as a custom preset
  const handleSavePreset = () => {
    if (!newPresetName.trim()) return;
    const freqHz = telemetry.frequencyHz;
    
    // Check if a preset with this frequency already exists
    if (channels.some(c => c.frequencyHz === freqHz)) {
      addLog('WARNING', 'SDR', `A preset already exists for ${(freqHz / 1e6).toFixed(3)} MHz.`);
      return;
    }

    const newPreset: RfChannel = {
      name: newPresetName.trim(),
      frequencyHz: freqHz,
      powerDb: -15, // Default simulated strength for user custom presets
      modulation: freqHz > 88000000 && freqHz < 108000000 ? 'FM' : 'AM',
      description: `User defined custom preset channel tuned to ${(freqHz / 1e6).toFixed(3)} MHz.`,
      audioFreq: 440
    };

    setChannels(prev => [...prev, newPreset]);
    addLog('RF', 'SDR', `Saved custom channel preset: "${newPreset.name}" at ${(freqHz / 1e6).toFixed(3)} MHz.`);
    setNewPresetName('');
    setIsAddingPreset(false);
  };

  // Handle manual or automatic tuning from the scanner component
  const handleTuneFrequency = (freqHz: number, _isAutoScan: boolean, _matchedChannelName?: string) => {
    setTelemetry((prev) => ({
      ...prev,
      frequencyHz: freqHz,
    }));
  };

  // Adjust RF Gain
  const handleGainChange = (val: number | 'auto') => {
    setTelemetry((prev) => ({
      ...prev,
      gain: val,
    }));
    
    addLog(
      'RF',
      'Tuner',
      `RF Low Noise Amplifier (LNA) stage gain recalibrated to: ${val === 'auto' ? 'AUTOMATIC AGC' : `${val} dB`}`
    );
  };

  // Adjust sample rates
  const handleSampleRateChange = (rate: number) => {
    setTelemetry((prev) => ({
      ...prev,
      sampleRateSps: rate,
      bandwidthHz: rate, // keep matching
    }));
    addLog(
      'INFO',
      'SDR',
      `Hardware decimation updated. Baseband sampling rate altered to: ${(rate / 1e6).toFixed(2)} MSPS.`
    );
  };

  // Toggle Bias-Tee (4.5V coaxial injection)
  const handleBiasTToggle = () => {
    setTelemetry((prev) => {
      const nextState = !prev.biasT;
      if (nextState) {
        addLog(
          'WARNING',
          'RF',
          'Bias-Tee trigger activated! Injecting 4.5V DC onto RF coaxial connector. Verify antenna DC shorting blocks.'
        );
      } else {
        addLog('RF', 'Tuner', 'Bias-Tee 4.5V DC supply line deactivated.');
      }
      return {
        ...prev,
        biasT: nextState,
      };
    });
  };

  // Simulate USB plug / unplug hardware hotplug
  const handleHotplugToggle = () => {
    setTelemetry((prev) => {
      const nextAttached = !prev.hardwareAttached;
      
      if (nextAttached) {
        addLog('INFO', 'System', `${sdrModel} hot-plug detected. Initializing RF tuner registers...`);
        addLog('INFO', 'SDR', `SDR hardware (${sdrModel}) successfully reconnected and synced.`);
      } else {
        addLog('ERROR', 'System', `${sdrModel} hardware disconnected on USB interface!`);
        addLog('WARNING', 'System', 'SDR receiver pipeline suspended. Reverting DSP core to simulation mode fallback.');
      }

      return {
        ...prev,
        hardwareAttached: nextAttached,
      };
    });
  };

  // Query real USB bus for SDR devices using WebUSB API
  const detectRealSdrDevices = async () => {
    const usb = (navigator as any).usb;
    if (!usb) {
      addLog('WARNING', 'WebUSB', 'WebUSB API is not supported in this browser context (iframe constraints or secure context required).');
      return;
    }
    try {
      addLog('INFO', 'WebUSB', 'Scanning USB controller hubs for active radio hardware endpoints...');
      const devices = await usb.getDevices();
      
      if (devices.length > 0) {
        addLog('INFO', 'WebUSB', `Found ${devices.length} registered USB device(s) in active sandbox context.`);
        devices.forEach((d: any) => {
          addLog(
            'INFO',
            'WebUSB',
            `Device details: ${d.productName || 'Generic SDR/USB Link'} (VID: 0x${d.vendorId.toString(16).padStart(4, '0')}, PID: 0x${d.productId.toString(16).padStart(4, '0')})`
          );
        });

        // Match common RTL-SDR Vendor/Product IDs
        const foundSdr = devices.find(
          (d: any) =>
            (d.vendorId === 0x0bda && (d.productId === 0x2838 || d.productId === 0x2832)) || // RTL2832U
            d.vendorId === 0x1d50 || // HackRF / Airspy Vendor ID
            d.vendorId === 0x0001 // SDRplay RSP1
        );

        if (foundSdr) {
          const matchedModel =
            foundSdr.vendorId === 0x0bda
              ? 'RTL-SDR v3 (RTL2832U)'
              : foundSdr.vendorId === 0x1d50
              ? 'HackRF One (1 MHz - 6 GHz)'
              : 'SDRplay RSP1A (14-bit ADC)';

          setSdrModel(matchedModel);
          setTelemetry((prev) => ({ ...prev, hardwareAttached: true }));
          addLog(
            'RF',
            'WebUSB',
            `MATCH LOCKED! Connected physical ${matchedModel} detected. Synchronizing IQ stream parser.`
          );
          return;
        }
      }

      // Request manual selection
      addLog('INFO', 'WebUSB', 'No pre-paired SDR found on USB bus. Requesting manual USB endpoint selection...');
      const device = await usb.requestDevice({
        filters: [
          { vendorId: 0x0bda }, // Realtek / RTL-SDR
          { vendorId: 0x1d50 }, // HackRF, Airspy
          { vendorId: 0x1d50, productId: 0x6089 }, // HackRF One specifically
          { vendorId: 0x1d50, productId: 0x60a1 }, // Airspy specifically
        ],
      });

      if (device) {
        const selectedModel =
          device.vendorId === 0x0bda
            ? 'RTL-SDR v3 (RTL2832U)'
            : 'HackRF One (1 MHz - 6 GHz)';

        setSdrModel(selectedModel);
        setTelemetry((prev) => ({ ...prev, hardwareAttached: true }));
        addLog(
          'RF',
          'WebUSB',
          `SUCCESS: ${device.productName || 'SDR Device'} authorized. Model set to ${selectedModel}. Initializing DSP frontend.`
        );
      }
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        addLog('INFO', 'WebUSB', 'USB device selector canceled by user. Reverting to simulator fallback mode.');
      } else {
        addLog('ERROR', 'WebUSB', `WebUSB device acquisition failed: ${err.message || err}`);
      }
    }
  };

  // Run automated system diagnostics scanner
  const handleScanDependencies = () => {
    setIsCheckingDeps(true);
    addLog('INFO', 'System', 'Initiating full system driver and package diagnostic check...');

    setTimeout(() => {
      setIsCheckingDeps(false);
      addLog('INFO', 'System', 'Diagnostic complete. 10 of 10 Linux environment drivers and compilers are healthy.');
    }, 1500);
  };

  const copyManualCommand = (cmd: string, id: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedInstallCmd(id);
    setTimeout(() => setCopiedInstallCmd(null), 2000);
  };

  return (
    <div className="h-screen overflow-hidden bg-[#07090E] text-[#E6EDF3] flex flex-col font-sans select-none antialiased">
      {/* Top Header / Control Desk Banner */}
      <header className="bg-[#161B22]/95 backdrop-blur-md border-b border-[#30363D] px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 shadow-xl shadow-black/40">
        <div className="flex items-center gap-3">
          <div className="bg-[#1b2b20] border border-[#238636]/40 p-2 rounded-lg shrink-0">
            <Radio className="w-6 h-6 text-[#2ECC71] animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-mono text-base font-black uppercase tracking-wider text-[#E6EDF3]">
                KALI LINUX 2026 RF MONITOR
              </h1>
              <span className="bg-[#2D1B1B] text-[#E36049] font-mono text-[9px] px-2 py-0.5 rounded-md border border-[#E36049]/40 font-bold tracking-wider">
                DEBIAN_64BIT
              </span>
            </div>
            <p className="text-xs text-[#8B949E] font-mono mt-0.5">
              RTLSDR / librtlsdr Hardware Abstraction & DSP Simulator Hub
            </p>
          </div>
        </div>

        {/* Action Panel Selection Tabs */}
        <nav className="flex items-center gap-1.5 font-mono text-xs">
          {[
            { id: 'monitor', label: '📡 LIVE MONITOR', icon: Activity },
            { id: 'sigint', label: '🎯 SIGINT CONSOLE', icon: Shield },
            { id: 'code', label: '📁 CODE WORKSPACE', icon: FileCode },
            { id: 'dependencies', label: '🛠️ DIAGNOSTICS', icon: Database }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setActivePanel(item.id as any)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md font-bold tracking-wide transition-all border cursor-pointer ${
                  activePanel === item.id
                    ? 'bg-[#2ECC71] text-[#0B0E14] border-[#2ECC71] shadow-lg shadow-[#2ECC71]/20 font-bold'
                    : 'bg-[#0D1117] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#30363D]/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Body Workspace */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-4 p-4 overflow-hidden min-h-0">
        
        {/* Left Column: SDR Controls (Span 3) */}
        <aside className="xl:col-span-3 flex flex-col gap-4 min-h-0">
          
          {/* Hardware Connection Card */}
          <div className="bento-card p-4 bg-[#161B22] flex flex-col gap-3.5" id="sdr-hardware-detection-card">
            <h2 className="text-xs font-black text-[#8B949E] uppercase tracking-widest font-mono border-b border-[#30363D] pb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <HardDrive className="w-4 h-4 text-[#2ECC71]" />
                <span>SDR HARDWARE INTERFACE</span>
              </div>
              <span className={`w-2 h-2 rounded-full ${telemetry.hardwareAttached ? 'bg-[#2ECC71] animate-pulse' : 'bg-amber-500'}`} />
            </h2>

            {/* SDR Hardware Model Selector */}
            <div className="flex flex-col gap-1">
              <label className="text-[9px] font-mono text-[#8B949E] uppercase font-semibold">Active Device Profile</label>
              <select
                value={sdrModel}
                onChange={(e) => {
                  const val = e.target.value;
                  setSdrModel(val);
                  addLog('INFO', 'SDR', `Selected device hardware profile set to: ${val}.`);
                }}
                className="w-full bg-[#0D1117] text-xs font-mono font-bold text-[#E6EDF3] border border-[#30363D] rounded p-2 focus:outline-none focus:border-[#2ECC71] hover:border-[#8B949E]/40 transition-all cursor-pointer"
              >
                <option value="RTL-SDR v3 (RTL2832U)">RTL-SDR v3 (RTL2832U, 8-bit)</option>
                <option value="RTL-SDR v4 (HF Upconverted)">RTL-SDR v4 (RTL2832U + HF, 8-bit)</option>
                <option value="HackRF One (1 MHz - 6 GHz)">HackRF One (8-bit, Wideband)</option>
                <option value="Airspy HF+ Discovery">Airspy HF+ Discovery (18-bit DDC)</option>
                <option value="SDRplay RSP1A (14-bit ADC)">SDRplay RSP1A (14-bit ADC, HF-VHF)</option>
              </select>
            </div>

            {/* Auto-Scan USB Port / Trigger Simulator Switch */}
            <div className="flex flex-col gap-2">
              <button
                onClick={detectRealSdrDevices}
                className="w-full py-2 bg-[#1b2b20] hover:bg-[#238636] text-[#2ECC71] hover:text-white border border-[#238636]/40 hover:border-[#2ECC71] font-mono text-[10px] font-bold rounded cursor-pointer transition-all flex items-center justify-center gap-1.5"
              >
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>SCAN USB BUS (WebUSB)</span>
              </button>

              <div className="flex items-center justify-between bg-[#0D1117] p-2 rounded border border-[#30363D]/80">
                <div className="min-w-0">
                  <span className="text-[9px] font-mono text-[#8B949E] uppercase block leading-none mb-0.5">Link State</span>
                  <span className={`font-mono text-[11px] font-bold ${telemetry.hardwareAttached ? 'text-[#2ECC71]' : 'text-amber-500'}`}>
                    {telemetry.hardwareAttached ? 'CONNECTED' : 'SIMULATION MODE'}
                  </span>
                </div>
                <button
                  onClick={handleHotplugToggle}
                  className={`font-mono text-[9px] font-bold px-2 py-1 rounded border cursor-pointer transition-all ${
                    telemetry.hardwareAttached
                      ? 'bg-amber-950/20 border-amber-900/50 hover:border-amber-500 text-amber-400'
                      : 'bg-[#2ECC71]/10 border-[#2ECC71]/30 hover:border-[#2ECC71] text-[#2ECC71]'
                  }`}
                >
                  {telemetry.hardwareAttached ? 'FORCE DISCONNECT' : 'FORCE CONNECT'}
                </button>
              </div>
            </div>

            {/* Telemetry Metrics Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="bg-[#0D1117] p-2.5 rounded-md border border-[#30363D]/50 hover:border-[#30363D] transition-all">
                <span className="text-[#8B949E] text-[9px] uppercase block">REDRAW SPEED</span>
                <span className="text-[#E6EDF3] font-bold block mt-0.5">{telemetry.fps} FPS</span>
              </div>
              <div className="bg-[#0D1117] p-2.5 rounded-md border border-[#30363D]/50 hover:border-[#30363D] transition-all">
                <span className="text-[#8B949E] text-[9px] uppercase block">PROC LOAD</span>
                <span className="text-[#E6EDF3] font-bold block mt-0.5">{telemetry.cpu.toFixed(1)}%</span>
              </div>
              <div className="bg-[#0D1117] p-2.5 rounded-md border border-[#30363D]/50 hover:border-[#30363D] transition-all">
                <span className="text-[#8B949E] text-[9px] uppercase block">MEM RSS</span>
                <span className="text-[#E6EDF3] font-bold block mt-0.5">{telemetry.ram.toFixed(1)} MB</span>
              </div>
              <div className="bg-[#0D1117] p-2.5 rounded-md border border-[#30363D]/50 hover:border-[#30363D] transition-all">
                <span className="text-[#8B949E] text-[9px] uppercase block">GPU ACCEL</span>
                <span className="text-[#2ECC71] font-bold block mt-0.5">OPENGL</span>
              </div>
            </div>
          </div>

          {/* SDR Controller Configurations Card */}
          <div className="bento-card p-4 bg-[#161B22] flex flex-col gap-4">
            <h2 className="text-xs font-black text-[#8B949E] uppercase tracking-widest font-mono border-b border-[#30363D] pb-2 flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#3498DB]" />
              <span>PLL PARAMETERS</span>
            </h2>

            {/* Center presets selection */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-mono text-[#8B949E] uppercase font-semibold">Tuning Target Presets</label>
              <select
                value={telemetry.frequencyHz}
                onChange={(e) => handlePresetChange(Number(e.target.value))}
                className="bg-[#0B0E14] text-xs font-mono font-bold text-[#E6EDF3] border border-[#30363D] rounded px-2.5 py-2 cursor-pointer focus:outline-none focus:border-[#2ECC71] hover:border-[#8B949E]/40"
              >
                {channels.length === 0 ? (
                  <option value="">No Active Presets</option>
                ) : (
                  channels.map((ch) => (
                    <option key={ch.frequencyHz} value={ch.frequencyHz}>
                      {ch.name}
                    </option>
                  ))
                )}
              </select>

              {/* Action row to save, clear, or load presets */}
              <div className="flex justify-between items-center text-[10px] font-mono mt-1 px-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingPreset(true);
                    setNewPresetName(`Preset ${(telemetry.frequencyHz / 1e6).toFixed(1)} MHz`);
                  }}
                  className="text-[#2ECC71] hover:underline cursor-pointer flex items-center gap-1 font-bold"
                >
                  + Save Current LO
                </button>
                <div className="flex gap-2">
                  {channels.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setChannels([]);
                        addLog('WARNING', 'SDR', 'All simulation channels cleared. Preset database is now empty.');
                      }}
                      className="text-[#e36049] hover:underline cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setChannels(DEFAULT_SIMULATION_CHANNELS);
                      addLog('INFO', 'SDR', 'Demo simulation signal presets loaded.');
                    }}
                    className="text-[#3498DB] hover:underline cursor-pointer"
                  >
                    Load Demo
                  </button>
                </div>
              </div>

              {/* Expandable compact add-preset input form */}
              {isAddingPreset && (
                <div className="flex gap-1.5 mt-1 animate-fadeIn bg-[#0D1117] p-1.5 rounded border border-[#30363D]">
                  <input
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="Preset Name (e.g., FM Radio)"
                    className="flex-1 bg-[#0B0E14] border border-[#30363D] rounded px-2 py-1 text-[11px] font-mono text-[#E6EDF3] focus:outline-none focus:border-[#2ECC71]"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="px-2 py-1 bg-[#1b2b20] text-[#2ECC71] border border-[#238636]/40 hover:border-[#2ECC71] rounded font-mono text-[10px] font-bold cursor-pointer transition-all"
                  >
                    SAVE
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingPreset(false);
                      setNewPresetName('');
                    }}
                    className="px-2 py-1 bg-[#2d1b1b] text-[#e36049] border border-[#e36049]/30 hover:border-[#e36049] rounded font-mono text-[10px] font-bold cursor-pointer transition-all"
                  >
                    X
                  </button>
                </div>
              )}
            </div>

            {/* Active Frequency Indicator */}
            <div className="bg-[#0B0E14] p-3 rounded-md border border-[#30363D] flex flex-col items-center justify-center font-mono">
              <span className="text-[9px] text-[#8B949E] uppercase tracking-widest block leading-none mb-1">TUNER CENTER FREQUENCY</span>
              <span className="text-xl font-black text-[#2ECC71] tracking-wider">
                {(telemetry.frequencyHz / 1e6).toFixed(3)} <span className="text-xs font-medium text-[#8B949E]">MHz</span>
              </span>
            </div>

            {/* Baseband IQ Sample Rate */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-mono text-[#8B949E] uppercase font-semibold">Sampling Speed / MSPS</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { value: 2400000, label: '2.40M' },
                  { value: 1024000, label: '1.02M' },
                  { value: 250000, label: '0.25M' }
                ].map((rate) => (
                  <button
                    key={rate.value}
                    onClick={() => handleSampleRateChange(rate.value)}
                    className={`px-2 py-1.5 font-mono text-xs font-bold border rounded-md cursor-pointer transition-all ${
                      telemetry.sampleRateSps === rate.value
                        ? 'bg-[#2ECC71] border-[#2ECC71] text-[#0B0E14]'
                        : 'bg-[#0D1117] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#30363D]/30'
                    }`}
                  >
                    {rate.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tuner Gain settings */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono text-[#8B949E] uppercase font-semibold">
                <span>Amplifier Gain LNA</span>
                <span className="font-bold text-[#2ECC71]">
                  {telemetry.gain === 'auto' ? 'AUTO AGC' : `${telemetry.gain} dB`}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleGainChange(telemetry.gain === 'auto' ? 24 : 'auto')}
                  className={`px-3 py-1.5 font-mono text-xs font-bold border rounded-md cursor-pointer shrink-0 ${
                    telemetry.gain === 'auto'
                      ? 'bg-[#2ECC71] border-[#2ECC71] text-[#0B0E14]'
                      : 'bg-[#0B0E14] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#30363D]/30'
                  }`}
                >
                  AGC
                </button>
                <input
                  type="range"
                  min="0"
                  max="49"
                  disabled={telemetry.gain === 'auto'}
                  value={telemetry.gain === 'auto' ? 0 : (telemetry.gain as number)}
                  onChange={(e) => handleGainChange(Number(e.target.value))}
                  className="flex-1 accent-[#2ECC71] disabled:opacity-40 cursor-pointer h-2 self-center bg-[#0B0E14] rounded-md border border-[#30363D]"
                />
              </div>
            </div>

            {/* Bias-T 4.5V power line feed */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-mono text-[#8B949E] uppercase font-semibold">COAXIAL 4.5V BIAS-T</label>
                {telemetry.biasT && (
                  <span className="bg-[#2D1B1B] text-[#E36049] font-mono text-[8px] font-bold px-1.5 py-0.5 rounded border border-[#E36049]/40 animate-pulse">
                    FEED ACTIVE
                  </span>
                )}
              </div>
              <button
                onClick={handleBiasTToggle}
                className={`w-full py-2 font-mono text-xs font-bold rounded-md border cursor-pointer transition-all flex items-center justify-center gap-2 ${
                  telemetry.biasT
                    ? 'bg-[#E36049] text-white border-[#E36049] shadow-md shadow-[#E36049]/20 hover:opacity-90'
                    : 'bg-[#0B0E14] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#30363D]/30'
                }`}
              >
                {telemetry.biasT ? '⚡ DISABLE COAXIAL POWER' : '📡 ENABLE 4.5V BIAS-TEE'}
              </button>
            </div>
          </div>
        </aside>

        {/* Right Column: Display Panel Space (Span 9) */}
        <main className="xl:col-span-9 flex flex-col overflow-hidden min-h-0">
          
          {/* Live Monitor View */}
          {activePanel === 'monitor' && (
            <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-4 min-h-0 overflow-hidden">
              {/* Left visualizer area (Waterfall and spectrum) */}
              <div className="xl:col-span-8 flex flex-col gap-4 min-h-0 overflow-hidden">
                <div className="flex-1 min-h-0">
                  <SdrSpectrumCanvas
                    telemetry={telemetry}
                    channels={channels}
                    onFpsUpdate={(measuredFps) => {
                      setTelemetry((prev) => ({ ...prev, fps: measuredFps }));
                    }}
                  />
                </div>
                <div className="h-[210px] shrink-0 min-h-0">
                  <LogConsole logs={logs} onClearLogs={() => setLogs([])} />
                </div>
              </div>

              {/* Right scanner controls area */}
              <div className="xl:col-span-4 flex flex-col min-h-0 overflow-hidden">
                <ScannerControls
                  telemetry={telemetry}
                  channels={channels}
                  onTune={handleTuneFrequency}
                  addLog={addLog}
                />
              </div>
            </div>
          )}

          {/* Dependency Checks and Hardware Diagnostics Suite */}
          {activePanel === 'dependencies' && (
            <div className="flex flex-col h-full gap-4 min-h-0">
              {/* Sub-navigation tabs */}
              <div className="flex items-center gap-1.5 border-b border-[#30363D] pb-3 shrink-0 font-mono text-[11px]">
                <button
                  onClick={() => setDiagSubTab('hardware')}
                  className={`px-4 py-2 rounded-md font-bold tracking-wide border transition-all cursor-pointer ${
                    diagSubTab === 'hardware'
                      ? 'bg-[#2ECC71]/10 border-[#2ECC71] text-[#2ECC71]'
                      : 'bg-[#0D1117] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#30363D]/30'
                  }`}
                >
                  📡 RTL-SDR HARDWARE DIAGNOSTICS
                </button>
                <button
                  onClick={() => setDiagSubTab('system')}
                  className={`px-4 py-2 rounded-md font-bold tracking-wide border transition-all cursor-pointer ${
                    diagSubTab === 'system'
                      ? 'bg-[#2ECC71]/10 border-[#2ECC71] text-[#2ECC71]'
                      : 'bg-[#0D1117] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#30363D]/30'
                  }`}
                >
                  🛠️ SYSTEM DEPENDENCY MATRIX
                </button>
              </div>

              {/* Toggle views */}
              <div className="flex-1 min-h-0">
                {diagSubTab === 'system' ? (
                  <DependencyChecks
                    dependencies={dependencies}
                    onTriggerCheck={handleScanDependencies}
                    isChecking={isCheckingDeps}
                  />
                ) : (
                  <HardwareDiagnostics />
                )}
              </div>
            </div>
          )}

          {/* Source Code Explorer View */}
          {activePanel === 'code' && (
            <div className="flex-1 min-h-0">
              <CodeViewer files={sourceFiles} />
            </div>
          )}

          {/* SIGINT Covert Intercept Console View */}
          {activePanel === 'sigint' && (
            <div className="flex-1 min-h-0">
              <SigintConsole
                telemetry={telemetry}
                onTune={(freqHz, modulation) => {
                  setTelemetry((prev) => ({
                    ...prev,
                    frequencyHz: freqHz,
                  }));
                  setActivePanel('monitor');
                }}
                addLog={addLog}
                activeChannels={channels}
                onAddChannel={(channel) => {
                  setChannels((prev) => {
                    if (prev.some((ch) => ch.frequencyHz === channel.frequencyHz)) return prev;
                    return [...prev, channel];
                  });
                }}
              />
            </div>
          )}

        </main>
      </div>

      {/* Footer / System status bar */}
      <footer className="bg-[#161B22] border-t border-[#30363D] px-4 py-2.5 flex items-center justify-between text-[10px] font-mono text-[#8B949E] shrink-0 select-none">
        <div className="flex items-center gap-2">
          <span className="text-[#2ECC71] flex items-center gap-1.5 font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2ECC71] inline-block animate-ping"></span>
            <span>ENGINE STATUS: STABLE</span>
          </span>
          <span>•</span>
          <span>COMPLIANT WITH KALI LINUX 2026</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#8B949E]" />
          <span>UTC TIME: 2026-07-12 22:24:58</span>
        </div>
      </footer>
    </div>
  );
}
