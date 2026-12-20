import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cog,
  Droplets,
  Fan,
  Mic,
  ShieldAlert,
} from "lucide-react";

interface OnboardingFlowProps {
  open: boolean;
  onComplete: (choice: { machineType?: string; startTab: "scan" | "report" }) => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ open, onComplete }) => {
  const [step, setStep] = useState<0 | 1 | 2>(0);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-50 bg-white text-slate-900 flex flex-col justify-between p-5 pb-6">
      {/* Top Bar: Brand + Skip */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-sky-600 flex items-center justify-center">
            <Activity className="w-4 h-4 text-white" />
          </div>
          <span className="text-base font-extrabold tracking-tight text-slate-900">HumCheck</span>
        </div>
        <button
          type="button"
          onClick={() => onComplete({ startTab: "report" })}
          className="text-sm font-semibold text-slate-500 hover:text-slate-900 px-2 py-1"
        >
          Skip
        </button>
      </div>

      {/* Main Step Content */}
      <div className="flex-1 flex flex-col justify-center py-4 space-y-5">
        {step === 0 && (
          <>
            <div className="w-20 h-20 rounded-3xl bg-sky-50 border-2 border-sky-200 flex items-center justify-center mx-auto">
              <Mic className="w-10 h-10 text-sky-600" />
            </div>

            <div className="text-center space-y-2">
              <h2 className="text-2xl font-extrabold text-slate-900 leading-tight">
                Point, listen, spot the bad part
              </h2>
              <p className="text-base text-slate-600 leading-relaxed">
                Record 5 seconds of video or sound near any running fan, pump, or motor. HumCheck
                hears worn parts and spots the machine model.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              {[
                { num: "1", text: "Hold phone close to the running machine" },
                { num: "2", text: "Tap the big blue Listen button" },
                { num: "3", text: "Get a plain-English checkup in 2 seconds" },
              ].map((item) => (
                <div
                  key={item.num}
                  className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3"
                >
                  <span className="w-7 h-7 rounded-full bg-sky-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                    {item.num}
                  </span>
                  <span className="text-sm font-semibold text-slate-800">{item.text}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-extrabold text-slate-900 leading-tight">
                Clear green, yellow, red answers
              </h2>
              <p className="text-base text-slate-600 leading-relaxed">
                Spot worn bearings, loose blades, or dry pumps early — before a $15 part ruins a
                $300 machine.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-center gap-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-200 p-3.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold text-emerald-900">GOOD — Keep Running</div>
                  <div className="text-xs font-medium text-emerald-800">
                    Smooth sound. No worn parts heard.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl bg-amber-50 border-2 border-amber-200 p-3.5">
                <AlertTriangle className="w-7 h-7 text-amber-600 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold text-amber-900">
                    CHECK SOON — Early Wear
                  </div>
                  <div className="text-xs font-medium text-amber-800">
                    Slight noise change. Worth a quick look.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl bg-red-50 border-2 border-red-200 p-3.5">
                <ShieldAlert className="w-7 h-7 text-red-600 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold text-red-900">
                    STOP &amp; CHECK — Likely Fault
                  </div>
                  <div className="text-xs font-medium text-red-800">
                    Clear knock, rub, or grind. Shows what to inspect.
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="text-center space-y-1.5">
              <h2 className="text-2xl font-extrabold text-slate-900 leading-tight">
                What are you checking?
              </h2>
              <p className="text-sm font-medium text-slate-600">
                Pick a machine type to start listening, or try a built-in example.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              {[
                {
                  id: "fan",
                  label: "Fan or AC Blower",
                  sub: "Exhaust fans, air handlers, shop fans",
                  Icon: Fan,
                },
                {
                  id: "pump",
                  label: "Water Pump or Washer",
                  sub: "Transfer pumps, sump pumps, washers",
                  Icon: Droplets,
                },
                {
                  id: "bearing",
                  label: "Electric Motor / Bearing",
                  sub: "Conveyors, compressors, shop tools",
                  Icon: Cog,
                },
              ].map(({ id, label, sub, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onComplete({ machineType: id, startTab: "scan" })}
                  className="w-full text-left rounded-2xl bg-slate-50 hover:bg-sky-50 border-2 border-slate-200 hover:border-sky-500 p-3.5 flex items-center gap-3.5 transition-all active:scale-[0.99] min-h-[64px]"
                >
                  <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <Icon className="w-6 h-6 text-sky-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-bold text-slate-900">{label}</div>
                    <div className="text-xs font-medium text-slate-500">{sub}</div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Bottom Progress Dots + CTA */}
      <div className="space-y-3">
        <div className="flex justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`h-2 rounded-full transition-all ${
                step === i ? "w-7 bg-sky-600" : "w-2 bg-slate-300"
              }`}
            />
          ))}
        </div>

        {step < 2 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s === 0 ? 1 : 2))}
            className="w-full py-3.5 px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-base font-bold flex items-center justify-center gap-2 min-h-[52px] active:scale-[0.99] transition-all shadow-sm"
          >
            <span>Next</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onComplete({ startTab: "report" })}
            className="w-full py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold min-h-[50px] active:scale-[0.99] transition-all"
          >
            Just show me a sample first
          </button>
        )}
      </div>
    </div>
  );
};
