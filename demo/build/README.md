# Stetho film build

Run from this directory in Windows PowerShell with Python 3.13, Node, Sculta and an NVIDIA GPU with NVENC. Source clips stay in C:\Zaidan\Stockfootage. The five clips show a conveyor line, shredded electronics, motor servicing, a spindle and a desk fan. The film uses the README's live Pages address.

    python -m pip install -r requirements.txt
    python -m playwright install chromium
    .\build.ps1

The initial build downloads Inter from Fontsource, FFmpeg if needed, and Emma Multilingual Neural narration via edge-tts. Only the narration text goes to the speech service. The browser runs against the local frontend/dist files. No production profile or app data is used. Playwright runs in a fresh context with a fixture camera and microphone. The camera combines the desk fan footage with a FAN-024 test tag. The microphone plays the bundled worn fan with a synthesized tool impact. The result, filter percentage and logged repair come from the static app. A presentation-only script (screen_copy.js) expands slash-separated text in the capture tab. It leaves app files and measurements untouched. The end card encodes the Pages link in a QR code. Timing and resulting values may vary between captures. The calibration demonstration uses two healthy fan takes from the repository's audio generator. No calibration profile is saved.

The 30.0 to 34.4 second comparison plays excerpts of healthy_industrial_fan.wav and worn_bearing_fan.wav from backend/sample_audio. These are the project's synthetic demonstration clips. The music and interface sounds are synthesized in mix.py. The prices and environmental savings are estimates for one unit. The 100-machine grid illustrates a coverage gap. It is not a measured sample.

The build keeps intermediates in the ignored cache directory. Inspect stock.jpg there before editing. The scene cuts are in film.py and dialogue timings are in voice.py. After a complete build, render individual frames with python film.py look 12 48 93.6 or replace sections with python film.py 4 7. Run python review.py after each edit to regenerate the contact sheet and verify stream details. Its timecodes show minutes, seconds and the frame within the second.


Voice selection compared Emma, Ava, Andrew and Brian Multilingual on the same fan demonstration. The master uses an 80 Hz high-pass, a low shelf at 180 Hz, a broad presence boost at 3.5 kHz, gentle RMS compression and two-pass loudness normalization targeting −15.6 LUFS. The fan comparison has no music or narration.

The continuous-monitoring comparison refers to [Augury's mounted sensors](https://www.augury.com/blog/asset-care/machine-health-ultra-low-your-top-questions-answered/) and the [Analog Devices OtoSense Smart Motor Sensor](https://otosense.analog.com/technical-information/). Augury [reported its billion-dollar valuation](https://www.augury.com/media/augury-announces-75-million-of-funding-and-maintains-1b-valuation-as-it-accelerates-leadership-in-industrial-ai-solutions/). Cost is a qualitative comparison to the phone already in hand. The vendors do not publish a universal hardware price. Stetho performs spot checks.
