"""Prepare frame-accurate 30p clean plates without optical-flow interpolation."""

from voice import ff, sp, Path

stock = sorted(Path("C:/Zaidan/Stockfootage").glob("*.mp4"))
# timeline in/out, source, source start, native fps
plates = [
    (0, 6, 1, 0.5, 25),
    (6, 9, 0, 0.65, 100),
    (9, 10.3, 3, 1, 24),
    (14, 17.5, 3, 7, 24),
    (23.5, 27, 4, 0.1, 25),
    (27, 30, 2, 0.42, 24),
    (30, 37, 3, 15, 24),
    (55, 60, 0, 4.2, 100),
    (72, 77, 0, 5.8, 100),
    (113, 116.8, 4, 1.3, 25),
    (131.9, 135, 4, 7, 25),
]
if __name__ == "__main__":
    for i, (start, end, ix, ss, fps) in enumerate(plates):
        crop = "crop=1080:608:0:505," if ix == 2 else ""
        print(i, flush=True)
        sp.run(
            [
                ff,
                "-y",
                "-loglevel",
                "error",
                "-ss",
                str(ss),
                "-i",
                stock[ix],
                "-an",
                "-vf",
                crop
                + f"scale=1920:1080:flags=lanczos,setsar=1,setpts=N/(30*TB),fps=30,format=yuv420p",
                "-frames:v",
                str(round((end - start) * 30)),
                "-c:v",
                "h264_nvenc",
                "-preset",
                "p4",
                "-cq",
                "13",
                "-b:v",
                "0",
                f"cache/p{i}.mp4",
            ],
            check=True,
        )
