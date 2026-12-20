import React, { useEffect, useRef, useState } from "react";
import { Activity } from "lucide-react";
import type { AnalysisResponse } from "../lib/api";

interface SpectrogramViewProps {
  result: AnalysisResponse | null;
  loading: boolean;
}

/** High-contrast daylight-friendly spectrogram color scale (clean blue -> amber -> red). */
function colorMap(v: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, v));
  if (x < 0.3) {
    const t = x / 0.3;
    return [Math.round(241 - t * 90), Math.round(245 - t * 40), Math.round(249 - t * 10)];
  }
  if (x < 0.65) {
    const t = (x - 0.3) / 0.35;
    return [Math.round(151 - t * 135), Math.round(205 - t * 73), Math.round(239 - t * 40)];
  }
  if (x < 0.85) {
    const t = (x - 0.65) / 0.2;
    return [Math.round(16 + t * 225), Math.round(132 + t * 26), Math.round(199 - t * 185)];
  }
  const t = (x - 0.85) / 0.15;
  return [Math.round(241 - t * 21), Math.round(158 - t * 120), Math.round(14 + t * 24)];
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
  const [canvasWidth, setCanvasWidth] = useState(320);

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
    const cssW = Math.max(180, canvasWidth);
    const cssH = 210;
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

    const [lowHz, highHz] = result.physics_dsp.dominant_resonance_band_hz;
    const yTop = (hzToTopPercent(highHz) / 100) * cssH;
    const yBottom = (hzToTopPercent(lowHz) / 100) * cssH;
    const isFault = result.status !== "HEALTHY";

    ctx.save();
    ctx.fillStyle = isFault ? "rgba(220, 38, 38, 0.14)" : "rgba(2, 132, 199, 0.10)";
    ctx.fillRect(0, yTop, cssW, Math.max(4, yBottom - yTop));

    ctx.strokeStyle = isFault ? "rgba(220, 38, 38, 0.9)" : "rgba(2, 132, 199, 0.8)";
    ctx.lineWidth = 1.75;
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col gap-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-sky-600" />
            <h3 className="text-sm font-extrabold text-slate-900">Where the Noise Is Loudest</h3>
          </div>
          <p className="text-xs font-medium text-slate-500">
            Pitch over time (Mel-Spectrogram)
          </p>
        </div>
        {result && (
          <span className="text-xs font-mono font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
            {result.physics_dsp.duration_sec}s
          </span>
        )}
      </div>

      {loading ? (
        <div className="h-[210px] rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-sm font-medium text-slate-500">
          Drawing sound map…
        </div>
      ) : !result ? (
        <div className="h-[210px] rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-sm font-medium text-slate-500">
          Check a machine to see its sound map
        </div>
      ) : (
        <div className="flex gap-2">
          <div className="relative h-[210px] w-11 shrink-0 select-none">
            {MEL_TICKS.map((tick) => {
              const topPct = hzToTopPercent(tick.hz);
              const translate =
                topPct <= 2
                  ? "translateY(0%)"
                  : topPct >= 98
                  ? "translateY(-100%)"
                  : "translateY(-50%)";
              return (
                <span
                  key={tick.hz}
                  style={{ top: `${topPct}%`, transform: translate }}
                  className="absolute right-0 text-[11px] font-mono font-semibold text-slate-600 leading-none"
                >
                  {tick.label}
                </span>
              );
            })}
          </div>

          <div className="flex-1 min-w-0">
            <div ref={containerRef} className="relative w-full h-[210px]">
              <canvas
                ref={canvasRef}
                className="w-full h-[210px] rounded-xl border border-slate-200 block bg-slate-50"
              />
              <div
                style={{ top: `${Math.min(80, Math.max(4, bandTopPct + 2))}%` }}
                className={`pointer-events-none absolute left-2 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border shadow-sm ${
                  isFault
                    ? "bg-white/95 border-red-400 text-red-700"
                    : "bg-white/95 border-sky-400 text-sky-800"
                }`}
              >
                {isFault ? "Problem zone: " : "Main zone: "}
                {result.physics_dsp.dominant_resonance_band_label}
              </div>
            </div>

            <div className="flex justify-between text-[11px] font-mono font-semibold text-slate-500 mt-1.5 px-0.5">
              <span>0.0s</span>
              <span>{(result.physics_dsp.duration_sec * 0.5).toFixed(1)}s</span>
              <span>{result.physics_dsp.duration_sec.toFixed(1)}s</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
