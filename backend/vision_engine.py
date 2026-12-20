"""
HumCheck Multimodal Vision Fusion Engine (Gemini 2.5 Flash).

Takes 1-3 JPEG keyframes from a 5-second machine video PLUS the authoritative
DSP + Unsupervised ML telemetry JSON, and returns a strictly validated JSON
diagnosis identifying:
- Product name, brand/model (from silhouette or nameplate), and category
- Visible external clues (rust dust, grease, wobble, clogs, leaks)
- Likely failing internal part, realistic DIY cost, unit replacement cost & mass
- Product-specific plain-English inspection steps

Guardrails:
- Severity Lock: If DSP status == HEALTHY, Vision cannot invent a fault.
- Numeric Clamping: All costs/weights are bounded to realistic ranges.
- Zero-Breakage Fallback: Returns None cleanly if no API key, offline, or timeout.
"""

from __future__ import annotations

import base64
import json
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import httpx

GEMINI_MODEL = "gemini-2.5-flash"
GEMINI_ENDPOINT = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"


def _clamp(val: Any, lo: float, hi: float, default: float) -> float:
    try:
        f = float(val)
        if f != f:  # NaN
            return default
        return round(max(lo, min(hi, f)), 2)
    except Exception:
        return default


def sanitize_vision_payload(raw: dict[str, Any], dsp_status: str) -> dict[str, Any]:
    """Validate, clamp, and apply the DSP severity lock to Vision JSON output."""
    prod_raw = raw.get("product") if isinstance(raw.get("product"), dict) else {}
    part_raw = (
        raw.get("internal_part_diagnosis")
        if isinstance(raw.get("internal_part_diagnosis"), dict)
        else {}
    )

    cat = str(prod_raw.get("machine_category", "fan")).strip().lower()
    if cat not in {"fan", "pump", "bearing"}:
        cat = "fan"

    conf = str(prod_raw.get("confidence", "Moderate")).strip()
    if conf not in {"High", "Moderate", "Low"}:
        conf = "Moderate"

    product = {
        "name": str(prod_raw.get("name") or "Rotating Machine").strip()[:80],
        "brand_model": str(prod_raw.get("brand_model") or "Unknown").strip()[:80],
        "machine_category": cat,
        "nameplate_text": str(prod_raw.get("nameplate_text") or "").strip()[:120],
        "confidence": conf,
    }

    clues_raw = raw.get("visual_clues")
    visual_clues = [
        str(c).strip()[:120]
        for c in (clues_raw if isinstance(clues_raw, list) else [])
        if str(c).strip()
    ][:4]

    steps_raw = raw.get("tailored_steps")
    tailored_steps = [
        str(s).strip()[:180]
        for s in (steps_raw if isinstance(steps_raw, list) else [])
        if str(s).strip()
    ][:4]

    unit_weight = _clamp(part_raw.get("unit_weight_kg"), 0.5, 250.0, 14.5)
    unit_replace = int(round(_clamp(part_raw.get("unit_replacement_usd"), 15.0, 10000.0, 320.0)))
    embodied_co2 = _clamp(part_raw.get("embodied_co2_kg"), 1.0, 1000.0, round(unit_weight * 3.1, 1))

    # Severity Lock: if acoustic DSP says HEALTHY, never invent an internal fault
    if dsp_status == "HEALTHY":
        internal_part = {
            "likely_failed_part": "None — operating normally",
            "part_location": "All inspected rotating assemblies",
            "why_this_part": "Acoustic sensors show smooth, normal operation with no bearing knock, rub, or cavitation.",
            "diy_part_cost_usd": 0,
            "unit_replacement_usd": unit_replace,
            "unit_weight_kg": unit_weight,
            "embodied_co2_kg": embodied_co2,
        }
    else:
        diy_cost = int(round(_clamp(part_raw.get("diy_part_cost_usd"), 0.0, 500.0, 15.0)))
        internal_part = {
            "likely_failed_part": str(
                part_raw.get("likely_failed_part") or "Worn Motor Bearing / Shaft Bushing"
            ).strip()[:90],
            "part_location": str(
                part_raw.get("part_location") or "Main rotor shaft housing"
            ).strip()[:90],
            "why_this_part": str(
                part_raw.get("why_this_part")
                or "Acoustic signature indicates mechanical wear inside the rotating assembly."
            ).strip()[:240],
            "diy_part_cost_usd": diy_cost,
            "unit_replacement_usd": unit_replace,
            "unit_weight_kg": unit_weight,
            "embodied_co2_kg": embodied_co2,
        }

    return {
        "product": product,
        "visual_clues": visual_clues,
        "internal_part_diagnosis": internal_part,
        "tailored_steps": tailored_steps,
    }


def _build_prompt(dsp_status: str, dsp: dict[str, Any], ml_metrics: dict[str, Any]) -> str:
    telemetry = {
        "DSP_STATUS_LOCKED": dsp_status,
        "dominant_resonance_band": dsp.get("dominant_resonance_band_label"),
        "max_spectral_kurtosis": dsp.get("max_spectral_kurtosis"),
        "crest_factor": dsp.get("crest_factor"),
        "envelope_peaks_hz": dsp.get("envelope_peaks_hz", []),
        "high_freq_energy_ratio": dsp.get("high_freq_energy_ratio"),
        "low_freq_rumble_ratio": dsp.get("low_freq_rumble_ratio"),
        "ml_anomaly_score": ml_metrics.get("ml_anomaly_score"),
    }
    return (
        "You are an experienced field repair technician and mechanical diagnostics assistant. "
        "You are given 1-3 video frames of a running machine AND its measured acoustic DSP telemetry.\n\n"
        f"MEASURED ACOUSTIC TELEMETRY (AUTHORITATIVE):\n{json.dumps(telemetry, indent=2)}\n\n"
        "RULES:\n"
        "1. Identify the exact product type (and brand/model if visible on a label/nameplate) from the images.\n"
        "2. Map machine_category to one of: 'fan', 'pump', or 'bearing'.\n"
        "3. List only concrete external visual clues you actually see (dust, rust, wobble, loose guard, water, etc.).\n"
        "4. SEVERITY LOCK: If DSP_STATUS_LOCKED is 'HEALTHY', you MUST set likely_failed_part to "
        "'None — operating normally' and diy_part_cost_usd to 0. Do NOT invent a fault.\n"
        "5. If DSP_STATUS_LOCKED is 'EARLY_WARNING' or 'CRITICAL_FAULT', combine the visible product "
        "with the acoustic signature (high kurtosis + envelope peaks = bearing/bushing; high HF energy = "
        "impeller cavitation/dry seal; high LF rumble = blade unbalance/loose mount) to name the specific "
        "likely failing internal part, realistic DIY part cost, realistic replacement unit cost, and unit weight in kg.\n"
        "6. Write 3 short, safety-first, plain-English inspection steps tailored to this exact machine.\n\n"
        "Return ONLY valid JSON with this exact structure:\n"
        "{\n"
        '  "product": {"name": "", "brand_model": "", "machine_category": "fan|pump|bearing", "nameplate_text": "", "confidence": "High|Moderate|Low"},\n'
        '  "visual_clues": ["..."],\n'
        '  "internal_part_diagnosis": {"likely_failed_part": "", "part_location": "", "why_this_part": "", "diy_part_cost_usd": 14, "unit_replacement_usd": 180, "unit_weight_kg": 6.5, "embodied_co2_kg": 22.0},\n'
        '  "tailored_steps": ["Step 1...", "Step 2...", "Step 3..."]\n'
        "}"
    )


def analyze_vision_fusion(
    frames_jpeg: list[bytes],
    dsp_status: str,
    dsp: dict[str, Any],
    ml_metrics: dict[str, Any],
    api_key_override: str | None = None,
) -> dict[str, Any] | None:
    """Call Gemini 2.5 Flash Vision with keyframes + DSP JSON. Returns None on fallback."""
    api_key = (api_key_override or os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key or not frames_jpeg:
        return None

    parts: list[dict[str, Any]] = [
        {"text": _build_prompt(dsp_status=dsp_status, dsp=dsp, ml_metrics=ml_metrics)}
    ]
    for raw_jpg in frames_jpeg[:3]:
        if not raw_jpg:
            continue
        parts.append(
            {
                "inlineData": {
                    "mimeType": "image/jpeg",
                    "data": base64.b64encode(raw_jpg).decode("ascii"),
                }
            }
        )

    payload = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.2,
        },
    }

    try:
        with httpx.Client(timeout=8.5) as client:
            res = client.post(
                f"{GEMINI_ENDPOINT}?key={api_key}",
                json=payload,
                headers={"Content-Type": "application/json"},
            )
            res.raise_for_status()
            data = res.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            if not text:
                return None
            parsed = json.loads(text)
            if not isinstance(parsed, dict):
                return None
            return sanitize_vision_payload(parsed, dsp_status=dsp_status)
    except Exception as exc:
        print(f"[HumCheck Vision] Fallback to audio-only ({exc})")
        return None


def extract_video_frames_ffmpeg(video_bytes: bytes, max_frames: int = 3) -> list[bytes]:
    """Extract up to 3 JPEG keyframes from an uploaded .mp4/.mov/.webm video via imageio-ffmpeg."""
    try:
        import imageio_ffmpeg

        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        ffmpeg_exe = "ffmpeg"

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        in_file = tmp_path / "input.mp4"
        in_file.write_bytes(video_bytes)
        out_pattern = str(tmp_path / "frame_%02d.jpg")

        cmd = [
            ffmpeg_exe,
            "-y",
            "-i",
            str(in_file),
            "-vf",
            "fps=0.6,scale='min(768,iw)':-2",
            "-vframes",
            str(max_frames),
            "-q:v",
            "5",
            out_pattern,
        ]
        try:
            subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, timeout=15)
        except Exception:
            return []

        frames = []
        for p in sorted(tmp_path.glob("frame_*.jpg"))[:max_frames]:
            frames.append(p.read_bytes())
        return frames
