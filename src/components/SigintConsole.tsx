import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Telemetry, RfChannel } from '../types';
import { 
  Search, Radio, Shield, MapPin, Clock, Compass, Activity, Check, 
  AlertTriangle, Play, Square, RefreshCw, Cpu, Wifi, Info, ChevronRight, Download
} from 'lucide-react';
import signalsData from '../data/signals.json';
import wefaxData from '../data/wefax_stations.json';
import tscmData from '../data/tscm_frequencies.json';

interface SigintConsoleProps {
  telemetry: Telemetry;
  onTune: (freqHz: number, modulation?: string) => void;
  addLog: (level: 'INFO' | 'WARNING' | 'ERROR' | 'RF', source: string, message: string) => void;
  activeChannels: RfChannel[];
  onAddChannel: (channel: RfChannel) => void;
}

// Convert kHz to Hz helper
const khzToHz = (khz: number) => khz * 1000;

export const SigintConsole: React.FC<SigintConsoleProps> = ({
  telemetry,
  onTune,
  addLog,
  activeChannels,
  onAddChannel
}) => {
  const [subTab, setSubTab] = useState<'signals' | 'tscm' | 'wefax'>('signals');

  // ==========================================
  // SIGNALS CATALOG STATE
  // ==========================================
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Categories extraction
  const categoriesList = useMemo(() => {
    const allCats = new Set<string>();
    signalsData.forEach(sig => {
      if (sig.categories) {
        sig.categories.forEach(c => allCats.add(c.toUpperCase()));
      }
    });
    return ['ALL', ...Array.from(allCats).sort()];
  }, []);

  const filteredSignals = useMemo(() => {
    return signalsData.filter(sig => {
      const matchesSearch = 
        sig.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sig.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (sig.categories && sig.categories.some(c => c.toLowerCase().includes(searchQuery.toLowerCase())));
      
      const matchesCategory = 
        selectedCategory === 'ALL' || 
        (sig.categories && sig.categories.some(c => c.toUpperCase() === selectedCategory));

      return matchesSearch && matchesCategory;
    });
  }, [searchQuery, selectedCategory]);

  // ==========================================
  // TSCM TACTICAL SWEEPER STATE
  // ==========================================
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>('quick');
  const [isSweeping, setIsSweeping] = useState(false);
  const [sweepProgress, setSweepProgress] = useState(0);
  const [sweepCurrentFreq, setSweepCurrentFreq] = useState<number>(88.0);
  const [sweepLog, setSweepLog] = useState<string[]>([]);
  const [detectedThreats, setDetectedThreats] = useState<any[]>([]);
  const sweepIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const sweepPresets = tscmData.SWEEP_PRESETS;
  const activeSweepPreset = sweepPresets[selectedPresetKey as keyof typeof sweepPresets];

  const handleStartSweep = () => {
    if (isSweeping) {
      // Abort
      if (sweepIntervalRef.current) clearInterval(sweepIntervalRef.current);
      setIsSweeping(false);
      setSweepProgress(0);
      addLog('WARNING', 'TSCM', `Tactical surveillance sweep aborted by user.`);
      setSweepLog(prev => [...prev, `[ABORT] Sweeper stopped at ${sweepCurrentFreq.toFixed(3)} MHz. Baseline compromised.`]);
      return;
    }

    setIsSweeping(true);
    setSweepProgress(0);
    setDetectedThreats([]);
    setSweepLog([
      `[START] Initializing Tactical TSCM RF Sweeper...`,
      `[START] Loading Preset configuration: ${activeSweepPreset.name}`,
      `[START] Scanning ${activeSweepPreset.ranges.length} spectrum bands for wireless bugs...`
    ]);
    addLog('INFO', 'TSCM', `TSCM Tactical Sweep initiated: ${activeSweepPreset.name}`);

    let currentRangeIndex = 0;
    let progress = 0;
    const ranges = activeSweepPreset.ranges;

    if (ranges.length === 0) {
      // WiFi/BLE only scanning
      sweepIntervalRef.current = setInterval(() => {
        progress += 10;
        setSweepProgress(progress);
        
        if (progress === 30) {
          setSweepLog(prev => [...prev, `[BLE] Sniffing Bluetooth Advertising Packets (2402 - 2480 MHz)...`]);
        }
        if (progress === 60) {
          setSweepLog(prev => [...prev, `[WIFI] Analyzing WiFi Beacons for rogue camera signature MACs...`]);
        }

        if (progress >= 100) {
          if (sweepIntervalRef.current) clearInterval(sweepIntervalRef.current);
          setIsSweeping(false);
          setSweepProgress(100);
          generateThreatsForSweep();
        }
      }, 300);
      return;
    }

    let currentFreq = ranges[0].start;
    setSweepCurrentFreq(currentFreq);

    sweepIntervalRef.current = setInterval(() => {
      progress += 2;
      setSweepProgress(progress);

      // Rapidly tune frequency during sweep to simulate actual analyzer tuning
      const activeRange = ranges[currentRangeIndex];
      const step = activeRange.step || 0.1;
      currentFreq += step;

      if (currentFreq > activeRange.end) {
        currentRangeIndex++;
        if (currentRangeIndex < ranges.length) {
          currentFreq = ranges[currentRangeIndex].start;
          setSweepLog(prev => [...prev, `[BAND] Switching to ${ranges[currentRangeIndex].name}: ${ranges[currentRangeIndex].start} - ${ranges[currentRangeIndex].end} MHz`]);
        } else {
          currentFreq = activeRange.end;
        }
      }

      setSweepCurrentFreq(currentFreq);

      // Periodically output some tactical log items
      if (progress % 10 === 0 && progress < 100) {
        const potentialAnomalies = [
          `[SCAN] Auditing ${currentFreq.toFixed(3)} MHz (Squelch: 15dB) - CLEAR`,
          `[SIG] Carrier detected at ${currentFreq.toFixed(3)} MHz - Analyzing harmonic ratio...`,
          `[RF] Scanning intermediate frequency filter (IF: 455kHz)...`,
          `[TSCM] Checking signal flatness on ${(currentFreq).toFixed(1)} MHz...`
        ];
        const randomLog = potentialAnomalies[Math.floor(Math.random() * potentialAnomalies.length)];
        setSweepLog(prev => [...prev, randomLog]);
      }

      if (progress >= 100) {
        if (sweepIntervalRef.current) clearInterval(sweepIntervalRef.current);
        setIsSweeping(false);
        setSweepProgress(100);
        generateThreatsForSweep();
      }
    }, 80);
  };

  const generateThreatsForSweep = () => {
    // Generate simulated surveillance threats based on chosen sweep type
    const found: any[] = [];
    const sourceFrequencies = tscmData.SURVEILLANCE_FREQUENCIES;

    setSweepLog(prev => [...prev, `[COMPLETE] Sweep completed. Generating vulnerability report...`]);
    addLog('INFO', 'TSCM', `TSCM Sweep complete. Compiling localized RF threat signatures.`);

    // Helper to generate a localized threat
    const createThreat = (category: string, item: any) => {
      // Pick a random frequency inside the target range
      const freqMhz = item.start + Math.random() * (item.end - item.start);
      return {
        name: item.name,
        frequencyHz: Math.round(freqMhz * 1e6),
        risk: item.risk || 'high',
        category: category,
        strengthDb: -40 - Math.round(Math.random() * 30), // -40dBm to -70dBm
        description: `Covert analog/digital spy bug transmitter conforming to ${item.name} specifications. Critical security threat.`
      };
    };

    if (selectedPresetKey === 'quick' || selectedPresetKey === 'standard' || selectedPresetKey === 'full') {
      // Add random bug or wireless mic
      if (Math.random() > 0.3) {
        const mic = sourceFrequencies.wireless_mics[Math.floor(Math.random() * sourceFrequencies.wireless_mics.length)];
        found.push(createThreat('wireless_mics', mic));
      }
      if (Math.random() > 0.5) {
        const bug = sourceFrequencies.common_bugs[Math.floor(Math.random() * sourceFrequencies.common_bugs.length)];
        found.push(createThreat('common_bugs', bug));
      }
    } else if (selectedPresetKey === 'wireless_cameras') {
      const cam = sourceFrequencies.wireless_cameras[Math.floor(Math.random() * sourceFrequencies.wireless_cameras.length)];
      found.push(createThreat('wireless_cameras', cam));
    } else if (selectedPresetKey === 'gps_trackers') {
      const tracker = sourceFrequencies.gps_trackers[Math.floor(Math.random() * sourceFrequencies.gps_trackers.length)];
      found.push(createThreat('gps_trackers', tracker));
    } else if (selectedPresetKey === 'body_worn') {
      const body = sourceFrequencies.body_worn[Math.floor(Math.random() * sourceFrequencies.body_worn.length)];
      found.push(createThreat('body_worn', body));
    } else if (selectedPresetKey === 'bluetooth_only') {
      // BLE Tracker
      const signatures = Object.values(tscmData.BLE_TRACKER_SIGNATURES);
      const signature: any = signatures[Math.floor(Math.random() * signatures.length)];
      found.push({
        name: signature.name || 'Unknown BLE Tracker',
        frequencyHz: 2402000000 + Math.floor(Math.random() * 78) * 1000000,
        risk: signature.risk || 'high',
        category: 'bluetooth',
        strengthDb: -55,
        description: `${signature.description || 'Active Bluetooth tracker beacon.'} broadcasting telemetry payloads.`
      });
    } else if (selectedPresetKey === 'wifi_only') {
      // WiFi hidden camera
      const macPrefixEntries = Object.entries(tscmData.WIFI_CAMERA_PATTERNS.mac_prefixes);
      const [prefix, vendor] = macPrefixEntries[Math.floor(Math.random() * macPrefixEntries.length)];
      found.push({
        name: `Hidden Cam (${vendor})`,
        frequencyHz: 2412000000 + Math.floor(Math.random() * 11) * 5000000,
        risk: 'critical',
        category: 'wifi',
        strengthDb: -48,
        description: `Potential active covert spy camera broadcasting on WiFi standard channel. Ident MAC vendor guess: ${vendor} (${prefix}:XX:XX:XX).`
      });
    }

    if (found.length === 0) {
      // Add one default safe report so user doesn't get disappointed
      found.push({
        name: "Standard Local Leakage",
        frequencyHz: 433920000,
        risk: "low",
        category: "ism_bands",
        strengthDb: -82,
        description: "Low power localized ISM band keyfob or weather station sensor. Poses no spy/surveillance risk."
      });
    }

    setDetectedThreats(found);
    setSweepLog(prev => [
      ...prev,
      `[COMPLETE] TSCM Audit Finished. Found ${found.length} suspect signal anomalies.`,
      `[SECURITY] Baseline analysis compiled. Review detected listings below.`
    ]);
  };

  useEffect(() => {
    return () => {
      if (sweepIntervalRef.current) clearInterval(sweepIntervalRef.current);
    };
  }, []);


  // ==========================================
  // HF WEATHER FAX (WEFAX) STATE
  // ==========================================
  const [selectedStationIndex, setSelectedStationIndex] = useState<number>(0);
  const [wefaxSearch, setWefaxSearch] = useState('');

  const filteredStations = useMemo(() => {
    return wefaxData.stations.filter(st => 
      st.name.toLowerCase().includes(wefaxSearch.toLowerCase()) ||
      st.city.toLowerCase().includes(wefaxSearch.toLowerCase()) ||
      st.country.toLowerCase().includes(wefaxSearch.toLowerCase()) ||
      st.callsign.toLowerCase().includes(wefaxSearch.toLowerCase())
    );
  }, [wefaxSearch]);

  const activeStation = filteredStations[selectedStationIndex] || filteredStations[0] || wefaxData.stations[0];

  // Convert station coordinates for mapping onto our styled retro flat SVG map
  // Map dimensions: width=600, height=300
  // Latitude goes from +90 (North) to -90 (South) -> Y goes from 0 to 300
  // Longitude goes from -180 (West) to +180 (East) -> X goes from 0 to 600
  const getMapCoords = (lat: number, lon: number) => {
    const x = ((lon + 180) * 600) / 360;
    const y = ((90 - lat) * 300) / 180;
    return { x, y };
  };

  return (
    <div className="h-full flex flex-col min-h-0 bg-[#161B22] border border-[#30363D] rounded-xl overflow-hidden shadow-2xl">
      {/* Header Tabs */}
      <div className="flex items-center justify-between bg-[#1D242E] px-4 py-3 border-b border-[#30363D] shrink-0 font-mono">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#2ECC71] animate-pulse" />
          <span className="text-xs font-black text-[#E6EDF3] tracking-widest uppercase">SIGINT COVERT INTERCEPT CONSOLE</span>
        </div>
        <div className="flex bg-[#0D1117] p-1 rounded-md border border-[#30363D] gap-1">
          {[
            { id: 'signals', label: '📡 RF Database', icon: Radio },
            { id: 'tscm', label: '🛡️ TSCM Sweep', icon: Shield },
            { id: 'wefax', label: '🛰️ WEFAX Stations', icon: Compass }
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id as any)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[10px] font-bold tracking-wide transition-all cursor-pointer ${
                  subTab === tab.id 
                    ? 'bg-[#2ECC71] text-[#0B0E14]' 
                    : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#30363D]/40'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Pane */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        
        {/* ========================================================
            SUB-TAB: SIGNALS CATALOG
            ======================================================== */}
        {subTab === 'signals' && (
          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden font-mono">
            {/* Left sidebar: Search & Categories */}
            <div className="w-full md:w-[220px] bg-[#0D1117]/60 border-r border-[#30363D] p-3 flex flex-col gap-3 shrink-0">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-[#8B949E]" />
                <input
                  type="text"
                  placeholder="Filter signals..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-[#30363D] rounded-md pl-8 pr-3 py-2 text-xs text-[#E6EDF3] placeholder-[#8B949E]/70 focus:outline-none focus:border-[#2ECC71]"
                />
              </div>

              <div className="flex-1 overflow-y-auto min-h-0">
                <h4 className="text-[9px] font-black uppercase text-[#8B949E] mb-2 px-1 tracking-wider">RF Spectrum Classes</h4>
                <div className="space-y-1">
                  {categoriesList.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`w-full text-left text-[11px] px-2 py-1.5 rounded transition-all cursor-pointer flex justify-between items-center ${
                        selectedCategory === cat 
                          ? 'bg-[#2ECC71]/10 text-[#2ECC71] border-l-2 border-[#2ECC71] font-bold' 
                          : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#161B22]'
                      }`}
                    >
                      <span className="truncate">{cat}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right panel: Main Signals Table */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="bg-[#0B0E14]/30 px-4 py-2 border-b border-[#30363D] text-[10px] text-[#8B949E] flex justify-between">
                <span>Active Database: <b className="text-[#2ECC71]">{signalsData.length} RF profiles</b> loaded</span>
                <span>Matches: <b className="text-[#E6EDF3]">{filteredSignals.length}</b></span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 select-text">
                {filteredSignals.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-[#8B949E] p-8">
                    <Radio className="w-10 h-10 mb-2 opacity-30" />
                    <p className="text-xs">No signals matching filter rules found.</p>
                  </div>
                ) : (
                  filteredSignals.map((sig) => {
                    const minHz = sig.frequency_ranges[0]?.min_hz;
                    const maxHz = sig.frequency_ranges[0]?.max_hz;
                    const centerHz = Math.round((minHz + maxHz) / 2);
                    const isPresetRegistered = activeChannels.some(ch => ch.frequencyHz === centerHz);

                    return (
                      <div 
                        key={sig.id} 
                        className="p-3.5 bg-[#0D1117]/80 rounded-lg border border-[#30363D] hover:border-[#2ECC71]/40 transition-all flex flex-col md:flex-row md:items-start justify-between gap-4"
                      >
                        <div className="flex-1 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-xs font-bold text-[#E6EDF3]">{sig.name}</h3>
                            {sig.categories?.map(c => (
                              <span key={c} className="text-[9px] bg-[#161B22] border border-[#30363D] text-[#8B949E] px-1.5 py-0.5 rounded uppercase">
                                {c}
                              </span>
                            ))}
                          </div>
                          <p className="text-[11px] text-[#8B949E] leading-relaxed max-w-2xl">{sig.description}</p>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[10px] pt-1">
                            <div>
                              <span className="text-[#8B949E] block">Frequency:</span>
                              <span className="text-[#2ECC71] font-bold">
                                {minHz === maxHz 
                                  ? `${(minHz / 1e6).toFixed(3)} MHz` 
                                  : `${(minHz / 1e6).toFixed(1)} - ${(maxHz / 1e6).toFixed(1)} MHz`}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#8B949E] block">Modulation:</span>
                              <span className="text-[#3498DB] uppercase">{sig.modulations?.join(', ') || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-[#8B949E] block">Bandwidth:</span>
                              <span className="text-amber-500">
                                {sig.bandwidth_range 
                                  ? `${(sig.bandwidth_range.min_hz / 1e3).toFixed(0)}-${(sig.bandwidth_range.max_hz / 1e3).toFixed(0)} kHz` 
                                  : 'Variable'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#8B949E] block">Distribution:</span>
                              <span className="text-violet-400 uppercase truncate block max-w-[120px]">{sig.regions?.join(', ') || 'Global'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex md:flex-col gap-2 shrink-0 md:w-[130px] justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              onTune(centerHz, sig.modulations?.[0] || 'FM');
                              addLog('RF', 'SIGINT', `Tuned receiver to catalog reference center: ${sig.name} at ${(centerHz / 1e6).toFixed(3)} MHz.`);
                            }}
                            className="flex-1 py-1.5 bg-[#1b2b20] text-[#2ECC71] border border-[#238636]/50 hover:border-[#2ECC71] rounded text-[10px] font-bold cursor-pointer transition-all flex items-center justify-center gap-1"
                          >
                            <Radio className="w-3 h-3" />
                            <span>TUNE TO CENTER</span>
                          </button>
                          
                          <button
                            type="button"
                            disabled={isPresetRegistered}
                            onClick={() => {
                              const newCh: RfChannel = {
                                name: sig.name,
                                frequencyHz: centerHz,
                                powerDb: -18,
                                modulation: sig.modulations?.[0] === 'WFM' || sig.modulations?.[0] === 'FM' ? 'FM' : 'AM',
                                description: `Signal definition imported from SIGINT catalog.`
                              };
                              onAddChannel(newCh);
                              addLog('INFO', 'SIGINT', `Registered "${sig.name}" as an active channel preset at ${(centerHz / 1e6).toFixed(3)} MHz.`);
                            }}
                            className={`flex-1 py-1.5 border rounded text-[10px] font-bold transition-all flex items-center justify-center gap-1 ${
                              isPresetRegistered 
                                ? 'bg-[#161B22] border-[#30363D] text-[#8B949E] cursor-not-allowed'
                                : 'bg-[#1c232d] border-[#3498DB]/40 text-[#3498DB] hover:border-[#3498DB] cursor-pointer'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            <span>{isPresetRegistered ? 'IN WATERFALL' : 'INJECT WATERFALL'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            SUB-TAB: TSCM BUG SWEEPER
            ======================================================== */}
        {subTab === 'tscm' && (
          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden font-mono">
            {/* Left side: Sweeper configuration & Sweep Panel */}
            <div className="w-full md:w-[320px] bg-[#0D1117]/60 border-r border-[#30363D] p-4 flex flex-col gap-4 shrink-0 min-h-0 overflow-y-auto">
              <div>
                <span className="text-[10px] text-[#2ECC71] font-bold uppercase tracking-widest block mb-1">COUNTERMEASURES MODULE</span>
                <h3 className="text-sm font-bold text-[#E6EDF3]">Tactical RF Sweep</h3>
                <p className="text-[11px] text-[#8B949E] leading-relaxed mt-1">
                  Perform localized spectral sweeps to detect covert wireless audio, spy bugs, hidden cameras, and active beacons.
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-[9px] text-[#8B949E] font-bold uppercase block mb-1">Sweep Profile</span>
                {Object.keys(sweepPresets).map((key) => {
                  const p = sweepPresets[key as keyof typeof sweepPresets];
                  return (
                    <button
                      key={key}
                      onClick={() => !isSweeping && setSelectedPresetKey(key)}
                      disabled={isSweeping}
                      className={`w-full text-left p-2.5 rounded transition-all border ${
                        isSweeping ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        selectedPresetKey === key
                          ? 'bg-[#2ECC71]/10 border-[#2ECC71]/40 text-[#2ECC71]'
                          : 'bg-[#0D1117] border-[#30363D] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#8B949E]/30'
                      }`}
                    >
                      <div className="flex justify-between items-center font-bold text-[11px]">
                        <span>{p.name}</span>
                        <span className="text-[9px] bg-[#161B22] border border-[#30363D] px-1 py-0.5 rounded text-[#8B949E]">
                          {p.duration_seconds}s
                        </span>
                      </div>
                      <p className="text-[10px] text-[#8B949E] mt-0.5 leading-relaxed truncate">{p.description}</p>
                    </button>
                  );
                })}
              </div>

              {/* Sweep Controls Console */}
              <div className="bg-[#0B0E14] border border-[#30363D] rounded-lg p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[#8B949E] font-bold uppercase">SWEEPER CORE STATUS</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isSweeping ? 'bg-[#2D1B1B] text-[#E36049] animate-pulse' : 'bg-[#1b2b20] text-[#2ECC71]'}`}>
                    {isSweeping ? 'ACTIVE SWEEPING' : 'IDLE READY'}
                  </span>
                </div>

                {/* Sweep Gauge Display */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-[#8B949E]">Active Freq:</span>
                    <span className="text-[#2ECC71] font-bold">
                      {isSweeping ? `${sweepCurrentFreq.toFixed(3)} MHz` : `${(telemetry.frequencyHz / 1e6).toFixed(3)} MHz`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#161B22] rounded-full overflow-hidden border border-[#30363D]">
                    <div 
                      className="h-full bg-[#2ECC71] transition-all duration-75"
                      style={{ width: `${sweepProgress}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] text-[#8B949E]">
                    <span>0%</span>
                    <span>TSCM PROGRESS: {sweepProgress}%</span>
                    <span>100%</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartSweep}
                  className={`w-full py-2.5 rounded font-mono text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 ${
                    isSweeping
                      ? 'bg-[#E36049] hover:bg-[#E36049]/90 text-[#0B0E14]'
                      : 'bg-[#2ECC71] hover:bg-[#2ECC71]/90 text-[#0B0E14] shadow-lg shadow-[#2ECC71]/20'
                  }`}
                >
                  {isSweeping ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  <span>{isSweeping ? '🛑 ABORT SPECTRUM SWEEP' : '🚀 INITIATE TAC-SWEEP'}</span>
                </button>
              </div>
            </div>

            {/* Right side: Sweep Output Logs & Threat Detections */}
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Top: Threat detections */}
              <div className="flex-1 min-h-0 flex flex-col border-b border-[#30363D]">
                <div className="bg-[#0B0E14]/30 px-4 py-2 border-b border-[#30363D] text-[10px] text-[#8B949E] flex justify-between">
                  <span>DETECTED LOCALIZED RF THREAT SIGNATURES</span>
                  <span className="text-[#E36049] font-bold">{detectedThreats.length} Anomaly Reports</span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {isSweeping ? (
                    <div className="h-full flex flex-col items-center justify-center text-[#8B949E] py-8 text-center">
                      <RefreshCw className="w-10 h-10 animate-spin mb-3 text-[#2ECC71]" />
                      <p className="text-xs font-bold text-[#E6EDF3]">Sweeping frequency spectrum...</p>
                      <p className="text-[11px] text-[#8B949E] mt-1">Analyzing spectral waterfall and signal peak harmonics.</p>
                    </div>
                  ) : detectedThreats.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-[#8B949E] py-8 text-center">
                      <Shield className="w-10 h-10 mb-2 opacity-30 text-[#2ECC71]" />
                      <p className="text-xs">No localized surveillance sweeps executed yet.</p>
                      <p className="text-[11px] text-[#8B949E] mt-0.5">Select a sweep profile on the left and run a tactical audit.</p>
                    </div>
                  ) : (
                    detectedThreats.map((threat, index) => {
                      const isHigh = threat.risk === 'high' || threat.risk === 'critical';
                      return (
                        <div 
                          key={index} 
                          className="p-3 bg-[#0D1117] border border-[#30363D] rounded-lg hover:border-[#E36049]/30 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${isHigh ? 'bg-[#E36049] animate-pulse' : 'bg-amber-500'}`} />
                              <h4 className="text-xs font-black text-[#E6EDF3] uppercase">{threat.name}</h4>
                              <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                threat.risk === 'critical' ? 'bg-[#2D1B1B] text-[#E36049] border border-[#E36049]/40' :
                                threat.risk === 'high' ? 'bg-[#2D1B1B] text-[#E36049]' : 'bg-[#2b2014] text-amber-500'
                              }`}>
                                {threat.risk} risk
                              </span>
                            </div>
                            <p className="text-[11px] text-[#8B949E] leading-relaxed">{threat.description}</p>
                            <div className="flex gap-4 text-[10px] text-[#8B949E] pt-0.5">
                              <span>Target: <b className="text-[#E6EDF3]">{(threat.frequencyHz / 1e6).toFixed(3)} MHz</b></span>
                              <span>Signal Strength: <b className="text-[#E36049]">{threat.strengthDb} dBm</b></span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onTune(threat.frequencyHz, threat.category.includes('wifi') || threat.category.includes('bluetooth') ? 'FM' : 'AM');
                              addLog('RF', 'TSCM', `Tuned receiver to suspected spy beacon frequency: ${(threat.frequencyHz / 1e6).toFixed(3)} MHz.`);
                            }}
                            className="py-1.5 px-3 bg-[#2D1B1B] text-[#E36049] border border-[#E36049]/30 hover:border-[#E36049] rounded text-[10px] font-bold cursor-pointer transition-all flex items-center justify-center gap-1 shrink-0"
                          >
                            <Radio className="w-3 h-3 text-[#E36049]" />
                            <span>ISOLATE FREQUENCY</span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Bottom: Sweeper Live Terminal log */}
              <div className="h-[120px] bg-[#0B0E14] p-3 font-mono text-[10px] leading-relaxed text-[#8B949E] overflow-y-auto border-t border-[#30363D] shrink-0 select-text">
                <span className="text-[#2ECC71] font-bold block mb-1">TSCM PROCESS TERMINAL:</span>
                {sweepLog.length === 0 ? (
                  <span className="opacity-40">Sweeper engine offline. Pending localized audit...</span>
                ) : (
                  sweepLog.map((line, i) => (
                    <div key={i} className="truncate">
                      <span className="text-[#2ECC71]">root@kali:~# </span>
                      {line}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            SUB-TAB: WEFAX WEATHER FAX BROADCASTS
            ======================================================== */}
        {subTab === 'wefax' && (
          <div className="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden font-mono">
            {/* Left lists column */}
            <div className="w-full xl:w-[280px] bg-[#0D1117]/60 border-r border-[#30363D] p-3 flex flex-col gap-3 shrink-0 min-h-0">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-[#8B949E]" />
                <input
                  type="text"
                  placeholder="Search stations..."
                  value={wefaxSearch}
                  onChange={(e) => {
                    setWefaxSearch(e.target.value);
                    setSelectedStationIndex(0);
                  }}
                  className="w-full bg-[#0B0E14] border border-[#30363D] rounded-md pl-8 pr-3 py-2 text-xs text-[#E6EDF3] placeholder-[#8B949E]/70 focus:outline-none focus:border-[#2ECC71]"
                />
              </div>

              <div className="flex-1 overflow-y-auto min-h-0 space-y-1">
                {filteredStations.map((st, i) => (
                  <button
                    key={st.name}
                    onClick={() => setSelectedStationIndex(i)}
                    className={`w-full text-left p-2 rounded transition-all flex items-center justify-between border ${
                      (filteredStations[selectedStationIndex]?.name === st.name)
                        ? 'bg-[#2ECC71]/10 border-[#2ECC71]/30 text-[#2ECC71] font-bold'
                        : 'bg-[#0D1117] border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#161B22]'
                    }`}
                  >
                    <div>
                      <span className="text-xs block text-[#E6EDF3] font-bold truncate">{st.name}</span>
                      <span className="text-[9px] text-[#8B949E]">{st.city}, {st.country}</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#2ECC71] bg-[#0D1117] border border-[#30363D] px-1.5 py-0.5 rounded font-black">
                      {st.callsign}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Right side maps & schedules column */}
            <div className="flex-1 flex flex-col min-h-0 overflow-y-auto xl:overflow-hidden p-4 space-y-4">
              {/* Retro SVG Map & Coordinates details */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center shrink-0">
                <div className="lg:col-span-8 bg-[#0D1117] rounded-xl border border-[#30363D] p-3 flex flex-col items-center">
                  <div className="w-full flex justify-between items-center text-[10px] text-[#8B949E] border-b border-[#30363D] pb-1.5 mb-1.5">
                    <span>GLOBAL WEFAX GEOLOCATION NETWORK</span>
                    <span className="text-[#2ECC71] font-bold">Coords: {activeStation?.coordinates[0]}°N, {activeStation?.coordinates[1]}°E</span>
                  </div>

                  {/* Stylized retro radar map of the world */}
                  <div className="relative w-full aspect-[2/1] max-w-[600px] border border-[#30363D]/40 rounded bg-[#07090E] overflow-hidden">
                    <svg className="w-full h-full opacity-60" viewBox="0 0 600 300">
                      {/* Grid background */}
                      <defs>
                        <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#161B22" strokeWidth="0.5" />
                        </pattern>
                      </defs>
                      <rect width="600" height="300" fill="url(#grid)" />
                      
                      {/* Equator and Prime Meridian line */}
                      <line x1="0" y1="150" x2="600" y2="150" stroke="#30363D" strokeWidth="0.5" strokeDasharray="3,3" />
                      <line x1="300" y1="0" x2="300" y2="300" stroke="#30363D" strokeWidth="0.5" strokeDasharray="3,3" />

                      {/* Map continents silhouettes representing world coordinate placement */}
                      {/* (Simple aesthetic vectors representing US coastlines, Europe, Asia, Australia, South America) */}
                      <path d="M 50 80 Q 90 90 120 70 T 170 120 T 150 180 T 110 220" fill="none" stroke="#30363D" strokeWidth="1" />
                      <path d="M 270 80 Q 330 60 360 80 T 420 120 T 540 80" fill="none" stroke="#30363D" strokeWidth="1" />
                      <path d="M 480 200 Q 520 220 540 240" fill="none" stroke="#30363D" strokeWidth="1" />

                      {/* Pins for ALL stations */}
                      {wefaxData.stations.map((st) => {
                        const { x, y } = getMapCoords(st.coordinates[0], st.coordinates[1]);
                        const isSelected = activeStation.name === st.name;
                        return (
                          <g key={st.name}>
                            <circle 
                              cx={x} 
                              cy={y} 
                              r={isSelected ? 4 : 2} 
                              fill={isSelected ? "#2ECC71" : "#30363D"} 
                              className={isSelected ? "animate-pulse" : ""}
                            />
                            {isSelected && (
                              <circle 
                                cx={x} 
                                cy={y} 
                                r="10" 
                                fill="none" 
                                stroke="#2ECC71" 
                                strokeWidth="0.5" 
                                className="animate-ping"
                                style={{ transformOrigin: `${x}px ${y}px`, animationDuration: '3s' }}
                              />
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                <div className="lg:col-span-4 space-y-3 p-1">
                  <div className="space-y-1">
                    <span className="text-[10px] text-[#2ECC71] font-bold uppercase tracking-widest block">STATION PROFILE</span>
                    <h3 className="text-base font-black text-[#E6EDF3]">{activeStation?.name}</h3>
                    <p className="text-xs text-[#8B949E]">{activeStation?.city}, {activeStation?.country}</p>
                  </div>

                  <div className="bg-[#0D1117] border border-[#30363D] rounded-lg p-3 text-xs space-y-2">
                    <div className="flex justify-between border-b border-[#30363D] pb-1.5">
                      <span className="text-[#8B949E]">Callsign:</span>
                      <span className="font-bold text-[#2ECC71]">{activeStation?.callsign}</span>
                    </div>
                    <div className="flex justify-between border-b border-[#30363D] pb-1.5">
                      <span className="text-[#8B949E]">IOC Coefficient:</span>
                      <span className="text-[#E6EDF3]">{activeStation?.ioc || '576 (Standard)'}</span>
                    </div>
                    <div className="flex justify-between pb-0.5">
                      <span className="text-[#8B949E]">Lines/Min (LPM):</span>
                      <span className="text-[#E6EDF3]">{activeStation?.lpm || 120}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Station broadcast frequencies & Schedules */}
              <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* WEFAX broadcast frequencies listing */}
                <div className="bg-[#0D1117]/60 rounded-xl border border-[#30363D] p-3 flex flex-col min-h-0">
                  <h4 className="text-[10px] font-black uppercase text-[#8B949E] border-b border-[#30363D] pb-2 mb-2 tracking-wider">
                    HF Broadcast Channels (USB/WEFAX)
                  </h4>
                  <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                    {activeStation?.frequencies?.map((freqItem: any, index: number) => {
                      const hz = khzToHz(freqItem.khz);
                      const isPresetRegistered = activeChannels.some(ch => ch.frequencyHz === hz);

                      return (
                        <div 
                          key={index} 
                          className="p-2.5 bg-[#0B0E14] border border-[#30363D] rounded-lg hover:border-[#2ECC71]/30 transition-all flex items-center justify-between gap-3"
                        >
                          <div>
                            <span className="text-xs font-bold text-[#E6EDF3] block">{(freqItem.khz / 1000).toFixed(3)} MHz</span>
                            <span className="text-[10px] text-[#8B949E]">{freqItem.description || 'Active Channel'}</span>
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onTune(hz, 'CW'); // WEFAX is technically CW/SSB (USB) modulation
                                addLog('RF', 'WEFAX', `Tuned receiver to WEFAX station "${activeStation.name}": ${(freqItem.khz).toFixed(1)} kHz.`);
                              }}
                              className="py-1 px-2 bg-[#1b2b20] text-[#2ECC71] border border-[#238636]/40 hover:border-[#2ECC71] rounded text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1"
                            >
                              <Radio className="w-3 h-3" />
                              <span>TUNE</span>
                            </button>

                            <button
                              type="button"
                              disabled={isPresetRegistered}
                              onClick={() => {
                                const newCh: RfChannel = {
                                  name: `${activeStation.callsign} WEFAX`,
                                  frequencyHz: hz,
                                  powerDb: -12,
                                  modulation: 'CW', // SSB Weather fax representation
                                  description: `HF Weather fax carrier of ${activeStation.name} located in ${activeStation.city}.`
                                };
                                onAddChannel(newCh);
                                addLog('INFO', 'WEFAX', `Registered ${activeStation.callsign} WEFAX preset at ${(hz/1e6).toFixed(3)} MHz.`);
                              }}
                              className={`py-1 px-2 border rounded text-[10px] font-bold transition-all flex items-center gap-1 ${
                                isPresetRegistered 
                                  ? 'bg-[#161B22] border-[#30363D] text-[#8B949E] cursor-not-allowed'
                                  : 'bg-[#1c232d] border-[#3498DB]/40 text-[#3498DB] hover:border-[#3498DB] cursor-pointer'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              <span>{isPresetRegistered ? 'SAVED' : '+ PRESET'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* WEFAX broadcast schedules listing */}
                <div className="bg-[#0D1117]/60 rounded-xl border border-[#30363D] p-3 flex flex-col min-h-0">
                  <h4 className="text-[10px] font-black uppercase text-[#8B949E] border-b border-[#30363D] pb-2 mb-2 tracking-wider">
                    UTC Daily Transmission Schedule
                  </h4>
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[11px]">
                    {activeStation?.schedule && activeStation.schedule.length > 0 ? (
                      activeStation.schedule.map((schItem: any, index: number) => (
                        <div 
                          key={index} 
                          className="p-2 bg-[#0B0E14] rounded border border-[#30363D]/60 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span className="font-bold text-[#E6EDF3]">{schItem.utc} UTC</span>
                            <span className="text-[#8B949E] truncate max-w-[140px]" title={schItem.content}>
                              - {schItem.content}
                            </span>
                          </div>
                          <span className="text-[9px] text-[#8B949E] bg-[#161B22] px-1.5 py-0.5 border border-[#30363D] rounded font-bold shrink-0">
                            {schItem.duration_min} min
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center text-[#8B949E] py-8">
                        <Info className="w-8 h-8 opacity-30 mb-1" />
                        <span className="text-xs">Continuous 24-Hour Broadcast loops.</span>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
