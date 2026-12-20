import React from "react";
import { Waves, BarChart3 } from "lucide-react";
import type { AnalysisResponse } from "../lib/api";

interface EnvelopeChartProps {
  result: AnalysisResponse | null;
  loading: boolean;
}

const FAULT_KURTOSIS_THRESHOLD = 5.5;

export const EnvelopeChart: React.FC<EnvelopeChartProps> = ({ result, loading }) => {
  const dsp = result?.physics_dsp;
  const freqs = dsp?.envelope_spectrum.freqs_hz ?? [];
  const mags = dsp?.envelope_spectrum.magnitudes ?? [];
  const peaks = dsp?.envelope_peaks_hz ?? [];
  const bands = dsp?.kurtosis_by_band ?? [];

  const svgW = 460;
  const svgH = 156;
  const padL = 36;
  const padR = 14;
  const padT = 20;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const toX = (f: number) => padL + (Math.max(0, Math.min(300, f)) / 300) * plotW;
  const toY = (m: number) => padT + (1 - Math.max(0, Math.min(1, m))) * plotH;

  const polylinePoints =
    freqs.length > 1
      ? freqs.map((f, i) => `${toX(f).toFixed(1)},${toY(mags[i] ?? 0).toFixed(1)}`).join(" ")
      : "";

  const areaPoints =
    freqs.length > 1
      ? `${padL},${padT + plotH} ${polylinePoints} ${toX(freqs[freqs.length - 1]).toFixed(1)},${padT + plotH}`
      : "";

  const maxKurtScale = Math.max(12, ...bands.map((b) => b.kurtosis));
  const thresholdPct = Math.min(100, (FAULT_KURTOSIS_THRESHOLD / maxKurtScale) * 100);

  return (
    <div className="rounded-xl border border-panel-border bg-panel p-4 flex flex-col gap-4">
      {/* Hilbert Envelope Spectrum */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Waves className="w-4 h-4 text-spectral" />
            <h3 className="text-sm font-semibold text-slate-100">Hilbert Envelope Spectrum</h3>
          </div>
          {dsp && (
            <span className="text-xs font-mono text-slate-300">
              {peaks.length > 0
                ? `Peaks: ${peaks.slice(0, 3).map((p) => `${p} Hz`).join(", ")}`
                : "No repeating impact peaks"}
            </span>
          )}
        </div>

        {loading ? (
          <div className="h-[156px] rounded-lg border border-panel-border bg-obsidian/70 flex items-center justify-center text-sm text-slate-400">
            Demodulating envelope…
          </div>
        ) : !dsp ? (
          <div className="h-[156px] rounded-lg border border-dashed border-panel-border bg-obsidian/70 flex items-center justify-center text-sm text-slate-400">
            Repeating impact frequencies appear here (10–300 Hz)
          </div>
        ) : (
          <div className="rounded-lg border border-panel-border bg-obsidian p-1.5">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-[156px] block">
              <defs>
                <linearGradient id="envFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1.0].map((v) => (
                <g key={v}>
                  <line
                    x1={padL}
                    y1={toY(v)}
                    x2={svgW - padR}
                    y2={toY(v)}
                    stroke="#1E293B"
                    strokeDasharray="3,3"
                  />
                  <text
                    x={padL - 6}
                    y={toY(v) + 4}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {v.toFixed(1)}
                  </text>
                </g>
              ))}

              {[0, 50, 100, 150, 200, 250, 300].map((hz) => (
                <text
                  key={hz}
                  x={toX(hz)}
                  y={svgH - 5}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {hz}
                </text>
              ))}

              {areaPoints && <polygon points={areaPoints} fill="url(#envFill)" />}
              {polylinePoints && (
                <polyline
                  points={polylinePoints}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              )}

              {peaks.slice(0, 3).map((pk) => {
                let bestIdx = 0;
                let bestDist = Infinity;
                freqs.forEach((f, idx) => {
                  const d = Math.abs(f - pk);
                  if (d < bestDist) {
                    bestDist = d;
                    bestIdx = idx;
                  }
                });
                const x = toX(pk);
                const y = toY(mags[bestIdx] ?? 0.8);
                return (
                  <g key={pk}>
                    <line
                      x1={x}
                      y1={y}
                      x2={x}
                      y2={padT + plotH}
                      stroke="#EF4444"
                      strokeWidth="1.25"
                      strokeDasharray="3,2"
                    />
                    <circle cx={x} cy={y} r="4" fill="#EF4444" stroke="#0B0F14" strokeWidth="1.5" />
                    <text
                      x={x}
                      y={Math.max(12, y - 7)}
                      textAnchor="middle"
                      fill="#FCA5A5"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pk} Hz
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Frequency Band Spectral Kurtosis with visual 5.5 threshold line */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-spectral" />
            <h3 className="text-sm font-semibold text-slate-100">Spectral Kurtosis by Band</h3>
          </div>
          <span className="text-xs text-slate-400">
            Fault line: <span className="font-mono text-red-300">5.5</span>
          </span>
        </div>

        {bands.length > 0 ? (
          <div className="space-y-2.5">
            {bands.map((b) => {
              const pct = Math.min(100, (b.kurtosis / maxKurtScale) * 100);
              const isHigh = b.kurtosis >= FAULT_KURTOSIS_THRESHOLD;
              const isWarn = b.kurtosis >= 4.2 && b.kurtosis < FAULT_KURTOSIS_THRESHOLD;
              const barColor = isHigh
                ? "bg-red-500"
                : isWarn
                ? "bg-amber-400"
                : "bg-sky-400/80";

              return (
                <div
                  key={b.band}
                  className="grid grid-cols-[84px_1fr_44px] items-center gap-2.5 text-xs"
                >
                  <span className="text-slate-300 font-mono">{b.band}</span>
                  <div className="relative h-3 rounded-full bg-obsidian border border-panel-border overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                    {/* Visual 5.5 fault threshold line */}
                    <div
                      style={{ left: `${thresholdPct}%` }}
                      title="Fault threshold (5.5)"
                      className="absolute top-0 bottom-0 w-[2px] bg-red-400/80"
                    />
                  </div>
                  <span
                    className={`text-right font-mono font-semibold ${
                      isHigh ? "text-red-400" : isWarn ? "text-amber-300" : "text-slate-200"
                    }`}
                  >
                    {b.kurtosis.toFixed(1)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-xs text-slate-400 py-2">
            Kurtosis bands appear after scanning a recording.
          </div>
        )}
      </div>
    </div>
  );
};
