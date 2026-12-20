import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
  Volume2,
  Wrench,
} from "lucide-react";
import type { AnalysisResponse } from "../lib/api";

interface DiagnosisCardProps {
  result: AnalysisResponse | null;
  loading: boolean;
  audioUrl: string | null;
  onOpenSignals?: () => void;
}

export const DiagnosisCard: React.FC<DiagnosisCardProps> = ({
  result,
  loading,
  audioUrl,
  onOpenSignals,
}) => {
  if (loading) {
    return (
      <div className="rounded-2xl border border-panel-border bg-panel p-6 flex flex-col justify-center items-center min-h-[240px] gap-3">
        <div className="w-9 h-9 rounded-full border-2 border-sky-400/30 border-t-sky-400 animate-spin" />
        <p className="text-sm text-slate-200 font-medium text-center">
          Listening for bearing wear, imbalance, and cavitation…
        </p>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="rounded-2xl border border-panel-border bg-panel p-6 flex flex-col justify-center items-center min-h-[220px] text-center gap-2">
        <h2 className="text-base font-semibold text-slate-200">No scan loaded yet</h2>
        <p className="text-sm text-slate-400">
          Tap a quick-test clip above or open the Scan tab to listen live.
        </p>
      </div>
    );
  }

  const isHealthy = result.status === "HEALTHY";
  const isWarn = result.status === "EARLY_WARNING";

  const accentHex = isHealthy ? "#10B981" : isWarn ? "#F59E0B" : "#EF4444";
  const badgeStyle = isHealthy
    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
    : isWarn
    ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
    : "bg-red-500/15 text-red-300 border-red-500/40";

  const statusLabel = isHealthy
    ? "HEALTHY"
    : isWarn
    ? "EARLY WARNING"
    : "CRITICAL FAULT";

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - result.health_score / 100);

  return (
    <div className="rounded-2xl border border-panel-border bg-panel p-4 flex flex-col gap-4">
      {/* Compact Hero Row: Gauge + Status + Fault Title */}
      <div className="flex items-center gap-4">
        <div className="relative w-28 h-28 shrink-0">
          <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
            <circle cx="56" cy="56" r={radius} fill="none" stroke="#1E293B" strokeWidth="9" />
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke={accentHex}
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-bold font-mono text-slate-100 leading-none">
              {result.health_score}
            </span>
            <span className="text-xs text-slate-400 mt-0.5">Health</span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeStyle}`}
            >
              {isHealthy ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : isWarn ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              {statusLabel}
            </span>
            <span className="text-xs font-mono text-slate-400">
              {result.ml_metrics.inference_ms} ms
            </span>
          </div>

          <h2 className="text-xl font-bold text-slate-100 leading-snug">
            {result.diagnosis.fault_title}
          </h2>
        </div>
      </div>

      {/* Plain-English Summary */}
      <p className="text-sm text-slate-300 leading-relaxed">
        {result.diagnosis.plain_english_summary}
      </p>

      {/* Inline Audio Playback */}
      {audioUrl && (
        <div className="rounded-xl bg-obsidian border border-panel-border p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Volume2 className="w-4 h-4 text-spectral shrink-0" />
            <span className="truncate">{result.audio_label}</span>
          </div>
          <audio controls src={audioUrl} className="w-full h-9" />
        </div>
      )}

      {/* Recommended Next Steps */}
      <div className="rounded-xl bg-obsidian/80 border border-panel-border p-3.5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Wrench className="w-4 h-4 text-spectral" />
          Recommended next steps
        </div>
        <ol className="space-y-1.5 text-sm text-slate-300 list-decimal list-inside">
          {result.diagnosis.inspection_steps.map((step, i) => (
            <li key={i} className="leading-relaxed">
              {step}
            </li>
          ))}
        </ol>
      </div>

      {/* Quick link to acoustic evidence tab */}
      {onOpenSignals && (
        <button
          type="button"
          onClick={onOpenSignals}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-obsidian hover:bg-panel-elevated border border-panel-border text-xs font-medium text-sky-300 transition-colors min-h-[44px]"
        >
          <span>
            Inspect spectrogram &amp;{" "}
            {result.physics_dsp.envelope_peaks_hz.length > 0
              ? `${result.physics_dsp.envelope_peaks_hz[0]} Hz impact peak`
              : "envelope spectrum"}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      )}
    </div>
  );
};
