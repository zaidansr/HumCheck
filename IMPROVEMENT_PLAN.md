# HumCheck — Hackathon Polish & Improvement Plan (Neon + Astra + Opus)

> **Scope:** Strictly **no new features**. Every item below refines the existing GUI, judging credibility, presentation flow, and zero-command launch experience for **Arbiter Hacks V1** (*Rethinking Waste* — 35 pts, *Technical Execution / Best ML Usage* — 25 pts, *Feasibility* — 20 pts, *Presentation & Demo Clarity* — 20 pts).

---

## 1. Three-Model Discussion Summary

| Perspective | Core Diagnosis | Sharpest Catch |
|---|---|---|
| **Astra** (`gpt-6.3-astra`) | HumCheck has a winning hackathon story buried inside a dense engineering console. Everything should serve the moment a judge hears a fault, sees the proof, and connects a $14 repair to avoiding landfill waste. | `launch_humcheck.bat` opens the browser *before* Uvicorn finishes starting; `git ls-files` shows app code & models aren't committed yet; Mel-spectrogram frequency labels don't match the Mel scale. |
| **Opus** (`claude-opus-5-5`) | Fails the 5-second test: opens on 4 empty dashed boxes while the 1-click demo clips sit at the bottom of a scroll box. `AUC 1.00` in the header and hardcoded `198.5 kg` seed data are credibility traps for technical judges. | Profile selector does nothing for sample clips (`runSampleAnalysis` overrides it); "Unbalanced Desk Fan" is priced as a $320 / 14.5 kg HVAC blower; fixed 720×220 spectrogram canvas blurs and stretches text on HiDPI displays. |
| **Neon** (`gemini-4-neon`) | The underlying dual-engine stack (unsupervised Mahalanobis + k-NN ML paired with Hilbert Envelope + Fast Kurtogram DSP) is already strong. The gap is **framing, hierarchy, and zero-friction entry** — judges shouldn't see terminals, blank states, or inflated numbers. | Auto-load a pre-analyzed sample on first paint so there is zero empty state; unify production serving through FastAPI (`main.py`) + a health-polling launcher + a single-container HTTPS link so no one ever types a command. |

### Where We Reconciled Differences
- **First-load screen:** Astra favored one clean guided empty state; Opus proposed either collapsing empty panels or auto-running a clip. **Agreed Plan:** **Auto-run `worn_bearing_fan` on initial load** so the very first frame shows a live Health Gauge, glowing Mel-Spectrogram, 42.5 Hz Hilbert peak, and e-waste impact — zero blank boxes.
- **Live microphone demo:** Astra warned noisy judging rooms make live mic risky; Opus highlighted that uncalibrated live mic against synthetic baselines causes false positives. **Agreed Plan:** Keep the **60-second primary pitch on the matched Fan A/B clips**; reserve live mic strictly for **Q&A using the existing "Calibrate My Machine" flow** (2 normal clips → tape a coin to a blade → live Rotor Unbalance).

---

## 2. Effortless Opening & Zero-Command Launch (Highest Priority)

Running terminal commands to open a hackathon demo is a dealbreaker for both presenters and judges. FastAPI already mounts `frontend/dist` at `/` (`backend/main.py:346-349`), so **Node/Vite is not needed to run the demo**.

### A. Local One-Click Launch (For the Presenter)
1. **Commit the built frontend (`frontend/dist`) and trained models (`backend/models/*.joblib`, `metrics.json`)** — remove `frontend/dist/` from `.gitignore` so a fresh clone runs with zero Node/npm steps.
2. **Fix `launch_humcheck.bat` (and create a Desktop shortcut named `HumCheck`):**
   - Check if `http://127.0.0.1:8000/api/health` is already up; if so, just open the browser immediately (reusing the running instance).
   - Otherwise, auto-create `.venv` and install `requirements.txt` only if missing, start Uvicorn, **poll `/api/health` until HTTP 200**, and *only then* open `http://127.0.0.1:8000`.
   - Eliminates the connection-refused / red error banner race condition.
3. **Add graceful startup retry in `frontend/src/App.tsx`:** Retry `loadInitialData()` with short backoff (e.g., 5 attempts × 800 ms) showing a calm `"Starting acoustic engine…"` state instead of immediately flashing a red error banner.
4. **Retire `start.ps1` from user-facing docs** (keep it strictly for local frontend dev if needed) and put **Double-click `launch_humcheck.bat`** at the top of `README.md`.

### B. One-Click Public HTTPS Link (For Judges)
1. **Single-container deployment** (one `Dockerfile` running FastAPI + compiled `frontend/dist` on Hugging Face Spaces or Render).
   - Gives judges **one HTTPS URL** to click — zero install, zero commands.
   - **HTTPS is mandatory** for `navigator.mediaDevices.getUserMedia` (browsers block live mic on non-localhost HTTP/LAN IPs).
2. Put **`▶ Live Demo URL`** and a 60-second demo GIF/video at the very top of `README.md`, moving developer setup instructions below the fold.
3. **Commit all tracked source & assets to Git** before deploying (`git ls-files` currently only tracks `.gitattributes`, `LICENSE`, and `README.md`).

---

## 3. GUI & Visual Hierarchy Polish (No New Features)

### A. Pass the 5-Second Test (`frontend/src/App.tsx`)
- **Reorder the left control column:**
  1. **Quick-Test Clips first** (no tiny 260px scroll trap), grouped as **paired Healthy ↔ Faulty A/B rows** (e.g., *Industrial Fan: Healthy ↔ Worn Bearing*, *Water Pump: Healthy ↔ Cavitating*, *Motor: Healthy ↔ Spalling Bearing*).
  2. **"Test Your Own Audio" section below**, containing the **Machine Profile selector**, **Record Live (5s)**, and **Upload Dropzone** — fixing the current confusion where selecting a profile does nothing when clicking a sample clip.
- **Remove answer-revealing `OK` / `FAULT` badges** from sample buttons before scanning. Show a subtle `"Matches expected ✓"` confirmation only *after* analysis runs.
- **Clear stale results while loading** so the previous diagnosis and e-waste numbers don't linger beside a spinning loader.
- **Tighten header hierarchy:** Stronger product title + plain-English promise (*"Hear the fault. Save the machine."*), subordinate utility buttons (`Calibrate`, `Model Card`).

### B. Make the Hero Outcomes Dominate (`DiagnosisCard.tsx`, `WasteImpactCard.tsx`)
- **Make 3 things unmistakable from across a room (28–36px):**
  1. **Status & Suspected Fault** (e.g., `CRITICAL FAULT — Worn Bearing`)
  2. **Acoustic Health Indicator** (larger gauge, clean typography)
  3. **Potential E-Waste Avoided (`14.5 kg`)** + Repair (`$14`) vs. Replace (`$320`) — *Rethinking Waste* is 35% of the score, so `14.5 kg` should not be `text-base` in a narrow side column.
- **Move the inline audio player next to the Diagnosis** (instead of buried at the bottom of the spectrogram card) so judges can immediately press Play and *hear* the fault they are reading about.
- **Plain English first:**
  - Change loading copy from `"RUNNING UNSUPERVISED ML MEMORY BANK + HILBERT ENVELOPE DSP..."` → `"Listening for bearing wear, imbalance, and cavitation…"`.
  - Start `plain_english_summary` (`backend/fault_mapper.py`) with the human explanation first; keep `Mahalanobis distance 6.33 vs p95` in the telemetry strip below.

### C. Projector-Ready Typography & Semantic Color
- **Minimum font size: 12px** across the entire app (eliminate the 9–11px `text-[10px] font-mono text-slate-500 uppercase` pattern).
- **Use Inter (sentence case) for labels** and reserve **JetBrains Mono strictly for numeric measurements**. Lift muted text from `slate-500` → `slate-400`/`slate-300`.
- **Discipline color meaning:** Reserve **emerald / amber / red** strictly for machine health status. Use neutral slate + spectral cyan (`#38BDF8`) for everything else (remove decorative amber/emerald icons on neutral buttons and headers).

### D. Chart Accuracy & Craft (`SpectrogramView.tsx`, `EnvelopeChart.tsx`)
- **Fix Mel-Spectrogram Y-axis ticks:** Position `8 kHz`, `4 kHz`, `2 kHz`, `1 kHz`, `20 Hz` using the existing `hzToMelRow()` helper instead of evenly spaced flex items (currently `1 kHz` is drawn ~10% too low).
- **Fix HiDPI canvas blur & stretched overlay text:** Size the spectrogram canvas using `ResizeObserver` + `window.devicePixelRatio`, or render the `"ANOMALY BAND"` badge as crisp HTML overlay text rather than stretched canvas pixels.
- **Add a vertical `5.5` fault-threshold marker** on the Spectral Kurtosis bars so `"Fault > 5.5"` is visually grounded.
- **Hide empty chart scaffolding** before data is available (already solved if `worn_bearing_fan` auto-loads).

---

## 4. Hackathon Judging & Credibility Tightening

### A. Eliminate the `AUC 1.00` Credibility Trap
- **Remove `AUC 1.00` from the top header** (`App.tsx:203-215`); rename the button to **`Model Card`**.
- **Be explicitly honest in `BenchmarkModal.tsx`:**
  - Display `dataset_source` prominently and label the `1.00` result as:
    > **Synthetic Physics Validation · 120 held-out clips**  
    > Verifies pipeline separation on simulated bearing, cavitation, and unbalance faults. Real-world field accuracy is not claimed from synthetic data.
  - Drop 4-decimal precision (`1.0000` → `1.00`) and clarify that `79 ms` is backend model inference time.
- **Optional high-leverage upgrade (using existing `train_mimii.py`, zero new features):** Run `train_mimii.py` on real MIMII `0_dB_fan` and `0_dB_pump` WAVs before submission. An honest **~0.82–0.90 ROC-AUC on real industrial audio** is far more persuasive for *Best ML Usage* than `1.00` on synthetic clips.

### B. Defensible E-Waste Math & Honest Ledger
- **Start the Community Ledger at `0`** (`backend/main.py:86-112`) instead of hardcoded `12 repairs / 198.5 kg / $4,210`. Let the live demo click `"Log Repair Prevented"` to increment it authentically from `0 → 1`.
- **Fix the Desk Fan mismatch:** Either rename `"Unbalanced Desk Fan"` in `backend/sample_audio/manifest.json` to `"Unbalanced HVAC Blower"` to match the `$320 / 14.5 kg` fan profile, or align the sample's profile mass/cost so judges don't catch a $320 desk fan.
- **Use defensible, transparent phrasing across UI & README:**
  - `E-waste prevented` → **`Potential e-waste avoided (if repaired)`**
  - `CO₂e prevented` → **`Est. embodied CO₂e avoided`**
  - `Community Ledger` → **`Logged Repair Estimates`**
  - `Health Score` → **`Acoustic Health Indicator`**
  - Note clearly that repair estimates cover **DIY parts cost** (excluding shop labor) and cite concrete appliance mass / embodied carbon sources in `README.md` + a small card footnote.

### C. Clarify the "Best ML Usage" Story
State the dual-engine division of labor explicitly in the UI (`BenchmarkModal.tsx`) and pitch:
> **"Unsupervised ML decides *whether* the machine is abnormal (trained only on healthy audio — zero failure labels needed). Mechanical Physics DSP explains *what* is failing."**

---

## 5. Ranked Execution Plan (By Impact ÷ Effort)

| Priority | Workstream | Primary Files | Effort |
|---|---|---|---|
| **P0** | **Zero-Command Launch & Repo Hygiene:** Commit source + `frontend/dist` + models; fix `launch_humcheck.bat` to reuse running server & poll `/api/health` before opening browser; add startup retry in `App.tsx`; update top of `README.md`. | `launch_humcheck.bat`, `.gitignore`, `frontend/src/App.tsx`, `README.md` | Small |
| **P1** | **Credibility & Judging Pass:** Remove `AUC 1.00` from header (`Model Card`), display `dataset_source` + synthetic disclaimer in `BenchmarkModal.tsx`, zero out hardcoded ledger seed in `main.py`, fix Desk Fan mass/cost mismatch, tighten e-waste wording + plain-English summaries. | `App.tsx`, `BenchmarkModal.tsx`, `WasteImpactCard.tsx`, `main.py`, `fault_mapper.py`, `manifest.json` | Small |
| **P2** | **First-5-Seconds Layout & Hero Hierarchy:** Auto-load `worn_bearing_fan` on open, move paired Quick-Test clips to top of left column, scope profile picker to Record/Upload, remove pre-scan `OK`/`FAULT` badges, enlarge Fault + Health + `kg` avoided, move audio player next to Diagnosis. | `App.tsx`, `DiagnosisCard.tsx`, `WasteImpactCard.tsx` | Medium |
| **P3** | **Projector Legibility & Chart Accuracy:** 12px minimum font size, sentence-case Inter labels, status-only semantic colors, Mel-accurate Y-axis ticks via `hzToMelRow()`, DPR-aware spectrogram canvas + HTML overlay badge, `5.5` kurtosis threshold line. | `SpectrogramView.tsx`, `EnvelopeChart.tsx`, `DiagnosisCard.tsx`, `WasteImpactCard.tsx`, `App.tsx` | Small–Med |
| **P4** | **Hosted Public HTTPS Link:** Single `Dockerfile` (FastAPI + `frontend/dist`) deployed to Hugging Face Spaces or Render so judges click one HTTPS link (with live mic working), linked at the top of `README.md`. | `Dockerfile`, `README.md` | Medium |

---

## 6. Tight 60-Second Hackathon Demo Script (Existing Product Only)

1. **0–8s (Problem):** *"A $14 worn bearing sends a $320 blower to landfill because nobody hears it early."*
2. **8–18s (Baseline):** Click **Healthy Industrial Fan** → green `HEALTHY`, smooth spectrogram, flat envelope.
3. **18–33s (Fault + Audio):** Click **Worn Bearing Fan** → instant crimson `CRITICAL FAULT`, press **Play** so judges hear the mechanical chatter.
4. **33–43s (Proof):** Point to the **2.5–5 kHz red resonance band** on the Mel-Spectrogram and the **42.5 Hz peak** on the Hilbert Envelope Spectrum.
5. **43–53s (Waste Impact):** Point to **`14.5 kg` potential e-waste avoided** and **`$14` bearing vs. `$320` replacement**; click **Log Repair Prevented** to increment the live ledger from `0 → 1`.
6. **53–60s (ML Credibility):** Open **Model Card** — *"Normal-only unsupervised ML detects any anomaly; physics DSP explains why."*
7. **Q&A Closer (If asked about real hardware):** Open **Calibrate My Machine**, capture 2 clips of a real desk fan, tape a coin to a blade, scan → live **Rotor Unbalance** alert.
