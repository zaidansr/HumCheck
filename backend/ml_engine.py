"""
HumCheck Unsupervised Audio ML Engine (DCASE-inspired Memory Bank).

Supports two cleanly switchable embedding backbones via USE_AST_BACKBONE:
1. Pretrained Audio Spectrogram Transformer (MIT/ast-finetuned-audioset-10-10-0.4593)
   when USE_AST_BACKBONE=true and torch/transformers are installed.
2. Fast Multi-Scale Acoustic Embedding (PCEN + Log-Mel + MFCC + Delta/Delta2 +
   Spectral Contrast + Rolloff/Bandwidth/ZCR statistics) for sub-200ms CPU inference.

Anomaly scoring fits strictly on normal machine audio:
- Shrinkage-regularized Mahalanobis distance (sklearn.covariance.LedoitWolf)
- k-NN Cosine distance against the normal memory bank
- Calibrated via normal validation percentiles into a 0-100 Anomaly Score.
"""

from __future__ import annotations

import os
import time
from pathlib import Path
from typing import Any

import joblib
import librosa
import numpy as np
from sklearn.covariance import LedoitWolf
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

from dsp_engine import TARGET_SR

AST_MODEL_ID = "MIT/ast-finetuned-audioset-10-10-0.4593"


class AcousticEmbedder:
    """Extracts fixed-length machine acoustic embeddings."""

    def __init__(self, use_ast: bool | None = None) -> None:
        env_flag = os.getenv("USE_AST_BACKBONE", "false").strip().lower() in {"1", "true", "yes"}
        self.requested_ast = env_flag if use_ast is None else use_ast
        self.ast_ready = False
        self._ast_extractor = None
        self._ast_model = None
        self._torch = None

        if self.requested_ast:
            self._try_load_ast()

    def _try_load_ast(self) -> None:
        try:
            import torch
            from transformers import ASTModel, AutoFeatureExtractor

            self._torch = torch
            self._ast_extractor = AutoFeatureExtractor.from_pretrained(AST_MODEL_ID)
            self._ast_model = ASTModel.from_pretrained(AST_MODEL_ID)
            self._ast_model.eval()
            self.ast_ready = True
        except Exception as exc:
            print(f"[HumCheck ML] AST backbone unavailable ({exc}); using fast PCEN/Mel/MFCC acoustic backbone.")
            self.ast_ready = False

    @property
    def backbone_name(self) -> str:
        if self.ast_ready:
            return f"{AST_MODEL_ID} + LedoitWolf Mahalanobis"
        return "PCEN + Log-Mel + MFCC/Spectral Embedding + LedoitWolf Mahalanobis"

    def extract(self, y: np.ndarray, sr: int = TARGET_SR) -> np.ndarray:
        """Extract a 1D float32 embedding vector from mono audio."""
        if self.ast_ready and self._ast_model is not None and self._ast_extractor is not None:
            return self._extract_ast(y, sr)
        return self._extract_acoustic_features(y, sr)

    def _extract_ast(self, y: np.ndarray, sr: int) -> np.ndarray:
        torch = self._torch
        inputs = self._ast_extractor(y, sampling_rate=sr, return_tensors="pt")
        with torch.no_grad():
            outputs = self._ast_model(**inputs)
            emb = outputs.last_hidden_state.mean(dim=1).squeeze(0).cpu().numpy()
        return emb.astype(np.float32)

    def _extract_acoustic_features(self, y: np.ndarray, sr: int) -> np.ndarray:
        # Normalize RMS gently while preserving dynamic range ratios via separate features
        rms_raw = float(np.sqrt(np.mean(y**2)) + 1e-8)
        y_norm = (y / (rms_raw + 1e-6)).astype(np.float32)

        # 1. Log-Mel Spectrogram statistics (32 bands -> mean + std = 64 dims)
        mel = librosa.feature.melspectrogram(
            y=y_norm, sr=sr, n_fft=1024, hop_length=256, n_mels=32, fmin=20.0, fmax=sr / 2.0
        )
        log_mel = librosa.power_to_db(mel + 1e-10)
        mel_mean = np.mean(log_mel, axis=1)
        mel_std = np.std(log_mel, axis=1)

        # 2. PCEN (Per-Channel Energy Normalization) -> robust to stationary room noise (32 dims)
        pcen = librosa.pcen(mel * (2**31), sr=sr, hop_length=256)
        pcen_mean = np.mean(pcen, axis=1)
        pcen_p90 = np.percentile(pcen, 90, axis=1)

        # 3. MFCC + Delta + Delta2 (13 * 2 * 2 = 52 dims)
        mfcc = librosa.feature.mfcc(S=log_mel, n_mfcc=13)
        delta1 = librosa.feature.delta(mfcc)
        mfcc_feat = np.concatenate([
            np.mean(mfcc, axis=1),
            np.std(mfcc, axis=1),
            np.mean(np.abs(delta1), axis=1),
            np.std(delta1, axis=1),
        ])

        # 4. Spectral Contrast (7 bands -> mean + std = 14 dims)
        contrast = librosa.feature.spectral_contrast(y=y_norm, sr=sr, n_fft=1024, hop_length=256)
        contrast_feat = np.concatenate([np.mean(contrast, axis=1), np.std(contrast, axis=1)])

        # 5. Spectral shape & temporal impulsiveness (10 dims)
        centroid = librosa.feature.spectral_centroid(y=y_norm, sr=sr)
        bandwidth = librosa.feature.spectral_bandwidth(y=y_norm, sr=sr)
        rolloff = librosa.feature.spectral_rolloff(y=y_norm, sr=sr)
        flatness = librosa.feature.spectral_flatness(y=y_norm)
        zcr = librosa.feature.zero_crossing_rate(y=y_norm)

        shape_feat = np.array(
            [
                float(np.mean(centroid)) / (sr / 2.0),
                float(np.std(centroid)) / (sr / 2.0),
                float(np.mean(bandwidth)) / (sr / 2.0),
                float(np.std(bandwidth)) / (sr / 2.0),
                float(np.mean(rolloff)) / (sr / 2.0),
                float(np.mean(flatness)),
                float(np.std(flatness)),
                float(np.mean(zcr)),
                float(np.std(zcr)),
                float(np.max(np.abs(y_norm))),
            ],
            dtype=np.float32,
        )

        vec = np.concatenate(
            [mel_mean, mel_std, pcen_mean, pcen_p90, mfcc_feat, contrast_feat, shape_feat]
        ).astype(np.float32)
        return np.nan_to_num(vec, nan=0.0, posinf=0.0, neginf=0.0)


class NormalMemoryBank:
    """
    Unsupervised anomaly scorer fitted exclusively on normal machine embeddings.
    Combines LedoitWolf shrinkage Mahalanobis distance with k-NN cosine distance.
    """

    def __init__(self, machine_type: str, k_neighbors: int = 5) -> None:
        self.machine_type = machine_type
        self.k_neighbors = k_neighbors
        self.scaler = StandardScaler()
        self.pca: PCA | None = None
        self.cov = LedoitWolf(assume_centered=False)
        self.memory_bank_norm: np.ndarray | None = None
        self.mahal_median: float = 1.0
        self.mahal_p95: float = 3.0
        self.mahal_iqr: float = 1.0
        self.knn_median: float = 0.05
        self.knn_p95: float = 0.20
        self.knn_iqr: float = 0.05
        self.n_train_samples: int = 0
        self.backbone_name: str = ""

    def fit(self, normal_embeddings: np.ndarray, backbone_name: str = "") -> "NormalMemoryBank":
        """Fit scaler, optional PCA, LedoitWolf covariance, and normal cosine bank."""
        X = np.asarray(normal_embeddings, dtype=np.float64)
        if X.ndim != 2 or X.shape[0] < 2:
            raise ValueError("Need at least 2 normal embeddings to fit memory bank")

        self.n_train_samples = int(X.shape[0])
        self.backbone_name = backbone_name

        X_scaled = self.scaler.fit_transform(X)

        # Use PCA when enough samples exist to keep covariance well-conditioned
        max_components = min(32, X.shape[0] - 1, X.shape[1])
        if X.shape[0] >= 8 and max_components >= 4:
            self.pca = PCA(n_components=max_components, random_state=42)
            Z = self.pca.fit_transform(X_scaled)
        else:
            self.pca = None
            Z = X_scaled

        self.cov.fit(Z)

        # L2-normalized bank for k-NN cosine distance
        norms = np.linalg.norm(X_scaled, axis=1, keepdims=True) + 1e-12
        self.memory_bank_norm = X_scaled / norms

        # Leave-one-out calibration on training normals
        mahal_scores = np.sqrt(np.maximum(self.cov.mahalanobis(Z), 0.0))
        knn_scores = self._compute_knn_distances(X_scaled, exclude_self=True)

        self.mahal_median = float(np.median(mahal_scores))
        self.mahal_p95 = float(np.percentile(mahal_scores, 95))
        self.mahal_iqr = float(
            max(np.percentile(mahal_scores, 75) - np.percentile(mahal_scores, 25), self.mahal_median * 0.25, 0.5)
        )

        self.knn_median = float(np.median(knn_scores))
        self.knn_p95 = float(np.percentile(knn_scores, 95))
        self.knn_iqr = float(
            max(np.percentile(knn_scores, 75) - np.percentile(knn_scores, 25), 0.03)
        )
        return self

    def _compute_knn_distances(self, X_scaled: np.ndarray, exclude_self: bool = False) -> np.ndarray:
        assert self.memory_bank_norm is not None
        norms = np.linalg.norm(X_scaled, axis=1, keepdims=True) + 1e-12
        X_unit = X_scaled / norms
        # Cosine distance = 1 - cosine_similarity
        sim = np.clip(X_unit @ self.memory_bank_norm.T, -1.0, 1.0)
        dists = 1.0 - sim
        k = min(self.k_neighbors, self.memory_bank_norm.shape[0] - (1 if exclude_self else 0))
        k = max(1, k)
        out = np.zeros(X_scaled.shape[0], dtype=np.float64)
        for i in range(X_scaled.shape[0]):
            row = dists[i]
            if exclude_self and i < row.size:
                row = np.delete(row, i)
            nearest = np.partition(row, min(k - 1, row.size - 1))[:k]
            out[i] = float(np.mean(nearest))
        return out

    def score_embedding(self, embedding: np.ndarray) -> dict[str, float]:
        """Score a single embedding and return raw distances + calibrated 0-100 anomaly score."""
        x = np.asarray(embedding, dtype=np.float64).reshape(1, -1)
        x_scaled = self.scaler.transform(x)
        z = self.pca.transform(x_scaled) if self.pca is not None else x_scaled

        mahal_dist = float(np.sqrt(max(float(self.cov.mahalanobis(z)[0]), 0.0)))
        knn_dist = float(self._compute_knn_distances(x_scaled, exclude_self=False)[0])

        # Normalized excess above the p95 normal boundary
        mahal_scale = max(self.mahal_p95 - self.mahal_median, self.mahal_iqr, 1.0)
        mahal_z = (mahal_dist - self.mahal_median) / mahal_scale

        knn_scale = max(self.knn_p95 - self.knn_median, self.knn_iqr, 0.05)
        knn_z = (knn_dist - self.knn_median) / knn_scale

        # Blend Mahalanobis (65%) + k-NN Cosine (35%)
        combined_z = 0.65 * mahal_z + 0.35 * knn_z

        # Calibrated smooth mapping:
        # combined_z <= 1.0 (within p95 normal envelope) -> 8..34 (HEALTHY)
        # combined_z around 2.0..3.5 -> 45..69 (EARLY_WARNING)
        # combined_z >= 4.0 -> 72..99 (CRITICAL_FAULT)
        anomaly_score = float(100.0 / (1.0 + np.exp(-0.72 * (combined_z - 2.35))))
        anomaly_score = float(np.clip(anomaly_score, 1.0, 99.5))

        return {
            "mahalanobis_distance": round(mahal_dist, 3),
            "knn_cosine_distance": round(knn_dist, 4),
            "threshold_p95": round(self.mahal_p95, 3),
            "combined_z": round(float(combined_z), 3),
            "anomaly_score": round(anomaly_score, 1),
        }

    def save(self, path: str | Path) -> None:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(self, str(path))

    @classmethod
    def load(cls, path: str | Path) -> "NormalMemoryBank":
        return joblib.load(str(path))


class MLEngine:
    """Manages pretrained machine memory banks and custom calibrated profiles."""

    def __init__(self, models_dir: str | Path) -> None:
        self.models_dir = Path(models_dir)
        self.embedder = AcousticEmbedder()
        self.banks: dict[str, NormalMemoryBank] = {}
        self.custom_banks: dict[str, NormalMemoryBank] = {}
        self.load_builtin_models()

    def load_builtin_models(self) -> None:
        self.banks.clear()
        if not self.models_dir.exists():
            return
        for joblib_path in sorted(self.models_dir.glob("*.joblib")):
            profile_key = joblib_path.stem
            try:
                bank = NormalMemoryBank.load(joblib_path)
                self.banks[profile_key] = bank
            except Exception as exc:
                print(f"[HumCheck ML] Failed loading {joblib_path.name}: {exc}")

    def analyze_audio(
        self,
        y: np.ndarray,
        sr: int,
        machine_type: str,
        custom_profile_id: str | None = None,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        embedding = self.embedder.extract(y, sr=sr)

        bank: NormalMemoryBank | None = None
        if custom_profile_id and custom_profile_id in self.custom_banks:
            bank = self.custom_banks[custom_profile_id]
        elif machine_type in self.banks:
            bank = self.banks[machine_type]
        elif self.banks:
            bank = next(iter(self.banks.values()))

        if bank is None:
            raise RuntimeError("No trained ML memory bank found. Run train_mimii.py first.")

        scores = bank.score_embedding(embedding)
        inference_ms = int(round((time.perf_counter() - t0) * 1000))

        return {
            "backbone": self.embedder.backbone_name,
            "profile_used": custom_profile_id if (custom_profile_id and custom_profile_id in self.custom_banks) else bank.machine_type,
            "mahalanobis_distance": scores["mahalanobis_distance"],
            "knn_cosine_distance": scores["knn_cosine_distance"],
            "threshold_p95": scores["threshold_p95"],
            "combined_z": scores["combined_z"],
            "ml_anomaly_score": scores["anomaly_score"],
            "inference_ms": inference_ms,
        }

    def calibrate_custom_profile(
        self,
        profile_id: str,
        machine_type: str,
        clips: list[tuple[np.ndarray, int]],
    ) -> dict[str, Any]:
        """Build a custom NormalMemoryBank from 2-5 short normal recordings."""
        if len(clips) < 2:
            raise ValueError("Please provide at least 2 normal audio clips for calibration.")

        # Augment each normal clip into overlapping 1.5s sub-windows for a richer baseline bank
        embeddings: list[np.ndarray] = []
        for y, sr in clips:
            embeddings.append(self.embedder.extract(y, sr=sr))
            win_len = int(1.5 * sr)
            if len(y) >= int(2.2 * sr):
                for start in np.linspace(0, len(y) - win_len, num=3, dtype=int):
                    sub = y[start : start + win_len]
                    embeddings.append(self.embedder.extract(sub, sr=sr))

        bank = NormalMemoryBank(machine_type=machine_type, k_neighbors=min(3, len(embeddings) - 1))
        bank.fit(np.stack(embeddings, axis=0), backbone_name=self.embedder.backbone_name)
        self.custom_banks[profile_id] = bank

        # Save custom bank to models/custom/ so it survives restarts
        custom_path = self.models_dir / "custom" / f"{profile_id}.joblib"
        bank.save(custom_path)

        return {
            "n_clips": len(clips),
            "n_windows": len(embeddings),
            "threshold_p95": round(bank.mahal_p95, 3),
            "mahal_median": round(bank.mahal_median, 3),
        }

    def load_custom_bank(self, profile_id: str) -> bool:
        custom_path = self.models_dir / "custom" / f"{profile_id}.joblib"
        if custom_path.exists():
            self.custom_banks[profile_id] = NormalMemoryBank.load(custom_path)
            return True
        return False
