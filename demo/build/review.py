"""Make the review board from decoded frames of the final delivery file."""

from voice import ff, probe, sp, Path, json
from PIL import Image, ImageDraw, ImageFont
import sys

movie = "../stetho_demo.mp4"
shots = [
    1.8,
    4.7,
    7.4,
    9.6,
    12.1,
    15.6,
    17.1,
    19.9,
    22.4,
    25,
    28.35,
    30.92,
    33.4,
    35.7,
    37.7,
    39.1,
    40.47,
    41.9,
    43.6,
    45,
    47.35,
    52.7,
    57.4,
    62.55,
    64.2,
    65.7,
    67.75,
    70.4,
    75.5,
    79.4,
    84.5,
    88.9,
    91.6,
    93.6,
    97,
    102,
    107,
    110.3,
    111.8,
    115,
    118.3,
    121.4,
    125.3,
    128.8,
    130.7,
    133.3,
    136.5,
    139.65,
]


def sheet(times, n, w, output):
    h = w * 9 // 16
    gap = 12
    cap = 30
    sheet = Image.new(
        "RGB", (gap + n * (w + gap), gap + ((len(times) + n - 1) // n) * (h + gap + cap)), "#0a1728"
    )
    d = ImageDraw.Draw(sheet)
    font = ImageFont.truetype("cache/Inter.ttf", 17)
    frames = [round(s * 30) for s in times]
    which = "+".join("eq(n\\,%s)" % i for i in frames)
    p = sp.Popen(
        [
            ff,
            "-v",
            "error",
            "-i",
            movie,
            "-vf",
            f"select={which},scale={w}:{h}:flags=lanczos",
            "-fps_mode",
            "passthrough",
            "-pix_fmt",
            "rgb24",
            "-f",
            "rawvideo",
            "-",
        ],
        stdout=sp.PIPE,
    )
    for j, frame in enumerate(frames):
        im = Image.frombytes("RGB", (w, h), p.stdout.read(w * h * 3))
        x = gap + j % n * (w + gap)
        y = gap + j // n * (h + gap + cap)
        sheet.paste(im, (x, y))
        d.text(
            (x + 4, y + h + 6),
            f"{frame//1800:02}:{frame//30%60:02}.{frame%30:02}",
            fill="#a1ddff",
            font=font,
        )
    assert p.wait() == 0
    sheet.save(output)
    sheet.thumbnail((1440, 3800))
    sheet.save("cache/review.jpg", quality=93)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        sheet(list(map(float, sys.argv[1:])), 3, 480, "cache/extra.png")
    else:
        sheet(shots, 4, 512, "../contact_sheet.png")
        result = json.loads(
            sp.check_output(
                [probe, "-v", "error", "-show_streams", "-show_format", "-of", "json", movie]
            )
        )
        Path("cache/probe.json").write_text(json.dumps(result, indent=2))
        v, a = result["streams"]
        assert (v["codec_name"], a["codec_name"]) == ("h264", "aac")
        assert (v["width"], v["height"], v["r_frame_rate"], v["nb_frames"]) == (
            1920,
            1080,
            "30/1",
            "4200",
        )
        print(
            v["codec_name"],
            v["duration"],
            v["nb_frames"],
            a["codec_name"],
            a["sample_rate"],
            a["duration"],
            result["format"]["size"],
        )
        assert a["sample_rate"] == "48000" and float(a["duration"]) == float(v["duration"]) == 140
        import numpy as np

        data = sp.check_output(
            [
                ff,
                "-v",
                "error",
                "-ss",
                "22.4",
                "-i",
                movie,
                "-frames:v",
                "1",
                "-pix_fmt",
                "rgb24",
                "-f",
                "rawvideo",
                "-",
            ]
        )
        frame = np.frombuffer(data, np.uint8).reshape(1080, 1920, 3)
        dots = frame[197:877:68, 1109:1789:68]
        lit = (dots[:, :, 1] > 140) & (dots[:, :, 2] > 184)
        print("Lit nodes", int(lit.sum()))
        assert lit.sum() == 15
        caps = json.loads(Path("cache/caps.json").read_text())
        assert all("/" not in line and end > start for start, end, line in caps)
        assert all(b[0] >= a[1] for a, b in zip(caps, caps[1:]))
        # Decode the actual compressed end card with the project's QR reader.
        if Path("../../frontend/node_modules/@zxing/library").exists():
            pixels = sp.check_output(
                [
                    ff,
                    "-v",
                    "error",
                    "-ss",
                    "139",
                    "-i",
                    movie,
                    "-frames:v",
                    "1",
                    "-vf",
                    "crop=320:320:800:646",
                    "-pix_fmt",
                    "gray",
                    "-f",
                    "rawvideo",
                    "-",
                ]
            )
            qr = (
                sp.check_output(
                    [
                        "node",
                        "-e",
                        """
                const z = require('../../frontend/node_modules/@zxing/library');
                const pix = new Uint8ClampedArray(require('fs').readFileSync(0));
                const src = new z.RGBLuminanceSource(pix, 320, 320);
                const map = new z.BinaryBitmap(new z.HybridBinarizer(src));
                console.log(new z.QRCodeReader().decode(map).getText());
            """,
                    ],
                    input=pixels,
                )
                .decode()
                .strip()
            )
            print("End card", qr)
            assert qr == "https://zaidansr.github.io/HumCheck/"
        log = sp.run(
            [
                ff,
                "-hide_banner",
                "-i",
                movie,
                "-af",
                "ebur128=peak=true:framelog=verbose",
                "-vn",
                "-f",
                "null",
                "-",
            ],
            check=True,
            capture_output=True,
            text=True,
        ).stderr
        import re

        summary = log.split("Summary:")[-1].split("[out")[0]
        print(summary)
        assert -16 <= float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary)[1]) <= -15
