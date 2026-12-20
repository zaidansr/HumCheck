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
