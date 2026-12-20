"""Original score and foley. All audio times are absolute seconds."""

from voice import *
import numpy as np, re
from scipy.io.wavfile import write
from scipy.signal import butter, sosfilt

R = 48000
N = R * 140
rng = np.random.default_rng(11)


def clock(d):
    return np.arange(round(R * d)) / R


def env(t, a=0.012, r=0.04):
    return np.minimum(1, t / a) * np.clip((t[-1] - t) / r, 0, 1)


def sin(x):
    return np.sin(np.pi * 2 * x)


def decode(file, speed=1, vocal=False):
    filters = []
    if speed != 1:
        filters.append(f"atempo={speed}")
    if vocal:
        filters += [
            "highpass=f=80:p=2",
            "bass=f=180:g=1.4:w=0.7:t=q",
            "equalizer=f=3500:t=q:w=0.82:g=1.5",
            "acompressor=threshold=0.085:ratio=2.3:attack=16:release=135:knee=3:detection=rms",
        ]
    return np.frombuffer(
        sp.check_output(
            [
                ff,
                "-loglevel",
                "error",
                "-i",
                file,
                "-af",
                ",".join(filters) or "anull",
                "-ac",
                "1",
                "-ar",
                str(R),
                "-f",
                "f32le",
                "-",
            ]
        ),
        "<f4",
    )


def level(x, dB):
    return x * 10 ** (dB / 20) / (np.mean(x * x) ** 0.5 + 1e-9)


def put(bus, start, a, pan=0):
    i = round(R * start)
    a = a[: N - i]
    for j, v in enumerate([1 - pan, 1 + pan]):
        bus[i : i + len(a), j] += a * v**0.5


def bus():
    return np.zeros((N, 2), "f")


mix = bus()
music = bus()
fx = bus()
caps = []
clean = lambda s: re.sub(r"[^a-z0-9]", "", s.lower().replace("API", "A P I"))
for i, (start, end, line) in enumerate(lines):
    path, _ = name(i)
    words = json.loads(path.with_suffix(".json").read_text())
    src = path.with_suffix(".mp3")
    dur = sum(words[-1][:2])
    a = decode(src, vocal=True)
    real = np.flatnonzero(abs(a) > 0.006)[-1] / R
    speed = max(0.96, (real + 0.12) / (end - start))
    assert speed < 1.10, (i, speed)
    if abs(speed - 1) > 0.025:
        a = decode(src, speed, vocal=True)
    else:
        speed = 1
    a = a[: round((end - start) * R)]
    # Release into silence before the next take. Never fade over a last syllable.
    last = np.flatnonzero(abs(a) > 0.006)[-1]
    assert len(a) - last > R * 0.04, (i, "short tail")
    a = level(a[: last + round(0.09 * R)], -18.5)
    a *= env(np.arange(len(a)) / R, 0.006, 0.034)
    put(mix, start, a)
    cuts = [start]
    k = 0
    phrases = line.split("|")
    for part in phrases[:-1]:
        k += len(clean(part))
        acc = 0
        for j, (_, _, w) in enumerate(words):
            acc += len(clean(w))
            if acc >= k:
                cuts.append(start + words[min(j + 1, len(words) - 1)][0] / speed - 0.07)
                break
    cuts.append(min(end, start + real / speed + 0.29))
    print(i, round(dur, 2), round(real, 2), round(speed, 2), [round(x, 2) for x in cuts])
    for j, part in enumerate(phrases):
        caps.append([cuts[j], cuts[j + 1], part])
Path("cache/caps.json").write_text(json.dumps(caps))
# Felt keys, muted eighths and a changing low pedal in D major
chords = [
    [38, 57, 61, 64, 66, 69],
    [33, 52, 59, 61, 64, 68],
    [35, 54, 57, 62, 66, 69],
    [31, 50, 57, 59, 62, 66],
]
for bar in range(35):
    c = chords[bar % 4]
    start = bar * 4
    for j, m in enumerate(c):
        f = 440 * 2 ** ((m - 69) / 12)
        t = clock(5.4)
        v = env(t, 0.48, 1.65) * np.exp(-0.19 * t)
        a = v * (sin(t * f) + 0.46 * sin(t * f * 1.0018) + 0.18 * sin(2 * t * f))
        put(music, start, a * (0.047 if not j else 0.013), (-1) ** j * 0.43)
    for j in range(8):
        if j in (1, 5) or bar < 2 and j % 4:
            continue
        f = 440 * 2 ** ((c[[2, 4, 3, 5, 4, 2, 1, 3][j]] + (12 if bar % 4 == 2 else 0) - 69) / 12)
        t = clock(1.8)
        a = (
            env(t, 0.006, 0.26)
            * np.exp(-3.6 * t)
            * (sin(f * t) + 0.24 * sin(2.003 * f * t) * np.exp(-5 * t) + 0.1 * sin(3 * f * t))
        )
        put(music, start + j * 0.5, a * (0.043 if j % 4 == 0 else 0.023), 0.5 * np.cos(j * 2))
        put(music, start + j * 0.5 + 0.375, a * 0.009, -0.43)
    if 9 <= bar <= 32:
        for beat in [0, 1.5, 2]:
            t = clock(0.58)
            put(
                music,
                start + beat,
                0.043 * sin(53 * t - 1.2 * np.exp(-42 * t)) * np.exp(-8 * t) * env(t, 0.003),
            )
        for beat in [0.75, 1.75, 2.75, 3.25, 3.75]:
            t = clock(0.12)
            put(
                music,
                start + beat,
                0.012 * rng.normal(size=len(t)) * np.exp(-50 * t) * env(t, 0.001),
                0.35,
            )
for s in [
    0,
    6,
    10.25,
    14,
    17.5,
    23.5,
    27,
    37,
    41,
    46,
    50.55,
    55.2,
    59.7,
    65.7,
    72,
    77,
    82,
    88,
    94,
    100,
    106,
    113,
    119.5,
    128.5,
    132,
    135,
]:
    t = clock(1.45)
    a = sin(44 * t - 2.9 * np.exp(-14 * t)) + 0.24 * sin(88 * t)
    put(fx, s, 0.127 * a * env(t, 0.015, 0.35) * np.exp(-3 * t))
    if s:
        t = clock(0.8)
        noise = sosfilt(butter(2, 880, fs=R, output="sos"), rng.normal(size=len(t)))
        put(fx, s - 0.48, 0.115 * noise * np.exp(-(((t - 0.43) / 0.18) ** 2)), 0.34)
for s in [
    21.5,
    39.35,
    41.4,
    42.72,
    44,
    46.6,
    50.4,
    61.52,
    65.96,
    77,
    82.15,
    88.1,
    93.59,
    99.95,
    108.2,
    110.13,
    111.05,
    119.65,
    128.27,
    129.23,
]:
    t = clock(0.21)
    put(
        fx,
        s,
        env(t, 0.001)
        * (
            0.125 * sin(780 * t) * np.exp(-55 * t)
            + 0.08 * sin(1260 * t) * np.exp(-38 * t)
            + 0.06 * rng.normal(size=len(t)) * np.exp(-120 * t)
        ),
    )
for s in [37.2, 128.4, 135.28]:
    for j, f in enumerate([587.33, 880, 1108.73]):
        t = clock(2)
        put(
            fx,
            s + j * 0.125,
            0.045 * env(t, 0.009, 0.38) * sin(f * t) * np.exp(-2.7 * t),
            j * 0.32 - 0.32,
        )


def fade(bus, start, end, a, b):
    i, j = int(start * R), int(end * R)
    bus[i:j] *= np.linspace(a, b, j - i, dtype="f")[:, None]


for x in [music, fx]:
    fade(x, 29, 29.95, 1, 0)
    fade(x, 29.95, 34.45, 0, 0)
    fade(x, 34.45, 35.4, 0, 1)
    fade(x, 139, 140, 1, 0)
fade(music, 45.8, 46.5, 1, 0.16)
fade(music, 46.5, 54.5, 0.16, 0.16)
fade(music, 54.5, 55.2, 0.16, 1)
mix += 0.64 * music + fx
for k, name_ in enumerate(["healthy_industrial_fan", "worn_bearing_fan"]):
    a = decode("../../backend/sample_audio/" + name_ + ".wav")
    np.save("cache/fan%d.npy" % k, a)
    for start, d, db in [(30 + 2.2 * k, 2.2, -20), (46.65 + 3.9 * k, 3.8, -26)] + (
        [] if k else [(132, 3.9, -30), (135.85, 3.95, -35)]
    ):
        t = clock(d)
        put(mix, start, level(a[: len(t)], db) * env(t, 0.045, 0.08 if start < 35 else 0.32))
a = decode("cache/input.wav")
np.save("cache/fan2.npy", a)
put(mix, 72.26, level(a[: R * 4], -31) * env(clock(4), 0.16, 0.4))
write("cache/mix.wav", R, mix)
# Two-pass programme normalization keeps the fan demonstration at its intended level.
target = "loudnorm=I=-15.6:TP=-1.8:LRA=10"
source = [ff, "-y", "-hide_banner", "-i", "cache/mix.wav", "-af"]
stats = sp.run(
    source + [target + ":print_format=json", "-f", "null", "-"],
    text=True,
    capture_output=True,
    check=True,
).stderr
m = json.loads(stats[stats.rindex("{") : stats.rindex("}") + 1])
params = (
    f":measured_I={m['input_i']}:measured_TP={m['input_tp']}"
    f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
    f":offset={m['target_offset']}:linear=true"
)
sp.run(
    source
    + [
        target + params,
        "-loglevel",
        "error",
        "-ar",
        "48000",
        "-c:a",
        "pcm_s24le",
        "cache/master.wav",
    ],
    check=True,
)
