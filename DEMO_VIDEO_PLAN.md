# Stetho — Hackathon Demo Video Plan

**Runtime:** 2:20 · **Theme:** Rethinking Waste · **Award Target:** Best ML Usage  
**Core Message:** Put a veteran mechanic’s ear in every technician’s pocket.

---

## 1. Storyboard & Voiceover

| Time | Visual | On-Screen Text / Action | Spoken Line / Voiceover |
|---|---|---|---|
| **0:00–0:14** | Wide sweeping shot of a massive **landfill** piled with discarded appliances & motors → smash-cut to a tiny **$14 bearing** sitting in someone’s palm. | **62M tonnes** e-waste/yr · **$62B** materials lost · **Only 22.3% recycled** *(UN Global E-Waste Monitor 2024)*<br>**$1.4T/yr** unplanned equipment downtime *(Siemens)* | “Every year, the world dumps sixty-two million tonnes of e-waste into landfills — throwing away sixty-two billion dollars in raw materials, with less than a quarter recycled. And unplanned equipment breakdowns cost global industry one-point-four trillion dollars a year. Often, all because of a fourteen-dollar worn bearing.” |
| **0:14–0:27** | Split screen: enterprise bolted vibration sensors (**Augury**, **OtoSense**) vs. an illustrative 100-machine grid (15 lit up, 85 dark). | **Augury ($1B+)** & **OtoSense by Analog Devices** → mounted enterprise sensors only.<br>**Stetho** → any phone mic, $0 hardware. | “Billion-dollar platforms like Augury and Analog Devices’ OtoSense proved acoustic AI works — but they require bolted enterprise sensors. That leaves most secondary factory motors, small shops, and everyday appliances running until they die.” |
| **0:27–0:37** | Veteran mechanic walks past a running motor, pauses and listens. | Kill music for 2 full seconds. Amplify the bearing rattle. | “An experienced mechanic can walk past a motor and say, ‘That bearing’s going bad’ — just from the sound. What if every technician had that ear?” |
| **0:37–0:46** | Stetho on phone home screen. | Tap **Get App** → open installed PWA → toggle airplane mode → flash 3-step onboarding. | “Meet Stetho. A veteran mechanic’s ear on any phone or laptop mic. Zero extra hardware. Works completely offline. Zero API keys.” |
| **0:46–0:55** | **Listen** tab close-up. | Play **Healthy**, then **Faulty** example clips. | “Hear the difference? A healthy motor hums smoothly. A worn bearing adds tiny, repeating impacts.” |
| **0:55–1:12** | Tech walks up to a running fan/motor in a noisy room. | Tap **Capture Room Noise (2s)** → tap **Camera + Sound (5s)** → scan barcode asset tag → show live shake check. | “In a real shop, grab two seconds of room noise, scan the machine’s barcode tag, and record for five seconds. Stetho checks for camera shake too.” |
| **1:12–1:22** | Coworker talks + tool clanks during scan. | Zoom into **Factory Noise Shield** bar (`% clean · Filtered Xs of bangs/voice`). | “Factories are loud. Our Factory Noise Shield automatically filters out talking and dropped tools, then shows how much clean signal remains.” |
| **1:22–1:34** | **Result** screen fills frame. | Show **STOP & CHECK**, Health score, offline bearing part hint (`608ZZ / 6203-2RS`), and **What to check next**. | “Right away, Stetho flags the fault, points to the likely bearing inside, and gives plain-English inspection steps.” |
| **1:34–1:53** | **Sound Map** tab → cut to **Learn My Machine’s Normal Sound** (15s calibration). | Highlight Spectrogram → Envelope peaks → Kurtosis `5.5` line → show 2-clip custom baseline setup. | “Under the hood, unsupervised ML learns what healthy sounds like, while physics DSP pins down the exact knock frequency. With our fifteen-second ‘Learn My Machine’ calibration, you can baseline any motor on the spot — no failure data needed.” |
| **1:53–2:08** | Return to **Result**. Match-cut tiny bearing vs. entire machine. | **Fix vs. Replace:** `$14` part vs. `$320` unit · **`14.5 kg` e-waste & `46 kg` CO₂e avoided** *(est. 1 unit)* → tap **Mark as Repaired**. | “Now the choice is obvious: fix a fourteen-dollar part instead of trashing a three-hundred-twenty-dollar machine — keeping fourteen-and-a-half kilos of e-waste and forty-six kilos of carbon out of the landfill.” |
| **2:08–2:15** | **Saved** tab. Motor running smoothly again. | Show **Machines Saved** ledger + **Tracked Machine Tags** health history. | “Every repair updates your live e-waste ledger and tracks each tagged machine’s health over time.” |
| **2:15–2:20** | Clean white end card + Stetho logo + healthy hum. | **Hear it early. Fix it small. Waste less.** · `zaidansr.github.io/Stetho` | “Stetho. Hear it early. Fix it small. Waste less.” |

---

## 2. Verified Industry Stats Cheat Sheet (For On-Screen Captions)

| Stat | Source |
|---|---|
| **62 million tonnes** of e-waste generated globally (projected **82M tonnes by 2030**) | UN Global E-Waste Monitor 2024 (ITU / UNITAR) |
| **$62 billion** in recoverable raw materials squandered; only **22.3%** formally recycled | UN Global E-Waste Monitor 2024 (ITU / UNITAR) |
| **$1.4 trillion/year** lost to unplanned equipment downtime (Fortune Global 500) | Siemens *True Cost of Downtime* |
| **$50 billion/year** lost to unplanned downtime in U.S. manufacturing alone | Forbes Insights |
| **Augury ($1B+)** & **OtoSense by Analog Devices** | Market proof of acoustic/vibration AI demand (enterprise bolted sensors) |

---

## 3. Three Shots That Must Land

1. **Landfill-to-Palm Opening:** Open on a wide **e-waste landfill** with `62M tonnes / $1.4T` overlaid → smash-cut to a tiny **$14 bearing** sitting in your palm.
2. **The Veteran’s Ear (0:27–0:37):** Drop all music/voice for 2 full seconds so judges actually *hear* the healthy hum vs. bearing rattle.
3. **The Payoff Match-Cut:** End on the same machine running smoothly, tapping **Mark as Repaired** so the ledger ticks up live.

---

## 4. Recording Checklist

- [ ] Real fan or motor, a loose bearing (for palm shot), and a printed barcode/QR sticker.
- [ ] Installed PWA (`https://zaidansr.github.io/Stetho/`) tested in **airplane mode**.
- [ ] Rehearsed **Factory Noise Shield** clip (someone talking + metallic clank during 5s scan).
- [ ] 16:9 export, crisp zoomed phone crops, burned-in subtitles, minimal background music.
- [ ] Label per-machine card numbers as **“Estimated impact · one unit”** for judge credibility.
