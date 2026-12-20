# HumCheck — Video + Sound Multimodal Diagnostic Plan

> **Goal:** Upgrade HumCheck from audio-only listening to **5-second Video + Sound capture** that automatically identifies the machine/product, spots visible wear, and pinpoints the likely failing internal part — while keeping the existing **daylight-white mobile PWA**, **offline GitHub Pages support**, and **physics-grounded DSP accuracy** 100% intact.

---

## 1. Core Architectural Principle: "Physics Ear + Vision Brain"

Never let a Vision LLM guess a mechanical fault from compressed video alone. Instead, split responsibility strictly:

1. **The Ground-Truth Ear (Existing DSP + Unsupervised ML):**
   - Measures hard acoustic facts: `status` (`HEALTHY` / `EARLY_WARNING` / `CRITICAL_FAULT`), `health_score`, `dominant_resonance_band_hz`, `max_spectral_kurtosis`, `crest_factor`, `envelope_peaks_hz`, and HF/LF energy ratios.
   - **Authoritative on fault severity:** Vision cannot override a `HEALTHY` DSP reading into a fake fault, and must anchor every fault explanation to the measured acoustic signature.
2. **The Eyes & Parts Brain (Gemini 2.5 Flash Vision — Structured JSON):**
   - Receives **3 crisp JPEG keyframes** (`0.5s`, `2.5s`, `4.5s`) + the **structured DSP JSON**.
   - Identifies the **product, brand/model (if nameplate is visible), and machine category**, spots visible external clues (rust dust, grease streaks, shaft wobble, clogged grille, water leak, loose shroud), and maps *(Product + DSP signature)* → **exact likely failing internal part**, **realistic DIY part cost**, **unit weight / replacement cost**, and **product-specific inspection steps**.
3. **Offline & Error Resilience (Zero-Breakage Guarantee):**
   - If the user is offline, denies camera access, has no Vision API key configured, or the Vision API times out (`> 8s`), HumCheck **seamlessly completes the scan using Audio DSP alone** — never crashing or blocking a technician in the field.

---

## 2. The Capture Breakthrough (Works on iOS Safari, Android Chrome & PC)

A common failure mode in mobile web apps is recording `.webm`/`.mp4` video via `MediaRecorder` (broken/inconsistent codecs on iOS Safari, huge 10–20 MB uploads, slow server ffmpeg decoding).

**Rock-Solid Browser Capture Strategy (`VideoAudioRecorder.tsx`):**
- Make **one** `navigator.mediaDevices.getUserMedia()` call with:
  ```ts
  {
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
  }
  ```
- During the 5-second recording:
  1. **Audio Track:** Captured simultaneously as uncompressed **16 kHz mono PCM WAV** via `AudioContext` (reusing our proven `wavEncoder.ts` — ~160 KB, zero codec bugs on iPhone or Android).
  2. **Video Keyframes:** An offscreen `<canvas>` grabs **3 sharp JPEG frames** (`<= 768px` wide, `quality: 0.78`, ~40 KB each) directly from the live `<video>` preview at `0.5s`, `2.5s`, and `4.5s`.
  3. **On-Device Visual Wobble Metric:** Computes lightweight frame-to-frame luminance delta on 64×36 thumbnails during capture to detect coarse visible shaking even offline.
- **Total payload:** `~160 KB WAV + ~120 KB (3 JPEGs) = < 300 KB` (uploads and runs in **~2–3 seconds** on cellular!).
- **Uploaded Video Files (`.mp4` / `.mov` / `.webm`):**
  - *FastAPI mode:* `imageio-ffmpeg` extracts 16 kHz WAV + 3 keyframes.
  - *GitHub Pages mode:* HTML5 `<video>` seeks to 15%, 50%, 85% to snapshot 3 JPEG frames, while `AudioContext.decodeAudioData()` extracts the audio track.

---

## 3. Strict Vision Output Contract & Anti-Hallucination Guardrails

Both the FastAPI backend (`backend/vision_engine.py`) and the GitHub Pages client (`frontend/src/lib/visionClient.ts`) call **Gemini 2.5 Flash** (`responseMimeType: "application/json"`) with a locked schema:

```json
{
  "product": {
    "name": "Box / Exhaust Fan (12-inch)",
    "brand_model": "Dayton 1TDN7 (or Unknown)",
    "machine_category": "fan",
    "nameplate_text": "115V 60Hz 1550 RPM",
    "confidence": "High"
  },
  "visual_clues": [
    "Dust buildup along intake grille",
    "Light brown rust residue near center motor hub"
  ],
  "internal_part_diagnosis": {
    "likely_failed_part": "Front Motor Sleeve Bushing / 608ZZ Ball Bearing",
    "part_location": "Center rotor shaft behind fan hub",
    "why_this_part": "Repeating 42.5 Hz impacts in the 2.5–5 kHz band match dry bearing raceway chatter on this motor style.",
    "diy_part_cost_usd": 14,
    "unit_replacement_usd": 185,
    "unit_weight_kg": 6.5,
    "embodied_co2_kg": 22.0
  },
  "tailored_steps": [
    "Unplug the fan and remove the 4 front grille clips.",
    "Pull the blade off the shaft and spin the motor spindle by hand to feel for grit or play.",
    "Replace the worn 608ZZ bearing or oil the bronze sleeve bushing before the stator overheats."
  ]
}
```

### Hard Guardrails
1. **Severity Lock:** The prompt explicitly passes `DSP_STATUS`. If `DSP_STATUS == "HEALTHY"`, the model is instructed to return `likely_failed_part: "None — operating normally"` and only report product ID + preventive visual checks.
2. **Numeric Clamping:** Backend/client clamps `diy_part_cost_usd` (`0–500`), `unit_replacement_usd` (`15–10000`), and `unit_weight_kg` (`0.5–250`) so bad JSON can never break the Fix-vs-Replace math.
3. **8-Second Timeout + Silent Fallback:** If Vision fails, times out, or lacks an API key, the response cleanly sets `vision: null` and renders the standard audio-only diagnosis with the captured snapshot thumbnail.

---

## 4. Security & Deployment (GitHub Pages + Local FastAPI)

Never hardcode or commit an API key into `frontend/dist` or GitHub!

| Mode | Where the Vision API Key Lives | User Experience |
|---|---|---|
| **Local / Docker / Hosted FastAPI** | `GEMINI_API_KEY` environment variable on the server (`POST /api/analyze-multimodal`) | Zero setup for the user — works immediately out of the box. |
| **Static GitHub Pages (`zaidansr.github.io/HumCheck`)** | Optional user-provided Gemini API key saved locally in `localStorage` (`humcheck_vision_key`) via the **Saved** tab (or optional lightweight Cloudflare Worker proxy later). | Works 100% offline with Audio DSP out of the box; adding a free Gemini key unlocks full Video Product & Part ID on any phone. |

---

## 5. Blue-Collar Mobile UI Updates (Daylight-White Theme)

### `Listen` Tab
- Clean 2-button mode switch at the top of the card:
  - **`Video + Sound`** *(default — opens rear camera viewfinder inside the card with a subtle `"Point at machine or label"` guide + big blue **"Tap to Record (5s)"** button + live waveform strip)*
  - **`Sound Only`** *(existing mic-only recorder for dark spaces or audio-only checks)*
- Machine type pills (`Fan / AC`, `Pump`, `Motor`) become **"Auto-detected from video"** when in Video + Sound mode (still manually overridable in 1 tap).
- Upload button accepts both audio (`.wav`, `.mp3`) and video (`.mp4`, `.mov`, `.webm`).

### `Result` Tab
- **New compact "Machine Identified" card** at the top of the Result screen (shown whenever video frames were captured):
  - Thumbnail snapshot from the video
  - Identified Product & Brand/Model badge
  - **"Likely Part Inside:"** bold callout (`e.g., Motor Shaft Bearing · ~$14 DIY`)
  - Bullet list of **Visible Clues** (if any spotted)
- **Fix vs. Replace card** automatically uses the Vision-estimated unit weight, replacement cost, and DIY part cost for that specific product (e.g., a `$35 / 3 kg` desk fan is no longer priced like a `$320 / 14.5 kg` HVAC blower!).

### `Saved` Tab
- Adds a simple **"Camera AI Key (Optional)"** row for GitHub Pages users to paste/clear their Gemini API key (with a direct link to Google AI Studio's free key page).

---

## 6. Phased Execution & Verification Plan

| Phase | Files | Verification Gate |
|---|---|---|
| **Phase 1: Capture Component** | New `frontend/src/components/VideoAudioRecorder.tsx` | Records 5s rear-camera video + 16 kHz WAV + 3 JPEGs (`< 300 KB` total) on Chrome/Edge/Safari; gracefully falls back to audio-only if camera permission is denied. |
| **Phase 2: Vision Engine (Backend + Client)** | New `backend/vision_engine.py`, update `backend/main.py` (`POST /api/analyze-multimodal`), new `frontend/src/lib/visionClient.ts`, update `frontend/src/lib/api.ts` | Unit tests verify JSON schema validation, severity lock on `HEALTHY` clips, numeric clamping, and clean fallback when `GEMINI_API_KEY` is unset or times out. |
| **Phase 3: Mobile UI Integration** | Update `frontend/src/App.tsx`, `DiagnosisCard.tsx`, `WasteImpactCard.tsx`, `OnboardingFlow.tsx` | `tsc -b && vite build` passes with 0 errors; daylight-white layout stays crisp inside the 392px phone frame with no overflow. |
| **Phase 4: End-to-End Field Test & Deploy** | `backend/test_backend.py`, rebuild `frontend/dist`, push to `main` | Test live on a real fan/appliance (point camera at unit + nameplate → verify product ID + audio diagnosis + Fix-vs-Replace update); verify GitHub Pages auto-deploys cleanly. |
