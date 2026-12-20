"""
HumCheck Fault Mapper & Repair-vs-Trash E-Waste Impact Engine.

Fuses:
- Unsupervised ML anomaly score (Mahalanobis + k-NN)
- Mechanical Physics DSP signatures (Spectral Kurtosis, Hilbert Envelope Peaks,
  Crest Factor, HF Energy Ratio, LF Rumble Ratio, Spectral Flatness)
- Machine category (fan, pump, bearing, custom)

Produces plain-English fault diagnosis, actionable inspection checklist, and
estimated e-waste / CO2 / dollar savings from repairing instead of trashing.
"""

from __future__ import annotations

from typing import Any

# Machine baseline replacement economics & lifecycle e-waste estimates
# Sources: EPA / UN Global E-Waste Monitor appliance mass & embodied CO2e factors
MACHINE_PROFILES: dict[str, dict[str, Any]] = {
    "fan": {
        "display_name": "Fan / HVAC Blower",
        "replacement_usd": 320,
        "ewaste_kg": 14.5,
        "co2_kg": 46.0,
    },
    "pump": {
        "display_name": "Pump / Washer Motor",
        "replacement_usd": 480,
        "ewaste_kg": 22.0,
        "co2_kg": 68.0,
    },
    "bearing": {
        "display_name": "Bearing / Rotating Motor",
        "replacement_usd": 390,
        "ewaste_kg": 18.0,
        "co2_kg": 54.0,
    },
}


def _compute_physics_anomaly_boost(dsp: dict[str, Any]) -> float:
    """Compute an interpretable 0-100 physics severity signal from DSP indicators."""
    kurt = float(dsp["max_spectral_kurtosis"])
    crest = float(dsp["crest_factor"])
    hf = float(dsp["high_freq_energy_ratio"])
    lf = float(dsp["low_freq_rumble_ratio"])
    peaks = dsp["envelope_peaks_hz"]
    peak_snr = float(dsp.get("envelope_peak_snr", 1.0))

    score = 10.0
    if kurt > 4.2:
        score += min(38.0, (kurt - 4.2) * 5.2)
    if crest > 4.2:
        score += min(24.0, (crest - 4.2) * 6.5)
    if len(peaks) >= 1 and peak_snr >= 4.0:
        score += min(22.0, (peak_snr - 3.5) * 3.0)
    if hf > 0.38:
        score += min(18.0, (hf - 0.38) * 55.0)
    if lf > 0.45:
        score += min(18.0, (lf - 0.45) * 45.0)

    return float(min(98.0, max(5.0, score)))


def map_diagnosis_and_impact(
    ml_metrics: dict[str, Any],
    dsp: dict[str, Any],
    machine_type: str,
) -> dict[str, Any]:
    """Combine ML and DSP telemetry into final status, diagnosis, and waste impact."""
    base_type = machine_type if machine_type in MACHINE_PROFILES else "fan"
    profile = MACHINE_PROFILES[base_type]

    ml_anomaly = float(ml_metrics["ml_anomaly_score"])
    physics_score = _compute_physics_anomaly_boost(dsp)

    # Fuse 70% ML memory bank + 30% mechanical physics DSP
    anomaly_score = round(0.70 * ml_anomaly + 0.30 * physics_score, 1)
    health_score = int(round(max(0.0, min(100.0, 100.0 - anomaly_score))))

    if anomaly_score >= 70.0:
        status = "CRITICAL_FAULT"
    elif anomaly_score >= 40.0:
        status = "EARLY_WARNING"
    else:
        status = "HEALTHY"

    kurt = float(dsp["max_spectral_kurtosis"])
    crest = float(dsp["crest_factor"])
    hf = float(dsp["high_freq_energy_ratio"])
    lf = float(dsp["low_freq_rumble_ratio"])
    flatness = float(dsp["spectral_flatness"])
    peaks: list[float] = dsp["envelope_peaks_hz"]
    dom_band = dsp["dominant_resonance_band_label"]

    # Default healthy state
    if status == "HEALTHY":
        diagnosis = {
            "fault_title": "Normal Mechanical Operation",
            "confidence": "High" if anomaly_score < 28 else "Moderate",
            "plain_english_summary": (
                f"This machine sounds smooth and consistent with its healthy baseline — "
                f"no repeating mechanical impacts, grinding friction, or low-frequency rumble were detected "
                f"(spectral kurtosis {kurt:.1f}, crest factor {crest:.2f})."
            ),
            "inspection_steps": [
                "No repair needed right now — continue normal operation.",
                "Optional: clear dust from intake vents during routine seasonal cleaning.",
                "Re-scan in 3–6 months to catch early wear before parts fail.",
            ],
        }
        waste_impact = {
            "estimated_repair_usd": 0,
            "estimated_replacement_usd": profile["replacement_usd"],
            "dollars_saved_usd": 0,
            "ewaste_prevented_kg": 0.0,
            "co2_prevented_kg": 0.0,
        }
        return {
            "health_score": health_score,
            "anomaly_score": anomaly_score,
            "status": status,
            "diagnosis": diagnosis,
            "waste_impact": waste_impact,
        }

    # Fault classification from mechanical physics signatures
    primary_peak = peaks[0] if peaks else None

    if (kurt >= 5.5 and (primary_peak is not None or crest >= 4.8)) or (
        base_type == "bearing" and kurt >= 4.8
    ):
        # Bearing race defect / periodic high-frequency impact
        peak_note = (
            f"periodic impacts at {primary_peak:.1f} Hz"
            if primary_peak is not None
            else "sharp transient impacts"
        )
        repair_usd = 14 if base_type != "pump" else 22
        diagnosis = {
            "fault_title": "Worn Bearing / Repeating High-Frequency Impact",
            "confidence": "High" if (kurt >= 6.5 and anomaly_score >= 65) else "Moderate",
            "plain_english_summary": (
                f"Likely worn ball bearing or dry shaft bushing: HumCheck picked up {peak_note} "
                f"ringing inside the {dom_band} resonance band (kurtosis {kurt:.1f}, crest factor {crest:.2f}). "
                f"Replacing this inexpensive wear part early prevents motor overheating and full unit replacement."
            ),
            "inspection_steps": [
                "Unplug power and spin the rotor/impeller by hand to feel for grit, catching, or shaft wobble.",
                "Inspect the bearing housing for grease leakage, dark metallic dust, or heat discoloration.",
                "Replace the standard sealed ball bearing (e.g., 608ZZ / 6203) or re-lubricate sleeve bushing before motor windings overheat.",
            ],
        }
    elif hf >= 0.36 and (base_type == "pump" or flatness >= 0.08):
        # Pump cavitation / broadband grinding / dry friction hiss
        repair_usd = 18 if base_type == "pump" else 16
        fault_title = (
            "Pump Cavitation / Broadband Impeller Grinding"
            if base_type == "pump"
            else "High-Frequency Friction / Dry Motor Screech"
        )
        diagnosis = {
            "fault_title": fault_title,
            "confidence": "High" if anomaly_score >= 65 else "Moderate",
            "plain_english_summary": (
                f"Broadband metallic friction or vapor-bubble cavitation detected: high-frequency energy "
                f"above 2.5 kHz rose to {hf * 100:.0f}% of total sound power in the {dom_band} band. "
                f"Cleaning the intake or replacing a dry shaft seal early prevents permanent motor seizure."
            ),
            "inspection_steps": [
                "Power off and check intake lines/filters for clogs, trapped air, or debris around the impeller/blade.",
                "Check shaft seal and lubrication points for dry metal-on-metal contact.",
                "Clean debris or replace the $15–$20 shaft seal/impeller kit before the motor seizes permanently.",
            ],
        }
    elif lf >= 0.38:
        # Rotor unbalance / misalignment / loose mount rumble
        repair_usd = 10
        diagnosis = {
            "fault_title": "Rotor Unbalance / Low-Frequency Mount Rumble",
            "confidence": "High" if anomaly_score >= 62 else "Moderate",
            "plain_english_summary": (
                f"Heavy low-frequency rumble points to an unbalanced blade/rotor or loose mounting hardware: "
                f"vibration energy between 20–250 Hz surged to {lf * 100:.0f}% of total signal power. "
                f"Cleaning and tightening the assembly prevents rapid bearing wear."
            ),
            "inspection_steps": [
                "Unplug unit and inspect blades/rotor for dust buildup, chipped edges, or loose hub set-screws.",
                "Tighten mounting bolts and inspect rubber vibration-damping grommets for cracking.",
                "Clean and rebalance the rotor assembly — a $0–$10 fix that prevents premature bearing fatigue.",
            ],
        }
    else:
        # General periodic rub / loose fastener / anomalous mechanical wear
        repair_usd = 15
        peak_text = f" with envelope modulation near {primary_peak:.1f} Hz" if primary_peak else ""
        diagnosis = {
            "fault_title": "Mechanical Rub / Loose Fastener Anomaly",
            "confidence": "Moderate" if anomaly_score < 70 else "High",
            "plain_english_summary": (
                f"This recording departs strongly from normal operation{peak_text}, with peak acoustic activity "
                f"shifting into {dom_band} (kurtosis {kurt:.1f}, crest factor {crest:.2f}). "
                f"This typically indicates a rubbing shroud, loose fastener, or developing drivetrain wear."
            ),
            "inspection_steps": [
                "Power off and check housing shrouds, grilles, and fasteners for loose rattle or contact marks.",
                "Hand-rotate the moving assembly to check clearance between blades/rotor and stator housing.",
                "Tighten hardware and replace worn bushings/fasteners early to extend appliance lifespan by years.",
            ],
        }

    replacement_usd = int(profile["replacement_usd"])
    dollars_saved = max(0, replacement_usd - repair_usd)

    waste_impact = {
        "estimated_repair_usd": repair_usd,
        "estimated_replacement_usd": replacement_usd,
        "dollars_saved_usd": dollars_saved,
        "ewaste_prevented_kg": profile["ewaste_kg"],
        "co2_prevented_kg": profile["co2_kg"],
    }

    return {
        "health_score": health_score,
        "anomaly_score": anomaly_score,
        "status": status,
        "diagnosis": diagnosis,
        "waste_impact": waste_impact,
    }
