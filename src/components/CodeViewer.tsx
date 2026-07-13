import React, { useState } from 'react';
import { SourceCodeFile } from '../types';
import { FileCode, Folder, Copy, Download, CheckCircle, ChevronRight, Terminal } from 'lucide-react';

interface CodeViewerProps {
  files: SourceCodeFile[];
}

export const CodeViewer: React.FC<CodeViewerProps> = ({ files }) => {
  const [selectedFile, setSelectedFile] = useState<SourceCodeFile | null>(files[0] || null);
  const [copied, setCopied] = useState(false);

  // Group files by category
  const categories = Array.from(new Set(files.map(f => f.category)));

  const handleCopy = () => {
    if (!selectedFile) return;
    navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!selectedFile) return;
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selectedFile.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
      {/* Left Sidebar: File Tree */}
      <div className="lg:col-span-4 flex flex-col bento-card p-3 h-full min-h-0 overflow-y-auto bg-[#161B22]">
        <h3 className="text-xs font-bold text-[#8B949E] font-mono uppercase tracking-wider mb-3 px-1.5 flex items-center gap-1.5 select-none">
          <Folder className="w-4 h-4 text-amber-500" />
          <span>Workspace Tree</span>
        </h3>

        <div className="space-y-3">
          {categories.map((cat) => (
            <div key={cat} className="space-y-1">
              <div className="text-[10px] font-mono text-[#8B949E] font-bold uppercase tracking-widest px-2 py-1 bg-[#0D1117] rounded-md border border-[#30363D]/30 select-none">
                {cat}
              </div>
              <div className="space-y-0.5">
                {files
                  .filter((f) => f.category === cat)
                  .map((f) => (
                    <button
                      key={f.path}
                      onClick={() => setSelectedFile(f)}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-left font-mono text-xs cursor-pointer transition-colors ${
                        selectedFile?.path === f.path
                          ? 'bg-[#0D1117] border-l-2 border-[#2ECC71] text-[#2ECC71]'
                          : 'bg-transparent text-[#8B949E] hover:bg-[#30363D]/20 hover:text-[#E6EDF3]'
                      }`}
                    >
                      <ChevronRight className={`w-3.5 h-3.5 transition-transform ${selectedFile?.path === f.path ? 'text-[#2ECC71] rotate-90' : 'text-[#30363D]'}`} />
                      <FileCode className={`w-3.5 h-3.5 shrink-0 ${selectedFile?.path === f.path ? 'text-[#2ECC71]' : 'text-[#8B949E]'}`} />
                      <span className="truncate">{f.name}</span>
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right Content: Source Code Display */}
      <div className="lg:col-span-8 flex flex-col h-full bento-card overflow-hidden bg-[#161B22]">
        {selectedFile ? (
          <div className="flex flex-col h-full overflow-hidden">
            {/* Header / Actions bar */}
            <div className="flex justify-between items-center px-4 py-2 bg-[#0D1117] border-b border-[#30363D] select-none shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <FileCode className="w-4 h-4 text-[#2ECC71]" />
                <span className="font-mono text-xs font-bold text-[#E6EDF3] truncate">
                  {selectedFile.path}
                </span>
                <span className="text-[9px] font-mono bg-[#0B0E14] text-[#8B949E] border border-[#30363D] px-1.5 py-0.5 rounded-md capitalize shrink-0">
                  {selectedFile.language}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#30363D] hover:bg-[#30363D]/80 text-[#E6EDF3] font-mono text-[10px] rounded-md border border-[#30363D] transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <CheckCircle className="w-3 h-3 text-[#2ECC71]" />
                      <span className="text-[#2ECC71]">COPIED!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>COPY</span>
                    </>
                  )}
                </button>

                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#30363D] hover:bg-[#30363D]/80 text-[#E6EDF3] font-mono text-[10px] rounded-md border border-[#30363D] transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>DOWNLOAD</span>
                </button>
              </div>
            </div>

            {/* Code Body Container */}
            <div className="flex-1 overflow-auto p-4 font-mono text-xs text-[#E6EDF3] leading-relaxed bg-[#0B0E14]/80">
              <pre className="select-text whitespace-pre overflow-x-auto">
                <code className="block">{selectedFile.content}</code>
              </pre>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full p-6 text-center text-[#8B949E] font-mono text-xs bg-[#0B0E14]/80">
            <FileCode className="w-10 h-10 text-[#30363D] mb-2 animate-pulse" />
            <span>Select a code file from the workspace tree to review.</span>
          </div>
        )}
      </div>
    </div>
  );
};
