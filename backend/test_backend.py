"""
Unit & API verification tests for HumCheck backend.

Verifies:
1. Mechanical Physics DSP detects a known 50 Hz bearing impulse inside a 3.5 kHz resonance band.
2. Trained memory banks achieve ROC-AUC > 0.80 on held-out test clips.
3. FastAPI endpoints (/api/health, /api/samples, /api/analyze, /api/calibrate, /api/impact)
   return valid contract responses and cleanly separate healthy vs. faulty clips.
"""

from __future__ import annotations

import io
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient

from dsp_engine import analyze_physics_dsp
from generate_synthetic_demo import synthesize_fan
from main import app

BACKEND_DIR = Path(__file__).resolve().parent


def test_dsp_detects_known_50hz_bearing_impulse() -> None:
    sr = 16000
    duration = 4.0
    n = int(sr * duration)
    t = np.arange(n, dtype=np.float32) / sr
    rng = np.random.default_rng(7)

    # Background noise + known 50 Hz periodic impulses at 3.5 kHz resonance
    sig = 0.06 * rng.standard_normal(n).astype(np.float32)
    ir_t = np.arange(int(0.02 * sr), dtype=np.float32) / sr
    ir = np.exp(-ir_t / 0.002) * np.sin(2.0 * np.pi * 3500.0 * ir_t)
    for k in range(int(duration * 50) - 2):
        idx = int((k / 50.0) * sr)
        if idx + len(ir) < n:
            sig[idx : idx + len(ir)] += 1.0 * ir

    dsp = analyze_physics_dsp(sig, sr=sr)
    assert dsp["dominant_resonance_band_hz"] == [2500, 5000]
    assert dsp["max_spectral_kurtosis"] > 6.0
    assert dsp["crest_factor"] > 5.0
    # 50 Hz fundamental (within +/- 2 Hz) must appear in detected envelope peaks
    assert any(abs(p - 50.0) <= 2.0 for p in dsp["envelope_peaks_hz"]), (
        f"Expected ~50 Hz peak, got {dsp['envelope_peaks_hz']}"
    )


def test_trained_models_roc_auc_above_0_80() -> None:
    metrics_path = BACKEND_DIR / "models" / "metrics.json"
    assert metrics_path.exists(), "metrics.json missing — run train_mimii.py first"
    metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
    assert metrics["mean_roc_auc"] >= 0.80
    for mtype in ("fan", "pump", "bearing"):
        assert metrics["machines"][mtype]["roc_auc"] >= 0.80


def test_api_health_and_samples() -> None:
    client = TestClient(app)
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert "fan" in body["loaded_profiles"]

    s = client.get("/api/samples")
    assert s.status_code == 200
    samples = s.json()
    assert len(samples) >= 6


def test_api_analyze_separates_healthy_and_faulty() -> None:
    client = TestClient(app)

    r_ok = client.post("/api/analyze", data={"sample_id": "healthy_fan", "machine_type": "fan"})
    assert r_ok.status_code == 200
    ok_data = r_ok.json()
    assert ok_data["status"] == "HEALTHY"
    assert ok_data["anomaly_score"] < 40.0

    r_bad = client.post("/api/analyze", data={"sample_id": "worn_bearing_fan", "machine_type": "fan"})
    assert r_bad.status_code == 200
    bad_data = r_bad.json()
    assert bad_data["status"] in ("EARLY_WARNING", "CRITICAL_FAULT")
    assert bad_data["anomaly_score"] > 65.0
    assert bad_data["waste_impact"]["ewaste_prevented_kg"] > 0


def test_api_calibrate_custom_machine() -> None:
    client = TestClient(app)
    files = []
    for i in range(2):
        y = synthesize_fan(3.0, fault=None, seed=900 + i)
        buf = io.BytesIO()
        sf.write(buf, y, 16000, format="WAV", subtype="PCM_16")
        buf.seek(0)
        files.append(("files", (f"normal_{i}.wav", buf.read(), "audio/wav")))

    r = client.post(
        "/api/calibrate",
        data={"name": "Test Desk Fan", "machine_type": "fan"},
        files=files,
    )
    assert r.status_code == 200
    cal = r.json()
    assert cal["ready"] is True
    pid = cal["profile_id"]

    # Score a faulty clip against the newly calibrated normal profile
    r_test = client.post(
        "/api/analyze",
        data={"sample_id": "worn_bearing_fan", "machine_type": "fan", "custom_profile_id": pid},
    )
    assert r_test.status_code == 200
    assert r_test.json()["anomaly_score"] > 50.0


def test_vision_sanitizer_enforces_severity_lock_and_clamping() -> None:
    from vision_engine import sanitize_vision_payload

    fake_raw = {
        "product": {
            "name": "Whirlpool Washer",
            "brand_model": "WTW5000DW",
            "machine_category": "pump",
            "confidence": "High",
        },
        "visual_clues": ["Light dust on housing"],
        "internal_part_diagnosis": {
            "likely_failed_part": "Hallucinated Broken Motor",
            "diy_part_cost_usd": 99999,
            "unit_replacement_usd": 999999,
            "unit_weight_kg": 9999,
            "embodied_co2_kg": 99999,
        },
        "tailored_steps": ["Check hose."],
    }

    # On HEALTHY, severity lock must prevent hallucinated fault & zero out repair cost
    locked = sanitize_vision_payload(fake_raw, dsp_status="HEALTHY")
    assert locked["internal_part_diagnosis"]["likely_failed_part"] == "None — operating normally"
    assert locked["internal_part_diagnosis"]["diy_part_cost_usd"] == 0
    assert locked["internal_part_diagnosis"]["unit_weight_kg"] <= 250.0
    assert locked["internal_part_diagnosis"]["unit_replacement_usd"] <= 10000

    # On CRITICAL_FAULT, clamping must keep costs & weight in realistic bounds
    faulty = sanitize_vision_payload(fake_raw, dsp_status="CRITICAL_FAULT")
    assert faulty["internal_part_diagnosis"]["diy_part_cost_usd"] <= 500
    assert faulty["internal_part_diagnosis"]["unit_weight_kg"] <= 250.0


def test_api_analyze_multimodal_offline_fallback() -> None:
    client = TestClient(app)
    y = synthesize_fan(3.0, fault="bearing", seed=777)
    buf = io.BytesIO()
    sf.write(buf, y, 16000, format="WAV", subtype="PCM_16")
    buf.seek(0)

    r = client.post(
        "/api/analyze-multimodal",
        data={"machine_type": "fan"},
        files={"file": ("clip.wav", buf.read(), "audio/wav")},
    )
    assert r.status_code == 200
    data = r.json()
    assert data["status"] in ("EARLY_WARNING", "CRITICAL_FAULT")
    assert data["vision"] is None
