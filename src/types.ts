export interface RfChannel {
  name: string;
  frequencyHz: number;
  powerDb: number;
  modulation: 'FM' | 'AM' | 'CW';
  description: string;
  audioFreq?: number;
}

export interface Telemetry {
  fps: number;
  cpu: number;
  ram: number;
  gpuActive: boolean;
  frequencyHz: number;
  gain: number | 'auto';
  bandwidthHz: number;
  sampleRateSps: number;
  biasT: boolean;
  hardwareAttached: boolean;
}

export interface DependencyItem {
  name: string;
  status: 'installed' | 'missing' | 'warning';
  category: 'System Core' | 'SDR Subsystem' | 'Python & Qt' | 'DSP Algorithms';
  versionRequired: string;
  description: string;
  installCmd: string;
  verifyCmd: string;
}

export interface LogEntry {
  timestamp: string;
  level: 'INFO' | 'WARNING' | 'ERROR' | 'RF';
  message: string;
  source: string;
}

export interface SourceCodeFile {
  name: string;
  path: string;
  category: 'Python Source' | 'Installer Scripts' | 'Debian Packaging' | 'AppImage Recipe' | 'Unit Tests';
  language: 'python' | 'bash' | 'ini' | 'yaml' | 'markdown';
  content: string;
}
