"""
Unit & API verification tests for HumCheck backend.

Verifies:
1. Mechanical Physics DSP detects a known 50 Hz bearing impulse inside a 3.5 kHz resonance band.
2. Factory Noise Shield rejects a loud dropped-tool bang on a healthy fan so it stays HEALTHY.
3. Factory Noise Shield preserves a real 42.5 Hz bearing fault even when a bang is injected.
4. Trained memory banks achieve ROC-AUC > 0.80 on held-out test clips.
5. FastAPI endpoints (/api/health, /api/samples, /api/analyze, /api/calibrate) work end-to-end.
"""

from __future__ import annotations

import io
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient

from dsp_engine import analyze_physics_dsp, apply_factory_noise_shield
from generate_synthetic_demo import synthesize_fan
from main import app

BACKEND_DIR = Path(__file__).resolve().parent


def test_dsp_detects_known_50hz_bearing_impulse() -> None:
    sr = 16000
    duration = 4.0
    n = int(sr * duration)
    rng = np.random.default_rng(7)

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
    assert any(abs(p - 50.0) <= 2.5 for p in dsp["envelope_peaks_hz"]), (
        f"Expected ~50 Hz peak, got {dsp['envelope_peaks_hz']}"
    )
    assert dsp["signal_quality"]["cyclic_verified"] is True


def test_factory_noise_shield_rejects_dropped_tool_bang() -> None:
    sr = 16000
    healthy = synthesize_fan(5.0, fault=None, seed=404)
    # Inject a massive one-off hammer/wrench bang at t = 2.0s (one 250 ms frame)
    noisy = healthy.copy()
    bang_len = int(0.06 * sr)
    bang_t = np.arange(bang_len, dtype=np.float32) / sr
    bang = 2.5 * np.exp(-bang_t / 0.008) * np.sin(2.0 * np.pi * 2200.0 * bang_t)
    noisy[int(2.0 * sr) : int(2.0 * sr) + bang_len] += bang

    clean, q = apply_factory_noise_shield(noisy, sr=sr)
    assert q["bangs_rejected"] >= 1
    assert q["filtered_seconds"] >= 0.25
    # After noise shield, crest factor stays low (no fake bearing alarm)
    dsp = analyze_physics_dsp(noisy, sr=sr)
    assert dsp["crest_factor"] < 5.0


def test_factory_noise_shield_preserves_bearing_fault_with_bang() -> None:
    sr = 16000
    faulty = synthesize_fan(5.0, fault="bearing", seed=405)
    noisy = faulty.copy()
    bang_len = int(0.05 * sr)
    bang_t = np.arange(bang_len, dtype=np.float32) / sr
    noisy[int(1.0 * sr) : int(1.0 * sr) + bang_len] += 3.0 * np.exp(-bang_t / 0.006) * np.sin(
        2.0 * np.pi * 1800.0 * bang_t
    )

    dsp = analyze_physics_dsp(noisy, sr=sr)
    assert dsp["max_spectral_kurtosis"] > 5.5
    assert any(abs(p - 42.5) <= 3.5 for p in dsp["envelope_peaks_hz"])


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
    assert len(s.json()) >= 6


def test_api_analyze_separates_healthy_and_faulty() -> None:
    client = TestClient(app)

    r_ok = client.post("/api/analyze", data={"sample_id": "healthy_fan", "machine_type": "fan"})
    assert r_ok.status_code == 200
    ok_data = r_ok.json()
    assert ok_data["status"] == "HEALTHY"
    assert ok_data["anomaly_score"] < 40.0
    assert "signal_quality" in ok_data["physics_dsp"]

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

    r_test = client.post(
        "/api/analyze",
        data={"sample_id": "worn_bearing_fan", "machine_type": "fan", "custom_profile_id": pid},
    )
    assert r_test.status_code == 200
    assert r_test.json()["anomaly_score"] > 50.0
