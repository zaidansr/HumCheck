import React from "react";
import { Recycle, CheckCheck } from "lucide-react";
import type { AnalysisResponse, ImpactLedger } from "../lib/api";

interface WasteImpactCardProps {
  result: AnalysisResponse | null;
  loading: boolean;
  ledger: ImpactLedger | null;
  loggedForCurrent: boolean;
  logging: boolean;
  showLedger?: boolean;
  onLogRepair: () => void;
}

export const WasteImpactCard: React.FC<WasteImpactCardProps> = ({
  result,
  loading,
  ledger,
  loggedForCurrent,
  logging,
  showLedger = true,
  onLogRepair,
}) => {
  const impact = result?.waste_impact;
  const isFault = Boolean(result && result.status !== "HEALTHY");

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-4 shadow-sm">
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Recycle className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-extrabold text-slate-900">Fix vs. Replace</h3>
          </div>
          <span className="text-xs font-semibold text-slate-500">If repaired</span>
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm font-medium text-slate-500">
            Estimating repair savings…
          </div>
        ) : !result || !impact ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm font-medium text-slate-500">
            Check a machine to see estimated DIY repair cost vs. replacing the unit.
          </div>
        ) : !isFault ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-1.5">
            <div className="text-sm font-extrabold text-emerald-900">No repair needed today</div>
            <p className="text-xs font-medium text-emerald-800 leading-relaxed">
              Checking machines early catches $10–$25 wear parts before a{" "}
              <span className="font-mono font-bold">${impact.estimated_replacement_usd}</span> unit
              ends up in the dumpster.
            </p>
          </div>
        ) : (
          <>
            {/* Hero E-Waste Avoided */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-500">Trash kept out of landfill</div>
                <div className="text-3xl font-extrabold font-mono text-slate-900 mt-0.5">
                  {impact.ewaste_prevented_kg.toFixed(1)} kg
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold text-slate-500">Est. CO₂e saved</div>
                <div className="text-lg font-mono font-bold text-slate-700 mt-0.5">
                  {impact.co2_prevented_kg.toFixed(0)} kg
                </div>
              </div>
            </div>

            {/* Repair vs Replace Cost */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-center">
                <div className="text-xs font-semibold text-slate-500">DIY part</div>
                <div className="text-base font-mono font-extrabold text-slate-900 mt-0.5">
                  ${impact.estimated_repair_usd}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-center">
                <div className="text-xs font-semibold text-slate-500">New unit</div>
                <div className="text-base font-mono font-bold text-slate-400 line-through mt-0.5">
                  ${impact.estimated_replacement_usd}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 border-2 border-emerald-300 p-2.5 text-center">
                <div className="text-xs font-bold text-emerald-800">You save</div>
                <div className="text-base font-mono font-extrabold text-emerald-800 mt-0.5">
                  ${impact.dollars_saved_usd}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={loggedForCurrent || logging}
              onClick={onLogRepair}
              className={`w-full flex items-center justify-center gap-2 py-3.5 px-3 rounded-xl text-sm font-extrabold transition-all border-2 min-h-[48px] active:scale-[0.99] ${
                loggedForCurrent
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800 cursor-default"
                  : "bg-sky-600 hover:bg-sky-700 text-white border-sky-700 shadow-sm"
              }`}
            >
              {loggedForCurrent ? (
                <>
                  <CheckCheck className="w-5 h-5 text-emerald-600" />
                  Marked as Repaired
                </>
              ) : (
                <span>{logging ? "Saving..." : "Mark as Repaired"}</span>
              )}
            </button>

            <p className="text-xs font-medium text-slate-500 leading-relaxed">
              Estimates use typical unit weight (EPA / UN E-Waste Monitor) and DIY parts cost,
              excluding labor.
            </p>
          </>
        )}
      </div>

      {showLedger && ledger && (
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total machines saved</span>
            <span className="font-mono font-bold text-slate-800">{ledger.repairs_logged} logged</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 px-2 py-2 border border-slate-200">
              <div className="text-sm font-mono font-bold text-slate-900">
                {ledger.total_ewaste_prevented_kg.toFixed(1)} kg
              </div>
              <div className="text-xs font-medium text-slate-500">Trash</div>
            </div>
            <div className="rounded-xl bg-slate-50 px-2 py-2 border border-slate-200">
              <div className="text-sm font-mono font-bold text-slate-900">
                {ledger.total_co2_prevented_kg.toFixed(0)} kg
              </div>
              <div className="text-xs font-medium text-slate-500">CO₂e</div>
            </div>
            <div className="rounded-xl bg-slate-50 px-2 py-2 border border-slate-200">
              <div className="text-sm font-mono font-bold text-slate-900">
                ${Math.round(ledger.total_dollars_saved_usd).toLocaleString()}
              </div>
              <div className="text-xs font-medium text-slate-500">Saved</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
