import asyncio, edge_tts, hashlib, json
from pathlib import Path
from static_ffmpeg.run import get_or_fetch_platform_executables_else_raise
import subprocess as sp

ff, probe = get_or_fetch_platform_executables_else_raise()
# Start and latest end, with hand-set phrase breaks for captions
VOICE = "en-US-EmmaMultilingualNeural"
RATE = "+0%"
lines = [
    (0.18, 5.82, "62 million tonnes of e-waste in one year.|Less than a quarter was recycled."),
    (6.05, 9.95, "And sometimes, a whole line stops|because of one tiny part."),
    (10.52, 13.8, "Like this fourteen-dollar bearing."),
    (
        14.18,
        21.33,
        "Take Augury, a billion-dollar company,|and OtoSense by Analog Devices.|Both require expensive mounted hardware.",
    ),
    (
        21.58,
        27.12,
        "That leaves most factory motors, small shops,|and home appliances unmonitored.",
    ),
    (27.42, 29.77, "Here’s what they’re missing."),
    (34.55, 36.97, "What if your phone could hear that?"),
    (37.23, 40.82, "That’s why we built Stetho.|No extra hardware."),
    (41.1, 45.75, "Just the phone in your pocket.|You don’t even need a connection."),
    (46.28, 48.8, "Hear that steady hum?"),
    (50.58, 54.75, "Now, hear that little tick?|That’s the bearing."),
    (55.52, 59.63, "Let’s try it on a fan.|It’s pretty loud in here."),
    (60.13, 64.26, "First, I’ll grab two seconds of background noise."),
    (
        64.9,
        71.75,
        "Now I’ll point the camera at the tag,|and hold still for five seconds.|Stetho checks for shake, too.",
    ),
    (74.84, 76.89, "Hear that? A dropped tool."),
    (77.1, 81.8, "Factory Noise Shield cuts that out,|so we can hear the fan."),
    (82.36, 87.31, "There it is. Possible bearing wear.|Let’s stop and check."),
    (
        87.84,
        93.77,
        "Here’s the bearing size I’d check first,|and what I’d look for before ordering a part.",
    ),
    (
        94.28,
        99.68,
        "Want to see what Stetho heard?|That bright stripe is where the sound’s strongest.",
    ),
    (100.1, 105.7, "And that peak right there?|That’s a knock, about 42 times a second."),
    (
        106.28,
        112.79,
        "Give Stetho fifteen seconds of healthy sound.|It learns what’s normal, without a single breakdown.",
    ),
    (
        113.34,
        119.24,
        "Replacing this fan could cost three hundred and twenty dollars.|The bearing? Fourteen.",
    ),
    (
        119.87,
        127.68,
        "That’s fourteen and a half kilos of e-waste we could avoid.|And about 46 kilos of carbon dioxide equivalent.",
    ),
    (
        128.04,
        134.69,
        "Once it’s fixed, I’ll log the repair.|Next time I scan that tag, I’ve got the whole history.",
    ),
    (135.12, 139.8, "Stetho. Hear it early. Fix it small. Waste less."),
]


def name(i):
    s = lines[i][2].replace("|", " ").replace("API", "A P I")
    return Path("cache") / hashlib.sha1((VOICE + RATE + s).encode()).hexdigest(), s


async def voice(i, sem):
    async with sem:
        path, s = name(i)
        if not path.with_suffix(".json").exists():
            for attempt in range(5):
                try:
                    words = []
                    with path.with_suffix(".mp3").open("wb") as f:
                        async for ev in edge_tts.Communicate(
                            s, VOICE, rate=RATE, boundary="WordBoundary"
                        ).stream():
                            if ev["type"] == "audio":
                                f.write(ev["data"])
                            if ev["type"] == "WordBoundary":
                                words.append([ev["offset"] / 1e7, ev["duration"] / 1e7, ev["text"]])
                    assert words
                    path.with_suffix(".json").write_text(json.dumps(words))
                    break
                except Exception as e:
                    print(i, e, flush=True)
                    await asyncio.sleep(2 + attempt)
        words = json.loads(path.with_suffix(".json").read_text())
        length = sum(words[-1][:2])
        print(i, round(length, 2), round(length / (lines[i][1] - lines[i][0]), 2), flush=True)


async def main():
    sem = asyncio.Semaphore(3)
    await asyncio.gather(*(voice(i, sem) for i in range(len(lines))))


if __name__ == "__main__":
    asyncio.run(main())
