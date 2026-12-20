from pathlib import Path
import subprocess as sp, imageio_ffmpeg as ff, re
from PIL import Image, ImageDraw

sheet = Image.new("RGB", (1440, 1470))
for i, f in enumerate(sorted(Path("C:/Zaidan/Stockfootage").glob("*.mp4"))):
    args = [ff.get_ffmpeg_exe(), "-hide_banner"]
    info = sp.run(args + ["-i", str(f)], capture_output=True, text=True).stderr
    a, b, c = re.search(r"Duration: (\d+):(\d+):([\d.]+)", info).groups()
    d = 3600 * int(a) + 60 * int(b) + float(c)
    print(f.name, d)
    for j, p in enumerate([0.1, 0.5, 0.9]):
        path = f"cache/stock{i}_{j}.png"
        sp.run(
            args
            + [
                "-loglevel",
                "error",
                "-y",
                "-ss",
                str(p * d),
                "-i",
                str(f),
                "-frames:v",
                "1",
                "-vf",
                "scale=480:270:force_original_aspect_ratio=decrease",
                path,
            ],
            check=True,
        )
        im = Image.open(path)
        sheet.paste(im, (j * 480 + (480 - im.width) // 2, i * 294))
        ImageDraw.Draw(sheet).text((j * 480 + 8, i * 294 + 272), f"{f.stem}  {d*p:.1f}s")
sheet.save("cache/stock.jpg", quality=93)
