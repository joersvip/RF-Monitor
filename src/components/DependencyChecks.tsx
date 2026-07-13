import React, { useState } from 'react';
import { DependencyItem } from '../types';
import { ShieldCheck, ShieldAlert, Copy, CheckCircle2, AlertTriangle, RefreshCw, Terminal } from 'lucide-react';

interface DependencyChecksProps {
  dependencies: DependencyItem[];
  onTriggerCheck: () => void;
  isChecking: boolean;
}

export const DependencyChecks: React.FC<DependencyChecksProps> = ({
  dependencies,
  onTriggerCheck,
  isChecking,
}) => {
  const [selectedItem, setSelectedItem] = useState<DependencyItem | null>(dependencies[0] || null);
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(id);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const getStatusIcon = (status: DependencyItem['status']) => {
    switch (status) {
      case 'installed':
        return <CheckCircle2 className="w-5 h-5 text-[#2ECC71] shrink-0" />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />;
      case 'missing':
        return <ShieldAlert className="w-5 h-5 text-[#E36049] shrink-0" />;
    }
  };

  const getStatusBadge = (status: DependencyItem['status']) => {
    switch (status) {
      case 'installed':
        return <span className="bg-[#1b2b20] text-[#2ECC71] text-[10px] px-2.5 py-0.5 rounded-full border border-[#238636]/40 font-mono font-bold">SECURE</span>;
      case 'warning':
        return <span className="bg-amber-950/40 text-amber-400 text-[10px] px-2.5 py-0.5 rounded-full border border-amber-900/40 font-mono font-bold">WARNING</span>;
      case 'missing':
        return <span className="bg-[#2d1b1b] text-[#E36049] text-[10px] px-2.5 py-0.5 rounded-full border border-[#E36049]/40 font-mono font-bold">MISSING</span>;
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
      {/* Left List of Dependencies */}
      <div className="lg:col-span-7 flex flex-col bento-card p-4 h-full bg-[#161B22]">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#E6EDF3] uppercase tracking-wider font-mono">
              Linux Dependency Assessor
            </h3>
            <p className="text-xs text-[#8B949E] mt-0.5">
              Current environment status matrix for Kali Linux 2026 amd64
            </p>
          </div>

          <button
            onClick={onTriggerCheck}
            disabled={isChecking}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#238636] hover:bg-[#2EA043] text-white text-xs font-mono font-bold rounded-md disabled:opacity-50 cursor-pointer transition-all shrink-0 uppercase shadow-md shadow-[#238636]/15"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'VERIFYING...' : 'RE-SCAN'}</span>
          </button>
        </div>

        {/* Dependency list container */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
          {dependencies.map((dep) => (
            <div
              key={dep.name}
              onClick={() => setSelectedItem(dep)}
              className={`flex items-center justify-between p-3 rounded-md border cursor-pointer transition-all ${
                selectedItem?.name === dep.name
                  ? 'bg-[#0D1117] border-[#2ECC71]/40 shadow-sm shadow-[#2ECC71]/5 text-[#E6EDF3]'
                  : 'bg-[#0D1117]/30 border-[#30363D] hover:bg-[#30363D]/20 text-[#8B949E] hover:text-[#E6EDF3]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {getStatusIcon(dep.status)}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold truncate">{dep.name}</span>
                    <span className="text-[9px] font-mono bg-[#30363D]/40 px-1.5 py-0.5 rounded text-[#8B949E] uppercase">
                      {dep.category}
                    </span>
                  </div>
                  <div className="text-[10px] mt-0.5 font-mono truncate text-[#8B949E]">
                    Req: {dep.versionRequired} • {dep.description}
                  </div>
                </div>
              </div>

              <div className="shrink-0 ml-4">
                {getStatusBadge(dep.status)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right Details Panel for Selected Dependency */}
      <div className="lg:col-span-5 flex flex-col h-full bento-card overflow-hidden bg-[#161B22]">
        {selectedItem ? (
          <div className="flex flex-col h-full">
            {/* Details Header */}
            <div className="p-4 bg-[#0D1117] border-b border-[#30363D]">
              <span className="text-[9px] font-mono text-[#2ECC71] font-bold uppercase tracking-widest block mb-1">
                Dependency Blueprint
              </span>
              <h4 className="text-base font-bold text-[#E6EDF3] font-mono flex items-center gap-2">
                {selectedItem.name}
              </h4>
              <p className="text-xs text-[#8B949E] mt-1">{selectedItem.description}</p>
            </div>

            {/* Details Body */}
            <div className="p-4 flex-1 space-y-4 overflow-y-auto bg-[#0B0E14]/20">
              {/* Status Info */}
              <div>
                <span className="text-[10px] font-mono text-[#8B949E] uppercase tracking-wider block mb-1">Current State</span>
                <div className="flex items-center gap-2">
                  {getStatusIcon(selectedItem.status)}
                  <span className="text-xs font-semibold font-mono text-[#E6EDF3]">
                    {selectedItem.status === 'installed' && 'Fully Operational & Synced'}
                    {selectedItem.status === 'warning' && 'Configuration Error (Actions Required)'}
                    {selectedItem.status === 'missing' && 'Library Not Detected on Machine'}
                  </span>
                </div>
              </div>

              {/* Requirement details */}
              <div className="grid grid-cols-2 gap-3 bg-[#0D1117]/50 p-2.5 rounded-md border border-[#30363D]">
                <div>
                  <span className="text-[9px] font-mono text-[#8B949E] block">Required Version</span>
                  <span className="text-xs font-mono font-bold text-[#E6EDF3]">{selectedItem.versionRequired}</span>
                </div>
                <div>
                  <span className="text-[9px] font-mono text-[#8B949E] block">Subsystem Domain</span>
                  <span className="text-xs font-mono font-bold text-[#E6EDF3]">{selectedItem.category}</span>
                </div>
              </div>

              {/* Verify Command */}
              <div>
                <span className="text-[10px] font-mono text-[#8B949E] uppercase tracking-wider block mb-1">Verify Status Command</span>
                <div className="flex items-center justify-between bg-[#0B0E14] px-3 py-2 rounded-md border border-[#30363D] text-xs font-mono text-[#2ECC71] overflow-x-auto">
                  <code className="whitespace-nowrap">{selectedItem.verifyCmd}</code>
                  <button
                    onClick={() => copyToClipboard(selectedItem.verifyCmd, 'verify')}
                    className="ml-3 p-1.5 hover:bg-[#30363D]/50 text-[#8B949E] hover:text-[#E6EDF3] rounded transition-colors cursor-pointer"
                    title="Copy Command"
                  >
                    {copiedIndex === 'verify' ? (
                      <span className="text-[9px] text-emerald-400 font-bold uppercase">Copied</span>
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Installation Command */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono text-[#8B949E] uppercase tracking-wider">
                    Kali APT Fix Installation Command
                  </span>
                </div>
                <div className="bg-[#0B0E14]/90 p-3 rounded-md border border-[#30363D] shadow-inner flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3 text-xs font-mono text-[#E6EDF3]">
                    <code className="break-all whitespace-pre-wrap leading-relaxed">{selectedItem.installCmd}</code>
                    <button
                      onClick={() => copyToClipboard(selectedItem.installCmd, 'install')}
                      className="p-1.5 bg-[#30363D] hover:bg-[#30363D]/80 text-[#8B949E] hover:text-[#E6EDF3] rounded-md border border-[#30363D] transition-colors cursor-pointer shrink-0"
                      title="Copy Installer Command"
                    >
                      {copiedIndex === 'install' ? (
                        <span className="text-[9px] text-[#2ECC71] font-bold uppercase px-1">Copied</span>
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 text-[9px] font-mono text-[#E36049] bg-red-950/20 px-2 py-1.5 rounded-md border border-red-900/30">
                    <Terminal className="w-3 h-3 shrink-0" />
                    <span>Run this command inside your Kali Linux 2026 terminal to align systems.</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full p-6 text-center text-[#8B949E] font-mono text-xs">
            <Terminal className="w-8 h-8 text-[#30363D] mb-2 animate-pulse" />
            <span>Select a dependency from the matrix checklist to review installation protocols.</span>
          </div>
        )}
      </div>
    </div>
  );
};
