# HumCheck — Hear the Fault. Save the Machine.

> **Zero-hardware acoustic stethoscope & e-waste prevention web app** built for **Arbiter Hacks V1** (*Rethinking Waste* — 35 pts, *Best ML Usage*).

---

## Try HumCheck (Zero Commands)

### Option 1 — Open on Your Phone (GitHub Pages PWA)
Open **https://zaidansr.github.io/HumCheck/** on your phone (or PC) and tap **Get App** to add HumCheck straight to your Home Screen — works over HTTPS with your phone's microphone and runs offline in the shop.

### Option 2 — Double-Click on Windows
Double-click **`launch_humcheck.bat`** in the repo folder.
- Reuses an already-running HumCheck server if open.
- Otherwise starts the unified FastAPI + compiled React server, waits until `/api/health` is ready, and opens **`http://127.0.0.1:8000`** automatically — no terminal commands, no Node/Vite needed.

### Option 2 — Hosted HTTPS Link (Single Container)
Deploy the included [`Dockerfile`](./Dockerfile) directly to **Hugging Face Spaces (Docker)** or **Render** for a single public **HTTPS** URL (HTTPS enables live smartphone/laptop microphone capture for judges):
```bash
docker build -t humcheck .
docker run -p 7860:7860 humcheck
```

---

## Rethinking Waste — Theme Track Impact

Millions of household appliances, HVAC blowers, washing-machine pumps, and electric motors are discarded years before end-of-life because a cheap **$10–$25 wear part** (worn ball bearing, dry sleeve bushing, unbalanced blade, loose mount, or cavitating impeller) produces subtle abnormal noise weeks before catastrophic motor seizure.

**HumCheck** lets anyone listen with a phone or laptop mic, catch early mechanical wear in under a second, inspect the acoustic proof, and see the **potential e-waste avoided** and **DIY repair vs. replacement savings** before throwing the machine away.

### Transparent Assumptions & Citations
- **Appliance Mass & Embodied CO₂e Estimates:** Based on typical residential HVAC blower (~14.5 kg / $320), washer/utility pump (~22.0 kg / $480), and rotating motor (~18.0 kg / $390) lifecycle ranges from the **UN Global E-Waste Monitor** and **US EPA Sustainable Materials Management** electronics mass factors.
- **Repair Costs:** Reflect DIY replacement part costs ($10–$22 for standard 608ZZ/6203 bearings, shaft seals, or mount hardware), excluding professional shop labor.
- **Honest Ledger:** The self-reported repair estimate ledger starts at **0** and increments live only when a user clicks **Log Repair Prevented**.

---

## Dual-Engine Architecture (Best ML Usage)

> **Unsupervised ML decides *whether* the machine is abnormal (trained only on healthy audio — zero failure labels needed). Mechanical Physics DSP explains *what* is failing.**

1. **Engine A — Unsupervised Audio ML (`backend/ml_engine.py`):**
   - Extracts noise-robust **PCEN + Log-Mel + MFCC/Delta + Spectral Contrast** embeddings (or optional frozen `MIT/ast-finetuned-audioset-10-10-0.4593` via `USE_AST_BACKBONE=true`).
   - Fits a **LedoitWolf shrinkage Mahalanobis** + **k-NN cosine** normal memory bank strictly on healthy recordings, enabling instant 15-second **"Calibrate My Machine"** custom baselines.
2. **Engine B — Mechanical Physics DSP (`backend/dsp_engine.py`):**
   - **4-Band Butterworth Spectral Kurtosis** (`0.2–1k`, `1–2.5k`, `2.5–5k`, `5–8k Hz`) isolates structural resonance bands.
   - **Hilbert Envelope Spectrum (10–300 Hz)** exposes repeating mechanical impact frequencies (bearing BPFO/BPFI, blade rub, cavitation) in plain English.

### Validation Transparency
- Bundled models in `backend/models/` are validated on a **120-clip held-out synthetic physics corpus** (prototype pipeline sanity check — real-world field accuracy is not claimed from synthetic data; details visible in the in-app **Model Card**).
- To evaluate on real factory audio, download the **MIMII Dataset** (`0_dB_fan` / `0_dB_pump`, [Zenodo 3384388](https://zenodo.org/record/3384388)) into `backend/data/mimii/` and run `python train_mimii.py`.

---

## Developer Setup (Optional)

```bash
# Backend
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python train_mimii.py
pytest -v
uvicorn main:app --reload --port 8000

# Frontend (only needed when editing React UI)
cd frontend
npm install
npm run build   # updates frontend/dist served by FastAPI
npm run dev     # optional hot-reload dev server on port 5173
```
