import React, { useState, useEffect, useRef } from 'react';
import { LogEntry } from '../types';
import { Terminal, Trash2, Copy, Download, Radio, ShieldAlert, Cpu } from 'lucide-react';

interface LogConsoleProps {
  logs: LogEntry[];
  onClearLogs: () => void;
}

export const LogConsole: React.FC<LogConsoleProps> = ({ logs, onClearLogs }) => {
  const [activeTab, setActiveTab] = useState<'system.log' | 'performance.log' | 'error.log' | 'rf.log'>('system.log');
  const [autoScroll, setAutoScroll] = useState(true);
  const consoleEndRef = useRef<HTMLDivElement | null>(null);

  // Filter logs by selected tab (which represents the target log file)
  const filteredLogs = logs.filter((log) => {
    if (activeTab === 'system.log') return log.source === 'System' || log.source === 'Bootstrap';
    if (activeTab === 'performance.log') return log.source === 'Performance';
    if (activeTab === 'error.log') return log.level === 'ERROR';
    if (activeTab === 'rf.log') return log.source === 'RF' || log.source === 'Tuner';
    return true;
  });

  // Auto scroll effect
  useEffect(() => {
    if (autoScroll && consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [filteredLogs, autoScroll]);

  const copyToClipboard = () => {
    const text = filteredLogs
      .map((l) => `${l.timestamp} [${l.level}] [${l.source}] - ${l.message}`)
      .join('\n');
    navigator.clipboard.writeText(text);
  };

  const downloadLogFile = () => {
    const text = filteredLogs
      .map((l) => `${l.timestamp} [${l.level}] [${l.source}] - ${l.message}`)
      .join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeTab;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getLevelStyle = (level: LogEntry['level']) => {
    switch (level) {
      case 'INFO':
        return 'text-[#2ECC71]';
      case 'WARNING':
        return 'text-amber-500 font-semibold';
      case 'ERROR':
        return 'text-red-500 font-extrabold animate-pulse';
      case 'RF':
        return 'text-[#3498DB] font-semibold';
    }
  };

  return (
    <div className="flex flex-col h-full bento-card overflow-hidden shadow-2xl">
      {/* Console Menu / Tab Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 p-2.5 bg-[#0D1117] border-b border-[#30363D] shrink-0">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5 px-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500/80"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#2ECC71]/80"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#3498DB]/80"></span>
          </div>
          <span className="text-[#8B949E] font-mono text-xs font-bold flex items-center gap-1">
            <Terminal className="w-3.5 h-3.5 text-[#2ECC71]" />
            <span>rfmonitor@kali: ~/.local/share/rfmonitor/</span>
          </span>
        </div>

        {/* Log File Tabs */}
        <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono">
          {(['system.log', 'performance.log', 'error.log', 'rf.log'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-2.5 py-1 rounded-md border cursor-pointer transition-all ${
                activeTab === tab
                  ? 'bg-[#30363D] border-[#30363D] text-[#2ECC71] font-bold shadow-md shadow-[#2ECC71]/5'
                  : 'bg-transparent border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#161B22]'
              }`}
            >
              {tab === 'system.log' && '📁 system.log'}
              {tab === 'performance.log' && '📊 performance.log'}
              {tab === 'error.log' && '⚠️ error.log'}
              {tab === 'rf.log' && '📡 rf.log'}
            </button>
          ))}
        </div>
      </div>

      {/* Terminal Display */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 font-mono text-[11px] leading-relaxed space-y-1.5 scroll-smooth bg-[#0B0E14]/40">
        {filteredLogs.length > 0 ? (
          filteredLogs.map((log, index) => (
            <div key={index} className="flex flex-col md:flex-row md:items-start gap-1 md:gap-3 hover:bg-[#161B22]/50 p-1 rounded-md transition-colors border-l-2 border-transparent hover:border-[#2ECC71]/30">
              <span className="text-[#8B949E] shrink-0 font-medium select-none">{log.timestamp}</span>
              <span className={`shrink-0 select-none font-bold text-[10px] uppercase w-[70px] ${getLevelStyle(log.level)}`}>
                [{log.level}]
              </span>
              <span className="text-[#E6EDF3] break-words flex-1 font-mono">
                {log.message}
              </span>
            </div>
          ))
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-[#8B949E] italic py-6 select-none font-mono">
            <span>-- No active logs written under this stream --</span>
          </div>
        )}
        <div ref={consoleEndRef} />
      </div>

      {/* Console Bottom Action Drawer */}
      <div className="flex items-center justify-between gap-4 px-4 py-2 bg-[#0D1117] border-t border-[#30363D] text-xs shrink-0 select-none">
        <label className="flex items-center gap-1.5 text-[#8B949E] font-mono text-[10px] cursor-pointer">
          <input
            type="checkbox"
            checked={autoScroll}
            onChange={(e) => setAutoScroll(e.target.checked)}
            className="rounded accent-[#2ECC71] border-[#30363D] bg-[#0B0E14] cursor-pointer"
          />
          <span>AUTO-SCROLL PORT</span>
        </label>

        <div className="flex items-center gap-2">
          <button
            onClick={copyToClipboard}
            className="flex items-center gap-1 px-2.5 py-1.5 hover:bg-[#161B22] text-[#8B949E] hover:text-[#E6EDF3] font-mono text-[10px] rounded-md border border-[#30363D] hover:border-[#8B949E]/40 cursor-pointer transition-colors"
            title="Copy current tab log"
          >
            <Copy className="w-3 h-3" />
            <span>COPY TAB</span>
          </button>
          
          <button
            onClick={downloadLogFile}
            className="flex items-center gap-1 px-2.5 py-1.5 hover:bg-[#161B22] text-[#8B949E] hover:text-[#E6EDF3] font-mono text-[10px] rounded-md border border-[#30363D] hover:border-[#8B949E]/40 cursor-pointer transition-colors"
            title="Download log file"
          >
            <Download className="w-3 h-3" />
            <span>DOWNLOAD</span>
          </button>

          <button
            onClick={onClearLogs}
            className="flex items-center gap-1 px-2.5 py-1.5 hover:bg-[#161B22] text-[#E36049] hover:text-red-400 font-mono text-[10px] rounded-md border border-[#30363D] hover:border-[#E36049]/40 cursor-pointer transition-all"
            title="Wipe current log cache"
          >
            <Trash2 className="w-3 h-3" />
            <span>CLEAR CACHE</span>
          </button>
        </div>
      </div>
    </div>
  );
};
