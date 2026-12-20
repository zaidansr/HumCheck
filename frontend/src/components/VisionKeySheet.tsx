import React, { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound, Trash2, X } from "lucide-react";
import { getStoredVisionKey, setStoredVisionKey } from "../lib/visionClient";

interface VisionKeySheetProps {
  open: boolean;
  onClose: () => void;
  onUpdated: (hasKey: boolean) => void;
}

export const VisionKeySheet: React.FC<VisionKeySheetProps> = ({
  open,
  onClose,
  onUpdated,
}) => {
  const [keyInput, setKeyInput] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (open) {
      const existing = getStoredVisionKey();
      setKeyInput(existing);
      setSaved(Boolean(existing));
    }
  }, [open]);

  if (!open) return null;

  const handleSave = () => {
    setStoredVisionKey(keyInput);
    const has = Boolean(keyInput.trim());
    setSaved(has);
    onUpdated(has);
    onClose();
  };

  const handleClear = () => {
    setStoredVisionKey("");
    setKeyInput("");
    setSaved(false);
    onUpdated(false);
  };

  return (
    <div className="absolute inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end justify-center">
      <div className="w-full rounded-t-3xl border-t border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
        <div className="pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-sky-600" />
            <h2 className="text-base font-extrabold text-slate-900">Camera AI Key (Optional)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 p-1.5 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm font-medium text-slate-600 leading-relaxed">
            Sound diagnostics always work offline with zero key. Adding a free{" "}
            <strong className="text-slate-900">Google Gemini API key</strong> lets Video + Sound
            mode identify your exact machine model, spot visible wear, and name the failing part
            inside.
          </p>

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:underline"
          >
            Get a free key from Google AI Studio
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Gemini API Key (stored only on this phone)
            </label>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIza..."
              className="w-full rounded-xl bg-slate-50 border-2 border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 min-h-[46px]"
            />
          </div>

          {saved && (
            <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Camera AI key saved on this device
              </span>
              <button
                type="button"
                onClick={handleClear}
                className="text-red-700 hover:underline inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-xl text-sm font-bold text-slate-600 min-h-[46px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 py-3 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-extrabold min-h-[46px]"
            >
              Save Key
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
