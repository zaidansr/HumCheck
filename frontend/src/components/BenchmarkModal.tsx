import React from "react";
import { X, Cpu, Layers, AlertCircle } from "lucide-react";
import type { HealthResponse } from "../lib/api";

interface BenchmarkModalProps {
  open: boolean;
  onClose: () => void;
  health: HealthResponse | null;
}

export const BenchmarkModal: React.FC<BenchmarkModalProps> = ({ open, onClose, health }) => {
  if (!open) return null;

  const metrics = health?.mimii_metrics;
  const machines = metrics?.machines ?? {};
  const machineList = Object.entries(machines);
  const isSynthetic = machineList.some(([, m]) =>
    m.dataset_source.toLowerCase().includes("simulated")
  );
  const totalTestClips = machineList.reduce(
    (sum, [, m]) => sum + m.test_normal_clips + m.test_abnormal_clips,
    0
  );

  return (
    <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center">
      <div className="w-full rounded-t-3xl border-t border-panel-border bg-panel shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
        <div className="pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-b border-panel-border">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-spectral" />
            <h2 className="text-base font-semibold text-slate-100">Model Card &amp; Validation</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78dvh] overflow-y-auto">
          {/* Honest Evaluation Condition Callout */}
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-spectral shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <div className="font-semibold text-slate-100">
                {isSynthetic
                  ? `Synthetic Physics Validation · ${totalTestClips} held-out clips`
                  : `Industrial Dataset Validation · ${totalTestClips} held-out clips`}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {isSynthetic
                  ? "These scores verify pipeline separation on physics-simulated bearing, cavitation, and unbalance faults. They serve as a prototype sanity check — real-world field accuracy is not claimed from synthetic data. Run backend/train_mimii.py on real MIMII WAVs to evaluate on factory recordings."
                  : "Evaluated on held-out normal and anomalous recordings with models trained strictly on normal audio."}
              </p>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-obsidian border border-panel-border p-3.5">
              <div className="text-xs text-slate-400">Mean ROC-AUC</div>
              <div className="text-2xl font-mono font-bold text-slate-100 mt-1">
                {metrics?.mean_roc_auc !== undefined ? metrics.mean_roc_auc.toFixed(2) : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-obsidian border border-panel-border p-3.5">
              <div className="text-xs text-slate-400">Mean pAUC (FPR ≤ 0.1)</div>
              <div className="text-2xl font-mono font-bold text-slate-100 mt-1">
                {metrics?.mean_pauc !== undefined ? metrics.mean_pauc.toFixed(2) : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-obsidian border border-panel-border p-3.5">
              <div className="text-xs text-slate-400">Backend inference (CPU)</div>
              <div className="text-2xl font-mono font-bold text-slate-100 mt-1">
                {metrics?.avg_inference_ms !== undefined ? `${metrics.avg_inference_ms} ms` : "—"}
              </div>
            </div>
          </div>

          {/* Per-Machine Table */}
          <div className="space-y-2">
            <h3 className="text-xs font-medium text-slate-400">
              Per-profile held-out split (trained strictly on normal audio)
            </h3>
            <div className="rounded-xl border border-panel-border overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-obsidian text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">Profile</th>
                    <th className="px-3.5 py-2.5 font-medium">ROC-AUC</th>
                    <th className="px-3.5 py-2.5 font-medium">Train / Test</th>
                    <th className="px-3.5 py-2.5 font-medium">Dataset source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-panel-border">
                  {machineList.map(([mtype, m]) => (
                    <tr key={mtype} className="hover:bg-obsidian/40">
                      <td className="px-3.5 py-2.5 text-slate-100 font-semibold capitalize">
                        {mtype}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-slate-100 font-semibold">
                        {m.roc_auc.toFixed(2)}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-slate-300">
                        {m.train_normal_clips}N / {m.test_normal_clips}N+{m.test_abnormal_clips}A
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-400">{m.dataset_source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Clear Division of Labor: ML vs Physics DSP */}
          <div className="rounded-xl bg-obsidian border border-panel-border p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Layers className="w-4 h-4 text-spectral" />
              Why Dual-Engine (Unsupervised ML + Physics DSP)
            </div>
            <p className="text-sm text-slate-200 font-medium">
              Unsupervised ML decides <em>whether</em> the machine is abnormal (zero failure labels
              needed). Mechanical Physics DSP explains <em>what</em> is failing.
            </p>
            <div className="text-xs text-slate-400 space-y-1.5 leading-relaxed">
              <p>
                <strong className="text-slate-200">Active Backbone:</strong>{" "}
                <span className="font-mono text-sky-300">{health?.backbone ?? "Loading…"}</span>
              </p>
              <p>
                <strong className="text-slate-200">Engine A (Anomaly Detection):</strong> Extracts
                noise-robust PCEN + Log-Mel + MFCC/Delta + Spectral Contrast embeddings (or optional
                frozen <span className="font-mono">MIT/ast-finetuned-audioset</span>), then scores
                distance from the normal memory bank via shrinkage-regularized{" "}
                <span className="font-mono">LedoitWolf Mahalanobis</span> (65%) +{" "}
                <span className="font-mono">k-NN Cosine</span> (35%).
              </p>
              <p>
                <strong className="text-slate-200">Engine B (Fault Explanation):</strong> 4-band
                Butterworth Fast Kurtogram sweep isolates structural resonance bands;{" "}
                <span className="font-mono">scipy.signal.hilbert()</span> envelope demodulation +
                FFT exposes repeating 10–300 Hz mechanical impact frequencies.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
