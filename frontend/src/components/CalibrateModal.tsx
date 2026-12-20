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
      setError("Give your machine a name (for example: 'Shop Exhaust Fan').");
      return;
    }
    if (clips.length < 2) {
      setError("Record or upload at least 2 healthy clips (4 seconds each).");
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
      setError(err instanceof Error ? err.message : "Could not save machine profile.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end justify-center">
      <div className="w-full rounded-t-3xl border-t border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
        <div className="pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-sky-600" />
            <h2 className="text-base font-extrabold text-slate-900">
              Learn My Machine&apos;s Normal Sound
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

        <div className="p-5 space-y-4 max-h-[70dvh] overflow-y-auto">
          <p className="text-sm font-medium text-slate-600 leading-relaxed">
            Record <strong className="text-slate-900">2 or 3 short 4-second clips</strong> while
            your machine is running normally. HumCheck will remember how it sounds and alert you if
            it ever develops a rattle, rub, or bad bearing.
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Machine Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Shop Exhaust Fan #2"
                className="w-full rounded-xl bg-slate-50 border-2 border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 min-h-[46px]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Machine Type</label>
              <select
                value={machineType}
                onChange={(e) => setMachineType(e.target.value)}
                className="w-full rounded-xl bg-slate-50 border-2 border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:border-sky-600 min-h-[46px]"
              >
                <option value="fan">Fan / AC Blower</option>
                <option value="pump">Water Pump / Washer</option>
                <option value="bearing">Electric Motor / Bearing</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                Healthy Clips ({clips.length} of 2+ needed)
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload files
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
              label={`Record Healthy Clip #${clips.length + 1} (4s)`}
              onRecorded={handleRecorded}
            />

            {clips.length > 0 && (
              <div className="space-y-1.5 max-h-32 overflow-y-auto pt-1">
                {clips.map((c, idx) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-semibold text-slate-800 truncate">
                        Clip {idx + 1}: {c.filename}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClips((prev) => prev.filter((x) => x.id !== c.id))}
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:text-slate-900 min-h-[46px]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || clips.length < 2}
            onClick={handleSubmit}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm font-extrabold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors min-h-[46px]"
          >
            {submitting ? "Saving Machine…" : "Save My Machine"}
          </button>
        </div>
      </div>
    </div>
  );
};
