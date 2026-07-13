import React, { useState, useEffect } from 'react';
import { RfChannel, Telemetry } from '../types';
import { Search, Play, Square, Sliders, ChevronRight, Activity, Radio, Volume2 } from 'lucide-react';

interface ScannerControlsProps {
  telemetry: Telemetry;
  channels: RfChannel[];
  onTune: (freqHz: number, isAutoScan: boolean, matchedChannelName?: string) => void;
  addLog: (level: 'INFO' | 'WARNING' | 'ERROR' | 'RF', source: string, message: string) => void;
}

export const ScannerControls: React.FC<ScannerControlsProps> = ({
  telemetry,
  channels,
  onTune,
  addLog,
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [scanMode, setScanMode] = useState<'presets' | 'sweep'>('presets');
  const [sweepBand, setSweepBand] = useState<'fm' | 'air' | 'pmr'>('fm');
  const [scanSpeed, setScanSpeed] = useState<'slow' | 'medium' | 'fast'>('medium');
  const [squelchDb, setSquelchDb] = useState(-25); // Squelch threshold in dBm
  const [freqInput, setFreqInput] = useState((telemetry.frequencyHz / 1e6).toFixed(3));
  const [inputError, setInputError] = useState<string | null>(null);
  const [isDwelling, setIsDwelling] = useState(false);
  const [dwellChannel, setDwellChannel] = useState<string | null>(null);

  // Synchronize freqInput with active center frequency when not focused
  useEffect(() => {
    if (document.activeElement?.id !== 'frequency-manual-input') {
      setFreqInput((telemetry.frequencyHz / 1e6).toFixed(3));
    }
  }, [telemetry.frequencyHz]);

  // Handle Dwell timeout (pause on active carrier found above squelch)
  useEffect(() => {
    if (isScanning && isDwelling) {
      const timer = setTimeout(() => {
        setIsDwelling(false);
        setDwellChannel(null);
        addLog('INFO', 'Scanner', 'Dwell time elapsed. Resuming RF search sweep...');
      }, 3000); // 3 seconds dwell lock
      return () => clearTimeout(timer);
    }
  }, [isScanning, isDwelling]);

  // Main Auto Scan interval loops
  useEffect(() => {
    if (!isScanning || isDwelling) return;

    const intervalTime = scanSpeed === 'fast' ? 300 : scanSpeed === 'medium' ? 700 : 1500;

    const interval = setInterval(() => {
      if (scanMode === 'presets') {
        // 1. Preset Cycler Mode
        if (channels.length === 0) {
          addLog('WARNING', 'Scanner', 'No channel presets registered. Please add custom presets or load demo signals.');
          setIsScanning(false);
          return;
        }
        const currentIndex = channels.findIndex(
          (ch) => Math.abs(ch.frequencyHz - telemetry.frequencyHz) < 500000 // 50kHz tolerance
        );
        const nextIndex = (currentIndex === -1 ? 0 : (currentIndex + 1)) % channels.length;
        const nextChannel = channels[nextIndex];

        // Squelch Check
        if (nextChannel.powerDb >= squelchDb) {
          onTune(nextChannel.frequencyHz, true, nextChannel.name);
          setIsDwelling(true);
          setDwellChannel(nextChannel.name);
          addLog(
            'RF',
            'Scanner',
            `Signal Locked: "${nextChannel.name}" at ${(nextChannel.frequencyHz / 1e6).toFixed(3)} MHz. Carrier Power (${nextChannel.powerDb} dBm) >= Squelch threshold (${squelchDb} dBm). Dwelling 3s...`
          );
        } else {
          onTune(nextChannel.frequencyHz, true);
          addLog(
            'INFO',
            'Scanner',
            `Checking preset channel ${(nextChannel.frequencyHz / 1e6).toFixed(3)} MHz... Signal weak (${nextChannel.powerDb} dBm < Squelch ${squelchDb} dBm). Skipping.`
          );
        }
      } else {
        // 2. Frequency Range Sweep Mode
        const bands = {
          fm: { min: 88.0, max: 108.0, step: 0.2 },
          air: { min: 118.0, max: 137.0, step: 0.1 },
          pmr: { min: 445.0, max: 447.0, step: 0.025 },
        };
        const currentBand = bands[sweepBand];
        const currentFreqMHz = telemetry.frequencyHz / 1e6;

        let nextFreqMHz = currentFreqMHz + currentBand.step;
        if (nextFreqMHz > currentBand.max || nextFreqMHz < currentBand.min) {
          nextFreqMHz = currentBand.min;
        }

        const nextFreqHz = Math.round(nextFreqMHz * 1e6);

        // Check if there is an active channel in range (within 100 kHz proximity)
        const nearestChannel = channels.find(
          (ch) => Math.abs(ch.frequencyHz - nextFreqHz) < 100000
        );

        if (nearestChannel && nearestChannel.powerDb >= squelchDb) {
          // Direct lock to exact carrier frequency
          onTune(nearestChannel.frequencyHz, true, nearestChannel.name);
          setIsDwelling(true);
          setDwellChannel(nearestChannel.name);
          addLog(
            'RF',
            'Scanner',
            `Signal Locked: "${nearestChannel.name}" detected during sweep at ${(nearestChannel.frequencyHz / 1e6).toFixed(3)} MHz (Power: ${nearestChannel.powerDb} dBm). Squelch open. Dwelling 3s...`
          );
        } else {
          onTune(nextFreqHz, true);
          if (Math.random() < 0.2) {
            addLog(
              'INFO',
              'Scanner',
              `Sweeping frequencies: active tuning LO at ${nextFreqMHz.toFixed(3)} MHz (Squelch=${squelchDb} dBm)...`
            );
          }
        }
      }
    }, intervalTime);

    return () => clearInterval(interval);
  }, [isScanning, isDwelling, scanMode, sweepBand, scanSpeed, squelchDb, telemetry.frequencyHz, channels]);

  // Submit manual tuning frequency in MHz
  const handleManualTuneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);

    const targetMHz = parseFloat(freqInput);
    if (isNaN(targetMHz) || targetMHz <= 0) {
      setInputError('Insert a positive decimal number (e.g. 98.1)');
      return;
    }

    if (targetMHz < 1.0 || targetMHz > 2200.0) {
      setInputError('Out of range: Tuner supports frequencies from 1.0 to 2200.0 MHz');
      return;
    }

    // Stop scan on manual intervention
    if (isScanning) {
      setIsScanning(false);
      setIsDwelling(false);
      setDwellChannel(null);
      addLog('INFO', 'Scanner', 'Auto sweep halted due to manual tuning override.');
    }

    const freqHz = Math.round(targetMHz * 1e6);
    const matchedChan = channels.find((c) => Math.abs(c.frequencyHz - freqHz) < 50000); // 50kHz proximity

    if (targetMHz < 24.0 || targetMHz > 1760.0) {
      addLog(
        'WARNING',
        'Tuner',
        `PLL LO set to ${targetMHz.toFixed(3)} MHz. Warning: This is outside the optimal R820T2 hardware filter band (24 - 1760 MHz). Expected attenuation.`
      );
    } else if (matchedChan) {
      addLog(
        'RF',
        'Tuner',
        `PLL LO manually tuned to ${targetMHz.toFixed(3)} MHz (${matchedChan.name}). Channel squelch open.`
      );
    } else {
      addLog(
        'RF',
        'Tuner',
        `PLL LO manually tuned to ${targetMHz.toFixed(3)} MHz. Squelch closed (No active signal footprint found).`
      );
    }

    onTune(freqHz, false, matchedChan?.name);
  };

  const handleToggleScan = () => {
    if (!isScanning) {
      setIsScanning(true);
      setIsDwelling(false);
      setDwellChannel(null);
      addLog(
        'INFO',
        'Scanner',
        `PLL scan routine initiated. Mode: ${
          scanMode === 'presets' ? 'PRESETS CYCLER' : `SPECTRUM SWEEP (${sweepBand.toUpperCase()} Band)`
        }. Squelch gating set to ${squelchDb} dBm.`
      );
    } else {
      setIsScanning(false);
      setIsDwelling(false);
      setDwellChannel(null);
      addLog('INFO', 'Scanner', 'RF Sweep suspended. LO synthesizer frequency locked.');
    }
  };

  return (
    <div className="bento-card p-4 bg-[#161B22] flex flex-col gap-4 border border-[#30363D]" id="rf-scanner-controls">
      <h2 className="text-xs font-black text-[#8B949E] uppercase tracking-widest font-mono border-b border-[#30363D] pb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Search className="w-4 h-4 text-[#2ECC71]" />
          <span>SYNTHESIZER SCANNER</span>
        </div>
        {isScanning && (
          <span className="flex items-center gap-1 text-[9px] text-[#2ECC71] bg-[#1b2b20] border border-[#238636]/40 px-1.5 py-0.5 rounded-md font-bold animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2ECC71] inline-block"></span>
            {isDwelling ? 'LOCK DWELL' : 'SWEEPING'}
          </span>
        )}
      </h2>

      {/* Manual Input Form */}
      <form onSubmit={handleManualTuneSubmit} className="flex flex-col gap-1.5">
        <label className="text-[10px] font-mono text-[#8B949E] uppercase font-semibold">
          Manual Tuning Override (MHz)
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              id="frequency-manual-input"
              value={freqInput}
              onChange={(e) => {
                setFreqInput(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="e.g. 98.100"
              className={`w-full bg-[#0B0E14] border text-[#E6EDF3] focus:outline-none rounded-md px-2.5 py-1.5 font-mono text-xs ${
                inputError ? 'border-[#E36049] focus:border-[#E36049]' : 'border-[#30363D] focus:border-[#2ECC71]'
              }`}
            />
            <span className="absolute right-2.5 top-1.5 text-[10px] font-mono text-[#8B949E] select-none">
              MHz
            </span>
          </div>
          <button
            type="submit"
            className="bg-[#30363D] hover:bg-[#8B949E]/20 hover:border-[#8B949E]/40 text-[#E6EDF3] border border-[#30363D] px-4 py-1.5 rounded-md font-mono text-xs font-bold transition-all cursor-pointer"
          >
            TUNE
          </button>
        </div>
        {inputError && (
          <span className="text-[10px] text-[#E36049] font-mono font-medium animate-pulse">
            ⚠ {inputError}
          </span>
        )}
      </form>

      {/* Squelch Gating Controller */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono text-[#8B949E] uppercase font-semibold">
          <span>Receiver Squelch Gating</span>
          <span className="font-bold text-[#2ECC71]">{squelchDb} dBm</span>
        </div>
        <input
          type="range"
          min="-45"
          max="-5"
          value={squelchDb}
          onChange={(e) => setSquelchDb(Number(e.target.value))}
          className="w-full accent-[#2ECC71] cursor-pointer h-2 bg-[#0B0E14] rounded-md border border-[#30363D]"
        />
        <span className="text-[9px] font-mono text-[#8B949E] leading-tight">
          Signals weaker than Squelch will be bypassed during sweep searches.
        </span>
      </div>

      {/* Auto Scan Mode Options & Toggle */}
      <div className="border-t border-[#30363D]/60 pt-3 flex flex-col gap-3">
        {/* Scan Mode Toggle Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setScanMode('presets');
              addLog('INFO', 'Scanner', 'Search profile switched to [PRESETS CYCLER].');
            }}
            className={`px-2 py-1.5 font-mono text-[10px] font-bold border rounded-md cursor-pointer transition-all ${
              scanMode === 'presets'
                ? 'bg-[#30363D] border-[#8B949E]/40 text-[#2ECC71]'
                : 'bg-[#0B0E14] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3]'
            }`}
          >
            CYCLE PRESETS
          </button>
          <button
            type="button"
            onClick={() => {
              setScanMode('sweep');
              addLog('INFO', 'Scanner', 'Search profile switched to [SPECTRUM SWEEP].');
            }}
            className={`px-2 py-1.5 font-mono text-[10px] font-bold border rounded-md cursor-pointer transition-all ${
              scanMode === 'sweep'
                ? 'bg-[#30363D] border-[#8B949E]/40 text-[#2ECC71]'
                : 'bg-[#0B0E14] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3]'
            }`}
          >
            BAND SWEEP
          </button>
        </div>

        {/* Band Config (Only shown in sweep mode) */}
        {scanMode === 'sweep' && (
          <div className="flex flex-col gap-1.5 animate-fadeIn">
            <label className="text-[10px] font-mono text-[#8B949E] uppercase font-semibold">
              Sweep Spectrum Domain
            </label>
            <select
              value={sweepBand}
              onChange={(e) => {
                setSweepBand(e.target.value as any);
                addLog('INFO', 'Scanner', `Sweep domain locked: ${e.target.value.toUpperCase()} Band.`);
              }}
              className="bg-[#0B0E14] text-xs font-mono font-bold text-[#E6EDF3] border border-[#30363D] rounded px-2 py-1.5 cursor-pointer focus:outline-none focus:border-[#2ECC71] hover:border-[#8B949E]/40"
            >
              <option value="fm">FM Radio Broadcast (88 - 108 MHz)</option>
              <option value="air">Aviation Traffic Control (118 - 137 MHz)</option>
              <option value="pmr">Walkie-Talkie PMR446 (445 - 447 MHz)</option>
            </select>
          </div>
        )}

        {/* Speed Selection */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-mono text-[#8B949E] uppercase font-semibold">
            Sweep Frequency Speed
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(['slow', 'medium', 'fast'] as const).map((speed) => (
              <button
                key={speed}
                type="button"
                onClick={() => setScanSpeed(speed)}
                className={`px-2 py-1 font-mono text-[10px] font-bold border rounded-md cursor-pointer transition-all uppercase ${
                  scanSpeed === speed
                    ? 'bg-[#2ECC71]/10 border-[#2ECC71]/40 text-[#2ECC71]'
                    : 'bg-[#0B0E14] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
              >
                {speed}
              </button>
            ))}
          </div>
        </div>

        {/* Dwell information card */}
        {isScanning && isDwelling && (
          <div className="bg-[#1b2b20]/60 p-2.5 rounded-md border border-[#238636]/30 flex flex-col gap-1 animate-pulse">
            <span className="text-[9px] font-mono text-[#2ECC71] uppercase font-bold flex items-center gap-1">
              <Volume2 className="w-3.5 h-3.5" /> LOCK DETECTED SQUELCH OPEN
            </span>
            <span className="text-xs font-mono text-[#E6EDF3] leading-none font-bold truncate">
              {dwellChannel || 'Active carrier lock'}
            </span>
          </div>
        )}

        {/* SCAN BUTTON */}
        <button
          type="button"
          onClick={handleToggleScan}
          className={`w-full py-2.5 font-mono text-xs font-black rounded-md cursor-pointer transition-all border flex items-center justify-center gap-2 ${
            isScanning
              ? 'bg-[#E36049] text-white border-[#E36049] shadow-md shadow-[#E36049]/20 hover:opacity-90'
              : 'bg-[#238636] hover:bg-[#2EA043] text-white border-[#238636] shadow-md shadow-[#238636]/20 font-bold'
          }`}
        >
          {isScanning ? (
            <>
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>HALT AUTO SCAN</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>START SPECTRUM SCAN</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
