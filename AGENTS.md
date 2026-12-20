# AGENTS.md — Stetho Repository Guide for Coding Agents

> **What is Stetho?**  
> **Stetho** is a 100% on-device, zero-API-key acoustic machine-health diagnostic PWA (Progressive Web App) and FastAPI backend. It lets field technicians and homeowners hold a phone near a running fan, pump, or motor for 5 seconds to catch early mechanical wear (worn bearings, impeller cavitation, rotor unbalance) before a cheap part causes full appliance disposal.

---

## 1. Non-Negotiable Architecture Rules

1. **Zero Cloud API Keys:** Stetho must work **100% offline with zero external API keys**. Do not introduce paid/cloud LLM or vision API dependencies into the core diagnostic flow.
2. **Dual-Runtime Parity (FastAPI + Static GitHub Pages):**
   - When running locally (`launch_stetho.bat` / Docker / `uvicorn`), FastAPI (`backend/main.py`) serves both `/api/*` and the compiled React bundle (`frontend/dist/`).
   - When hosted statically on **GitHub Pages** (`https://zaidansr.github.io/HumCheck/`), `frontend/src/lib/api.ts` detects that `/api/health` is unreachable and seamlessly runs `frontend/src/lib/clientEngine.ts` (pure TypeScript Web Audio DSP + Factory Noise Shield) with bundled WAVs in `frontend/public/samples/`.
   - **Rule:** Keep `frontend/vite.config.ts` at `base: "./"` and keep `frontend/dist/` committed so both `launch_stetho.bat` and GitHub Pages work cleanly.
3. **Physics-Grounded Diagnostics:**
   - Unsupervised ML (`LedoitWolf` Mahalanobis + k-NN cosine, trained strictly on healthy audio) detects *whether* sound is abnormal.
   - Mechanical Physics DSP (4-band Spectral Kurtosis + Hilbert Envelope Spectrum + Crest Factor + Factory Noise Shield) explains *what* is failing.
   - Never fake or hardcode anomaly scores, ROC-AUC metrics, or pre-seeded repair ledger counts (ledger defaults to `0`).
4. **Daylight-White Blue-Collar Mobile UX:**
   - The UI is intentionally **high-contrast light mode** (`#FFFFFF` cards on `#F4F6F8` canvas, `#0F172A` text, `#0284C7` action blue, traffic-light status banners) modeled after Fluke Connect & BlueDriver for sunlight/shop-floor legibility.
   - Full-bleed on phones (`< 640px`), wrapped in a realistic smartphone bezel on PC (`>= 640px`).
   - Keep copy plain-English and glove-friendly (`min-h-[46px]` touch targets).

---

## 2. Repository Map

```text
.
├── AGENTS.md                       # This file
├── README.md                       # User & hackathon documentation
├── LICENSE                         # MIT License (Copyright 2026 zaidansr)
├── launch_stetho.bat               # Windows 1-click launcher (waits for /api/health, opens browser)
├── Dockerfile                      # Single-container FastAPI + frontend/dist deployment
├── .github/workflows/deploy-pages.yml # Auto-deploys frontend/dist to GitHub Pages on push to main
├── backend/
│   ├── main.py                     # FastAPI server + static mount of frontend/dist
│   ├── dsp_engine.py               # Factory Noise Shield + 4-band Kurtosis + Hilbert Envelope + Mel Spec
│   ├── ml_engine.py                # PCEN/Mel/MFCC (or optional AST) + LedoitWolf Mahalanobis + k-NN
│   ├── fault_mapper.py             # Fuses ML + DSP -> status, plain-English diagnosis, Fix-vs-Replace impact
│   ├── generate_synthetic_demo.py  # Physics-based healthy/faulty WAV generator
│   ├── train_mimii.py              # Trains memory banks on MIMII or physics corpus, writes metrics.json
│   ├── test_backend.py             # Pytest suite (7 tests incl. Factory Noise Shield bang stress tests)
│   ├── models/                     # Saved .joblib memory banks + metrics.json
│   └── sample_audio/               # 7 curated demo WAVs + manifest.json
└── frontend/
    ├── index.html                  # Mobile PWA viewport + relative manifest/icon links
    ├── vite.config.ts              # base: "./" + /api proxy to 127.0.0.1:8000
    ├── public/
    │   ├── icon.svg                # Custom twin-'t' + 'o'-receiver stethoscope SVG icon
    │   ├── manifest.json           # Installable PWA manifest
    │   ├── sw.js                   # Offline-first Service Worker
    │   └── samples/                # Mirror of backend/sample_audio/ for static GitHub Pages
    └── src/
        ├── App.tsx                 # 4-tab mobile shell (Listen, Result, Sound Map, Saved) + PC bezel
        ├── lib/
        │   ├── api.ts              # Typed API client with automatic offline clientEngine fallback
        │   ├── clientEngine.ts     # Pure-TS Web Audio DSP + Factory Noise Shield for GitHub Pages
        │   ├── assetStore.ts       # Local Barcode/QR asset history + offline industrial parts catalog
        │   └── wavEncoder.ts       # Browser Float32 PCM -> 16 kHz mono WAV encoder
        └── components/
            ├── StethoLogo.tsx      # Code-designed SVG wordmark (two 't' tubes -> 'o' receiver)
            ├── OnboardingFlow.tsx  # 3-step plain-language onboarding (replayable)
            ├── VideoAudioRecorder.tsx # Rear camera + 16 kHz WAV + live Barcode/QR (@zxing) + wobble
            ├── LiveRecorder.tsx    # Sound-only 5s mic & 2s Room Noise recorder + live waveform
            ├── DiagnosisCard.tsx   # Traffic-light banner, Noise Shield bar, barcode trend, part hint
            ├── WasteImpactCard.tsx # Fix vs. Replace cost + kg e-waste/CO2e + Mark as Repaired
            ├── SpectrogramView.tsx # DPR-aware Mel-Spectrogram with exact Mel-scaled Y-axis ticks
            ├── EnvelopeChart.tsx   # Hilbert Envelope Spectrum (10-300 Hz) + Kurtosis 5.5 threshold bars
            ├── CalibrateModal.tsx  # 15s "Learn My Machine's Normal Sound" bottom sheet
            ├── BenchmarkModal.tsx  # Honest Model Card & validation transparency bottom sheet
            └── InstallAppSheet.tsx # 1-tap Android/Chrome & 2-step iOS Safari PWA install sheet
```

---

## Technical Stuff

### Signal Processing & Factory Noise Shield
- **Sampling & Format:** All audio is normalized to **16 kHz mono float32** (`TARGET_SR = 16000`), DC-removed, padded to `>= 0.5s`, and capped at `15s` for predictable sub-200 ms CPU inference. Browser recordings encode Float32 PCM directly into 16-bit WAV (`frontend/src/lib/wavEncoder.ts`) to avoid cross-browser `MediaRecorder` codec issues.
- **Factory Noise Shield (`apply_factory_noise_shield` in `backend/dsp_engine.py`, mirrored in `applyClientNoiseShield` in `frontend/src/lib/clientEngine.ts`):**
  1. **Ambient Wiener Subtraction (optional 2s Room Noise clip):** `gain = max(0.14, 1 - 1.1 * median(|STFT(ambient)|) / (|STFT(signal)| + 1e-8))`.
  2. **250 ms Frame Gating (4,000 samples/frame):** Rejects one-off bangs (`RMS > 2.35 * median_rms` or `kurtosis > max(6.8, 2.8 * median_kurt)` with elevated RMS) and non-stationary talking (`voice_band_ratio[300..3400 Hz] > 0.66`, `spectral_flux > 1.85 * median_flux`, `RMS > 1.25 * median_rms`), retaining at least the cleanest 35% of frames stitched with 10 ms Hann cross-fades.
  3. **Clipping & Cyclic Verification:** Flags clipping when `> 0.5%` of samples reach `|y| >= 0.985`, and verifies detected Hilbert envelope peaks repeat across both halves of the clean recording within `±3.5 Hz`.
- **Rotating-Machinery DSP:**
  - **4-Band Butterworth SOS Kurtogram:** `0.2–1k`, `1–2.5k`, `2.5–5k`, `5–8k Hz` (`order=4`, `sosfiltfilt`, Pearson kurtosis `fisher=False`, fault line = `5.5`).
  - **Hilbert Envelope Spectrum:** `scipy.signal.hilbert()` on the highest-kurtosis non-silent band → `abs()` → subtract mean → Hann window → `rfft` sliced to `5–300 Hz` with peak detection in `10–300 Hz`.
  - **Time/Frequency Stats:** Crest Factor (`peak / RMS`), Welch PSD HF (`>2.5 kHz`) & LF (`20–250 Hz`) ratios, Wiener spectral flatness, and 64-band Log-Mel Spectrogram downsampled to `<= 128` columns.

### Unsupervised ML & Score Fusion
- **Feature Extractor (`AcousticEmbedder` in `backend/ml_engine.py`):** Default CPU backbone concatenates 32-band Log-Mel (mean/std), 32-band PCEN (mean/p90), 13 MFCCs + Delta (mean/std), 7-band Spectral Contrast (mean/std), and 10 spectral-shape/ZCR/peak features. Optional `USE_AST_BACKBONE=true` swaps in mean-pooled `MIT/ast-finetuned-audioset-10-10-0.4593`.
- **Anomaly Scorer (`NormalMemoryBank`):** `StandardScaler` → `PCA` (up to 32 dims) → `LedoitWolf` shrinkage Mahalanobis distance (65%) + L2-normalized k-NN cosine distance (35%), mapped via leave-one-out p95 calibration to a `0–100` ML anomaly score.
- **Fault Fusion (`backend/fault_mapper.py`):** `anomaly_score = 0.70 * ml_anomaly + 0.30 * physics_score`; `health_score = 100 - anomaly_score`; thresholds: `< 40` `HEALTHY`, `40–69.9` `EARLY_WARNING`, `>= 70` `CRITICAL_FAULT`.

### Frontend Runtime, PWA & On-Device Vision
- **Automatic Backend Fallback (`frontend/src/lib/api.ts`):** Probes `/api/health` once with a 1.5s `AbortController` timeout. If unreachable (GitHub Pages / offline), routes all calls to `clientEngine.ts` (in-browser Cooley-Tukey Radix-2 FFT + Web Audio `decodeAudioData` + `localStorage` ledger/profiles).
- **Camera, Barcode/QR & Wobble (`VideoAudioRecorder.tsx`, `assetStore.ts`):** Uses native `BarcodeDetector` with `@zxing/browser` canvas fallback every 450 ms, tracks 64×36 luminance frame-diff wobble (`0–100`), and persists scanned asset health trends in `localStorage` (`stetho_barcode_assets_v1`).
- **Offline PWA (`sw.js`, `manifest.json`):** Network-first caching for static assets (skipping `/api/*`), relative `./` paths for subpath hosting (`/HumCheck/` or `/Stetho/`), and `beforeinstallprompt` + iOS Safari install sheet (`InstallAppSheet.tsx`).

---

## 3. Verification Commands (Windows PowerShell)

> Note: On Windows PowerShell with restricted script execution policy, invoke `npm.cmd` (not `npm`).

```powershell
# 1. Run backend unit, DSP, Factory Noise Shield, and API tests (must pass 7/7)
cd backend
.\.venv\Scripts\pytest.exe -v

# 2. Type-check and rebuild the static PWA bundle (also served by FastAPI & GitHub Pages)
cd ..\frontend
npm.cmd run build

# 3. Smoke-check unified FastAPI server serving both UI and API
cd ..\backend
.\.venv\Scripts\python.exe -c "from fastapi.testclient import TestClient; from main import app; c = TestClient(app); print('UI:', c.get('/').status_code, 'API:', c.get('/api/health').status_code)"
```

---

## 4. Conventions & Pitfalls to Watch

- **Never enable browser `noiseSuppression: true` on mic capture** — browser speech suppressors delete steady motor hum and keep voices. Stetho deliberately captures raw audio (`echoCancellation: false, noiseSuppression: false, autoGainControl: false`) and applies its own **Factory Noise Shield** (rejecting voices & one-off bangs while preserving mechanical harmonics/impacts).
- **Keep `frontend/public/samples/` synced with `backend/sample_audio/`** whenever sample WAVs or `manifest.json` change.
- **Clean test artifacts:** `test_api_calibrate_custom_machine` writes to `backend/data/custom_profiles.json` and `backend/models/custom/`; remove those before committing if you run pytest locally.
- **GitHub Pages note:** The GitHub repo is currently hosted at `zaidansr/HumCheck` (`https://zaidansr.github.io/HumCheck/`). Because `vite.config.ts` uses `base: "./"`, renaming the GitHub repository to `zaidansr/Stetho` later requires zero code changes (only updating the link in `README.md`).
