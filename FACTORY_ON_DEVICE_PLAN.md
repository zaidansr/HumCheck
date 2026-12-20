# HumCheck — Factory-Grade On-Device Plan (Zero API Keys, Noise-Proof DSP & Barcode Asset Tracking)

> **Vision:** Turn HumCheck into a **100% offline, zero-API-key, factory-floor-ready mobile app** that isolates real machine faults through talking coworkers, dropped tools, and loud ambient roar — and uses the phone's camera natively for **barcode/QR asset scanning**, **on-device machine classification**, and **visual wobble detection**.

---

## 1. Remove All Cloud API Keys (100% Offline & Free Forever)

### What We Strip Out
- Remove `backend/vision_engine.py` Gemini HTTP calls, `frontend/src/lib/visionClient.ts` Gemini API calls, `frontend/src/components/VisionKeySheet.tsx`, `GEMINI_API_KEY` env loading in `backend/main.py`, and `VITE_GEMINI_API_KEY` from `.github/workflows/deploy-pages.yml`.
- Delete local `backend/.env` and remove the "Camera AI Key" card from the `Saved` tab and `DiagnosisCard`.
- *(Recommended cleanup for you: delete `GEMINI_API_KEY` from GitHub Repo Settings → Secrets → Actions so no API keys exist anywhere in the project.)*

### What Replaces It (100% On-Device, Zero Internet Needed)
1. **Native Barcode / QR Scanner (`BarcodeDetector` API + `@zxing/browser` fallback):**
   - Reads existing UPC, Code 128, DataMatrix, and QR asset stickers directly from the live camera viewfinder in `< 20 ms`.
   - Ties each scanned barcode/QR to a saved **Machine Asset Record** in `localStorage` (machine name, type, calibrated normal baseline, and previous health scores).
   - Scanning the same motor's barcode next week automatically loads its baseline and shows **health trend drift** (*"88 → 61 since last check"*).
2. **On-Device Visual Machine Classifier (Lightweight TF.js MobileNetV2, ~4 MB cached offline):**
   - Runs locally in WebGL/WebGPU in `< 100 ms` on the captured video frame to auto-suggest machine type (`Fan / Blower`, `Pump / Washer`, `Electric Motor / Tool`) without needing an API.
3. **On-Device Visual Wobble Detector (Frame-Diff Motion Analysis):**
   - Measures real physical shaking (`0–100` visual wobble index) across the 5-second video frames to cross-check acoustic low-frequency rumble.
4. **Local Industrial Parts & Repair Catalog (`frontend/src/lib/machineCatalog.ts`):**
   - Rich offline JSON catalog mapping `(machine_type + fault_signature)` → exact common wear parts (`608ZZ / 6203-2RS sealed bearing`, `mechanical shaft seal`, `run/start capacitor`, `V-belt / coupler`), realistic unit weights, DIY costs, and safety-first inspection checklists.

---

## 2. Factory-Grade Noise Rejection & Machine Sound Isolation

Ordinary phone "noise cancellation" (`noiseSuppression: true`) is designed for phone calls — it **keeps human voices and deletes steady motor hum**, which destroys machine diagnostics. HumCheck needs the exact **inverse**: *suppress talking, random bangs, and distant factory roar while preserving the target machine's harmonics and repeating mechanical impacts.*

### The 4 Factory Interference Modes & How We Defeat Each

| Factory Noise Problem | Why Naive Analyzers Fail | HumCheck Factory DSP Solution |
|---|---|---|
| **1. People talking / shouting nearby** (`300–3400 Hz`) | Speech spikes mid-band energy and mimics a fault. | **Frame-level Voice Activity Rejection (VAD):** Split the 5s recording into 20 × 250 ms frames; flag frames with speech-like `3–6 Hz` syllable modulation + high spectral flux + voice-band dominance and **mask them out** before ML/DSP scoring. |
| **2. Random bangs / dropped tools / horns / doors** | A single loud clang spikes Crest Factor and Kurtosis, faking a bearing fault! | **Median-Absolute-Deviation (MAD) Transient Gating:** A real worn bearing strikes *every* 250 ms window; a dropped wrench spikes 1–2 frames. Reject outlier frames with RMS or kurtosis `> 3.5×` the median frame. |
| **3. Steady distant factory roar** (neighboring machines) | Raises the noise floor and buries subtle bearing resonance. | **Spectral Floor Subtraction + Wiener Filtering + PCEN:** Estimate stationary background floor via minimum-statistics (10th-percentile per frequency bin) and attenuate stationary ambient floor while keeping modulated resonance bands intact. |
| **4. Mic clipping or too far away** | Overloaded mic distorts into fake harmonics; distant mic hears only room echo. | **Live Signal Quality Gate:** Real-time clipping check (`> 98%` full scale → *"Move back 6 inches"*) and SNR check → displays a plain-English **Signal Quality %** badge (*"88% Clean · Ignored 1.2s of talking/bangs"*). |

### Stage 5 — Split-Half Cyclic Verification (Anti-False-Alarm Lock)
- Before declaring a **Repeating Impact / Bearing Fault**, verify that the dominant Hilbert Envelope peak (e.g., `42.5 Hz`) appears in **both** the first half and second half of the clean frames (within `±2.5 Hz`).
- **Result:** Random clanks, footsteps, or yelling *cannot* produce a false bearing alarm — only a true repeating mechanical defect passes!

### Optional "2-Second Room Check" (Ambient Calibration)
- In ultra-loud factories (`> 85 dB`), a tech can tap **"Capture Room Noise (2s)"** while standing 3 steps back from the machine, then hold the phone next to the motor for 5s. HumCheck subtracts the exact ambient factory spectrum from the motor recording!

---

## 3. Blue-Collar Mobile UX Upgrades (Daylight-White Theme)

### `Listen` Tab
- **Clean 3-action top row inside the white card:**
  - **`Video + Sound`** *(rear camera viewfinder with automatic live **Barcode / QR detection box** — if a barcode is spotted, a crisp pill pops up: `"Scanned: ASSET-4821"`!)*
  - **`Sound Only`** *(for tight/dark motor housings where camera isn't needed)*
- **Live Factory Noise Shield Indicator (while recording):**
  - Shows real-time status pills as it listens:
    - Green: **`Clean machine sound`**
    - Amber: **`Ignoring voice / bang…`**
    - Red: **`Too close — move back 6 in`**
- **Optional 1-tap `Room Noise (2s)` button** right below for ultra-loud factory floors.

### `Result` Tab
- **Signal Quality Strip:** Compact green/amber pill right under the status banner:
  - e.g., **`Signal Quality: 91% Clean · Filtered 0.8s of background noise`**
  - If `< 40%` clean frames survive (e.g. someone yelled for all 5 seconds), warns honestly: **`Too much background noise — hold closer and try again`** instead of guessing!
- **Scanned Asset / Machine Card:** Shows scanned Barcode/QR ID (if detected), auto-classified machine type, visual wobble reading, and previous checkup comparison (*"Last scan: 86 → Now: 42"*).

---

## 4. Phased Build & Verification Plan

| Phase | Deliverables | Verification Gate |
|---|---|---|
| **Phase 1: Strip Cloud API Keys** | Remove Gemini API calls, `VisionKeySheet`, `.env`, and workflow secret. | `grep` confirms zero `GEMINI_API_KEY` or external LLM calls anywhere in repo. |
| **Phase 2: Factory Noise Shield DSP (Backend + In-Browser)** | Implement 250 ms frame VAD + MAD bang gating + minimum-statistics spectral subtraction + split-half cyclic verification in both `backend/dsp_engine.py` and `frontend/src/lib/clientEngine.ts`. | Automated pytest + synthetic stress tests: inject a loud **1-second human voice burst** AND a **loud hammer bang** into a healthy fan clip → must STILL score `HEALTHY`; inject them into a worn-bearing fan clip → must STILL detect `42.5 Hz` bearing fault! |
| **Phase 3: Native Barcode/QR + On-Device Asset Memory** | Add live barcode/QR detection (`BarcodeDetector` + `@zxing/browser` fallback) in `VideoAudioRecorder.tsx`, local asset history (`assetStore.ts`), and visual wobble score. | Scanning a test QR/barcode links the scan to that asset ID and persists history across page reloads. |
| **Phase 4: On-Device Classifier + Local Parts Catalog + UI** | Wire local industrial parts catalog (`machineCatalog.ts`), optional TF.js MobileNetV2 auto-classifier, Signal Quality badge, and Room Noise 2s capture. | `pytest -v` passes 100%, `tsc -b && vite build` passes with 0 errors, and GitHub Pages auto-deploys cleanly. |
