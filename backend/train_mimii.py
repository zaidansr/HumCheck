"""
HumCheck Model Training & Evaluation Pipeline (MIMII & Physics Corpus).

Trains unsupervised NormalMemoryBank models (LedoitWolf Mahalanobis + k-NN Cosine)
strictly on normal machine audio, evaluates real ROC-AUC and pAUC (max_fpr=0.1) on
held-out normal & anomalous test clips, and writes:
  - backend/models/{fan,pump,bearing}.joblib
  - backend/models/metrics.json

Usage:
  python train_mimii.py
  python train_mimii.py --mimii-dir ./data/mimii
"""

from __future__ import annotations

import argparse
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from sklearn.metrics import roc_auc_score

from dsp_engine import load_audio
from generate_synthetic_demo import generate_sample_audio, generate_training_corpus
from ml_engine import AcousticEmbedder, NormalMemoryBank


def _collect_mimii_splits(
    mimii_dir: Path,
    machine_type: str,
    max_train: int = 120,
    max_test_each: int = 40,
) -> tuple[list[Path], list[Path], list[Path]] | None:
    """Discover real MIMII wav files under mimii_dir/<machine_type>/id_*/{normal,abnormal}."""
    m_dir = mimii_dir / machine_type
    if not m_dir.exists():
        return None

    normals = sorted(m_dir.rglob("normal/*.wav"))
    abnormals = sorted(m_dir.rglob("abnormal/*.wav"))
    if len(normals) < 15 or len(abnormals) < 5:
        return None

    # Hold out test normals from the tail so train/test are strictly disjoint
    n_test_norm = min(max_test_each, max(5, len(normals) // 4))
    train_normals = normals[:-n_test_norm][:max_train]
    test_normals = normals[-n_test_norm:]
    test_abnormals = abnormals[:max_test_each]
    return train_normals, test_normals, test_abnormals


def _collect_corpus_splits(
    corpus_dir: Path,
    machine_type: str,
) -> tuple[list[Path], list[Path], list[Path]]:
    train_normals = sorted((corpus_dir / machine_type / "train" / "normal").glob("*.wav"))
    test_normals = sorted((corpus_dir / machine_type / "test" / "normal").glob("*.wav"))
    test_abnormals = sorted((corpus_dir / machine_type / "test" / "abnormal").glob("*.wav"))
    return train_normals, test_normals, test_abnormals


def train_and_evaluate(
    backend_dir: Path,
    mimii_dir: Path | None = None,
) -> dict[str, Any]:
    models_dir = backend_dir / "models"
    models_dir.mkdir(parents=True, exist_ok=True)
    corpus_dir = backend_dir / "data" / "physics_corpus"
    sample_dir = backend_dir / "sample_audio"

    # Always ensure bundled demo clips exist
    if not (sample_dir / "manifest.json").exists():
        generate_sample_audio(sample_dir)

    if not corpus_dir.exists():
        generate_training_corpus(corpus_dir)

    embedder = AcousticEmbedder()
    machine_types = ["fan", "pump", "bearing"]

    per_machine_metrics: dict[str, Any] = {}
    all_aucs: list[float] = []
    all_paucs: list[float] = []
    latencies_ms: list[float] = []

    for mtype in machine_types:
        source_label = "Physics-Simulated Industrial Corpus (MIMII-compatible 0dB SNR)"
        splits = _collect_mimii_splits(mimii_dir, mtype) if mimii_dir else None
        if splits is not None:
            source_label = "MIMII Public Industrial Dataset (Hitachi 0dB SNR)"
            train_norm, test_norm, test_abn = splits
        else:
            train_norm, test_norm, test_abn = _collect_corpus_splits(corpus_dir, mtype)

        print(
            f"[Train] {mtype:8s} | source={source_label} | "
            f"train_normal={len(train_norm)} test_normal={len(test_norm)} test_abnormal={len(test_abn)}"
        )

        # Extract training embeddings strictly from normal clips
        train_embs = []
        for p in train_norm:
            y, sr = load_audio(p)
            train_embs.append(embedder.extract(y, sr=sr))
        X_train = np.stack(train_embs, axis=0)

        bank = NormalMemoryBank(machine_type=mtype, k_neighbors=5)
        bank.fit(X_train, backbone_name=embedder.backbone_name)
        bank.save(models_dir / f"{mtype}.joblib")

        # Evaluate on held-out test set
        y_true: list[int] = []
        y_scores: list[float] = []

        for label, paths in ((0, test_norm), (1, test_abn)):
            for p in paths:
                t0 = time.perf_counter()
                y, sr = load_audio(p)
                emb = embedder.extract(y, sr=sr)
                sc = bank.score_embedding(emb)
                latencies_ms.append((time.perf_counter() - t0) * 1000.0)
                y_true.append(label)
                y_scores.append(sc["combined_z"])

        auc = float(roc_auc_score(y_true, y_scores))
        pauc = float(roc_auc_score(y_true, y_scores, max_fpr=0.1))
        all_aucs.append(auc)
        all_paucs.append(pauc)

        per_machine_metrics[mtype] = {
            "dataset_source": source_label,
            "roc_auc": round(auc, 4),
            "pauc_max_fpr_0_1": round(pauc, 4),
            "train_normal_clips": len(train_norm),
            "test_normal_clips": len(test_norm),
            "test_abnormal_clips": len(test_abn),
            "threshold_p95": round(bank.mahal_p95, 3),
        }
        print(f"         -> ROC-AUC: {auc:.4f} | pAUC(0.1): {pauc:.4f}")

    summary = {
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "backbone": embedder.backbone_name,
        "mean_roc_auc": round(float(np.mean(all_aucs)), 4),
        "mean_pauc": round(float(np.mean(all_paucs)), 4),
        "avg_inference_ms": int(round(float(np.mean(latencies_ms)))) if latencies_ms else 0,
        "machines": per_machine_metrics,
    }

    (models_dir / "metrics.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\n[Done] Mean ROC-AUC={summary['mean_roc_auc']:.4f} | Saved metrics to {models_dir / 'metrics.json'}")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train HumCheck unsupervised anomaly memory banks.")
    parser.add_argument(
        "--mimii-dir",
        type=Path,
        default=Path(__file__).resolve().parent / "data" / "mimii",
        help="Optional directory containing real MIMII dataset folders (fan/, pump/, etc.)",
    )
    args = parser.parse_args()
    train_and_evaluate(Path(__file__).resolve().parent, mimii_dir=args.mimii_dir)
