import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  Check,
  FileAudio,
  Info,
  Mic,
  Recycle,
  ShieldAlert,
  Sliders,
  Upload,
  Waves,
} from "lucide-react";
import {
  analyzeFile,
  analyzeSample,
  fetchHealth,
  fetchImpact,
  fetchProfiles,
  fetchSamples,
  logRepairImpact,
  resolveApiUrl,
  type AnalysisResponse,
  type HealthResponse,
  type ImpactLedger,
  type MachineProfile,
  type SampleClip,
} from "./lib/api";
import { LiveRecorder } from "./components/LiveRecorder";
import { SpectrogramView } from "./components/SpectrogramView";
import { EnvelopeChart } from "./components/EnvelopeChart";
import { DiagnosisCard } from "./components/DiagnosisCard";
import { WasteImpactCard } from "./components/WasteImpactCard";
import { CalibrateModal } from "./components/CalibrateModal";
import { BenchmarkModal } from "./components/BenchmarkModal";

type MobileTab = "scan" | "report" | "signals" | "impact";

const MACHINE_GROUP_LABELS: Record<string, string> = {
  fan: "Fan / HVAC Blower",
  pump: "Water Pump / Washer",
  bearing: "Rotating Motor Bearing",
};

export default function App() {
  const [activeTab, setActiveTab] = useState<MobileTab>("report");

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [samples, setSamples] = useState<SampleClip[]>([]);
  const [builtinProfiles, setBuiltinProfiles] = useState<MachineProfile[]>([]);
  const [customProfiles, setCustomProfiles] = useState<MachineProfile[]>([]);
  const [ledger, setLedger] = useState<ImpactLedger | null>(null);

  const [selectedMachineType, setSelectedMachineType] = useState<string>("fan");
  const [selectedCustomId, setSelectedCustomId] = useState<string | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [verifiedSamples, setVerifiedSamples] = useState<Record<string, boolean>>({});

  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [loggedCurrent, setLoggedCurrent] = useState(false);
  const [loggingImpact, setLoggingImpact] = useState(false);

  const [calibrateOpen, setCalibrateOpen] = useState(false);
  const [benchmarkOpen, setBenchmarkOpen] = useState(false);

  const autoLoadedRef = useRef(false);

  const runSampleAnalysis = async (sample: SampleClip, switchToReport = true) => {
    setError(null);
    setLoading(true);
    setResult(null);
    setLoggedCurrent(false);
    setActiveSampleId(sample.id);
    setAudioUrl(resolveApiUrl(sample.audio_url));
    if (switchToReport) setActiveTab("report");

    try {
      const res = await analyzeSample({
        sampleId: sample.id,
        machineType: sample.machine_type,
      });
      setResult(res);
      const expectedHealthy = sample.expected_status === "HEALTHY";
      const actualHealthy = res.status === "HEALTHY";
      if (expectedHealthy === actualHealthy) {
        setVerifiedSamples((prev) => ({ ...prev, [sample.id]: true }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sample analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadWithRetry = async () => {
      const maxAttempts = 6;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (cancelled) return;
        try {
          const [h, s, p, imp] = await Promise.all([
            fetchHealth(),
            fetchSamples(),
            fetchProfiles(),
            fetchImpact(),
          ]);
          if (cancelled) return;
          setHealth(h);
          setSamples(s);
          setBuiltinProfiles(p.builtin);
          setCustomProfiles(p.custom);
          setLedger(imp);
          setConnecting(false);
          setError(null);

          if (!autoLoadedRef.current && s.length > 0) {
            autoLoadedRef.current = true;
            const initial = s.find((c) => c.id === "worn_bearing_fan") ?? s[0];
            void runSampleAnalysis(initial, true);
          }
          return;
        } catch {
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 700));
          } else if (!cancelled) {
            setConnecting(false);
            setError(
              "HumCheck engine is unreachable. Double-click launch_humcheck.bat, then refresh."
            );
          }
        }
      }
    };

    void loadWithRetry();
    return () => {
      cancelled = true;
    };
  }, []);

  const runBlobAnalysis = async (blob: Blob, filename: string, objectUrl: string) => {
    setError(null);
    setLoading(true);
    setResult(null);
    setLoggedCurrent(false);
    setActiveSampleId(null);
    setAudioUrl(objectUrl);
    setActiveTab("report");

    try {
      const res = await analyzeFile({
        file: blob,
        filename,
        machineType: selectedMachineType,
        customProfileId: selectedCustomId,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileInput = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    void runBlobAnalysis(file, file.name, url);
  };

  const handleLogRepair = async () => {
    if (!result || loggedCurrent) return;
    setLoggingImpact(true);
    try {
      const updated = await logRepairImpact({
        machine_type: result.machine_type,
        fault_type: result.diagnosis.fault_title,
        ewaste_kg: result.waste_impact.ewaste_prevented_kg,
        co2_kg: result.waste_impact.co2_prevented_kg,
        dollars_saved: result.waste_impact.dollars_saved_usd,
      });
      setLedger(updated);
      setLoggedCurrent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log repair estimate.");
    } finally {
      setLoggingImpact(false);
    }
  };

  const handleCalibrated = async (profileId: string, _name: string, machineType: string) => {
    const p = await fetchProfiles();
    setBuiltinProfiles(p.builtin);
    setCustomProfiles(p.custom);
    setSelectedMachineType(machineType);
    setSelectedCustomId(profileId);
    setActiveTab("scan");
  };

  const groupedSamples = ["fan", "pump", "bearing"]
    .map((mtype) => ({
      machineType: mtype,
      title: MACHINE_GROUP_LABELS[mtype] ?? mtype,
      clips: samples.filter((s) => s.machine_type === mtype),
    }))
    .filter((g) => g.clips.length > 0);

  const statusPillColor =
    result?.status === "HEALTHY"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
      : result?.status === "EARLY_WARNING"
      ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
      : "bg-red-500/15 text-red-300 border-red-500/40";

  return (
    <div className="min-h-[100dvh] bg-[#06090D] sm:bg-[radial-gradient(ellipse_at_top,_#131C2B_0%,_#06090D_65%)] flex justify-center sm:items-center sm:py-5 sm:px-4">
      {/* PC-only Realistic Smartphone Hardware Frame (invisible/full-bleed on real phones) */}
      <div className="w-full sm:w-auto relative sm:rounded-[52px] sm:p-[11px] sm:bg-gradient-to-b sm:from-[#334155] sm:via-[#1E293B] sm:to-[#0F172A] sm:shadow-[0_30px_90px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.08)]">
        {/* Decorative PC-only hardware side buttons */}
        <div className="hidden sm:block absolute -left-[3px] top-28 w-[3px] h-8 rounded-l bg-slate-600/90" />
        <div className="hidden sm:block absolute -left-[3px] top-40 w-[3px] h-14 rounded-l bg-slate-600/90" />
        <div className="hidden sm:block absolute -left-[3px] top-56 w-[3px] h-14 rounded-l bg-slate-600/90" />
        <div className="hidden sm:block absolute -right-[3px] top-44 w-[3px] h-20 rounded-r bg-slate-600/90" />

        {/* Phone Screen Viewport */}
        <div className="w-full sm:w-[392px] h-[100dvh] sm:h-[min(820px,calc(100dvh-3.5rem))] bg-obsidian text-slate-100 flex flex-col relative overflow-hidden sm:rounded-[42px] sm:ring-1 sm:ring-black">
          {/* PC-only Top Phone Status Bar + Dynamic Island */}
          <div className="hidden sm:flex items-center justify-between px-7 pt-2.5 pb-1.5 bg-obsidian shrink-0 select-none">
            <span className="text-[11px] font-semibold tracking-tight text-slate-200 w-12">
              9:41
            </span>
            <div className="w-24 h-[22px] rounded-full bg-black border border-slate-800/80 flex items-center justify-end pr-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#111827] ring-1 ring-slate-700/70" />
            </div>
            <div className="flex items-center justify-end gap-1.5 w-12">
              <div className="flex items-end gap-[1.5px] h-2.5">
                <span className="w-[2.5px] h-1 rounded-sm bg-slate-200" />
                <span className="w-[2.5px] h-1.5 rounded-sm bg-slate-200" />
                <span className="w-[2.5px] h-2 rounded-sm bg-slate-200" />
                <span className="w-[2.5px] h-2.5 rounded-sm bg-slate-200" />
              </div>
              <div className="w-5 h-2.5 rounded-[3px] border border-slate-300/80 p-[1.5px] flex items-center">
                <div className="w-full h-full rounded-[1px] bg-slate-200" />
              </div>
            </div>
          </div>

          {/* Sticky Mobile App Header */}
          <header className="shrink-0 z-20 border-b border-panel-border bg-obsidian/95 backdrop-blur-md px-4 h-14 flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)] sm:pt-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4 text-spectral" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight text-slate-100 leading-none">
                HumCheck
              </h1>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                Hear the fault. Save the machine.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {result && (
              <button
                type="button"
                onClick={() => setActiveTab("report")}
                className={`px-2.5 py-1 rounded-full text-xs font-mono font-semibold border ${statusPillColor}`}
              >
                {result.health_score}
              </button>
            )}
            <button
              type="button"
              onClick={() => setCalibrateOpen(true)}
              aria-label="Calibrate My Machine"
              className="w-9 h-9 rounded-xl bg-panel border border-panel-border flex items-center justify-center text-sky-300 hover:bg-panel-elevated active:scale-95 transition-all"
            >
              <Sliders className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Screen Content */}
        <main className="flex-1 overflow-y-auto px-4 pt-3.5 pb-6 space-y-4">
          {connecting && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-200 flex items-center gap-2.5">
              <div className="w-4 h-4 rounded-full border-2 border-sky-400/30 border-t-sky-400 animate-spin shrink-0" />
              <span>Starting HumCheck acoustic engine…</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-red-200 underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: SCAN */}
          {activeTab === "scan" && (
            <div className="space-y-4">
              {/* Hero Live Stethoscope Button */}
              <section className="rounded-2xl border border-panel-border bg-panel p-4 space-y-4">
                <LiveRecorder
                  durationSec={5}
                  hero
                  disabled={loading}
                  onRecorded={(blob, filename, url) => void runBlobAnalysis(blob, filename, url)}
                />

                {/* Machine Baseline Selector for Live Mic / Upload */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Machine baseline</span>
                    {selectedCustomId && (
                      <span className="text-sky-300 font-medium">Custom active</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(builtinProfiles.length
                      ? builtinProfiles
                      : [
                          { id: "fan", name: "Fan / HVAC", machine_type: "fan", is_custom: false },
                          { id: "pump", name: "Pump / Motor", machine_type: "pump", is_custom: false },
                          { id: "bearing", name: "Bearing", machine_type: "bearing", is_custom: false },
                        ]
                    ).map((prof) => {
                      const active = !selectedCustomId && selectedMachineType === prof.machine_type;
                      return (
                        <button
                          key={prof.id}
                          type="button"
                          onClick={() => {
                            setSelectedMachineType(prof.machine_type);
                            setSelectedCustomId(null);
                          }}
                          className={`py-2.5 px-2 rounded-xl text-xs font-semibold border transition-all min-h-[42px] ${
                            active
                              ? "bg-sky-500/15 border-sky-400 text-sky-100"
                              : "bg-obsidian border-panel-border text-slate-300"
                          }`}
                        >
                          {prof.name.split(" / ")[0]}
                        </button>
                      );
                    })}
                  </div>

                  {customProfiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {customProfiles.map((cp) => {
                        const active = selectedCustomId === cp.id;
                        return (
                          <button
                            key={cp.id}
                            type="button"
                            onClick={() => {
                              setSelectedMachineType(cp.machine_type);
                              setSelectedCustomId(cp.id);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs border ${
                              active
                                ? "bg-sky-500/20 border-sky-400 text-sky-100"
                                : "bg-obsidian border-panel-border text-slate-300"
                            }`}
                          >
                            {cp.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Upload Audio Pill */}
                <label className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-panel-border bg-obsidian/80 py-3 px-3 text-xs font-medium text-slate-300 cursor-pointer hover:border-slate-500 min-h-[44px]">
                  <Upload className="w-4 h-4 text-slate-400" />
                  <span>
                    Upload <span className="font-mono text-sky-300">.wav / .mp3 / .webm</span>
                  </span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      handleFileInput(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </section>

              {/* Paired Quick-Test Machine Clips */}
              <section className="rounded-2xl border border-panel-border bg-panel p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <FileAudio className="w-4 h-4 text-spectral" />
                    Compare Machine Recordings
                  </h2>
                  <span className="text-xs text-slate-400">1-tap demo</span>
                </div>

                <div className="space-y-3">
                  {groupedSamples.map((group) => (
                    <div key={group.machineType} className="space-y-1.5">
                      <div className="text-xs font-medium text-slate-400">{group.title}</div>
                      <div className="space-y-1.5">
                        {group.clips.map((s) => {
                          const isActive = activeSampleId === s.id;
                          const matched = verifiedSamples[s.id];
                          return (
                            <button
                              key={s.id}
                              type="button"
                              disabled={loading}
                              onClick={() => void runSampleAnalysis(s, true)}
                              className={`w-full text-left rounded-xl px-3.5 py-3 border transition-all flex items-center justify-between gap-2 active:scale-[0.99] ${
                                isActive
                                  ? "bg-sky-500/15 border-sky-400 text-slate-100"
                                  : "bg-obsidian/80 border-panel-border text-slate-200"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium truncate">{s.label}</div>
                                <div className="text-xs text-slate-400 truncate mt-0.5">
                                  {s.description}
                                </div>
                              </div>
                              {matched && (
                                <span className="shrink-0 inline-flex items-center gap-1 text-xs text-slate-300 bg-panel-elevated border border-panel-border px-2 py-0.5 rounded-md">
                                  <Check className="w-3 h-3 text-spectral" />
                                  Matched
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: REPORT (Default landing view) */}
          {activeTab === "report" && (
            <div className="space-y-4">
              {/* 1-Tap Horizontal Quick-Switch Strip for A/B Demo */}
              {samples.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-400 px-0.5">
                    <span>Quick-compare clips</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("scan")}
                      className="text-sky-300 font-medium"
                    >
                      Live mic / all →
                    </button>
                  </div>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
                    {samples.map((s) => {
                      const isActive = activeSampleId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={loading}
                          onClick={() => void runSampleAnalysis(s, false)}
                          className={`shrink-0 px-3 py-2 rounded-xl text-xs font-medium border transition-all min-h-[38px] ${
                            isActive
                              ? "bg-sky-500/20 border-sky-400 text-sky-100"
                              : "bg-panel border-panel-border text-slate-300"
                          }`}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <DiagnosisCard
                result={result}
                loading={loading}
                audioUrl={audioUrl}
                onOpenSignals={() => setActiveTab("signals")}
              />

              <WasteImpactCard
                result={result}
                loading={loading}
                ledger={ledger}
                loggedForCurrent={loggedCurrent}
                logging={loggingImpact}
                showLedger={false}
                onLogRepair={() => void handleLogRepair()}
              />
            </div>
          )}

          {/* TAB 3: SIGNALS (Spectrogram + Hilbert Envelope + Telemetry) */}
          {activeTab === "signals" && (
            <div className="space-y-4">
              <SpectrogramView result={result} loading={loading} />
              <EnvelopeChart result={result} loading={loading} />

              {result && (
                <section className="rounded-2xl border border-panel-border bg-panel p-4 space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-100">Acoustic Telemetry</h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-obsidian border border-panel-border p-3">
                      <div className="text-xs text-slate-400">ML distance</div>
                      <div className="text-sm font-mono font-semibold text-slate-100 mt-0.5">
                        {result.ml_metrics.mahalanobis_distance.toFixed(2)}
                        <span className="text-xs text-slate-400 font-normal">
                          {" "}
                          / p95 {result.ml_metrics.threshold_p95.toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-obsidian border border-panel-border p-3">
                      <div className="text-xs text-slate-400">Max kurtosis</div>
                      <div className="text-sm font-mono font-semibold text-slate-100 mt-0.5">
                        {result.physics_dsp.max_spectral_kurtosis.toFixed(1)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-obsidian border border-panel-border p-3">
                      <div className="text-xs text-slate-400">Crest factor</div>
                      <div className="text-sm font-mono font-semibold text-slate-100 mt-0.5">
                        {result.physics_dsp.crest_factor.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-obsidian border border-panel-border p-3">
                      <div className="text-xs text-slate-400">HF / LF energy</div>
                      <div className="text-sm font-mono font-semibold text-slate-100 mt-0.5">
                        {Math.round(result.physics_dsp.high_freq_energy_ratio * 100)}% /{" "}
                        {Math.round(result.physics_dsp.low_freq_rumble_ratio * 100)}%
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB 4: IMPACT & SETTINGS (Ledger + Calibrate + Model Card) */}
          {activeTab === "impact" && (
            <div className="space-y-4">
              {/* Cumulative Repair Ledger */}
              <section className="rounded-2xl border border-panel-border bg-panel p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <Recycle className="w-4 h-4 text-spectral" />
                    Logged Repair Estimates
                  </h2>
                  <span className="text-xs font-mono text-slate-400">
                    {ledger?.repairs_logged ?? 0} logged
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-obsidian p-3 border border-panel-border">
                    <div className="text-lg font-mono font-bold text-slate-100">
                      {(ledger?.total_ewaste_prevented_kg ?? 0).toFixed(1)}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">kg e-waste</div>
                  </div>
                  <div className="rounded-xl bg-obsidian p-3 border border-panel-border">
                    <div className="text-lg font-mono font-bold text-slate-100">
                      {(ledger?.total_co2_prevented_kg ?? 0).toFixed(0)}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">kg CO₂e</div>
                  </div>
                  <div className="rounded-xl bg-obsidian p-3 border border-panel-border">
                    <div className="text-lg font-mono font-bold text-slate-100">
                      ${Math.round(ledger?.total_dollars_saved_usd ?? 0).toLocaleString()}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">Est. saved</div>
                  </div>
                </div>

                {ledger && ledger.recent_logs.length > 0 ? (
                  <div className="space-y-2 pt-1">
                    <div className="text-xs text-slate-400">Recent logged repairs</div>
                    {ledger.recent_logs.slice(0, 5).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-obsidian border border-panel-border px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-200 truncate">
                            {item.fault_type}
                          </div>
                          <div className="text-slate-400 capitalize">{item.machine_type}</div>
                        </div>
                        <span className="font-mono text-slate-200 shrink-0">
                          {item.ewaste_kg.toFixed(1)} kg
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    No repairs logged yet. Run a scan on a faulty machine and tap{" "}
                    <strong className="text-slate-200">Log Repair Prevented</strong> on the Report
                    tab.
                  </p>
                )}
              </section>

              {/* Calibrate My Machine Card */}
              <button
                type="button"
                onClick={() => setCalibrateOpen(true)}
                className="w-full text-left rounded-2xl border border-panel-border bg-panel p-4 flex items-center justify-between gap-3 active:scale-[0.99] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shrink-0">
                    <Sliders className="w-5 h-5 text-spectral" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-100">Calibrate My Machine</div>
                    <div className="text-xs text-slate-400">
                      Record 2–3 healthy clips to build a private baseline
                    </div>
                  </div>
                </div>
              </button>

              {/* Model Card Button */}
              <button
                type="button"
                onClick={() => setBenchmarkOpen(true)}
                className="w-full text-left rounded-2xl border border-panel-border bg-panel p-4 flex items-center justify-between gap-3 active:scale-[0.99] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-obsidian border border-panel-border flex items-center justify-center shrink-0">
                    <Info className="w-5 h-5 text-slate-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-100">
                      Model Card &amp; Validation
                    </div>
                    <div className="text-xs text-slate-400">
                      Unsupervised ML + Physics DSP pipeline &amp; synthetic validation
                    </div>
                  </div>
                </div>
              </button>
            </div>
          )}
        </main>

        {/* Native Mobile Bottom Tab Navigation (pinned cleanly inside phone screen) */}
        <nav
          aria-label="Primary navigation"
          className="shrink-0 z-20 border-t border-panel-border bg-obsidian/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] sm:pb-0"
        >
          <div className="grid grid-cols-4 h-16">
            {[
              { id: "scan" as const, label: "Scan", Icon: Mic },
              { id: "report" as const, label: "Report", Icon: ShieldAlert },
              { id: "signals" as const, label: "Signals", Icon: Waves },
              { id: "impact" as const, label: "Impact", Icon: Recycle },
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              const showFaultDot = id === "report" && result && result.status !== "HEALTHY";
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`relative flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                    active ? "text-spectral" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {showFaultDot && (
                      <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-red-500" />
                    )}
                  </div>
                  <span>{label}</span>
                  {active && (
                    <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-spectral" />
                  )}
                </button>
              );
            })}
          </div>
          {/* PC-only iOS-style Home Indicator */}
          <div className="hidden sm:flex justify-center pb-2 pt-0.5">
            <div className="w-32 h-1 rounded-full bg-slate-600/80" />
          </div>
        </nav>

        <CalibrateModal
          open={calibrateOpen}
          onClose={() => setCalibrateOpen(false)}
          onCalibrated={(pid, name, mtype) => void handleCalibrated(pid, name, mtype)}
        />
        <BenchmarkModal
          open={benchmarkOpen}
          onClose={() => setBenchmarkOpen(false)}
          health={health}
        />
        </div>
      </div>
    </div>
  );
}
