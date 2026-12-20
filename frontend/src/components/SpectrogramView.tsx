import React, { useEffect, useRef, useState } from "react";
import { Activity } from "lucide-react";
import type { AnalysisResponse } from "../lib/api";

interface SpectrogramViewProps {
  result: AnalysisResponse | null;
  loading: boolean;
}

/** Map normalized intensity [0, 1] to precision acoustic inferno/cyan-amber RGB. */
function colorMap(v: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, v));
  if (x < 0.25) {
    const t = x / 0.25;
    return [Math.round(11 + t * 12), Math.round(15 + t * 35), Math.round(24 + t * 72)];
  }
  if (x < 0.55) {
    const t = (x - 0.25) / 0.3;
    return [Math.round(23 + t * 33), Math.round(50 + t * 139), Math.round(96 + t * 152)];
  }
  if (x < 0.8) {
    const t = (x - 0.55) / 0.25;
    return [Math.round(56 + t * 189), Math.round(189 - t * 31), Math.round(248 - t * 237)];
  }
  const t = (x - 0.8) / 0.2;
  return [Math.round(245 + t * 10), Math.round(158 + t * 88), Math.round(11 + t * 210)];
}

/** Convert Hz to normalized top fraction [0..1] on a librosa Mel axis (fmin=20, fmax=8000). */
function hzToTopPercent(hz: number): number {
  const mel = (f: number) => 2595 * Math.log10(1 + f / 700);
  const mMin = mel(20);
  const mMax = mel(8000);
  const fracFromBottom = Math.max(0, Math.min(1, (mel(hz) - mMin) / (mMax - mMin)));
  return (1 - fracFromBottom) * 100;
}

const MEL_TICKS = [
  { hz: 8000, label: "8 kHz" },
  { hz: 4000, label: "4 kHz" },
  { hz: 2000, label: "2 kHz" },
  { hz: 1000, label: "1 kHz" },
  { hz: 20, label: "20 Hz" },
];

export const SpectrogramView: React.FC<SpectrogramViewProps> = ({ result, loading }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(640);

  // Track container width for crisp DPR-aware rendering without stretched text
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setCanvasWidth(Math.round(rect.width));
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !result) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const spec = result.physics_dsp.spectrogram_db;
    if (!spec.length || !spec[0].length) return;

    const nMels = spec.length;
    const nCols = spec[0].length;
    const cssW = Math.max(200, canvasWidth);
    const cssH = 230;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const offscreen = document.createElement("canvas");
    offscreen.width = nCols;
    offscreen.height = nMels;
    const offCtx = offscreen.getContext("2d");
    if (!offCtx) return;

    const img = offCtx.createImageData(nCols, nMels);
    const minDb = -72;
    const maxDb = 0;

    for (let r = 0; r < nMels; r++) {
      const srcRow = nMels - 1 - r;
      for (let c = 0; c < nCols; c++) {
        const db = spec[srcRow][c];
        const norm = (db - minDb) / (maxDb - minDb);
        const [R, G, B] = colorMap(norm);
        const idx = (r * nCols + c) * 4;
        img.data[idx] = R;
        img.data[idx + 1] = G;
        img.data[idx + 2] = B;
        img.data[idx + 3] = 255;
      }
    }
    offCtx.putImageData(img, 0, 0);

    ctx.clearRect(0, 0, cssW, cssH);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, cssW, cssH);

    // Highlight dominant resonance band on exact Mel coordinates
    const [lowHz, highHz] = result.physics_dsp.dominant_resonance_band_hz;
    const yTop = (hzToTopPercent(highHz) / 100) * cssH;
    const yBottom = (hzToTopPercent(lowHz) / 100) * cssH;
    const isFault = result.status !== "HEALTHY";

    ctx.save();
    ctx.fillStyle = isFault ? "rgba(239, 68, 68, 0.16)" : "rgba(56, 189, 248, 0.09)";
    ctx.fillRect(0, yTop, cssW, Math.max(4, yBottom - yTop));

    ctx.strokeStyle = isFault ? "rgba(248, 113, 113, 0.9)" : "rgba(56, 189, 248, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(0, yTop);
    ctx.lineTo(cssW, yTop);
    ctx.moveTo(0, yBottom);
    ctx.lineTo(cssW, yBottom);
    ctx.stroke();
    ctx.restore();
  }, [result, canvasWidth]);

  const isFault = result ? result.status !== "HEALTHY" : false;
  const bandTopPct = result
    ? hzToTopPercent(result.physics_dsp.dominant_resonance_band_hz[1])
    : 10;

  return (
    <div className="rounded-xl border border-panel-border bg-panel p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-spectral" />
          <h3 className="text-sm font-semibold text-slate-100">Mel-Spectrogram</h3>
          {result && (
            <span className="text-xs font-mono text-slate-400">
              {result.physics_dsp.duration_sec}s · 16 kHz
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
          <span>-72 dB</span>
          <div className="w-20 h-2 rounded-full bg-gradient-to-r from-[#0B0F18] via-[#38BDF8] via-70% to-[#FFF6DD]" />
          <span>0 dB</span>
        </div>
      </div>

      {loading ? (
        <div className="h-[230px] rounded-lg border border-panel-border bg-obsidian/70 flex items-center justify-center text-sm text-slate-400">
          Rendering spectrogram…
        </div>
      ) : !result ? (
        <div className="h-[230px] rounded-lg border border-dashed border-panel-border bg-obsidian/70 flex items-center justify-center text-sm text-slate-400">
          Select a recording to view its frequency map
        </div>
      ) : (
        <div className="flex gap-2.5">
          {/* Accurate Mel-scaled Y-axis ticks */}
          <div className="relative h-[230px] w-12 shrink-0 select-none">
            {MEL_TICKS.map((tick) => {
              const topPct = hzToTopPercent(tick.hz);
              const translate =
                topPct <= 2 ? "translateY(0%)" : topPct >= 98 ? "translateY(-100%)" : "translateY(-50%)";
              return (
                <span
                  key={tick.hz}
                  style={{ top: `${topPct}%`, transform: translate }}
                  className="absolute right-0 text-xs font-mono text-slate-400 leading-none"
                >
                  {tick.label}
                </span>
              );
            })}
          </div>

          <div className="flex-1 min-w-0">
            <div ref={containerRef} className="relative w-full h-[230px]">
              <canvas
                ref={canvasRef}
                className="w-full h-[230px] rounded-lg border border-panel-border block bg-obsidian"
              />
              {/* Crisp HTML overlay badge (never stretched or blurry) */}
              <div
                style={{ top: `${Math.min(82, Math.max(4, bandTopPct + 2))}%` }}
                className={`pointer-events-none absolute left-2.5 px-2.5 py-0.5 rounded text-xs font-mono font-semibold border backdrop-blur-sm ${
                  isFault
                    ? "bg-obsidian/85 border-red-400/70 text-red-300"
                    : "bg-obsidian/85 border-sky-400/60 text-sky-200"
                }`}
              >
                {isFault ? "Anomaly band: " : "Resonance band: "}
                {result.physics_dsp.dominant_resonance_band_label}
              </div>
            </div>

            <div className="flex justify-between text-xs font-mono text-slate-400 mt-1.5 px-0.5">
              <span>0.0s</span>
              <span>{(result.physics_dsp.duration_sec * 0.25).toFixed(1)}s</span>
              <span>{(result.physics_dsp.duration_sec * 0.5).toFixed(1)}s</span>
              <span>{(result.physics_dsp.duration_sec * 0.75).toFixed(1)}s</span>
              <span>{result.physics_dsp.duration_sec.toFixed(1)}s</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
