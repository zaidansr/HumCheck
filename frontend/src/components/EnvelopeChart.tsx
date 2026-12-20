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

  const svgW = 420;
  const svgH = 156;
  const padL = 34;
  const padR = 12;
  const padT = 22;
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col gap-4 shadow-sm">
      {/* Repeating Knocks / Impacts (Hilbert Envelope Spectrum) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Waves className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-extrabold text-slate-900">Repeating Knocks per Second</h3>
            </div>
            <p className="text-xs font-medium text-slate-500">
              Hilbert Envelope Spectrum (10–300 Hz)
            </p>
          </div>
          {dsp && peaks.length > 0 && (
            <span className="text-xs font-mono font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
              {peaks[0]} Hz
            </span>
          )}
        </div>

        {loading ? (
          <div className="h-[156px] rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-sm font-medium text-slate-500">
            Checking for repeating knocks…
          </div>
        ) : !dsp ? (
          <div className="h-[156px] rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-sm font-medium text-slate-500">
            Repeating impact spikes appear here
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-1.5">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-[156px] block">
              <defs>
                <linearGradient id="envFillLight" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284C7" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#0284C7" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1.0].map((v) => (
                <g key={v}>
                  <line
                    x1={padL}
                    y1={toY(v)}
                    x2={svgW - padR}
                    y2={toY(v)}
                    stroke="#CBD5E1"
                    strokeDasharray="3,3"
                  />
                  <text
                    x={padL - 6}
                    y={toY(v) + 4}
                    textAnchor="end"
                    fill="#475569"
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
                  fill="#475569"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {hz}
                </text>
              ))}

              {areaPoints && <polygon points={areaPoints} fill="url(#envFillLight)" />}
              {polylinePoints && (
                <polyline
                  points={polylinePoints}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="2.2"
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
                      stroke="#DC2626"
                      strokeWidth="1.25"
                      strokeDasharray="3,2"
                    />
                    <circle cx={x} cy={y} r="4.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" />
                    <text
                      x={x}
                      y={Math.max(13, y - 7)}
                      textAnchor="middle"
                      fill="#B91C1C"
                      fontSize="11"
                      fontWeight="700"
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

      {/* Impact Sharpness by Pitch Band (Spectral Kurtosis) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-extrabold text-slate-900">Impact Sharpness by Pitch</h3>
            </div>
            <p className="text-xs font-medium text-slate-500">
              Spectral Kurtosis · red line = 5.5 fault level
            </p>
          </div>
        </div>

        {bands.length > 0 ? (
          <div className="space-y-2.5 pt-0.5">
            {bands.map((b) => {
              const pct = Math.min(100, (b.kurtosis / maxKurtScale) * 100);
              const isHigh = b.kurtosis >= FAULT_KURTOSIS_THRESHOLD;
              const isWarn = b.kurtosis >= 4.2 && b.kurtosis < FAULT_KURTOSIS_THRESHOLD;
              const barColor = isHigh
                ? "bg-red-600"
                : isWarn
                ? "bg-amber-500"
                : "bg-sky-600";

              return (
                <div
                  key={b.band}
                  className="grid grid-cols-[80px_1fr_42px] items-center gap-2.5 text-xs"
                >
                  <span className="text-slate-700 font-mono font-semibold">{b.band}</span>
                  <div className="relative h-3.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                    <div
                      style={{ left: `${thresholdPct}%` }}
                      title="Fault line (5.5)"
                      className="absolute top-0 bottom-0 w-[2px] bg-red-600"
                    />
                  </div>
                  <span
                    className={`text-right font-mono font-bold ${
                      isHigh ? "text-red-700" : isWarn ? "text-amber-700" : "text-slate-800"
                    }`}
                  >
                    {b.kurtosis.toFixed(1)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-xs font-medium text-slate-500 py-2">
            Pitch sharpness bars appear after checking a sound.
          </div>
        )}
      </div>
    </div>
  );
};
