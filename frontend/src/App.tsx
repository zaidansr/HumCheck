import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  Check,
  Download,
  FileAudio,
  Info,
  Mic,
  QrCode,
  Recycle,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Upload,
  Video,
  Waves,
  X,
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
import {
  getTrackedAsset,
  listTrackedAssets,
  lookupLocalPartHint,
  recordTrackedAssetScan,
  type TrackedAsset,
} from "./lib/assetStore";
import { LiveRecorder } from "./components/LiveRecorder";
import { VideoAudioRecorder } from "./components/VideoAudioRecorder";
import { SpectrogramView } from "./components/SpectrogramView";
import { EnvelopeChart } from "./components/EnvelopeChart";
import { DiagnosisCard } from "./components/DiagnosisCard";
import { WasteImpactCard } from "./components/WasteImpactCard";
import { CalibrateModal } from "./components/CalibrateModal";
import { BenchmarkModal } from "./components/BenchmarkModal";
import { OnboardingFlow } from "./components/OnboardingFlow";
import { InstallAppSheet } from "./components/InstallAppSheet";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type MobileTab = "scan" | "report" | "signals" | "impact";

const ONBOARDING_KEY = "humcheck_onboarded_v1";

const MACHINE_GROUP_LABELS: Record<string, string> = {
  fan: "Fan / AC Blower",
  pump: "Water Pump / Washer",
  bearing: "Electric Motor / Bearing",
};

export default function App() {
  const [activeTab, setActiveTab] = useState<MobileTab>("report");
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_KEY) !== "true";
    } catch {
      return true;
    }
  });

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [samples, setSamples] = useState<SampleClip[]>([]);
  const [builtinProfiles, setBuiltinProfiles] = useState<MachineProfile[]>([]);
  const [customProfiles, setCustomProfiles] = useState<MachineProfile[]>([]);
  const [ledger, setLedger] = useState<ImpactLedger | null>(null);
  const [trackedAssets, setTrackedAssets] = useState<TrackedAsset[]>(() => listTrackedAssets());

  const [selectedMachineType, setSelectedMachineType] = useState<string>("fan");
  const [selectedCustomId, setSelectedCustomId] = useState<string | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [verifiedSamples, setVerifiedSamples] = useState<Record<string, boolean>>({});

  // Optional 2-second Factory Room Noise profile for loud floors
  const [ambientNoiseBlob, setAmbientNoiseBlob] = useState<Blob | null>(null);

  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [loggedCurrent, setLoggedCurrent] = useState(false);
  const [loggingImpact, setLoggingImpact] = useState(false);

  const [calibrateOpen, setCalibrateOpen] = useState(false);
  const [benchmarkOpen, setBenchmarkOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [captureMode, setCaptureMode] = useState<"video" | "audio">("video");
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  const autoLoadedRef = useRef(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const enrichWithLocalCatalog = (
    res: AnalysisResponse,
    extras?: {
      thumbnailUrl?: string | null;
      barcode?: string | null;
      visualWobble?: number | null;
    }
  ): AnalysisResponse => {
    const partHint = lookupLocalPartHint(res.machine_type, res.status, res.diagnosis.fault_title);
    let previousScore: number | null = null;

    if (extras?.barcode) {
      const { previousScore: prev } = recordTrackedAssetScan({
        code: extras.barcode,
        machineType: res.machine_type,
        healthScore: res.health_score,
        status: res.status,
        faultTitle: res.diagnosis.fault_title,
      });
      previousScore = prev;
      setTrackedAssets(listTrackedAssets());
    }

    return {
      ...res,
      thumbnail_url: extras?.thumbnailUrl ?? null,
      barcode: extras?.barcode ?? null,
      visual_wobble: extras?.visualWobble ?? null,
      part_hint: partHint,
      previous_health_score: previousScore,
    };
  };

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
      setResult(enrichWithLocalCatalog(res));
      const expectedHealthy = sample.expected_status === "HEALTHY";
      const actualHealthy = res.status === "HEALTHY";
      if (expectedHealthy === actualHealthy) {
        setVerifiedSamples((prev) => ({ ...prev, [sample.id]: true }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that recording.");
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
            void runSampleAnalysis(initial, false);
          }
          return;
        } catch {
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 700));
          } else if (!cancelled) {
            setConnecting(false);
            setError(
              "HumCheck engine is not running yet. Double-click launch_humcheck.bat, then refresh."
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

  const runAudioOrVideoScan = async (payload: {
    audioBlob: Blob;
    filename: string;
    audioUrl: string;
    thumbnailUrl?: string | null;
    barcode?: string | null;
    visualWobble?: number | null;
  }) => {
    setError(null);
    setLoading(true);
    setResult(null);
    setLoggedCurrent(false);
    setActiveSampleId(null);
    setAudioUrl(payload.audioUrl);
    setActiveTab("report");

    // If a known barcode was scanned, automatically use its saved machine type
    let effectiveType = selectedMachineType;
    if (payload.barcode) {
      const existing = getTrackedAsset(payload.barcode);
      if (existing) {
        effectiveType = existing.machine_type;
        setSelectedMachineType(existing.machine_type);
      }
    }

    try {
      const res = await analyzeFile({
        file: payload.audioBlob,
        ambientFile: ambientNoiseBlob,
        filename: payload.filename,
        machineType: effectiveType,
        customProfileId: selectedCustomId,
      });
      setResult(
        enrichWithLocalCatalog(res, {
          thumbnailUrl: payload.thumbnailUrl,
          barcode: payload.barcode,
          visualWobble: payload.visualWobble,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that recording.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileInput = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    void runAudioOrVideoScan({
      audioBlob: file,
      filename: file.name,
      audioUrl: url,
    });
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
      setError(err instanceof Error ? err.message : "Could not save repair log.");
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

  const finishOnboarding = (choice: { machineType?: string; startTab: "scan" | "report" }) => {
    try {
      localStorage.setItem(ONBOARDING_KEY, "true");
    } catch {
      // ignore
    }
    if (choice.machineType) {
      setSelectedMachineType(choice.machineType);
      setSelectedCustomId(null);
    }
    setActiveTab(choice.startTab);
    setShowOnboarding(false);
  };

  const groupedSamples = ["fan", "pump", "bearing"]
    .map((mtype) => ({
      machineType: mtype,
      title: MACHINE_GROUP_LABELS[mtype] ?? mtype,
      clips: samples.filter((s) => s.machine_type === mtype),
    }))
    .filter((g) => g.clips.length > 0);

  const statusPillStyle =
    result?.status === "HEALTHY"
      ? "bg-emerald-100 text-emerald-800 border-emerald-300"
      : result?.status === "EARLY_WARNING"
      ? "bg-amber-100 text-amber-800 border-amber-300"
      : "bg-red-100 text-red-800 border-red-300";

  return (
    <div className="min-h-[100dvh] bg-[#E5E9F0] sm:bg-[radial-gradient(ellipse_at_top,_#F1F5F9_0%,_#CBD5E1_100%)] flex justify-center sm:items-center sm:py-5 sm:px-4">
      {/* PC-only Smartphone Hardware Frame */}
      <div className="w-full sm:w-auto relative sm:rounded-[52px] sm:p-[11px] sm:bg-gradient-to-b sm:from-[#334155] sm:via-[#1E293B] sm:to-[#0F172A] sm:shadow-[0_28px_80px_rgba(15,23,42,0.35),0_0_0_1px_rgba(15,23,42,0.18)]">
        <div className="hidden sm:block absolute -left-[3px] top-28 w-[3px] h-8 rounded-l bg-slate-600" />
        <div className="hidden sm:block absolute -left-[3px] top-40 w-[3px] h-14 rounded-l bg-slate-600" />
        <div className="hidden sm:block absolute -left-[3px] top-56 w-[3px] h-14 rounded-l bg-slate-600" />
        <div className="hidden sm:block absolute -right-[3px] top-44 w-[3px] h-20 rounded-r bg-slate-600" />

        {/* Daylight-White Phone Screen Viewport */}
        <div className="w-full sm:w-[392px] h-[100dvh] sm:h-[min(820px,calc(100dvh-3.5rem))] bg-[#F4F6F8] text-slate-900 flex flex-col relative overflow-hidden sm:rounded-[42px] sm:ring-1 sm:ring-black/20">
          {/* PC-only Light Status Bar + Dynamic Island */}
          <div className="hidden sm:flex items-center justify-between px-7 pt-2.5 pb-1.5 bg-white shrink-0 select-none">
            <span className="text-[11px] font-bold tracking-tight text-slate-900 w-12">9:41</span>
            <div className="w-24 h-[22px] rounded-full bg-slate-950 flex items-center justify-end pr-2">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-800 ring-1 ring-slate-700" />
            </div>
            <div className="flex items-center justify-end gap-1.5 w-12">
              <div className="flex items-end gap-[1.5px] h-2.5">
                <span className="w-[2.5px] h-1 rounded-sm bg-slate-900" />
                <span className="w-[2.5px] h-1.5 rounded-sm bg-slate-900" />
                <span className="w-[2.5px] h-2 rounded-sm bg-slate-900" />
                <span className="w-[2.5px] h-2.5 rounded-sm bg-slate-900" />
              </div>
              <div className="w-5 h-2.5 rounded-[3px] border border-slate-800 p-[1.5px] flex items-center">
                <div className="w-full h-full rounded-[1px] bg-slate-900" />
              </div>
            </div>
          </div>

          {/* Clean White App Header */}
          <header className="shrink-0 z-20 border-b border-slate-200 bg-white px-4 h-14 flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)] sm:pt-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-600 flex items-center justify-center shrink-0 shadow-sm">
                <Activity className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900 leading-none">
                  HumCheck
                </h1>
                <p className="text-xs font-medium text-slate-500 truncate mt-0.5">
                  Machine Sound Checker
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isStandalone && (
                <button
                  type="button"
                  onClick={() => setInstallOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold active:scale-95 transition-all shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Get App</span>
                </button>
              )}
              {result && (
                <button
                  type="button"
                  onClick={() => setActiveTab("report")}
                  className={`px-2 py-1 rounded-full text-xs font-mono font-bold border ${statusPillStyle}`}
                >
                  {result.health_score}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowOnboarding(true)}
                aria-label="Quick Guide"
                title="Quick Guide"
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-700 active:scale-95 transition-all"
              >
                <BookOpen className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Scrollable App Content */}
          <main className="flex-1 overflow-y-auto px-4 pt-3.5 pb-6 space-y-4">
            {connecting && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-sm font-medium text-sky-900 flex items-center gap-2.5">
                <div className="w-4 h-4 rounded-full border-2 border-sky-300 border-t-sky-600 animate-spin shrink-0" />
                <span>Getting HumCheck ready…</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800 flex items-center justify-between gap-2">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="text-red-700 font-bold underline shrink-0"
                >
                  OK
                </button>
              </div>
            )}

            {/* TAB 1: LISTEN */}
            {activeTab === "scan" && (
              <div className="space-y-4">
                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-sm">
                  {/* Camera + Sound vs Sound Only Toggle */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setCaptureMode("video")}
                      className={`py-2 px-2.5 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all min-h-[38px] ${
                        captureMode === "video"
                          ? "bg-white text-sky-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Video className="w-4 h-4" />
                      <span>Camera + Sound</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCaptureMode("audio")}
                      className={`py-2 px-2.5 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all min-h-[38px] ${
                        captureMode === "audio"
                          ? "bg-white text-sky-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Mic className="w-4 h-4" />
                      <span>Sound Only</span>
                    </button>
                  </div>

                  {captureMode === "video" ? (
                    <VideoAudioRecorder
                      durationSec={5}
                      disabled={loading}
                      onCaptured={(payload) => void runAudioOrVideoScan(payload)}
                      onFallbackToAudioOnly={() => setCaptureMode("audio")}
                    />
                  ) : (
                    <LiveRecorder
                      durationSec={5}
                      hero
                      disabled={loading}
                      onRecorded={(blob, filename, url) =>
                        void runAudioOrVideoScan({ audioBlob: blob, filename, audioUrl: url })
                      }
                    />
                  )}

                  {/* Optional 2-Second Room Noise Subtraction for Loud Factory Floors */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        Loud Factory Floor? (Optional)
                      </span>
                      {ambientNoiseBlob && (
                        <button
                          type="button"
                          onClick={() => setAmbientNoiseBlob(null)}
                          className="inline-flex items-center gap-0.5 text-xs font-bold text-slate-500 hover:text-red-600"
                        >
                          <X className="w-3.5 h-3.5" />
                          Clear
                        </button>
                      )}
                    </div>
                    {ambientNoiseBlob ? (
                      <div className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-2">
                        ✓ Room noise saved — HumCheck will subtract it from your next scan.
                      </div>
                    ) : (
                      <LiveRecorder
                        durationSec={2}
                        compact
                        disabled={loading}
                        label="Capture Room Noise (2s)"
                        onRecorded={(blob) => setAmbientNoiseBlob(blob)}
                      />
                    )}
                  </div>

                  {/* Simple Machine Type Picker */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-600">What machine are you checking?</span>
                      {selectedCustomId && (
                        <span className="text-sky-700 font-bold">My machine active</span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(builtinProfiles.length
                        ? builtinProfiles
                        : [
                            { id: "fan", name: "Fan / AC", machine_type: "fan", is_custom: false },
                            { id: "pump", name: "Pump", machine_type: "pump", is_custom: false },
                            { id: "bearing", name: "Motor", machine_type: "bearing", is_custom: false },
                          ]
                      ).map((prof) => {
                        const active = !selectedCustomId && selectedMachineType === prof.machine_type;
                        const shortLabel =
                          prof.machine_type === "fan"
                            ? "Fan / AC"
                            : prof.machine_type === "pump"
                            ? "Pump"
                            : "Motor";
                        return (
                          <button
                            key={prof.id}
                            type="button"
                            onClick={() => {
                              setSelectedMachineType(prof.machine_type);
                              setSelectedCustomId(null);
                            }}
                            className={`py-3 px-2 rounded-xl text-sm font-bold border-2 transition-all min-h-[48px] ${
                              active
                                ? "bg-sky-50 border-sky-600 text-sky-900"
                                : "bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300"
                            }`}
                          >
                            {shortLabel}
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
                              className={`px-3 py-2 rounded-xl text-xs font-bold border-2 ${
                                active
                                  ? "bg-sky-50 border-sky-600 text-sky-900"
                                  : "bg-slate-50 border-slate-200 text-slate-700"
                              }`}
                            >
                              {cp.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Upload Recording */}
                  <label className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 py-3 px-3 text-sm font-semibold text-slate-700 cursor-pointer min-h-[48px]">
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span>Upload audio or video (.wav / .mp4)</span>
                    <input
                      type="file"
                      accept="audio/*,video/*"
                      className="hidden"
                      onChange={(e) => {
                        handleFileInput(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </section>

                {/* Built-in Example Sounds */}
                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <FileAudio className="w-4 h-4 text-sky-600" />
                      Try Example Machine Sounds
                    </h2>
                    <span className="text-xs font-medium text-slate-500">1 tap</span>
                  </div>

                  <div className="space-y-3">
                    {groupedSamples.map((group) => (
                      <div key={group.machineType} className="space-y-1.5">
                        <div className="text-xs font-bold text-slate-500">{group.title}</div>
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
                                className={`w-full text-left rounded-xl px-3.5 py-3 border-2 transition-all flex items-center justify-between gap-2 active:scale-[0.99] min-h-[56px] ${
                                  isActive
                                    ? "bg-sky-50 border-sky-600 text-slate-900"
                                    : "bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-800"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-bold truncate">{s.label}</div>
                                  <div className="text-xs font-medium text-slate-500 truncate mt-0.5">
                                    {s.description}
                                  </div>
                                </div>
                                {matched && (
                                  <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                    <Check className="w-3.5 h-3.5" />
                                    Checked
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

            {/* TAB 2: RESULT */}
            {activeTab === "report" && (
              <div className="space-y-4">
                {samples.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 px-0.5">
                      <span>Try another example</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab("scan")}
                        className="text-sky-700 font-bold"
                      >
                        Scan live machine →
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
                            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border-2 transition-all min-h-[40px] ${
                              isActive
                                ? "bg-sky-600 border-sky-700 text-white shadow-sm"
                                : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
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

            {/* TAB 3: SOUND MAP */}
            {activeTab === "signals" && (
              <div className="space-y-4">
                <SpectrogramView result={result} loading={loading} />
                <EnvelopeChart result={result} loading={loading} />

                {result && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-sm">
                    <h3 className="text-sm font-extrabold text-slate-900">Technical Readings</h3>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-xs font-semibold text-slate-500">Sound difference</div>
                        <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                          {result.ml_metrics.mahalanobis_distance.toFixed(2)}
                          <span className="text-xs text-slate-500 font-normal">
                            {" "}
                            / normal {result.ml_metrics.threshold_p95.toFixed(1)}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-xs font-semibold text-slate-500">Impact sharpness</div>
                        <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                          {result.physics_dsp.max_spectral_kurtosis.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-xs font-semibold text-slate-500">Click spike ratio</div>
                        <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                          {result.physics_dsp.crest_factor.toFixed(2)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-xs font-semibold text-slate-500">High / Low pitch</div>
                        <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                          {Math.round(result.physics_dsp.high_freq_energy_ratio * 100)}% /{" "}
                          {Math.round(result.physics_dsp.low_freq_rumble_ratio * 100)}%
                        </div>
                      </div>
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* TAB 4: SAVED & ASSETS */}
            {activeTab === "impact" && (
              <div className="space-y-4">
                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <Recycle className="w-4 h-4 text-emerald-600" />
                      Machines Saved
                    </h2>
                    <span className="text-xs font-mono font-bold text-slate-600">
                      {ledger?.repairs_logged ?? 0} logged
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                      <div className="text-lg font-mono font-extrabold text-slate-900">
                        {(ledger?.total_ewaste_prevented_kg ?? 0).toFixed(1)}
                      </div>
                      <div className="text-xs font-semibold text-slate-500 mt-0.5">kg trash</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                      <div className="text-lg font-mono font-extrabold text-slate-900">
                        {(ledger?.total_co2_prevented_kg ?? 0).toFixed(0)}
                      </div>
                      <div className="text-xs font-semibold text-slate-500 mt-0.5">kg CO₂e</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                      <div className="text-lg font-mono font-extrabold text-slate-900">
                        ${Math.round(ledger?.total_dollars_saved_usd ?? 0).toLocaleString()}
                      </div>
                      <div className="text-xs font-semibold text-slate-500 mt-0.5">Saved</div>
                    </div>
                  </div>

                  {ledger && ledger.recent_logs.length > 0 ? (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs font-bold text-slate-500">Recent repairs</div>
                      {ledger.recent_logs.slice(0, 5).map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">
                              {item.fault_type}
                            </div>
                            <div className="text-slate-500 capitalize">{item.machine_type}</div>
                          </div>
                          <span className="font-mono font-bold text-emerald-700 shrink-0">
                            {item.ewaste_kg.toFixed(1)} kg
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-medium text-slate-500 leading-relaxed">
                      No repairs logged yet. When HumCheck spots a bad part, tap{" "}
                      <strong className="text-slate-800">Mark as Repaired</strong> on the Result tab.
                    </p>
                  )}
                </section>

                {/* Tracked Barcode/QR Factory Assets */}
                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-sky-600" />
                      Tracked Machine Tags
                    </h2>
                    <span className="text-xs font-mono font-bold text-slate-500">
                      {trackedAssets.length} saved
                    </span>
                  </div>
                  {trackedAssets.length > 0 ? (
                    <div className="space-y-2">
                      {trackedAssets.slice(0, 6).map((a) => {
                        const latest = a.scans[0];
                        return (
                          <div
                            key={a.code}
                            className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-slate-900 truncate">
                                {a.code}
                              </div>
                              <div className="text-slate-500 capitalize">
                                {a.machine_type} · {a.scans.length} check
                                {a.scans.length === 1 ? "" : "s"}
                              </div>
                            </div>
                            {latest && (
                              <span
                                className={`font-mono font-bold px-2 py-0.5 rounded-md border ${
                                  latest.status === "HEALTHY"
                                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                    : latest.status === "EARLY_WARNING"
                                    ? "bg-amber-50 border-amber-200 text-amber-800"
                                    : "bg-red-50 border-red-200 text-red-700"
                                }`}
                              >
                                {latest.health_score}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs font-medium text-slate-500 leading-relaxed">
                      Aim your camera at any machine barcode or QR sticker while scanning to track
                      its health score over time.
                    </p>
                  )}
                </section>

                {/* Install on Phone Card */}
                {!isStandalone && (
                  <button
                    type="button"
                    onClick={() => setInstallOpen(true)}
                    className="w-full text-left rounded-2xl border-2 border-sky-200 bg-sky-50 hover:border-sky-400 p-4 flex items-center gap-3.5 shadow-sm active:scale-[0.99] transition-all min-h-[68px]"
                  >
                    <div className="w-11 h-11 rounded-xl bg-sky-600 flex items-center justify-center shrink-0">
                      <Download className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900">
                        Install App on Your Phone
                      </div>
                      <div className="text-xs font-medium text-slate-600">
                        Add HumCheck to your home screen — works 100% offline
                      </div>
                    </div>
                  </button>
                )}

                {/* Train on Your Own Machine */}
                <button
                  type="button"
                  onClick={() => setCalibrateOpen(true)}
                  className="w-full text-left rounded-2xl border border-slate-200 bg-white hover:border-sky-400 p-4 flex items-center gap-3.5 shadow-sm active:scale-[0.99] transition-all min-h-[68px]"
                >
                  <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                    <Sliders className="w-5 h-5 text-sky-600" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900">
                      Learn My Machine&apos;s Normal Sound
                    </div>
                    <div className="text-xs font-medium text-slate-500">
                      Record 2 short healthy clips so HumCheck knows your exact unit
                    </div>
                  </div>
                </button>

                {/* Replay Quick Guide */}
                <button
                  type="button"
                  onClick={() => setShowOnboarding(true)}
                  className="w-full text-left rounded-2xl border border-slate-200 bg-white hover:border-slate-300 p-4 flex items-center gap-3.5 shadow-sm active:scale-[0.99] transition-all min-h-[64px]"
                >
                  <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5 text-slate-700" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900">Replay Quick Guide</div>
                    <div className="text-xs font-medium text-slate-500">
                      3-step walkthrough on how to use HumCheck
                    </div>
                  </div>
                </button>

                {/* Technical Model Card */}
                <button
                  type="button"
                  onClick={() => setBenchmarkOpen(true)}
                  className="w-full text-left rounded-2xl border border-slate-200 bg-white hover:border-slate-300 p-4 flex items-center gap-3.5 shadow-sm active:scale-[0.99] transition-all min-h-[64px]"
                >
                  <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                    <Info className="w-5 h-5 text-slate-700" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900">
                      How It Works (Model Card)
                    </div>
                    <div className="text-xs font-medium text-slate-500">
                      Factory Noise Shield + AI &amp; acoustic physics details
                    </div>
                  </div>
                </button>
              </div>
            )}
          </main>

          {/* Bottom Tab Bar */}
          <nav
            aria-label="Primary navigation"
            className="shrink-0 z-20 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:pb-0"
          >
            <div className="grid grid-cols-4 h-16">
              {[
                { id: "scan" as const, label: "Listen", Icon: Mic },
                { id: "report" as const, label: "Result", Icon: ShieldAlert },
                { id: "signals" as const, label: "Sound Map", Icon: Waves },
                { id: "impact" as const, label: "Saved", Icon: Recycle },
              ].map(({ id, label, Icon }) => {
                const active = activeTab === id;
                const showFaultDot = id === "report" && result && result.status !== "HEALTHY";
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`relative flex flex-col items-center justify-center gap-1 text-xs font-bold transition-colors ${
                      active ? "text-sky-600" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <div className="relative">
                      <Icon className="w-5 h-5" />
                      {showFaultDot && (
                        <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-white" />
                      )}
                    </div>
                    <span>{label}</span>
                    {active && (
                      <span className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[3px] rounded-full bg-sky-600" />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="hidden sm:flex justify-center pb-2 pt-0.5">
              <div className="w-32 h-1 rounded-full bg-slate-300" />
            </div>
          </nav>

          <OnboardingFlow open={showOnboarding} onComplete={finishOnboarding} />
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
          <InstallAppSheet
            open={installOpen}
            onClose={() => setInstallOpen(false)}
            deferredPrompt={deferredPrompt}
            onPromptUsed={() => setDeferredPrompt(null)}
            isStandalone={isStandalone}
          />
        </div>
      </div>
    </div>
  );
}
