import React, { useState } from "react";
import { X, Sliders, Trash2, Upload, CheckCircle2 } from "lucide-react";
import { LiveRecorder } from "./LiveRecorder";
import { calibrateProfile } from "../lib/api";

interface CalibrateModalProps {
  open: boolean;
  onClose: () => void;
  onCalibrated: (profileId: string, name: string, machineType: string) => void;
}

interface RecordedClip {
  id: string;
  blob: Blob;
  filename: string;
  url: string;
}

export const CalibrateModal: React.FC<CalibrateModalProps> = ({
  open,
  onClose,
  onCalibrated,
}) => {
  const [name, setName] = useState("");
  const [machineType, setMachineType] = useState("fan");
  const [clips, setClips] = useState<RecordedClip[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleRecorded = (blob: Blob, filename: string, url: string) => {
    setClips((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random()}`, blob, filename, url },
    ]);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList) return;
    const added: RecordedClip[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      added.push({
        id: `${Date.now()}-${i}-${f.name}`,
        blob: f,
        filename: f.name,
        url: URL.createObjectURL(f),
      });
    }
    setClips((prev) => [...prev, ...added].slice(0, 5));
    e.target.value = "";
  };

  const handleSubmit = async () => {
    setError(null);
    if (!name.trim()) {
      setError("Enter a name for your machine (e.g., 'Office Desk Fan').");
      return;
    }
    if (clips.length < 2) {
      setError("Capture or upload at least 2 normal baseline clips (4s each).");
      return;
    }
    setSubmitting(true);
    try {
      const res = await calibrateProfile({
        name: name.trim(),
        machineType,
        clips: clips.map((c) => ({ blob: c.blob, filename: c.filename })),
      });
      onCalibrated(res.profile_id, res.name, res.machine_type);
      setName("");
      setClips([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Calibration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center">
      <div className="w-full rounded-t-3xl border-t border-panel-border bg-panel shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
        <div className="pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-b border-panel-border">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-spectral" />
            <h2 className="text-base font-semibold text-slate-100">Calibrate My Machine</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[72dvh] overflow-y-auto">
          <p className="text-xs text-slate-400 leading-relaxed">
            Record <strong className="text-slate-200">2–3 short 4-second clips</strong> of your
            machine running normally. HumCheck fits a private LedoitWolf Mahalanobis + k-NN memory
            bank in seconds so you can immediately detect any new rattle, rub, or bearing drift.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-slate-400 uppercase mb-1">
                Machine Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Studio Desk Fan"
                className="w-full rounded-lg bg-obsidian border border-panel-border px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-slate-400 uppercase mb-1">
                Machine Category
              </label>
              <select
                value={machineType}
                onChange={(e) => setMachineType(e.target.value)}
                className="w-full rounded-lg bg-obsidian border border-panel-border px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
              >
                <option value="fan">Fan / HVAC Blower</option>
                <option value="pump">Pump / Washer Motor</option>
                <option value="bearing">Bearing / Rotating Motor</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-400 uppercase">
                Normal Baseline Clips ({clips.length}/3 recommended)
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-sky-400 hover:text-sky-300 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload WAVs
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <LiveRecorder
              durationSec={4}
              compact
              disabled={clips.length >= 5 || submitting}
              label={`Record Normal Clip #${clips.length + 1} (4s)`}
              onRecorded={handleRecorded}
            />

            {clips.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                {clips.map((c, idx) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-obsidian border border-panel-border px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="font-mono text-slate-300 truncate">
                        Clip {idx + 1}: {c.filename}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClips((prev) => prev.filter((x) => x.id !== c.id))}
                      className="text-slate-500 hover:text-red-400 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-5 py-3.5 border-t border-panel-border bg-obsidian/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:text-slate-100 min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || clips.length < 2}
            onClick={handleSubmit}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 disabled:opacity-40 disabled:cursor-not-allowed transition-colors min-h-[44px]"
          >
            {submitting ? "Fitting Baseline…" : "Build Custom Profile"}
          </button>
        </div>
      </div>
    </div>
  );
};
