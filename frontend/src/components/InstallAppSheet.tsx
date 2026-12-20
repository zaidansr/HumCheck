import React, { useEffect, useState } from "react";
import { CheckCircle2, Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallAppSheetProps {
  open: boolean;
  onClose: () => void;
  deferredPrompt: BeforeInstallPromptEvent | null;
  onPromptUsed: () => void;
  isStandalone: boolean;
}

export const InstallAppSheet: React.FC<InstallAppSheetProps> = ({
  open,
  onClose,
  deferredPrompt,
  onPromptUsed,
  isStandalone,
}) => {
  const [installing, setInstalling] = useState(false);
  const [installedNow, setInstalledNow] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent || "";
    setIsIos(/iPad|iPhone|iPod/.test(ua));
  }, []);

  if (!open) return null;

  const triggerInstall = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledNow(true);
      }
      onPromptUsed();
    } finally {
      setInstalling(false);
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
            <Smartphone className="w-4 h-4 text-sky-600" />
            <h2 className="text-base font-extrabold text-slate-900">Get HumCheck on Your Phone</h2>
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
          {isStandalone || installedNow ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
              <div>
                <div className="text-sm font-extrabold text-emerald-900">
                  HumCheck is installed!
                </div>
                <div className="text-xs font-medium text-emerald-800">
                  You can open it anytime right from your phone&apos;s home screen — even offline.
                </div>
              </div>
            </div>
          ) : deferredPrompt ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-600 leading-relaxed">
                Install HumCheck directly to your home screen. No App Store needed — works full
                screen and offline in the shop.
              </p>
              <button
                type="button"
                disabled={installing}
                onClick={() => void triggerInstall()}
                className="w-full py-3.5 px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-base font-extrabold flex items-center justify-center gap-2 min-h-[52px] shadow-sm active:scale-[0.99]"
              >
                <Download className="w-5 h-5" />
                <span>{installing ? "Installing…" : "Install HumCheck App"}</span>
              </button>
            </div>
          ) : isIos ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-600 leading-relaxed">
                Add HumCheck to your iPhone home screen in 2 quick taps (works offline):
              </p>
              <div className="space-y-2">
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <span className="w-7 h-7 rounded-full bg-sky-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                    Tap the <Share className="w-4 h-4 text-sky-600 inline" /> Share button in Safari
                  </span>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <span className="w-7 h-7 rounded-full bg-sky-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span className="text-sm font-semibold text-slate-800">
                    Scroll down and tap <strong>Add to Home Screen</strong>
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-600 leading-relaxed">
                Open this page on your phone, then add it to your Home Screen:
              </p>
              <div className="space-y-2 text-sm font-semibold text-slate-800">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <strong>Android (Chrome):</strong> Tap the <strong>⋮</strong> menu →{" "}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <strong>iPhone (Safari):</strong> Tap <strong>Share</strong> →{" "}
                  <strong>Add to Home Screen</strong>.
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold min-h-[46px]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
