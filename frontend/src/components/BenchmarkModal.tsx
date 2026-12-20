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
    <div className="absolute inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end justify-center">
      <div className="w-full rounded-t-3xl border-t border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
        <div className="pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-sky-600" />
            <h2 className="text-base font-extrabold text-slate-900">
              How It Works &amp; Validation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 p-1.5 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75dvh] overflow-y-auto">
          {/* Honest Evaluation Callout */}
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-extrabold text-slate-900 text-sm">
                {isSynthetic
                  ? `Synthetic Physics Validation · ${totalTestClips} held-out clips`
                  : `Industrial Dataset Validation · ${totalTestClips} held-out clips`}
              </div>
              <p className="text-slate-700 leading-relaxed">
                {isSynthetic
                  ? "Verifies separation on physics-simulated bearing, cavitation, and unbalance faults. Prototype sanity check — real-world field accuracy is not claimed from synthetic data."
                  : "Evaluated on held-out normal and faulty recordings with models trained strictly on normal sound."}
              </p>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-xs font-semibold text-slate-500">ROC-AUC</div>
              <div className="text-xl font-mono font-extrabold text-slate-900 mt-0.5">
                {metrics?.mean_roc_auc !== undefined ? metrics.mean_roc_auc.toFixed(2) : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-xs font-semibold text-slate-500">pAUC (0.1)</div>
              <div className="text-xl font-mono font-extrabold text-slate-900 mt-0.5">
                {metrics?.mean_pauc !== undefined ? metrics.mean_pauc.toFixed(2) : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-xs font-semibold text-slate-500">CPU Speed</div>
              <div className="text-xl font-mono font-extrabold text-slate-900 mt-0.5">
                {metrics?.avg_inference_ms !== undefined ? `${metrics.avg_inference_ms}ms` : "—"}
              </div>
            </div>
          </div>

          {/* Per-Profile Table */}
          <div className="rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-bold">Profile</th>
                  <th className="px-3 py-2 font-bold">AUC</th>
                  <th className="px-3 py-2 font-bold">Split</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {machineList.map(([mtype, m]) => (
                  <tr key={mtype}>
                    <td className="px-3 py-2 font-bold text-slate-900 capitalize">{mtype}</td>
                    <td className="px-3 py-2 font-mono font-bold text-slate-900">
                      {m.roc_auc.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-600">
                      {m.train_normal_clips}N / {m.test_normal_clips}N+{m.test_abnormal_clips}A
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Dual Engine Summary */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Layers className="w-4 h-4 text-sky-600" />
              Dual-Engine Design
            </div>
            <p className="text-xs font-bold text-slate-800 leading-relaxed">
              Unsupervised ML decides <em>whether</em> the machine sounds abnormal (trained only on
              healthy sound). Mechanical Physics DSP explains <em>what</em> is failing.
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong className="text-slate-900">Backbone:</strong>{" "}
              <span className="font-mono">{health?.backbone ?? "Loading…"}</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
