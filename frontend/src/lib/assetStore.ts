/**
 * Local Barcode/QR Machine Asset Store & Offline Industrial Parts Catalog.
 * 100% on-device (localStorage) — zero cloud APIs or accounts required.
 */

export interface AssetScanEntry {
  timestamp_iso: string;
  health_score: number;
  status: "HEALTHY" | "EARLY_WARNING" | "CRITICAL_FAULT";
  fault_title: string;
}

export interface TrackedAsset {
  code: string;
  name: string;
  machine_type: string;
  scans: AssetScanEntry[];
}

const ASSETS_STORAGE_KEY = "humcheck_barcode_assets_v1";

export function listTrackedAssets(): TrackedAsset[] {
  try {
    return JSON.parse(localStorage.getItem(ASSETS_STORAGE_KEY) || "[]") as TrackedAsset[];
  } catch {
    return [];
  }
}

function saveTrackedAssets(assets: TrackedAsset[]): void {
  try {
    localStorage.setItem(ASSETS_STORAGE_KEY, JSON.stringify(assets));
  } catch {
    // ignore storage errors
  }
}

export function getTrackedAsset(code: string): TrackedAsset | null {
  const clean = code.trim();
  if (!clean) return null;
  return listTrackedAssets().find((a) => a.code === clean) ?? null;
}

export function recordTrackedAssetScan(params: {
  code: string;
  machineType: string;
  healthScore: number;
  status: "HEALTHY" | "EARLY_WARNING" | "CRITICAL_FAULT";
  faultTitle: string;
  defaultName?: string;
}): { asset: TrackedAsset; previousScore: number | null } {
  const cleanCode = params.code.trim();
  const assets = listTrackedAssets();
  const idx = assets.findIndex((a) => a.code === cleanCode);

  const entry: AssetScanEntry = {
    timestamp_iso: new Date().toISOString(),
    health_score: params.healthScore,
    status: params.status,
    fault_title: params.faultTitle,
  };

  let previousScore: number | null = null;
  let asset: TrackedAsset;

  if (idx >= 0) {
    const existing = assets[idx];
    previousScore = existing.scans.length > 0 ? existing.scans[0].health_score : null;
    asset = {
      ...existing,
      machine_type: params.machineType,
      scans: [entry, ...existing.scans].slice(0, 15),
    };
    assets[idx] = asset;
  } else {
    asset = {
      code: cleanCode,
      name: params.defaultName || `Asset ${cleanCode.slice(-6)}`,
      machine_type: params.machineType,
      scans: [entry],
    };
    assets.unshift(asset);
  }

  saveTrackedAssets(assets.slice(0, 50));
  return { asset, previousScore };
}

/** Offline industrial parts lookup based on machine type + acoustic fault signature. */
export function lookupLocalPartHint(
  machineType: string,
  status: "HEALTHY" | "EARLY_WARNING" | "CRITICAL_FAULT",
  faultTitle: string
): string | null {
  if (status === "HEALTHY") return null;
  const lower = faultTitle.toLowerCase();

  if (lower.includes("bearing") || lower.includes("impact")) {
    if (machineType === "pump") return "6203-2RS Motor Shaft Bearing or Mechanical Seal";
    if (machineType === "bearing") return "6203-2RS / 6204-2RS Sealed Ball Bearing";
    return "608ZZ / 6203-2RS Blower Shaft Bearing or Bronze Bushing";
  }
  if (lower.includes("cavitation") || lower.includes("friction") || lower.includes("screech")) {
    if (machineType === "pump") return "Impeller Mechanical Seal / Clogged Intake Strainer";
    return "Dry Shaft Bushing / Worn Motor Brush or Belt";
  }
  if (lower.includes("unbalance") || lower.includes("rumble")) {
    return "Fan Blade / Rotor Hub Balance or Rubber Isolation Mounts";
  }
  return "Loose Shroud Fastener, Guard Clip, or Worn Bushing";
}
