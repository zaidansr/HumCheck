/**
 * Browser-side Vision Fusion Client (Gemini 2.5 Flash) & Video Frame Extractor.
 *
 * Used when HumCheck runs statically on GitHub Pages (with an optional user-supplied
 * Gemini API key stored locally in localStorage). Mirrors backend/vision_engine.py
 * guardrails: DSP severity lock, numeric clamping, and 8.5s timeout fallback.
 */

import type { AnalysisResponse, VisionAnalysis } from "./api";

export const VISION_KEY_STORAGE = "humcheck_vision_key_v1";
const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

const BUILD_DEFAULT_VISION_KEY = (
  (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) ?? ""
).trim();

export function getStoredVisionKey(): string {
  try {
    const local = (localStorage.getItem(VISION_KEY_STORAGE) || "").trim();
    if (local) return local;
  } catch {
    // ignore storage errors
  }
  return BUILD_DEFAULT_VISION_KEY;
}

export function setStoredVisionKey(key: string): void {
  try {
    const clean = key.trim();
    if (clean) localStorage.setItem(VISION_KEY_STORAGE, clean);
    else localStorage.removeItem(VISION_KEY_STORAGE);
  } catch {
    // ignore storage errors
  }
}

function clamp(val: unknown, lo: number, hi: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(lo, Math.min(hi, n)) * 100) / 100;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read JPEG frame"));
    reader.readAsDataURL(blob);
  });
}

export function sanitizeVisionPayload(
  raw: Record<string, unknown>,
  dspStatus: AnalysisResponse["status"]
): VisionAnalysis {
  const prod = (raw.product && typeof raw.product === "object"
    ? raw.product
    : {}) as Record<string, unknown>;
  const part = (raw.internal_part_diagnosis && typeof raw.internal_part_diagnosis === "object"
    ? raw.internal_part_diagnosis
    : {}) as Record<string, unknown>;

  const catRaw = String(prod.machine_category ?? "fan").trim().toLowerCase();
  const machineCategory = catRaw === "pump" || catRaw === "bearing" ? catRaw : "fan";
  const confRaw = String(prod.confidence ?? "Moderate").trim();
  const confidence =
    confRaw === "High" || confRaw === "Low" || confRaw === "Moderate" ? confRaw : "Moderate";

  const visualClues = Array.isArray(raw.visual_clues)
    ? raw.visual_clues.map((c) => String(c).trim().slice(0, 120)).filter(Boolean).slice(0, 4)
    : [];

  const tailoredSteps = Array.isArray(raw.tailored_steps)
    ? raw.tailored_steps.map((s) => String(s).trim().slice(0, 180)).filter(Boolean).slice(0, 4)
    : [];

  const unitWeight = clamp(part.unit_weight_kg, 0.5, 250, 14.5);
  const unitReplace = Math.round(clamp(part.unit_replacement_usd, 15, 10000, 320));
  const embodiedCo2 = clamp(part.embodied_co2_kg, 1, 1000, Math.round(unitWeight * 3.1 * 10) / 10);

  const internalPart =
    dspStatus === "HEALTHY"
      ? {
          likely_failed_part: "None — operating normally",
          part_location: "All inspected rotating assemblies",
          why_this_part:
            "Acoustic readings show smooth, normal operation with no bearing knock, rub, or cavitation.",
          diy_part_cost_usd: 0,
          unit_replacement_usd: unitReplace,
          unit_weight_kg: unitWeight,
          embodied_co2_kg: embodiedCo2,
        }
      : {
          likely_failed_part: String(
            part.likely_failed_part || "Worn Motor Bearing / Shaft Bushing"
          )
            .trim()
            .slice(0, 90),
          part_location: String(part.part_location || "Main rotor shaft housing")
            .trim()
            .slice(0, 90),
          why_this_part: String(
            part.why_this_part ||
              "Acoustic signature indicates mechanical wear inside the rotating assembly."
          )
            .trim()
            .slice(0, 240),
          diy_part_cost_usd: Math.round(clamp(part.diy_part_cost_usd, 0, 500, 15)),
          unit_replacement_usd: unitReplace,
          unit_weight_kg: unitWeight,
          embodied_co2_kg: embodiedCo2,
        };

  return {
    product: {
      name: String(prod.name || "Rotating Machine").trim().slice(0, 80),
      brand_model: String(prod.brand_model || "Unknown").trim().slice(0, 80),
      machine_category: machineCategory,
      nameplate_text: String(prod.nameplate_text || "").trim().slice(0, 120),
      confidence,
    },
    visual_clues: visualClues,
    internal_part_diagnosis: internalPart,
    tailored_steps: tailoredSteps,
  };
}

export async function runClientVisionFusion(params: {
  frames: Blob[];
  audioResult: AnalysisResponse;
}): Promise<VisionAnalysis | null> {
  const apiKey = getStoredVisionKey();
  if (!apiKey || !params.frames.length) return null;

  const telemetry = {
    DSP_STATUS_LOCKED: params.audioResult.status,
    dominant_resonance_band: params.audioResult.physics_dsp.dominant_resonance_band_label,
    max_spectral_kurtosis: params.audioResult.physics_dsp.max_spectral_kurtosis,
    crest_factor: params.audioResult.physics_dsp.crest_factor,
    envelope_peaks_hz: params.audioResult.physics_dsp.envelope_peaks_hz,
    high_freq_energy_ratio: params.audioResult.physics_dsp.high_freq_energy_ratio,
    low_freq_rumble_ratio: params.audioResult.physics_dsp.low_freq_rumble_ratio,
    ml_anomaly_score: params.audioResult.ml_metrics.ml_anomaly_score,
  };

  const prompt =
    "You are an experienced field repair technician and mechanical diagnostics assistant. " +
    "You are given 1-3 video frames of a running machine AND its measured acoustic DSP telemetry.\n\n" +
    `MEASURED ACOUSTIC TELEMETRY (AUTHORITATIVE):\n${JSON.stringify(telemetry, null, 2)}\n\n` +
    "RULES:\n" +
    "1. Identify the exact product type (and brand/model if visible on a label/nameplate).\n" +
    "2. Map machine_category to 'fan', 'pump', or 'bearing'.\n" +
    "3. List only concrete external visual clues you actually see.\n" +
    "4. SEVERITY LOCK: If DSP_STATUS_LOCKED is 'HEALTHY', set likely_failed_part to " +
    "'None — operating normally' and diy_part_cost_usd to 0.\n" +
    "5. If EARLY_WARNING or CRITICAL_FAULT, combine the visible product with the acoustic signature " +
    "to name the specific likely failing internal part, realistic DIY cost, replacement cost, and unit weight in kg.\n" +
    "6. Write 3 short, safety-first, plain-English inspection steps tailored to this exact machine.\n\n" +
    'Return ONLY valid JSON: {"product":{"name":"","brand_model":"","machine_category":"fan|pump|bearing","nameplate_text":"","confidence":"High|Moderate|Low"},"visual_clues":[],"internal_part_diagnosis":{"likely_failed_part":"","part_location":"","why_this_part":"","diy_part_cost_usd":14,"unit_replacement_usd":180,"unit_weight_kg":6.5,"embodied_co2_kg":22},"tailored_steps":[]}';

  try {
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    for (const f of params.frames.slice(0, 3)) {
      const b64 = await blobToBase64(f);
      parts.push({ inlineData: { mimeType: "image/jpeg", data: b64 } });
    }

    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8500);
    const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
    });
    window.clearTimeout(timer);
    if (!res.ok) return null;

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    if (!text) return null;
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return sanitizeVisionPayload(parsed, params.audioResult.status);
  } catch {
    return null;
  }
}

/** Extract up to 3 JPEG keyframes + preview URL from an uploaded .mp4/.mov/.webm video file. */
export async function extractKeyframesFromVideoFile(
  file: File
): Promise<{ frames: Blob[]; thumbnailUrl: string | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.src = "";
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      resolve({ frames: [], thumbnailUrl: null });
    }, 6000);

    video.onloadedmetadata = async () => {
      try {
        const dur = Number.isFinite(video.duration) && video.duration > 0.2 ? video.duration : 2.0;
        const times = [dur * 0.15, dur * 0.5, dur * 0.85];
        const frames: Blob[] = [];
        let thumbUrl: string | null = null;

        const w = Math.min(768, video.videoWidth || 640);
        const h = Math.round(((video.videoHeight || 480) / (video.videoWidth || 640)) * w);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");

        for (const t of times) {
          await new Promise<void>((resSeek) => {
            const onSeeked = () => {
              video.removeEventListener("seeked", onSeeked);
              resSeek();
            };
            video.addEventListener("seeked", onSeeked);
            video.currentTime = Math.min(dur - 0.05, Math.max(0, t));
          });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const blob = await new Promise<Blob | null>((r) =>
              canvas.toBlob((b) => r(b), "image/jpeg", 0.78)
            );
            if (blob) {
              frames.push(blob);
              if (!thumbUrl) thumbUrl = URL.createObjectURL(blob);
            }
          }
        }
        window.clearTimeout(timeout);
        cleanup();
        resolve({ frames, thumbnailUrl: thumbUrl });
      } catch {
        window.clearTimeout(timeout);
        cleanup();
        resolve({ frames: [], thumbnailUrl: null });
      }
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      resolve({ frames: [], thumbnailUrl: null });
    };
  });
}
