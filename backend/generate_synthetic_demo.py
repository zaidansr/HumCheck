"""
Physics-based acoustic machine audio generator for HumCheck.

Produces realistic 16 kHz mono WAV recordings with genuine rotating-machinery
acoustics (blade-pass harmonics, aerodynamic airflow, damped structural bearing
resonance impulses, cavitation broadband crackling, rotor unbalance rumble, and
factory/room pink noise) for:
  1. 7 instant demo clips in backend/sample_audio/
  2. Train/test fallback corpus in backend/data/physics_corpus/ when real MIMII
     archives have not yet been downloaded.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

SR = 16000


def _pink_noise(n: int, rng: np.random.Generator) -> np.ndarray:
    """Generate 1/f pink noise approximating room/factory ambient background."""
    white = rng.standard_normal(n)
    fft_w = np.fft.rfft(white)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    scale = 1.0 / np.maximum(freqs, 20.0) ** 0.55
    pink = np.fft.irfft(fft_w * scale, n=n)
    pink = pink / (np.std(pink) + 1e-8)
    return pink.astype(np.float32)


def _bandpass(x: np.ndarray, low_hz: float, high_hz: float, order: int = 3) -> np.ndarray:
    nyq = 0.5 * SR
    sos = signal.butter(order, [low_hz / nyq, min(high_hz, nyq * 0.98) / nyq], btype="bandpass", output="sos")
    return signal.sosfiltfilt(sos, x).astype(np.float32)


def _periodic_bearing_impulses(
    t: np.ndarray,
    fault_hz: float,
    resonance_hz: float,
    decay_tau: float,
    amplitude: float,
    rng: np.random.Generator,
) -> np.ndarray:
    """Generate periodic damped structural-resonance impacts (BPFO/BPFI physics)."""
    n = len(t)
    out = np.zeros(n, dtype=np.float32)
    period = 1.0 / fault_hz
    ir_len = int(0.025 * SR)
    ir_t = np.arange(ir_len, dtype=np.float32) / SR
    # Damped sinusoidal impulse response of the bearing housing
    ir = np.exp(-ir_t / decay_tau) * np.sin(2.0 * np.pi * resonance_hz * ir_t)
    ir = ir / (np.max(np.abs(ir)) + 1e-8)

    cursor = rng.uniform(0.0, period)
    while cursor < t[-1] - 0.03:
        # Slight realistic slip/jitter (~1.5%)
        idx = int(cursor * SR)
        if idx + ir_len < n:
            gain = amplitude * rng.uniform(0.75, 1.25)
            out[idx : idx + ir_len] += gain * ir
        cursor += period * rng.uniform(0.985, 1.015)
    return out


def synthesize_fan(
    duration: float = 4.0,
    fault: str | None = None,
    seed: int = 42,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(duration * SR)
    t = np.arange(n, dtype=np.float32) / SR

    # Base healthy fan: shaft 28-33 Hz, 5-blade pass ~145-165 Hz + aerodynamic air rush
    shaft_hz = rng.uniform(28.0, 33.0)
    bpf = shaft_hz * 5.0
    base = (
        0.18 * np.sin(2 * np.pi * shaft_hz * t + rng.uniform(0, 6.28))
        + 0.24 * np.sin(2 * np.pi * bpf * t + rng.uniform(0, 6.28))
        + 0.11 * np.sin(2 * np.pi * (2 * bpf) * t + rng.uniform(0, 6.28))
        + 0.05 * np.sin(2 * np.pi * (3 * bpf) * t + rng.uniform(0, 6.28))
    )
    airflow = 0.16 * _bandpass(rng.standard_normal(n), 250.0, 1600.0)
    ambient = 0.09 * _pink_noise(n, rng)
    y = (base + airflow + ambient).astype(np.float32)

    if fault == "bearing":
        # Worn bearing: periodic 42.5 Hz impacts exciting 3.4 kHz housing resonance
        impulses = _periodic_bearing_impulses(
            t, fault_hz=42.5 + rng.uniform(-1.5, 1.5), resonance_hz=3450.0, decay_tau=0.0022, amplitude=0.95, rng=rng
        )
        hf_hiss = 0.12 * _bandpass(rng.standard_normal(n), 2600.0, 4900.0)
        y = y + impulses + hf_hiss
    elif fault == "unbalance":
        # Unbalanced rotor: heavy low-frequency 30-95 Hz rumble + periodic shroud rattle
        rumble = (
            0.75 * np.sin(2 * np.pi * shaft_hz * t)
            + 0.55 * np.sin(2 * np.pi * (2 * shaft_hz) * t + 0.7)
            + 0.35 * _bandpass(rng.standard_normal(n), 35.0, 190.0)
        )
        rattle = _periodic_bearing_impulses(
            t, fault_hz=shaft_hz, resonance_hz=1450.0, decay_tau=0.004, amplitude=0.35, rng=rng
        )
        y = y + rumble + rattle
    elif fault == "blade_rub":
        # Intermittent shroud rub once per revolution
        rub = _periodic_bearing_impulses(
            t, fault_hz=shaft_hz, resonance_hz=2100.0, decay_tau=0.003, amplitude=0.80, rng=rng
        )
        y = y + rub

    y = y / (np.max(np.abs(y)) + 1e-6) * 0.85
    return y.astype(np.float32)


def synthesize_pump(
    duration: float = 4.0,
    fault: str | None = None,
    seed: int = 100,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(duration * SR)
    t = np.arange(n, dtype=np.float32) / SR

    # Base healthy water pump: 50/60 Hz motor hum + smooth impeller harmonics + fluid rush
    motor_hz = rng.choice([50.0, 60.0]) + rng.uniform(-0.8, 0.8)
    base = (
        0.25 * np.sin(2 * np.pi * motor_hz * t)
        + 0.18 * np.sin(2 * np.pi * (2 * motor_hz) * t + 0.4)
        + 0.10 * np.sin(2 * np.pi * (4 * motor_hz) * t + 1.1)
    )
    fluid = 0.22 * _bandpass(rng.standard_normal(n), 300.0, 1800.0)
    ambient = 0.08 * _pink_noise(n, rng)
    y = (base + fluid + ambient).astype(np.float32)

    if fault == "cavitation":
        # Vapor-bubble cavitation: intense broadband >2.8 kHz crackling + sharp random implosions
        hiss = 0.55 * _bandpass(rng.standard_normal(n), 2800.0, 7400.0)
        crackles = np.zeros(n, dtype=np.float32)
        n_pops = int(duration * 38)
        pop_indices = rng.integers(0, n - 400, size=n_pops)
        ir_t = np.arange(320, dtype=np.float32) / SR
        pop_ir = np.exp(-ir_t / 0.0012) * np.sin(2 * np.pi * 4300.0 * ir_t)
        for idx in pop_indices:
            crackles[idx : idx + 320] += rng.uniform(0.4, 1.1) * pop_ir
        y = y + hiss + crackles
    elif fault == "bearing":
        impulses = _periodic_bearing_impulses(
            t, fault_hz=55.0 + rng.uniform(-2.0, 2.0), resonance_hz=3800.0, decay_tau=0.002, amplitude=0.9, rng=rng
        )
        y = y + impulses

    y = y / (np.max(np.abs(y)) + 1e-6) * 0.85
    return y.astype(np.float32)


def synthesize_bearing(
    duration: float = 4.0,
    fault: str | None = None,
    seed: int = 200,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(duration * SR)
    t = np.arange(n, dtype=np.float32) / SR

    # Base healthy rotating motor: smooth 30 Hz shaft + mild stator hum
    shaft_hz = rng.uniform(29.0, 31.5)
    base = (
        0.22 * np.sin(2 * np.pi * shaft_hz * t)
        + 0.20 * np.sin(2 * np.pi * 120.0 * t + 0.2)
        + 0.09 * np.sin(2 * np.pi * 240.0 * t + 0.9)
    )
    mech_noise = 0.14 * _bandpass(rng.standard_normal(n), 200.0, 1500.0)
    ambient = 0.08 * _pink_noise(n, rng)
    y = (base + mech_noise + ambient).astype(np.float32)

    if fault == "spalling":
        # Inner/outer race spalling at 64 Hz exciting 3.6 kHz resonance
        impulses = _periodic_bearing_impulses(
            t, fault_hz=64.0 + rng.uniform(-1.5, 1.5), resonance_hz=3600.0, decay_tau=0.0018, amplitude=1.05, rng=rng
        )
        y = y + impulses
    elif fault == "dry_screech":
        screech = 0.55 * np.sin(2 * np.pi * 4650.0 * t + 8.0 * np.sin(2 * np.pi * 7.0 * t))
        hiss = 0.35 * _bandpass(rng.standard_normal(n), 3000.0, 6800.0)
        y = y + screech + hiss

    y = y / (np.max(np.abs(y)) + 1e-6) * 0.85
    return y.astype(np.float32)


def generate_sample_audio(sample_dir: Path) -> list[dict]:
    """Create 7 curated demo audio clips + manifest.json for one-click judge testing."""
    sample_dir.mkdir(parents=True, exist_ok=True)

    specs = [
        {
            "id": "healthy_fan",
            "filename": "healthy_industrial_fan.wav",
            "label": "Healthy Industrial Fan",
            "machine_type": "fan",
            "expected_status": "HEALTHY",
            "description": "Smooth blade-pass airflow with steady broadband acoustics.",
            "audio": synthesize_fan(4.0, fault=None, seed=101),
        },
        {
            "id": "worn_bearing_fan",
            "filename": "worn_bearing_fan.wav",
            "label": "Worn Bearing Fan (42.5 Hz)",
            "machine_type": "fan",
            "expected_status": "CRITICAL_FAULT",
            "description": "Periodic 42.5 Hz bearing raceway impacts exciting 3.4 kHz resonance.",
            "audio": synthesize_fan(4.0, fault="bearing", seed=102),
        },
        {
            "id": "unbalanced_desk_fan",
            "filename": "unbalanced_desk_fan.wav",
            "label": "Unbalanced HVAC Blower",
            "machine_type": "fan",
            "expected_status": "CRITICAL_FAULT",
            "description": "Heavy 30-90 Hz rotor unbalance rumble with housing vibration.",
            "audio": synthesize_fan(4.0, fault="unbalance", seed=103),
        },
        {
            "id": "healthy_pump",
            "filename": "healthy_water_pump.wav",
            "label": "Healthy Water Pump",
            "machine_type": "pump",
            "expected_status": "HEALTHY",
            "description": "Nominal 60 Hz motor hum and smooth laminar impeller flow.",
            "audio": synthesize_pump(4.0, fault=None, seed=201),
        },
        {
            "id": "cavitating_pump",
            "filename": "cavitating_pump.wav",
            "label": "Cavitating / Grinding Pump",
            "machine_type": "pump",
            "expected_status": "CRITICAL_FAULT",
            "description": "Broadband >2.8 kHz cavitation hiss and vapor-bubble implosion pops.",
            "audio": synthesize_pump(4.0, fault="cavitation", seed=202),
        },
        {
            "id": "healthy_bearing",
            "filename": "healthy_motor_bearing.wav",
            "label": "Healthy Rotating Motor",
            "machine_type": "bearing",
            "expected_status": "HEALTHY",
            "description": "Clean shaft rotation with low kurtosis and low crest factor.",
            "audio": synthesize_bearing(4.0, fault=None, seed=301),
        },
        {
            "id": "spalling_bearing",
            "filename": "spalling_motor_bearing.wav",
            "label": "Spalling Ball Bearing (64 Hz)",
            "machine_type": "bearing",
            "expected_status": "CRITICAL_FAULT",
            "description": "High-kurtosis 64 Hz inner-race defect impulses in 2.5-5 kHz band.",
            "audio": synthesize_bearing(4.0, fault="spalling", seed=302),
        },
    ]

    manifest = []
    for item in specs:
        out_path = sample_dir / item["filename"]
        sf.write(str(out_path), item["audio"], SR, subtype="PCM_16")
        manifest.append(
            {
                "id": item["id"],
                "filename": item["filename"],
                "label": item["label"],
                "machine_type": item["machine_type"],
                "expected_status": item["expected_status"],
                "description": item["description"],
            }
        )

    (sample_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def generate_training_corpus(corpus_dir: Path, n_train: int = 45, n_test_each: int = 20) -> None:
    """Generate physics-based normal/abnormal train+test WAV corpus for training & evaluation."""
    generators = {
        "fan": (synthesize_fan, ["bearing", "unbalance", "blade_rub"]),
        "pump": (synthesize_pump, ["cavitation", "bearing"]),
        "bearing": (synthesize_bearing, ["spalling", "dry_screech"]),
    }

    for machine_type, (gen_fn, faults) in generators.items():
        train_norm = corpus_dir / machine_type / "train" / "normal"
        test_norm = corpus_dir / machine_type / "test" / "normal"
        test_abn = corpus_dir / machine_type / "test" / "abnormal"
        for d in (train_norm, test_norm, test_abn):
            d.mkdir(parents=True, exist_ok=True)

        base_seed = {"fan": 1000, "pump": 2000, "bearing": 3000}[machine_type]

        for i in range(n_train):
            y = gen_fn(3.0, fault=None, seed=base_seed + i)
            sf.write(str(train_norm / f"normal_train_{i:03d}.wav"), y, SR, subtype="PCM_16")

        for i in range(n_test_each):
            y = gen_fn(3.0, fault=None, seed=base_seed + 500 + i)
            sf.write(str(test_norm / f"normal_test_{i:03d}.wav"), y, SR, subtype="PCM_16")

        for i in range(n_test_each):
            fault = faults[i % len(faults)]
            y = gen_fn(3.0, fault=fault, seed=base_seed + 700 + i)
            sf.write(str(test_abn / f"abnormal_{fault}_{i:03d}.wav"), y, SR, subtype="PCM_16")


if __name__ == "__main__":
    backend_dir = Path(__file__).resolve().parent
    manifest = generate_sample_audio(backend_dir / "sample_audio")
    print(f"Generated {len(manifest)} demo clips in {backend_dir / 'sample_audio'}")
    generate_training_corpus(backend_dir / "data" / "physics_corpus")
    print(f"Generated physics training/evaluation corpus in {backend_dir / 'data' / 'physics_corpus'}")
