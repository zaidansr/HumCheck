"""
HumCheck FastAPI Backend Server (100% On-Device / Zero Cloud API Keys).

Endpoints:
- GET  /api/health
- GET  /api/samples
- GET  /api/samples/{sample_id}/audio
- POST /api/analyze          (accepts optional ambient_file for 2s room noise subtraction)
- POST /api/calibrate
- GET  /api/profiles
- GET  /api/impact
- POST /api/impact
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from dsp_engine import analyze_physics_dsp, apply_factory_noise_shield, load_audio
from fault_mapper import MACHINE_PROFILES, map_diagnosis_and_impact
from ml_engine import MLEngine

BACKEND_DIR = Path(__file__).resolve().parent
MODELS_DIR = BACKEND_DIR / "models"
SAMPLE_DIR = BACKEND_DIR / "sample_audio"
DATA_DIR = BACKEND_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

CUSTOM_PROFILES_FILE = DATA_DIR / "custom_profiles.json"
IMPACT_LEDGER_FILE = DATA_DIR / "impact_ledger.json"

app = FastAPI(
    title="HumCheck Acoustic Diagnostic API",
    description="Zero-API-key, factory-noise-shielded acoustic machine-health diagnostics.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ml_engine = MLEngine(MODELS_DIR)


def _read_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def _write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")


def _load_custom_profiles_registry() -> list[dict[str, Any]]:
    profiles = _read_json(CUSTOM_PROFILES_FILE, [])
    for p in profiles:
        pid = p.get("id")
        if pid and pid not in ml_engine.custom_banks:
            ml_engine.load_custom_bank(pid)
    return profiles


def _load_sample_manifest() -> list[dict[str, Any]]:
    return _read_json(SAMPLE_DIR / "manifest.json", [])


def _default_impact_ledger() -> dict[str, Any]:
    return {
        "repairs_logged": 0,
        "total_ewaste_prevented_kg": 0.0,
        "total_co2_prevented_kg": 0.0,
        "total_dollars_saved_usd": 0,
        "recent_logs": [],
    }


def _get_impact_ledger() -> dict[str, Any]:
    if not IMPACT_LEDGER_FILE.exists():
        data = _default_impact_ledger()
        _write_json(IMPACT_LEDGER_FILE, data)
        return data
    return _read_json(IMPACT_LEDGER_FILE, _default_impact_ledger())


_load_custom_profiles_registry()


class ImpactLogRequest(BaseModel):
    machine_type: str = Field(..., min_length=1, max_length=64)
    fault_type: str = Field(..., min_length=1, max_length=160)
    ewaste_kg: float = Field(..., ge=0.0, le=500.0)
    co2_kg: float = Field(..., ge=0.0, le=2000.0)
    dollars_saved: float = Field(..., ge=0.0, le=50000.0)


@app.get("/api/health")
def get_health() -> dict[str, Any]:
    metrics = _read_json(MODELS_DIR / "metrics.json", {})
    custom_profiles = _load_custom_profiles_registry()
    return {
        "status": "ok",
        "backbone": ml_engine.embedder.backbone_name,
        "loaded_profiles": sorted(list(ml_engine.banks.keys())),
        "custom_profiles_count": len(custom_profiles),
        "mimii_metrics": metrics,
    }


@app.get("/api/samples")
def get_samples() -> list[dict[str, Any]]:
    manifest = _load_sample_manifest()
    return [
        {
            **item,
            "audio_url": f"/api/samples/{item['id']}/audio",
        }
        for item in manifest
    ]


@app.get("/api/samples/{sample_id}/audio")
def get_sample_audio(sample_id: str) -> FileResponse:
    manifest = _load_sample_manifest()
    match = next((m for m in manifest if m["id"] == sample_id), None)
    if not match:
        raise HTTPException(status_code=404, detail=f"Sample '{sample_id}' not found")
    audio_path = SAMPLE_DIR / match["filename"]
    if not audio_path.exists():
        raise HTTPException(status_code=404, detail="Sample audio file missing on disk")
    return FileResponse(str(audio_path), media_type="audio/wav", filename=match["filename"])


@app.get("/api/profiles")
def get_profiles() -> dict[str, Any]:
    builtins = [
        {
            "id": key,
            "name": meta["display_name"],
            "machine_type": key,
            "is_custom": False,
            "replacement_usd": meta["replacement_usd"],
            "ewaste_kg": meta["ewaste_kg"],
            "co2_kg": meta["co2_kg"],
        }
        for key, meta in MACHINE_PROFILES.items()
    ]
    customs = _load_custom_profiles_registry()
    return {"builtin": builtins, "custom": customs}


@app.post("/api/analyze")
async def analyze_audio_endpoint(
    file: UploadFile | None = File(default=None),
    ambient_file: UploadFile | None = File(default=None),
    sample_id: str | None = Form(default=None),
    machine_type: str = Form(default="fan"),
    custom_profile_id: str | None = Form(default=None),
) -> dict[str, Any]:
    if file is None and not sample_id:
        raise HTTPException(status_code=400, detail="Provide either an audio 'file' or a 'sample_id'.")

    audio_label = "Uploaded Recording"
    if sample_id:
        manifest = _load_sample_manifest()
        match = next((m for m in manifest if m["id"] == sample_id), None)
        if not match:
            raise HTTPException(status_code=404, detail=f"Unknown sample_id '{sample_id}'")
        audio_path = SAMPLE_DIR / match["filename"]
        if not audio_path.exists():
            raise HTTPException(status_code=404, detail="Sample audio file missing on disk")
        audio_label = match["label"]
        try:
            y, sr = load_audio(audio_path)
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Failed to decode sample audio: {exc}") from exc
    else:
        assert file is not None
        raw = await file.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")
        audio_label = file.filename or "Live Recording"
        try:
            y, sr = load_audio(raw)
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Failed to decode uploaded audio: {exc}") from exc

    ambient_y = None
    if ambient_file is not None:
        raw_amb = await ambient_file.read()
        if raw_amb:
            try:
                ambient_y, _ = load_audio(raw_amb, target_sr=sr)
            except Exception:
                ambient_y = None

    effective_custom_id = custom_profile_id.strip() if custom_profile_id else None
    if effective_custom_id and effective_custom_id not in ml_engine.custom_banks:
        if not ml_engine.load_custom_bank(effective_custom_id):
            raise HTTPException(status_code=404, detail=f"Custom profile '{effective_custom_id}' not found.")

    # Apply Factory Noise Shield before BOTH DSP and ML so bangs/voices don't corrupt ML distance
    clean_y, _ = apply_factory_noise_shield(y, sr=sr, ambient_y=ambient_y)
    dsp_result = analyze_physics_dsp(y, sr=sr, ambient_y=ambient_y)
    ml_result = ml_engine.analyze_audio(
        clean_y,
        sr=sr,
        machine_type=machine_type,
        custom_profile_id=effective_custom_id,
    )
    mapped = map_diagnosis_and_impact(ml_result, dsp_result, machine_type=machine_type)

    return {
        "audio_label": audio_label,
        "machine_type": machine_type,
        "custom_profile_id": effective_custom_id,
        "health_score": mapped["health_score"],
        "anomaly_score": mapped["anomaly_score"],
        "status": mapped["status"],
        "ml_metrics": ml_result,
        "physics_dsp": dsp_result,
        "diagnosis": mapped["diagnosis"],
        "waste_impact": mapped["waste_impact"],
    }


@app.post("/api/calibrate")
async def calibrate_machine(
    name: str = Form(...),
    machine_type: str = Form(default="fan"),
    files: list[UploadFile] = File(...),
) -> dict[str, Any]:
    clean_name = name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Machine profile name is required.")
    if len(files) < 2 or len(files) > 6:
        raise HTTPException(status_code=400, detail="Provide between 2 and 6 normal audio clips to calibrate.")

    decoded_clips = []
    for f in files:
        raw = await f.read()
        if not raw:
            continue
        try:
            y, sr = load_audio(raw)
            clean_y, _ = apply_factory_noise_shield(y, sr=sr)
            decoded_clips.append((clean_y, sr))
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Failed decoding clip '{f.filename}': {exc}") from exc

    if len(decoded_clips) < 2:
        raise HTTPException(status_code=400, detail="At least 2 valid normal audio clips are required.")

    profile_id = f"custom_{uuid.uuid4().hex[:8]}"
    baseline_stats = ml_engine.calibrate_custom_profile(
        profile_id=profile_id,
        machine_type=machine_type,
        clips=decoded_clips,
    )

    profiles = _load_custom_profiles_registry()
    record = {
        "id": profile_id,
        "name": clean_name,
        "machine_type": machine_type,
        "is_custom": True,
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
        "baseline_stats": baseline_stats,
    }
    profiles.append(record)
    _write_json(CUSTOM_PROFILES_FILE, profiles)

    return {
        "profile_id": profile_id,
        "name": clean_name,
        "machine_type": machine_type,
        "baseline_stats": baseline_stats,
        "ready": True,
    }


@app.get("/api/impact")
def get_impact() -> dict[str, Any]:
    return _get_impact_ledger()


@app.post("/api/impact")
def log_impact(req: ImpactLogRequest) -> dict[str, Any]:
    ledger = _get_impact_ledger()
    ledger["repairs_logged"] = int(ledger.get("repairs_logged", 0)) + 1
    ledger["total_ewaste_prevented_kg"] = round(
        float(ledger.get("total_ewaste_prevented_kg", 0.0)) + req.ewaste_kg, 2
    )
    ledger["total_co2_prevented_kg"] = round(
        float(ledger.get("total_co2_prevented_kg", 0.0)) + req.co2_kg, 2
    )
    ledger["total_dollars_saved_usd"] = round(
        float(ledger.get("total_dollars_saved_usd", 0.0)) + req.dollars_saved, 2
    )

    entry = {
        "id": uuid.uuid4().hex[:8],
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "machine_type": req.machine_type,
        "fault_type": req.fault_type,
        "ewaste_kg": req.ewaste_kg,
        "co2_kg": req.co2_kg,
        "dollars_saved": req.dollars_saved,
    }
    recent = list(ledger.get("recent_logs", []))
    recent.insert(0, entry)
    ledger["recent_logs"] = recent[:20]

    _write_json(IMPACT_LEDGER_FILE, ledger)
    return ledger


# Serve built frontend directly so HumCheck runs as a single self-contained server on port 8000
FRONTEND_DIST = BACKEND_DIR.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
