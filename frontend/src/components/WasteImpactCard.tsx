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
    <div className="rounded-2xl border border-panel-border bg-panel p-4 flex flex-col justify-between gap-4">
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Recycle className="w-4 h-4 text-spectral" />
            <h3 className="text-sm font-semibold text-slate-100">Repair vs. Landfill Impact</h3>
          </div>
          <span className="text-xs text-slate-400">If repaired</span>
        </div>

        {loading ? (
          <div className="rounded-xl border border-panel-border bg-obsidian/70 p-4 text-center text-sm text-slate-400">
            Calculating impact…
          </div>
        ) : !result || !impact ? (
          <div className="rounded-xl border border-dashed border-panel-border bg-obsidian/70 p-4 text-sm text-slate-400">
            Scan a recording to estimate potential e-waste avoided and DIY savings.
          </div>
        ) : !isFault ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-1.5">
            <div className="text-sm font-semibold text-emerald-300">No repair needed today</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Regular acoustic checks catch $10–$25 wear parts early so units like this{" "}
              <span className="font-mono text-slate-100">${impact.estimated_replacement_usd}</span>{" "}
              machine stay out of landfill.
            </p>
          </div>
        ) : (
          <>
            {/* Hero E-Waste Metric */}
            <div className="rounded-xl bg-obsidian border border-panel-border p-3.5 flex items-baseline justify-between gap-2">
              <div>
                <div className="text-xs text-slate-400">Potential e-waste avoided</div>
                <div className="text-3xl font-bold font-mono text-slate-100 mt-0.5">
                  {impact.ewaste_prevented_kg.toFixed(1)} kg
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400">Est. CO₂e avoided</div>
                <div className="text-lg font-mono font-semibold text-slate-200 mt-0.5">
                  {impact.co2_prevented_kg.toFixed(0)} kg
                </div>
              </div>
            </div>

            {/* Repair vs Replace */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-obsidian border border-panel-border p-2.5 text-center">
                <div className="text-xs text-slate-400">DIY part</div>
                <div className="text-base font-mono font-bold text-slate-100 mt-0.5">
                  ${impact.estimated_repair_usd}
                </div>
              </div>
              <div className="rounded-xl bg-obsidian border border-panel-border p-2.5 text-center">
                <div className="text-xs text-slate-400">Replace</div>
                <div className="text-base font-mono font-bold text-slate-400 line-through mt-0.5">
                  ${impact.estimated_replacement_usd}
                </div>
              </div>
              <div className="rounded-xl bg-obsidian border border-sky-400/40 p-2.5 text-center">
                <div className="text-xs text-sky-300">Est. saved</div>
                <div className="text-base font-mono font-bold text-sky-200 mt-0.5">
                  ${impact.dollars_saved_usd}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={loggedForCurrent || logging}
              onClick={onLogRepair}
              className={`w-full flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-sm font-semibold transition-all border min-h-[44px] active:scale-[0.99] ${
                loggedForCurrent
                  ? "bg-panel-elevated border-panel-border text-slate-200 cursor-default"
                  : "bg-sky-500 hover:bg-sky-400 text-slate-950 border-sky-400"
              }`}
            >
              {loggedForCurrent ? (
                <>
                  <CheckCheck className="w-4 h-4 text-spectral" />
                  Logged to Repair Estimates
                </>
              ) : (
                <span>{logging ? "Logging..." : "Log Repair Prevented"}</span>
              )}
            </button>

            <p className="text-xs text-slate-400 leading-relaxed">
              Based on typical appliance mass (EPA / UN Global E-Waste Monitor) and DIY parts cost,
              excluding labor.
            </p>
          </>
        )}
      </div>

      {showLedger && ledger && (
        <div className="pt-3 border-t border-panel-border space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Logged repair estimates</span>
            <span className="font-mono text-slate-200">{ledger.repairs_logged} logged</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-obsidian px-2 py-2 border border-panel-border">
              <div className="text-sm font-mono font-semibold text-slate-100">
                {ledger.total_ewaste_prevented_kg.toFixed(1)} kg
              </div>
              <div className="text-xs text-slate-400">E-waste</div>
            </div>
            <div className="rounded-xl bg-obsidian px-2 py-2 border border-panel-border">
              <div className="text-sm font-mono font-semibold text-slate-100">
                {ledger.total_co2_prevented_kg.toFixed(0)} kg
              </div>
              <div className="text-xs text-slate-400">CO₂e</div>
            </div>
            <div className="rounded-xl bg-obsidian px-2 py-2 border border-panel-border">
              <div className="text-sm font-mono font-semibold text-slate-100">
                ${Math.round(ledger.total_dollars_saved_usd).toLocaleString()}
              </div>
              <div className="text-xs text-slate-400">Saved</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
