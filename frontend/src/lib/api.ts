/**
 * Typed HumCheck API client — 100% Zero-API-Key, Offline-First.
 *
 * - Uses FastAPI Python ML+DSP backend when reachable locally.
 * - Seamlessly runs the on-device Web Audio DSP + Factory Noise Shield engine
 *   when hosted statically on GitHub Pages.
 */

import {
  clientAnalyzeBlob,
  clientCalibrate,
  clientGetHealth,
  clientGetImpact,
  clientGetProfiles,
  clientGetSamples,
  clientLogImpact,
} from "./clientEngine";

export interface KurtosisBand {
  band: string;
  low_hz: number;
  high_hz: number;
  kurtosis: number;
}

export interface SignalQuality {
  clean_ratio_pct: number;
  filtered_seconds: number;
  bangs_rejected: number;
  voice_frames_rejected: number;
  ambient_subtracted: boolean;
  clipping_detected: boolean;
  cyclic_verified: boolean;
  quality_label: string;
}

export interface AnalysisResponse {
  audio_label: string;
  machine_type: string;
  custom_profile_id: string | null;
  health_score: number;
  anomaly_score: number;
  status: "HEALTHY" | "EARLY_WARNING" | "CRITICAL_FAULT";
  ml_metrics: {
    backbone: string;
    profile_used: string;
    mahalanobis_distance: number;
    knn_cosine_distance: number;
    threshold_p95: number;
    combined_z: number;
    ml_anomaly_score: number;
    inference_ms: number;
  };
  physics_dsp: {
    duration_sec: number;
    sample_rate: number;
    dominant_resonance_band_hz: [number, number];
    dominant_resonance_band_label: string;
    max_spectral_kurtosis: number;
    crest_factor: number;
    high_freq_energy_ratio: number;
    low_freq_rumble_ratio: number;
    spectral_flatness: number;
    envelope_peak_snr: number;
    envelope_peaks_hz: number[];
    kurtosis_by_band: KurtosisBand[];
    envelope_spectrum: {
      freqs_hz: number[];
      magnitudes: number[];
    };
    spectrogram_db: number[][];
    signal_quality?: SignalQuality;
  };
  diagnosis: {
    fault_title: string;
    confidence: string;
    plain_english_summary: string;
    inspection_steps: string[];
  };
  waste_impact: {
    estimated_repair_usd: number;
    estimated_replacement_usd: number;
    dollars_saved_usd: number;
    ewaste_prevented_kg: number;
    co2_prevented_kg: number;
  };
  // Local on-device camera / barcode / catalog enrichments
  thumbnail_url?: string | null;
  barcode?: string | null;
  visual_wobble?: number | null;
  part_hint?: string | null;
  previous_health_score?: number | null;
}

export interface SampleClip {
  id: string;
  filename: string;
  label: string;
  machine_type: string;
  expected_status: string;
  description: string;
  audio_url: string;
}

export interface MachineProfile {
  id: string;
  name: string;
  machine_type: string;
  is_custom: boolean;
  replacement_usd?: number;
  ewaste_kg?: number;
  co2_kg?: number;
  created_at_utc?: string;
  baseline_stats?: {
    n_clips: number;
    n_windows: number;
    threshold_p95: number;
    mahal_median: number;
  };
}

export interface HealthResponse {
  status: string;
  backbone: string;
  loaded_profiles: string[];
  custom_profiles_count: number;
  mimii_metrics: {
    trained_at_utc?: string;
    backbone?: string;
    mean_roc_auc?: number;
    mean_pauc?: number;
    avg_inference_ms?: number;
    machines?: Record<
      string,
      {
        dataset_source: string;
        roc_auc: number;
        pauc_max_fpr_0_1: number;
        train_normal_clips: number;
        test_normal_clips: number;
        test_abnormal_clips: number;
        threshold_p95: number;
      }
    >;
  };
}

export interface ImpactLedger {
  repairs_logged: number;
  total_ewaste_prevented_kg: number;
  total_co2_prevented_kg: number;
  total_dollars_saved_usd: number;
  recent_logs: Array<{
    id: string;
    timestamp_utc: string;
    machine_type: string;
    fault_type: string;
    ewaste_kg: number;
    co2_kg: number;
    dollars_saved: number;
  }>;
}

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

let backendAvailable: boolean | null = null;
let cachedSamples: SampleClip[] | null = null;

async function isBackendReachable(): Promise<boolean> {
  if (backendAvailable !== null) return backendAvailable;
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(`${API_BASE}/api/health`, { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
      backendAvailable = true;
      return true;
    }
  } catch {
    // static hosting (GitHub Pages) or offline
  }
  backendAvailable = false;
  return false;
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function resolveApiUrl(path: string): string {
  if (path.startsWith("./") || path.startsWith("http") || path.startsWith("blob:")) {
    return path;
  }
  return `${API_BASE}${path}`;
}

export async function fetchHealth(): Promise<HealthResponse> {
  if (await isBackendReachable()) {
    const res = await fetch(`${API_BASE}/api/health`);
    return handleJson<HealthResponse>(res);
  }
  return clientGetHealth();
}

export async function fetchSamples(): Promise<SampleClip[]> {
  if (await isBackendReachable()) {
    const res = await fetch(`${API_BASE}/api/samples`);
    cachedSamples = await handleJson<SampleClip[]>(res);
    return cachedSamples;
  }
  cachedSamples = await clientGetSamples();
  return cachedSamples;
}

export async function fetchProfiles(): Promise<{
  builtin: MachineProfile[];
  custom: MachineProfile[];
}> {
  if (await isBackendReachable()) {
    const res = await fetch(`${API_BASE}/api/profiles`);
    return handleJson(res);
  }
  return clientGetProfiles();
}

export async function analyzeSample(params: {
  sampleId: string;
  machineType: string;
  customProfileId?: string | null;
}): Promise<AnalysisResponse> {
  if (await isBackendReachable()) {
    const fd = new FormData();
    fd.append("sample_id", params.sampleId);
    fd.append("machine_type", params.machineType);
    if (params.customProfileId) {
      fd.append("custom_profile_id", params.customProfileId);
    }
    const res = await fetch(`${API_BASE}/api/analyze`, { method: "POST", body: fd });
    return handleJson<AnalysisResponse>(res);
  }

  const samples = cachedSamples ?? (await clientGetSamples());
  const sample = samples.find((s) => s.id === params.sampleId);
  if (!sample) throw new Error(`Sample '${params.sampleId}' not found`);
  const wavRes = await fetch(sample.audio_url);
  const blob = await wavRes.blob();
  return clientAnalyzeBlob({
    blob,
    label: sample.label,
    machineType: params.machineType,
    customProfileId: params.customProfileId,
  });
}

export async function analyzeFile(params: {
  file: Blob;
  ambientFile?: Blob | null;
  filename: string;
  machineType: string;
  customProfileId?: string | null;
}): Promise<AnalysisResponse> {
  if (await isBackendReachable()) {
    const fd = new FormData();
    fd.append("file", params.file, params.filename);
    if (params.ambientFile) {
      fd.append("ambient_file", params.ambientFile, "room_noise.wav");
    }
    fd.append("machine_type", params.machineType);
    if (params.customProfileId) {
      fd.append("custom_profile_id", params.customProfileId);
    }
    const res = await fetch(`${API_BASE}/api/analyze`, { method: "POST", body: fd });
    return handleJson<AnalysisResponse>(res);
  }

  return clientAnalyzeBlob({
    blob: params.file,
    ambientBlob: params.ambientFile ?? null,
    label: params.filename,
    machineType: params.machineType,
    customProfileId: params.customProfileId,
  });
}

export async function calibrateProfile(params: {
  name: string;
  machineType: string;
  clips: Array<{ blob: Blob; filename: string }>;
}) {
  if (await isBackendReachable()) {
    const fd = new FormData();
    fd.append("name", params.name);
    fd.append("machine_type", params.machineType);
    params.clips.forEach((c) => fd.append("files", c.blob, c.filename));
    const res = await fetch(`${API_BASE}/api/calibrate`, { method: "POST", body: fd });
    return handleJson<{
      profile_id: string;
      name: string;
      machine_type: string;
      baseline_stats: {
        n_clips: number;
        n_windows: number;
        threshold_p95: number;
        mahal_median: number;
      };
      ready: boolean;
    }>(res);
  }

  return clientCalibrate(params);
}

export async function fetchImpact(): Promise<ImpactLedger> {
  if (await isBackendReachable()) {
    const res = await fetch(`${API_BASE}/api/impact`);
    return handleJson<ImpactLedger>(res);
  }
  return clientGetImpact();
}

export async function logRepairImpact(payload: {
  machine_type: string;
  fault_type: string;
  ewaste_kg: number;
  co2_kg: number;
  dollars_saved: number;
}): Promise<ImpactLedger> {
  if (await isBackendReachable()) {
    const res = await fetch(`${API_BASE}/api/impact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return handleJson<ImpactLedger>(res);
  }
  return clientLogImpact(payload);
}
