# Stetho — Hear It Early. Fix It Small. Waste Less.

> **100% on-device, zero-API-key acoustic stethoscope PWA** for household appliances, HVAC blowers, water pumps, and factory motors — built for **Arbiter Hacks V1** (*Rethinking Waste* & *Best ML Usage*).

[![License: MIT](https://img.shields.io/badge/License-MIT-0284C7.svg)](./LICENSE)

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

## Dual-Engine Architecture

> **Unsupervised ML decides *whether* the machine sounds abnormal (trained strictly on healthy audio). Mechanical Physics DSP explains *what* is failing.**

1. **Engine A — Unsupervised Audio ML (`backend/ml_engine.py`):**
   - PCEN + Log-Mel + MFCC/Delta + Spectral Contrast embeddings (or optional frozen `MIT/ast-finetuned-audioset-10-10-0.4593` via `USE_AST_BACKBONE=true`).
   - Shrinkage-regularized **LedoitWolf Mahalanobis** + **k-NN cosine** normal memory bank.
2. **Engine B — Mechanical Physics DSP (`backend/dsp_engine.py` & `frontend/src/lib/clientEngine.ts`):**
   - **Factory Noise Shield** (frame gating + optional ambient Wiener subtraction + split-half cyclic check).
   - **4-Band Butterworth Spectral Kurtosis** (`0.2–1k`, `1–2.5k`, `2.5–5k`, `5–8k Hz`).
   - **Hilbert Envelope Spectrum (10–300 Hz)** to expose repeating bearing/blade impacts.
   - **64-Band Log-Mel Spectrogram** with Mel-accurate frequency ticks.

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
