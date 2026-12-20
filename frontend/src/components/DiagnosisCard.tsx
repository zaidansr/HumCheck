import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cog,
  KeyRound,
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
  onOpenVisionKey?: () => void;
}

export const DiagnosisCard: React.FC<DiagnosisCardProps> = ({
  result,
  loading,
  audioUrl,
  onOpenSignals,
  onOpenVisionKey,
}) => {
  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-center items-center min-h-[240px] gap-3 shadow-sm">
        <div className="w-10 h-10 rounded-full border-[3px] border-sky-200 border-t-sky-600 animate-spin" />
        <p className="text-sm text-slate-800 font-bold text-center">
          Listening for worn bearings, loose blades, or grinding…
        </p>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-center items-center min-h-[220px] text-center gap-2 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Ready to check a machine</h2>
        <p className="text-sm font-medium text-slate-600">
          Tap an example sound above or switch to the Listen tab to use your mic.
        </p>
      </div>
    );
  }

  const isHealthy = result.status === "HEALTHY";
  const isWarn = result.status === "EARLY_WARNING";

  const accentHex = isHealthy ? "#059669" : isWarn ? "#D97706" : "#DC2626";
  const bannerStyle = isHealthy
    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
    : isWarn
    ? "bg-amber-50 border-amber-200 text-amber-900"
    : "bg-red-50 border-red-200 text-red-900";

  const statusLabel = isHealthy
    ? "GOOD — KEEP RUNNING"
    : isWarn
    ? "CHECK SOON — EARLY WEAR"
    : "STOP & CHECK — LIKELY FAULT";

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - result.health_score / 100);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
      {/* Unmistakable Traffic-Light Status Banner (Fluke / BlueDriver style) */}
      <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${bannerStyle}`}>
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide">
          {isHealthy ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : isWarn ? (
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-red-600" />
          )}
          {statusLabel}
        </span>
        <span className="text-xs font-mono font-bold opacity-80">
          {result.ml_metrics.inference_ms} ms
        </span>
      </div>

      <div className="p-4 flex flex-col gap-4">
        {/* Video Product & Internal Part Identification (when video frames were captured) */}
        {(result.vision || result.thumbnail_url) && (
          <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-3 space-y-2.5">
            <div className="flex items-start gap-3">
              {result.thumbnail_url && (
                <img
                  src={result.thumbnail_url}
                  alt="Captured machine"
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-900"
                />
              )}
              <div className="min-w-0 flex-1">
                {result.vision ? (
                  <>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-800">
                      <Camera className="w-3.5 h-3.5 shrink-0" />
                      Machine identified ({result.vision.product.confidence})
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 leading-snug mt-0.5">
                      {result.vision.product.name}
                    </div>
                    {result.vision.product.brand_model &&
                      result.vision.product.brand_model.toLowerCase() !== "unknown" && (
                        <div className="text-xs font-mono font-semibold text-slate-600 truncate">
                          {result.vision.product.brand_model}
                        </div>
                      )}
                  </>
                ) : (
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold text-slate-900">
                      Video snapshot captured
                    </div>
                    <p className="text-xs font-medium text-slate-600 leading-snug">
                      Audio check ran offline. Add a free Camera AI key to identify the exact model
                      &amp; failing part.
                    </p>
                    {onOpenVisionKey && (
                      <button
                        type="button"
                        onClick={onOpenVisionKey}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 underline"
                      >
                        <KeyRound className="w-3 h-3" />
                        Add free Camera AI key
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {result.vision && (
              <>
                <div className="rounded-lg bg-white border border-sky-200 px-3 py-2 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                    <Cog className="w-3.5 h-3.5 text-sky-600" />
                    Likely part inside
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {result.vision.internal_part_diagnosis.likely_failed_part}
                  </div>
                  <div className="text-xs font-medium text-slate-600">
                    {result.vision.internal_part_diagnosis.why_this_part}
                  </div>
                </div>

                {result.vision.visual_clues.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {result.vision.visual_clues.map((clue, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md"
                      >
                        {clue}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Health Score + Plain Fault Title */}
        <div className="flex items-center gap-4">
          <div className="relative w-24 h-24 shrink-0">
            <svg viewBox="0 0 104 104" className="w-full h-full -rotate-90">
              <circle cx="52" cy="52" r={radius} fill="none" stroke="#E2E8F0" strokeWidth="9" />
              <circle
                cx="52"
                cy="52"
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
              <span className="text-2xl font-extrabold font-mono text-slate-900 leading-none">
                {result.health_score}
              </span>
              <span className="text-[11px] font-bold text-slate-500 mt-0.5">Score</span>
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-slate-500">What we heard</div>
            <h2 className="text-xl font-extrabold text-slate-900 leading-snug mt-0.5">
              {result.diagnosis.fault_title}
            </h2>
          </div>
        </div>

        {/* Plain-English Explanation */}
        <p className="text-sm font-medium text-slate-700 leading-relaxed">
          {result.diagnosis.plain_english_summary}
        </p>

        {/* Inline Audio Playback */}
        {audioUrl && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Volume2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="truncate">Play sound: {result.audio_label}</span>
            </div>
            <audio controls src={audioUrl} className="w-full h-9" />
          </div>
        )}

        {/* Step-by-Step What to Check Next */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Wrench className="w-4 h-4 text-sky-600" />
            What to check next
          </div>
          <ol className="space-y-2 text-sm font-medium text-slate-700 list-decimal list-inside">
            {result.diagnosis.inspection_steps.map((step, i) => (
              <li key={i} className="leading-relaxed">
                {step}
              </li>
            ))}
          </ol>
        </div>

        {onOpenSignals && (
          <button
            type="button"
            onClick={onOpenSignals}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 transition-colors min-h-[46px]"
          >
            <span>
              See Sound Map{" "}
              {result.physics_dsp.envelope_peaks_hz.length > 0
                ? `(${result.physics_dsp.envelope_peaks_hz[0]} Hz knock detected)`
                : "& frequency chart"}
            </span>
            <ArrowRight className="w-4 h-4 text-sky-600 shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
};
