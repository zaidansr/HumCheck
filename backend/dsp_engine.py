"""
HumCheck Mechanical Physics DSP Engine.

Computes industrial rotating-machinery acoustic diagnostics:
- Spectral Kurtosis across 4 structural resonance frequency bands
- Hilbert Envelope Spectrum (10-300 Hz) to expose repetitive mechanical impacts
- Crest Factor, High-Frequency Energy Ratio, Low-Frequency Rumble Ratio, Spectral Flatness
- Log-Mel Spectrogram matrix for interactive frontend visualization
"""

from __future__ import annotations

import io
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import librosa
import numpy as np
import soundfile as sf
from scipy import fft as sp_fft
from scipy import signal, stats

TARGET_SR = 16000
MAX_DURATION_SEC = 15.0

FREQUENCY_BANDS: list[tuple[str, float, float]] = [
    ("0.2-1k Hz", 200.0, 1000.0),
    ("1-2.5k Hz", 1000.0, 2500.0),
    ("2.5-5k Hz", 2500.0, 5000.0),
    ("5-8k Hz", 5000.0, 7900.0),
]


def _decode_with_ffmpeg(raw_bytes: bytes, target_sr: int = TARGET_SR) -> tuple[np.ndarray, int]:
    """Decode browser WebM/MP3/M4A bytes into mono float32 PCM using imageio-ffmpeg."""
    try:
        import imageio_ffmpeg

        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        ffmpeg_exe = "ffmpeg"

    with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as tmp_in:
        tmp_in.write(raw_bytes)
        in_path = Path(tmp_in.name)

    try:
        cmd = [
            ffmpeg_exe,
            "-y",
            "-i",
            str(in_path),
            "-ac",
            "1",
            "-ar",
            str(target_sr),
            "-f",
            "f32le",
            "pipe:1",
        ]
        proc = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=True,
            timeout=20,
        )
        audio = np.frombuffer(proc.stdout, dtype=np.float32)
        if audio.size == 0:
            raise ValueError("Decoded audio buffer is empty")
        return audio, target_sr
    finally:
        in_path.unlink(missing_ok=True)


def load_audio(
    source: bytes | str | Path,
    target_sr: int = TARGET_SR,
    max_duration_sec: float = MAX_DURATION_SEC,
) -> tuple[np.ndarray, int]:
    """Load audio from file path or raw bytes into mono float32 at target_sr."""
    y: np.ndarray | None = None
    sr: int = target_sr

    if isinstance(source, (str, Path)):
        path = Path(source)
        try:
            data, orig_sr = sf.read(str(path), dtype="float32", always_2d=False)
            y, sr = data, int(orig_sr)
        except Exception:
            try:
                y, sr = librosa.load(str(path), sr=target_sr, mono=True)
            except Exception:
                y, sr = _decode_with_ffmpeg(path.read_bytes(), target_sr=target_sr)
    else:
        raw_bytes = bytes(source)
        try:
            data, orig_sr = sf.read(io.BytesIO(raw_bytes), dtype="float32", always_2d=False)
            y, sr = data, int(orig_sr)
        except Exception:
            y, sr = _decode_with_ffmpeg(raw_bytes, target_sr=target_sr)

    if y is None or y.size == 0:
        raise ValueError("Could not decode audio: empty signal")

    if y.ndim > 1:
        y = np.mean(y, axis=1)

    y = np.asarray(y, dtype=np.float32)
    y = np.nan_to_num(y, nan=0.0, posinf=0.0, neginf=0.0)

    if sr != target_sr:
        y = librosa.resample(y, orig_sr=sr, target_sr=target_sr)
        sr = target_sr

    # Remove DC offset
    y = y - float(np.mean(y))

    # Cap duration for predictable sub-second latency
    max_samples = int(max_duration_sec * sr)
    if y.size > max_samples:
        y = y[:max_samples]

    # Ensure minimum 0.5s for clean spectral/envelope resolution
    min_samples = int(0.5 * sr)
    if y.size < min_samples:
        y = np.pad(y, (0, min_samples - y.size))

    return y, sr


def _bandpass_filter(
    y: np.ndarray,
    sr: int,
    low_hz: float,
    high_hz: float,
    order: int = 4,
) -> np.ndarray:
    nyq = 0.5 * sr
    low = max(10.0, low_hz) / nyq
    high = min(nyq * 0.99, high_hz) / nyq
    if low >= high:
        return y.copy()
    sos = signal.butter(order, [low, high], btype="bandpass", output="sos")
    return signal.sosfiltfilt(sos, y).astype(np.float32)


def analyze_physics_dsp(y: np.ndarray, sr: int = TARGET_SR) -> dict[str, Any]:
    """Run full mechanical physics DSP analysis on a mono audio signal."""
    y = np.asarray(y, dtype=np.float32)
    rms = float(np.sqrt(np.mean(y**2)) + 1e-12)
    peak = float(np.max(np.abs(y)))
    crest_factor = float(peak / rms)

    # 1. Power spectrum for energy ratios and spectral flatness
    n_fft = min(len(y), 4096)
    freqs_psd, psd = signal.welch(y, fs=sr, nperseg=n_fft)
    psd = np.maximum(psd, 1e-18)

    valid_mask = (freqs_psd >= 20.0) & (freqs_psd <= sr / 2.0)
    total_energy = float(np.sum(psd[valid_mask]) + 1e-18)

    hf_mask = (freqs_psd >= 2500.0) & (freqs_psd <= sr / 2.0)
    lf_mask = (freqs_psd >= 20.0) & (freqs_psd <= 250.0)

    high_freq_energy_ratio = float(np.sum(psd[hf_mask]) / total_energy)
    low_freq_rumble_ratio = float(np.sum(psd[lf_mask]) / total_energy)

    # Spectral flatness (Wiener entropy) across audible mechanical band
    psd_valid = psd[valid_mask]
    spectral_flatness = float(
        np.exp(np.mean(np.log(psd_valid))) / (np.mean(psd_valid) + 1e-18)
    )

    # 2. Simplified Fast Kurtogram Sweep across 4 resonance bands
    band_signals: list[tuple[str, float, float, np.ndarray, float, float]] = []
    max_band_rms = 1e-12

    for label, low_hz, high_hz in FREQUENCY_BANDS:
        filtered = _bandpass_filter(y, sr, low_hz, high_hz, order=4)
        band_rms = float(np.sqrt(np.mean(filtered**2)))
        max_band_rms = max(max_band_rms, band_rms)
        # Pearson kurtosis (Gaussian = 3.0, pure sine = 1.5, impulsive faults > 5.0)
        kurt = float(stats.kurtosis(filtered, fisher=False, bias=False)) if band_rms > 1e-9 else 0.0
        kurt = float(np.clip(kurt, 0.0, 60.0))
        band_signals.append((label, low_hz, high_hz, filtered, kurt, band_rms))

    kurtosis_by_band = [
        {"band": label, "low_hz": int(low_hz), "high_hz": int(high_hz), "kurtosis": round(kurt, 2)}
        for label, low_hz, high_hz, _, kurt, _ in band_signals
    ]

    # Select dominant resonance band (highest kurtosis among non-silent bands)
    eligible = [b for b in band_signals if b[5] >= 0.02 * max_band_rms]
    if not eligible:
        eligible = band_signals
    dominant = max(eligible, key=lambda b: b[4])
    dom_label, dom_low, dom_high, dom_signal, max_spectral_kurtosis, _ = dominant

    # 3. Hilbert Envelope Spectrum on the dominant resonance band
    analytic = signal.hilbert(dom_signal)
    envelope = np.abs(analytic)
    envelope = envelope - float(np.mean(envelope))

    window = np.hanning(len(envelope))
    env_fft = np.abs(sp_fft.rfft(envelope * window))
    env_freqs = sp_fft.rfftfreq(len(envelope), d=1.0 / sr)

    # Focus on mechanical shaft / bearing / blade-pass range: 5 to 300 Hz
    env_mask = (env_freqs >= 5.0) & (env_freqs <= 300.0)
    env_f_slice = env_freqs[env_mask]
    env_m_slice = env_fft[env_mask]

    env_max = float(np.max(env_m_slice)) if env_m_slice.size > 0 else 1.0
    env_norm = env_m_slice / (env_max + 1e-12)

    # Detect periodic impact peaks in 10-300 Hz
    peak_mask = env_f_slice >= 10.0
    p_freqs = env_f_slice[peak_mask]
    p_mags = env_norm[peak_mask]
    envelope_peaks_hz: list[float] = []
    envelope_peak_snr = 1.0

    if p_mags.size > 5:
        median_floor = float(np.median(p_mags) + 1e-6)
        envelope_peak_snr = float(np.max(p_mags) / median_floor)
        freq_step = float(p_freqs[1] - p_freqs[0]) if p_freqs.size > 1 else 1.0
        min_dist = max(1, int(round(6.0 / max(freq_step, 1e-3))))
        prominence_thresh = max(0.22, min(0.55, median_floor * 3.5))
        peaks, props = signal.find_peaks(
            p_mags,
            distance=min_dist,
            prominence=prominence_thresh,
            height=max(0.25, median_floor * 3.2),
        )
        if peaks.size > 0:
            # Take top 5 peaks by height, then order by frequency
            order = np.argsort(p_mags[peaks])[::-1][:5]
            selected = sorted(peaks[order].tolist())
            envelope_peaks_hz = [round(float(p_freqs[idx]), 1) for idx in selected]

    # Downsample envelope spectrum to <= 200 points for crisp, lightweight charting
    max_env_bins = 200
    if env_f_slice.size > max_env_bins:
        bin_edges = np.linspace(0, env_f_slice.size, max_env_bins + 1, dtype=int)
        ds_freqs = []
        ds_mags = []
        for i in range(max_env_bins):
            s, e = bin_edges[i], bin_edges[i + 1]
            if e > s:
                idx = s + int(np.argmax(env_norm[s:e]))
                ds_freqs.append(round(float(env_f_slice[idx]), 1))
                ds_mags.append(round(float(env_norm[idx]), 4))
    else:
        ds_freqs = [round(float(f), 1) for f in env_f_slice]
        ds_mags = [round(float(m), 4) for m in env_norm]

    # 4. Log-Mel Spectrogram for interactive Canvas heatmap
    mel = librosa.feature.melspectrogram(
        y=y,
        sr=sr,
        n_fft=1024,
        hop_length=256,
        n_mels=64,
        fmin=20.0,
        fmax=sr / 2.0,
    )
    mel_db = librosa.power_to_db(mel, ref=np.max)
    # Downsample time frames to <= 128 columns
    max_cols = 128
    if mel_db.shape[1] > max_cols:
        col_edges = np.linspace(0, mel_db.shape[1], max_cols + 1, dtype=int)
        mel_ds = np.stack(
            [np.mean(mel_db[:, col_edges[i] : max(col_edges[i] + 1, col_edges[i + 1])], axis=1) for i in range(max_cols)],
            axis=1,
        )
    else:
        mel_ds = mel_db

    spectrogram_db = np.round(mel_ds, 1).tolist()

    return {
        "duration_sec": round(float(len(y) / sr), 2),
        "sample_rate": sr,
        "dominant_resonance_band_hz": [int(dom_low), int(dom_high)],
        "dominant_resonance_band_label": dom_label,
        "max_spectral_kurtosis": round(max_spectral_kurtosis, 2),
        "crest_factor": round(crest_factor, 2),
        "high_freq_energy_ratio": round(high_freq_energy_ratio, 3),
        "low_freq_rumble_ratio": round(low_freq_rumble_ratio, 3),
        "spectral_flatness": round(spectral_flatness, 3),
        "envelope_peak_snr": round(envelope_peak_snr, 2),
        "envelope_peaks_hz": envelope_peaks_hz,
        "kurtosis_by_band": kurtosis_by_band,
        "envelope_spectrum": {
            "freqs_hz": ds_freqs,
            "magnitudes": ds_mags,
        },
        "spectrogram_db": spectrogram_db,
    }
