import React, { useEffect, useRef, useState } from 'react';
import { RfChannel, Telemetry } from '../types';
import { Volume2, VolumeX, Radio, Settings2 } from 'lucide-react';

interface SdrSpectrumCanvasProps {
  telemetry: Telemetry;
  channels: RfChannel[];
  onFpsUpdate: (fps: number) => void;
}

export const SdrSpectrumCanvas: React.FC<SdrSpectrumCanvasProps> = ({
  telemetry,
  channels,
  onFpsUpdate,
}) => {
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waterfallCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  
  // Audio state
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [volume, setVolume] = useState(30); // 0-100
  const audioContextRef = useRef<AudioContext | null>(null);
  const staticNoiseNodeRef = useRef<AudioWorkletNode | AudioBufferSourceNode | null>(null);
  const carrierNodeRef = useRef<OscillatorNode | null>(null);
  const staticGainNodeRef = useRef<GainNode | null>(null);
  const carrierGainNodeRef = useRef<GainNode | null>(null);

  // Performance FPS tracking
  const frameCount = useRef(0);
  const lastFpsTime = useRef(performance.now());

  // Waterfall scrolling buffer
  const waterfallBufferCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Initialize Audio Context on user interaction
  const initAudio = () => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        
        // 1. Create static noise (White Noise)
        const bufferSize = 2 * audioContextRef.current.sampleRate;
        const noiseBuffer = audioContextRef.current.createBuffer(1, bufferSize, audioContextRef.current.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }
        
        const noiseSource = audioContextRef.current.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        noiseSource.loop = true;
        
        const staticGain = audioContextRef.current.createGain();
        staticGain.gain.setValueAtTime(0.02, audioContextRef.current.currentTime);
        
        noiseSource.connect(staticGain);
        staticGain.connect(audioContextRef.current.destination);
        noiseSource.start();
        
        staticNoiseNodeRef.current = noiseSource;
        staticGainNodeRef.current = staticGain;

        // 2. Create carrier tone (representing demodulated audio wave)
        const osc = audioContextRef.current.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, audioContextRef.current.currentTime);
        
        const carrierGain = audioContextRef.current.createGain();
        carrierGain.gain.setValueAtTime(0.0, audioContextRef.current.currentTime);
        
        osc.connect(carrierGain);
        carrierGain.connect(audioContextRef.current.destination);
        osc.start();
        
        carrierNodeRef.current = osc;
        carrierGainNodeRef.current = carrierGain;
      } else if (audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume();
      }
    } catch (e) {
      console.error('Failed to initialize Web Audio API:', e);
    }
  };

  const toggleAudio = () => {
    if (!audioEnabled) {
      initAudio();
      setAudioEnabled(true);
    } else {
      // Mute everything
      if (staticGainNodeRef.current) staticGainNodeRef.current.gain.setValueAtTime(0, audioContextRef.current!.currentTime);
      if (carrierGainNodeRef.current) carrierGainNodeRef.current.gain.setValueAtTime(0, audioContextRef.current!.currentTime);
      setAudioEnabled(false);
    }
  };

  // Synchronize audio gains and frequencies with current tuning
  useEffect(() => {
    if (!audioEnabled || !audioContextRef.current) return;
    
    // Resume if context is suspended (browser autoplay policy security check)
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }

    const ctx = audioContextRef.current;
    const now = ctx.currentTime;
    
    if (!telemetry.hardwareAttached) {
      // If hardware is disconnected, just produce standard silence or small static
      staticGainNodeRef.current?.gain.setTargetAtTime(0.005, now, 0.1);
      carrierGainNodeRef.current?.gain.setTargetAtTime(0, now, 0.1);
      return;
    }

    // Determine tuning proximity to any of our simulated channels
    let minOffsetHz = Infinity;
    let nearestChannel: RfChannel | null = null;
    
    channels.forEach(ch => {
      const offset = Math.abs(telemetry.frequencyHz - ch.frequencyHz);
      if (offset < minOffsetHz) {
        minOffsetHz = offset;
        nearestChannel = ch;
      }
    });

    const tuningBandwidth = telemetry.bandwidthHz / 2;
    const masterVolumeFactor = volume / 100;

    if (nearestChannel && minOffsetHz < tuningBandwidth) {
      // Tuned inside the station's frequency passband!
      // Scale tone amplitude based on tuning accuracy (closeness to center)
      const proximityFactor = Math.max(0, 1 - minOffsetHz / tuningBandwidth); // 1 at center, 0 at edge
      
      // Demodulate: FM has sharp sound, AM has low hum, CW has steady tone beep
      const targetToneFreq = nearestChannel.audioFreq || 440;
      if (carrierNodeRef.current) {
        // Change pitch slightly based on frequency drift offset
        const frequencyPitchOffset = (telemetry.frequencyHz - nearestChannel.frequencyHz) / 1000;
        carrierNodeRef.current.frequency.setTargetAtTime(targetToneFreq + frequencyPitchOffset, now, 0.15);
      }

      // Proportional sound scaling
      const staticGainTarget = Math.max(0.002, (1 - proximityFactor) * 0.05) * masterVolumeFactor;
      const carrierGainTarget = (proximityFactor * 0.04) * masterVolumeFactor;

      staticGainNodeRef.current?.gain.setTargetAtTime(staticGainTarget, now, 0.1);
      carrierGainNodeRef.current?.gain.setTargetAtTime(carrierGainTarget, now, 0.1);
    } else {
      // Static noise only
      const targetStaticGain = 0.04 * masterVolumeFactor;
      staticGainNodeRef.current?.gain.setTargetAtTime(targetStaticGain, now, 0.1);
      carrierGainNodeRef.current?.gain.setTargetAtTime(0, now, 0.1);
    }
  }, [telemetry.frequencyHz, telemetry.bandwidthHz, telemetry.hardwareAttached, audioEnabled, volume, channels]);

  // Clean up audio nodes on unmount
  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  // Primary 2D Canvas rendering loop
  useEffect(() => {
    const specCanvas = spectrumCanvasRef.current;
    const watCanvas = waterfallCanvasRef.current;
    if (!specCanvas || !watCanvas) return;

    const specCtx = specCanvas.getContext('2d');
    const watCtx = watCanvas.getContext('2d');
    if (!specCtx || !watCtx) return;

    // Allocate an offline buffer canvas to scroll the waterfall
    if (!waterfallBufferCanvasRef.current) {
      waterfallBufferCanvasRef.current = document.createElement('canvas');
      waterfallBufferCanvasRef.current.width = watCanvas.width;
      waterfallBufferCanvasRef.current.height = watCanvas.height;
      const bufCtx = waterfallBufferCanvasRef.current.getContext('2d');
      if (bufCtx) {
        bufCtx.fillStyle = '#090a0f';
        bufCtx.fillRect(0, 0, watCanvas.width, watCanvas.height);
      }
    }
    const bufCanvas = waterfallBufferCanvasRef.current;
    const bufCtx = bufCanvas.getContext('2d')!;

    // Make sure offline buffer responds to container size modifications
    if (bufCanvas.width !== watCanvas.width || bufCanvas.height !== watCanvas.height) {
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = bufCanvas.width;
      tempCanvas.height = bufCanvas.height;
      const tempCtx = tempCanvas.getContext('2d')!;
      tempCtx.drawImage(bufCanvas, 0, 0);

      bufCanvas.width = watCanvas.width;
      bufCanvas.height = watCanvas.height;
      bufCtx.fillStyle = '#090a0f';
      bufCtx.fillRect(0, 0, watCanvas.width, watCanvas.height);
      bufCtx.drawImage(tempCanvas, 0, 0, watCanvas.width, watCanvas.height);
    }

    const width = specCanvas.width;
    const height = specCanvas.height;

    // Simulation parameters
    const fftPoints = 256;
    const spectrumData = new Float32Array(fftPoints);

    const render = () => {
      // 1. Calculate and update FPS counter
      frameCount.current++;
      const timeNow = performance.now();
      if (timeNow - lastFpsTime.current >= 1000) {
        const measuredFps = Math.round((frameCount.current * 1000) / (timeNow - lastFpsTime.current));
        onFpsUpdate(measuredFps);
        frameCount.current = 0;
        lastFpsTime.current = timeNow;
      }

      // 2. Synthesize FFT spectrum data based on active channels and noise floor
      const centerFreq = telemetry.frequencyHz;
      const span = telemetry.sampleRateSps;
      const minFreq = centerFreq - span / 2;
      const maxFreq = centerFreq + span / 2;

      // Base Noise Floor (with high-frequency random thermal fluctuations)
      const baseNoise = -55 - (telemetry.gain === 'auto' ? 5 : (telemetry.gain as number) / 5);
      
      for (let i = 0; i < fftPoints; i++) {
        const binFreq = minFreq + (i / fftPoints) * span;
        
        // Random thermal noise
        let val = baseNoise + Math.sin(i * 0.05) * 1.5 + (Math.random() - 0.5) * 3.5;

        // If hardware is unplugged, zero out signal peaks, show pure high static noise
        if (telemetry.hardwareAttached) {
          // Accumulate signal spikes from our channels
          channels.forEach(ch => {
            const freqDiff = Math.abs(binFreq - ch.frequencyHz);
            
            // Channel footprint is defined by bandwidth
            const channelBw = ch.frequencyHz === 98100000 || ch.frequencyHz === 97500000 ? 150000 : 25000; // FM is wide, AM/CW narrow
            
            if (freqDiff < channelBw) {
              const distanceFactor = 1 - freqDiff / channelBw; // 1 at center, 0 at outer edges
              
              // Synthesize peak shape with a smooth Gaussian bell curve
              const peakHeight = (ch.powerDb - baseNoise) * Math.exp(-Math.pow(freqDiff / (channelBw * 0.4), 2));
              
              // Inject a bit of dynamic signal modulation wave
              const modulationSpark = Math.sin(performance.now() * 0.05 + i * 0.2) * 2 * distanceFactor;
              val += peakHeight + modulationSpark;
            }
          });

          // Central DC Spike (inherent in standard direct conversion SDR tuners)
          const dcOffset = Math.abs(binFreq - centerFreq);
          if (dcOffset < (span * 0.005)) {
            val += (1 - dcOffset / (span * 0.005)) * 18;
          }
        }

        spectrumData[i] = val;
      }

      // 3. Clear and draw the FFT Spectrum line
      specCtx.fillStyle = '#0D1117';
      specCtx.fillRect(0, 0, width, height);

      // Draw horizontal Gridlines
      specCtx.strokeStyle = 'rgba(48, 54, 61, 0.6)';
      specCtx.lineWidth = 1;
      for (let db = -80; db <= 10; db += 10) {
        const y = height - ((db + 80) / 90) * height;
        specCtx.beginPath();
        specCtx.moveTo(0, y);
        specCtx.lineTo(width, y);
        specCtx.stroke();
        
        specCtx.fillStyle = '#8B949E';
        specCtx.font = '9px monospace';
        specCtx.fillText(`${db} dBm`, 5, y - 2);
      }

      // Draw vertical frequency Gridlines (offset labels from center)
      const numGrids = 6;
      for (let g = 1; g < numGrids; g++) {
        const x = (g / numGrids) * width;
        specCtx.beginPath();
        specCtx.moveTo(x, 0);
        specCtx.lineTo(x, height);
        specCtx.stroke();

        const gridFreq = minFreq + (g / numGrids) * span;
        specCtx.fillStyle = '#8B949E';
        specCtx.font = '9px monospace';
        specCtx.fillText(`${(gridFreq / 1e6).toFixed(3)} MHz`, x - 25, height - 6);
      }

      // Draw Center Tuning Line indicator (representing current local oscillator)
      specCtx.strokeStyle = 'rgba(46, 204, 113, 0.35)';
      specCtx.lineWidth = 1.5;
      specCtx.beginPath();
      specCtx.moveTo(width / 2, 0);
      specCtx.lineTo(width / 2, height);
      specCtx.stroke();

      // Draw actual RF spectrum wave path
      specCtx.strokeStyle = '#2ECC71'; // Bento Neon Green
      specCtx.lineWidth = 2;
      specCtx.shadowColor = 'rgba(46, 204, 113, 0.4)';
      specCtx.shadowBlur = 6;
      specCtx.beginPath();
      
      for (let i = 0; i < fftPoints; i++) {
        const x = (i / (fftPoints - 1)) * width;
        // Map dBm range [-80, 10] to canvas height
        const dbVal = Math.min(10, Math.max(-80, spectrumData[i]));
        const y = height - ((dbVal + 80) / 90) * height;
        
        if (i === 0) {
          specCtx.moveTo(x, y);
        } else {
          specCtx.lineTo(x, y);
        }
      }
      specCtx.stroke();
      specCtx.shadowBlur = 0; // reset shadow

      // 4. Update and scroll Waterfall heatmap
      // Move waterfall buffer downward by 1 pixel
      const watWidth = watCanvas.width;
      const watHeight = watCanvas.height;
      
      bufCtx.drawImage(bufCanvas, 0, 0, watWidth, watHeight - 1.5, 0, 1.5, watWidth, watHeight - 1.5);

      // Render the newest spectral data line at the very top (y=0) of the offline buffer canvas
      const lineImgData = bufCtx.createImageData(watWidth, 2);
      
      for (let x = 0; x < watWidth; x++) {
        const dataIndex = Math.floor((x / watWidth) * fftPoints);
        const dbVal = spectrumData[dataIndex];
        
        // Convert dBm value to a plasma color map gradient value [0.0, 1.0]
        // Color scale: -60 dBm is cold (dark purple), -20 dBm is hot (yellow/white)
        const t = Math.min(1.0, Math.max(0.0, (dbVal + 65) / 55));
        
        let r = 0, g = 0, b = 0;
        
        if (t < 0.25) {
          // Dark blue to Purple
          const factor = t / 0.25;
          r = Math.floor(factor * 30);
          g = 0;
          b = Math.floor(20 + factor * 80);
        } else if (t < 0.5) {
          // Purple to Red
          const factor = (t - 0.25) / 0.25;
          r = Math.floor(30 + factor * 110);
          g = Math.floor(factor * 10);
          b = Math.floor(100 - factor * 70);
        } else if (t < 0.75) {
          // Red to Yellow
          const factor = (t - 0.5) / 0.25;
          r = 227;
          g = Math.floor(10 + factor * 170);
          b = Math.floor(30 - factor * 20);
        } else {
          // Yellow to white-hot
          const factor = (t - 0.75) / 0.25;
          r = Math.floor(227 + factor * 28);
          g = Math.floor(180 + factor * 75);
          b = Math.floor(10 + factor * 245);
        }

        // Draw double row thickness for readability
        for (let row = 0; row < 2; row++) {
          const pixelIndex = (row * watWidth + x) * 4;
          lineImgData.data[pixelIndex] = r;
          lineImgData.data[pixelIndex + 1] = g;
          lineImgData.data[pixelIndex + 2] = b;
          lineImgData.data[pixelIndex + 3] = 255;
        }
      }
      
      bufCtx.putImageData(lineImgData, 0, 0);

      // Draw the scrolled buffer canvas onto the active display canvas
      watCtx.drawImage(bufCanvas, 0, 0);

      // Draw overlay tuning indicator lines on waterfall
      watCtx.strokeStyle = 'rgba(46, 204, 113, 0.25)';
      watCtx.lineWidth = 1;
      watCtx.beginPath();
      watCtx.moveTo(watWidth / 2, 0);
      watCtx.lineTo(watWidth / 2, watHeight);
      watCtx.stroke();

      animationRef.current = requestAnimationFrame(render);
    };

    animationRef.current = requestAnimationFrame(render);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [telemetry, channels]);

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Top SDR Spectrum Block */}
      <div className="relative flex-1 bento-card overflow-hidden min-h-[220px]">
        <div className="absolute top-2.5 left-3.5 z-10 flex items-center gap-1.5 bg-[#0D1117]/80 backdrop-blur-md px-2.5 py-1 rounded-md border border-[#30363D] text-[11px] font-mono font-medium text-[#8B949E]">
          <Radio className="w-3.5 h-3.5 text-[#2ECC71] animate-pulse" />
          <span className="font-bold tracking-wider uppercase text-[#E6EDF3]">PSD SPECTRUM ANALYZER</span>
        </div>
        
        <canvas
          ref={spectrumCanvasRef}
          width={800}
          height={260}
          className="w-full h-full block grid-bg"
          id="spectrum-canvas"
        />
      </div>

      {/* Bottom Spectrogram Waterfall Block */}
      <div className="relative h-[180px] bento-card overflow-hidden">
        <div className="absolute top-2.5 left-3.5 z-10 flex items-center gap-1.5 bg-[#0D1117]/80 backdrop-blur-md px-2.5 py-1 rounded-md border border-[#30363D] text-[11px] font-mono font-medium text-[#8B949E]">
          <Settings2 className="w-3.5 h-3.5 text-[#3498DB]" />
          <span className="font-bold tracking-wider uppercase text-[#E6EDF3]">SPECTROGRAM WATERFALL (PLASMA MAP)</span>
        </div>

        {/* Audio Demodulation overlays and control panel */}
        <div className="absolute top-2.5 right-3 z-10 flex items-center gap-2">
          {audioEnabled && (
            <div className="flex items-center gap-2 bg-[#0D1117]/80 backdrop-blur-md px-2.5 py-1 rounded-md border border-[#30363D] text-[10px] font-mono text-[#8B949E]">
              <span className="text-[#2ECC71] animate-ping">●</span>
              <span className="text-[#E6EDF3]">AUDIO ACTIVE</span>
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-16 h-1 accent-[#2ECC71] bg-[#30363D] rounded-full cursor-pointer"
                title="Demodulator Volume"
              />
            </div>
          )}
          <button
            onClick={toggleAudio}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-bold rounded-md cursor-pointer transition-all border ${
              audioEnabled
                ? 'bg-[#2ECC71] text-[#0B0E14] border-[#2ECC71] shadow-md shadow-[#2ECC71]/20 hover:opacity-90'
                : 'bg-[#30363D] hover:bg-[#8B949E]/20 text-[#E6EDF3] border-[#30363D]'
            }`}
          >
            {audioEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>MUTE</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>LISTEN RF</span>
              </>
            )}
          </button>
        </div>
        
        <canvas
          ref={waterfallCanvasRef}
          width={800}
          height={180}
          className="w-full h-full block"
          id="waterfall-canvas"
        />
      </div>
    </div>
  );
};
