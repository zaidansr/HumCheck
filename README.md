# Stetho — Hear It Early. Fix It Small. Waste Less.

> **100% on-device, zero-API-key acoustic stethoscope PWA** for household appliances, HVAC blowers, water pumps, and factory motors — built for **Arbiter Hacks V1** (*Rethinking Waste* & *Best ML Usage*).

[![License: MIT](https://img.shields.io/badge/License-MIT-0284C7.svg)](./LICENSE)

---

## Demo Video

Watch the full **2:20 1080p launch film**: **[`demo/stetho_demo.mp4`](./demo/stetho_demo.mp4)** *(raw download: [stetho_demo.mp4](https://github.com/zaidansr/HumCheck/raw/main/demo/stetho_demo.mp4))*.

[![Stetho 48-Frame Demo Film Overview](./demo/contact_sheet.png)](./demo/stetho_demo.mp4)

---

## Try Stetho (Zero Commands)

### Option 1 — Open on Your Phone (GitHub Pages PWA)
Open **https://zaidansr.github.io/HumCheck/** on your phone or PC and tap **Get App** to install Stetho straight to your Home Screen.
- Works over **HTTPS** with your phone's microphone & rear camera.
- Runs **100% offline** with **zero API keys** — even in airplane mode on a factory floor.

### Option 2 — Double-Click on Windows
Double-click **`launch_stetho.bat`** in the repo folder.
- Reuses an already-running Stetho server if open.
- Otherwise starts the unified FastAPI + compiled React server, waits until `/api/health` is ready, and opens **`http://127.0.0.1:8000`** automatically.

### Option 3 — Single-Container Docker
```bash
docker build -t stetho .
docker run -p 7860:7860 stetho
```

---

## Why Stetho? (Rethinking Waste)

- **62 million tonnes** of e-waste are generated globally every year, squandering **$62 billion** in recoverable raw materials with only **22.3%** formally recycled (*UN Global E-Waste Monitor 2024, ITU/UNITAR*).
- Unplanned equipment downtime costs the Fortune Global 500 **$1.4 trillion/year** (*Siemens*) and U.S. manufacturing **$50 billion/year** (*Forbes*).
- Enterprise platforms like **Augury ($1B+)** and **OtoSense by Analog Devices** prove acoustic/vibration AI works — *but* require bolted enterprise sensors, leaving most secondary factory motors, small workshops, and home appliances running until failure.

**Stetho** puts a veteran mechanic's ear in every technician's pocket using only the phone they already carry.

---

## Key Capabilities

- **Daylight-White Field Technician UI:** High-contrast white mobile PWA modeled after Fluke Connect & BlueDriver, with glove-friendly 48px+ touch targets, traffic-light status banners (`GOOD` / `CHECK SOON` / `STOP & CHECK`), and a 3-step plain-language onboarding guide.
- **Factory Noise Shield:** 250 ms sub-frame MAD transient bang gating (rejects dropped tools & door slams), non-stationary voice rejection (masks talking coworkers), optional **2-second Room Noise** spectral subtraction, clipping detection, and split-half cyclic peak verification.
- **Camera + Barcode/QR Asset Tracking:** Scans machine barcodes/QR tags natively (`BarcodeDetector` + `@zxing/browser`), measures visual camera shake, suggests likely failing wear parts from an offline catalog, and tracks per-asset health score history locally.
- **15-Second "Learn My Machine's Normal Sound":** Trains a private unsupervised baseline from 2–3 healthy clips — zero failure data needed.
- **Fix vs. Replace E-Waste Ledger:** Quantifies estimated DIY part cost vs. full replacement, potential e-waste avoided (`kg`), and embodied CO₂e avoided (based on EPA / UN Global E-Waste Monitor appliance mass factors, starting honestly at `0`).

---

## Technical Stuff

> **Unsupervised ML decides *whether* the machine sounds abnormal (trained strictly on healthy audio). Mechanical Physics DSP explains *what* is failing.**

### 1. Audio Capture & Raw PCM Pipeline
- Browser mic capture deliberately disables speech processing (`echoCancellation: false, noiseSuppression: false, autoGainControl: false`) because standard browser noise suppressors delete steady motor hum and keep human voices.
- Captured Float32 PCM is downsampled and encoded on-device into **16 kHz mono 16-bit WAV** (`frontend/src/lib/wavEncoder.ts`), eliminating iOS Safari / Android Chrome `MediaRecorder` codec incompatibilities.
- On the backend, `dsp_engine.load_audio()` decodes WAV/FLAC/OGG via `soundfile` and falls back to `imageio-ffmpeg` for uploaded `.mp3`/`.webm`/`.mp4` files.

### 2. Factory Noise Shield (`backend/dsp_engine.py` & `frontend/src/lib/clientEngine.ts`)
- **250 ms Sub-Frame Gating:** Splits each recording into 4,000-sample windows and computes per-frame RMS, Pearson kurtosis, voice-band energy (`300–3400 Hz`), and spectral flux.
- **One-Off Bang Rejection (MAD Outlier Gating):** Rejects dropped tools and door slams (`RMS > 2.35× median` or isolated kurtosis spikes `> max(6.8, 2.8× median)`) while preserving true bearing defects that strike in *every* 250 ms window.
- **Talking Coworker Rejection:** Masks frames with high `300–3400 Hz` dominance (`> 66%`), high frame-to-frame spectral flux (`> 1.85× median`), and elevated RMS (`> 1.25× median`).
- **2-Second Room Noise Subtraction (Optional):** Computes median STFT magnitude of the ambient clip and applies Wiener spectral gating (`gain = max(0.14, 1 - 1.1 * N(f) / |X(t,f)|)`).
- **Split-Half Cyclic Verification:** Confirms the dominant Hilbert envelope impact peak repeats across both halves of the clean signal within `±3.5 Hz`, preventing random clanks from triggering bearing alerts.

### 3. Mechanical Physics DSP
- **4-Band Fast Kurtogram Sweep:** 4th-order Butterworth SOS bandpass filters (`0.2–1k`, `1–2.5k`, `2.5–5k`, `5–8k Hz`) compute Pearson kurtosis (`fisher=False`, Gaussian baseline = `3.0`, fault threshold = `5.5`) to isolate structural resonance bands.
- **Hilbert Envelope Spectrum:** Applies `scipy.signal.hilbert()` to the highest-kurtosis band, removes DC, applies a Hann window, and runs `rfft` across `10–300 Hz` to expose repeating mechanical impacts (bearing BPFO/BPFI, blade rub).
- **Spectral & Time Telemetry:** Crest Factor (`peak / RMS`), Welch PSD High-Frequency (`>2.5 kHz`) and Low-Frequency (`20–250 Hz`) energy ratios, Wiener spectral flatness, and a 64-band Log-Mel Spectrogram rendered on a DPR-aware HTML5 Canvas with exact Mel-scaled Y-axis ticks.

### 4. Unsupervised ML Engine (`backend/ml_engine.py`)
- **Normal-Only Training (DCASE Task 2 Paradigm):** Fits exclusively on healthy audio — zero labeled failure clips needed, enabling 15-second live **"Learn My Machine's Normal Sound"** calibration.
- **Acoustic Embeddings:** Extracts a standardized feature vector combining 32-band Log-Mel (mean/std), 32-band PCEN (mean/p90), 13 MFCCs + Delta stats, 7-band Spectral Contrast, and spectral shape/ZCR/peak stats — or optional frozen `MIT/ast-finetuned-audioset-10-10-0.4593` (`USE_AST_BACKBONE=true`).
- **Memory Bank Scoring:** `StandardScaler` + `PCA` + shrinkage-regularized `LedoitWolf` Mahalanobis distance (65%) blended with L2-normalized k-NN cosine distance (35%), mapped via normal p95 calibration and fused 70/30 with DSP physics severity.

### 5. Dual-Runtime Architecture & On-Device Vision
- **Zero-Server Static PWA Parity:** `frontend/src/lib/api.ts` probes `/api/health` (1.5s timeout). Locally (`launch_stetho.bat` / Docker) it uses FastAPI; on static GitHub Pages it transparently runs the pure-TypeScript Radix-2 FFT `clientEngine.ts` + offline Service Worker (`sw.js`) + `localStorage` persistence.
- **Native Camera & Barcode/QR:** `VideoAudioRecorder.tsx` runs native `BarcodeDetector` (with `@zxing/browser` fallback) on the live rear-camera feed and computes lightweight 64×36 grayscale frame-diff visual wobble alongside 16 kHz WAV audio.

### Validation Transparency
- Bundled models in `backend/models/` are validated on a **120-clip held-out synthetic physics corpus** (prototype pipeline sanity check — details visible in the in-app **Model Card**).
- To evaluate on real factory audio, download the **MIMII Dataset** (`0_dB_fan` / `0_dB_pump`, [Zenodo 3384388](https://zenodo.org/record/3384388)) into `backend/data/mimii/` and run `python train_mimii.py`.

---

## Developer Setup

```bash
# Backend (FastAPI + ML/DSP)
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python train_mimii.py
pytest -v
uvicorn main:app --reload --port 8000

# Frontend (React + TypeScript + Tailwind PWA)
cd frontend
npm install
npm run build   # updates frontend/dist served by FastAPI & GitHub Pages
npm run dev     # optional hot-reload dev server on port 5173
```

---

## License

This project is licensed under the **MIT License** — see [LICENSE](./LICENSE) for details.
