"""Stetho | 140 seconds at 30p. Geometry and shot cues are in 1920x1080 space."""

from metal import *
import json
import qrcode

capture = json.loads(Path("cache/capture.json").read_text())
qrcode.make("https://zaidansr.github.io/HumCheck/").save("cache/launch.png")

caps = json.loads(Path("cache/caps.json").read_text())
ink = "0b192d"
blue = "007fc5"
sky = "62d8ff"
white = "ffffff"
grey = "475e78"
green = "00896d"
deep = "071424"


def clamp(q):
    return min(1, max(0, q))


def lin(t, d=1):
    return clamp(t / d)


def ease(t, d=0.65):
    v = lin(t, d)
    return v * v * (3 - 2 * v)


def arrive(t, d=0.72):
    v = lin(t, d)
    return 1 - (1 - v) ** 4 * (1 + 2 * v)


def spring(t, d=0.84):
    v = lin(t, d)
    return 1 - (1 - v) ** 3 * cos(v * 5.25)


def label(s, x, y, a=1, dark=False):
    col = sky if dark else blue
    for j, h in enumerate([10, 20, 32, 16, 23, 11]):
        draw(x + j * 7 + 2, y, 4, h, col, a, 2)
    txt(s, x + 60, y, 23, col, 675, 2.1, a=a)


def title(t, s1, s2, kicker, sub="", x=132, y=464, size=100, dark=False, tone=None):
    col = white if dark else ink
    second = tone or (sky if dark else blue)
    label(kicker, x + 3, y - size * 1.16, arrive(t, 0.48), dark)
    for j, s in enumerate([s1, s2]):
        p = arrive(t - 0.09 * j)
        txt(s, x, y + size * j * 1.07 + 45 * (1 - p), size, [col, second][j], 640, a=p)
    if sub:
        p = arrive(t - 0.23)
        txt(sub, x + 4, y + size * 2.24 + 14 * (1 - p), 33, "deefff" if dark else grey, 490, a=p)


def caption(t):
    for s, e, line in caps:
        if s <= t < e and t < 135 and not 34.4 <= t < 37:
            a = min(lin(t - s, 0.08), lin(e - t, 0.085))
            w = glyph(line, 35, 520, -0.63)[1]
            draw(960, 984, w + 68, 78, "07111e", 0.91 * a, 21)
            txt(line, 960, 983, 35, white, 520, align="c", a=a)
            return


def tap(x, y, t, c=blue):
    if -0.23 < t < 0.65:
        p = arrive(t, 0.65)
        a = ease(t + 0.23, 0.17) * (1 - ease(t, 0.58))
        disc(x, y, 31 - 10 * ease(t + 0.14, 0.14), c, 0.61 * a)
        ring(x, y, 24 + 82 * p, white, a, 5)
        ring(x, y, 30 + 88 * p, c, 0.86 * a, 3)
        disc(x, y, 9, white, a)


def plane(t, sg=1):
    return (
        sg * (-0.024 + 0.014 * sin(t * 0.95)),
        sg * (0.107 + 0.036 * sin(t * 0.77)),
        0.032 * cos(t * 0.71),
    )


def phone(n, x, y, w, t, a=1, sg=1):
    pose = plane(t, sg)
    r = w * 0.104
    h = w * 2.1
    b = w * 0.035
    shade(x, y + 10, w + 2 * b, h + 2 * b, r + b, a, pose)
    for v, c in [(1.13, "314257"), (1, "bfccd3"), (0.83, "0a1019")]:
        draw(x, y, w + 2 * b * v, h + 2 * b * v, c, a, r + b * v, tilt=pose)
    pic(n, x, y, w, r=r, a=a, tilt=pose, shadow=False)


def floatcard(n, crop, t, x=1342, y=496, w=806, r=38, sg=1, fade=True):
    p = spring(t, 0.84) if fade else 1
    zoom = 1 + 0.02 * sin(t * 0.63)
    if n in ("result", "map", "fixed") and crop[1] in (153, 70, 1034):
        # Start close on the tapped detail and pull back to give the card breathing room.
        zoom += 0.09 * (1 - ease(t, 0.84))
        p = 1
    pic(
        n,
        x + (1 - p) * 105,
        y + 12 * sin(t * 0.88) + (1 - p) * 70,
        w * (0.945 + 0.055 * p) * zoom,
        crop,
        r,
        lin(t, 0.26) if fade else 1,
        plane(t, sg),
    )


def hero(t, again=False):
    studio(t)
    p = ease(t, 0.96)
    q = ease(t - 2.99, 0.71) if not again else 0
    x = 980 + 362 * (p - q)
    y = 530 - 62 * (p - q) + 8 * sin(2 * t)
    d = 1020 - 328 * (p - q)
    draw(x, 865, 922, 129, "12385f", 0.26 * p, mode=7)
    ring(x, y, d * 0.59, blue, 0.14 * p, 1.6)
    ring(x, y, d * 0.653, blue, 0.1 * p, 1.2)
    bearing(x, y, d, t, 0.62 * (p - q) + 0.13 * sin(t * 1.9), 0.29 * sin(t * 1.23))
    a = arrive(t - 0.32, 0.72) * (1 - q)
    label("ESTIMATED PART COST", 135, 296, a)
    txt("$14", 119, 479 + 65 * (1 - a), 264, ink, 640, a=a)
    txt("One bearing.", 132, 687, 84, blue, 600, a=a)


def intro(t):
    if t < 6:
        movie.show(0, t, 0.65, 0.10, 1.015 + t * 0.018)
        p = arrive(t - 0.12, 0.87)
        label("GLOBAL E-WASTE", 134, 218, p, True)
        txt("62 million", 116, 390 + 78 * (1 - p), 184, white, 645, a=p)
        txt("tonnes.", 120, 568 + 72 * (1 - p), 181, sky, 645, a=arrive(t - 0.28))
        a = arrive(t - 3.28)
        txt("22.3% formally collected and recycled", 137, 753 + 24 * (1 - a), 41, white, 555, a=a)
        txt("2022 data from the Global E-waste Monitor 2024", 138, 829, 24, "dce8ef", 510, 0.2, a=p)
        draw(960, 540, 1920, 1080, "020913", 1 - ease(t, 0.42))
    elif t < 9:
        movie.show(1, t, 0.69, 0.08)
        title(
            t - 6,
            "$1.4 trillion",
            "a year.",
            "UNPLANNED DOWNTIME",
            "Siemens estimate for the Fortune Global 500",
            dark=True,
            size=134,
            y=420,
        )
    elif t < 10.3:
        movie.show(2, t, 0, 0.07, 1 + 0.054 * ease(t - 9, 1.3))
        ring(989, 535, 504, white, 0.72 * ease(t - 9.47), 2)
    elif t < 14:
        hero(t - 10.3)
    elif t < 17.5:
        movie.show(3, t, 0.82, 0.09, 1.05 + 0.085 * (t - 14))
        u = t - 14
        label("ENTERPRISE MONITORING", 136, 216, arrive(u), True)
        txt("Augury", 128, 358, 122, white, a=arrive(u))
        txt(
            "A billion-dollar industrial AI company",
            137,
            469,
            39,
            "e0f0fc",
            510,
            a=arrive(u - 0.13),
        )
        txt("OtoSense", 128, 630, 122, sky, a=arrive(u - 0.42))
        txt("by Analog Devices", 137, 742, 39, "e0f0fc", 510, a=arrive(u - 0.54))
    elif t < 23.5:
        u = t - 17.5
        draw(960, 540, 1920, 1080, deep)
        draw(1355, 485, 1400, 1160, "085b95", 0.4, mode=7)
        if t < 21.45:
            title(
                u,
                "Expensive",
                "mounted hardware.",
                "CONTINUOUS MONITORING",
                "Both systems require sensors on the motor.",
                size=87,
                dark=True,
            )
        else:
            title(
                t - 21.45,
                "Most motors",
                "go unchecked.",
                "FACTORY FLOOR",
                "Illustration of sensor coverage",
                size=98,
                dark=True,
            )
        z = 680 * spring(u, 0.8)
        draw(1415, 503, z, z, a=arrive(u), mode=6, ex=(2.1 - u * 0.78, 0, 0))
    elif t < 27:
        movie.show(4, t, -0.77, 0.03, 1 + 0.017 * (t - 23.5))
        title(
            t - 23.5,
            "Small shops.",
            "Home appliances.",
            "BEYOND THE FACTORY",
            "Who’s listening here?",
            x=984,
            size=89,
            dark=True,
        )
    elif t < 30:
        movie.show(5, t, 0, 0.02, 1 + 0.018 * (t - 27))
    else:
        movie.show(6, t, 0, 0.82, 1 + 0.033 * (t - 30))
        if t < 34.4:
            k = int(t >= 32.2)
            u = t - 30 - 2.2 * k
            txt(["Healthy fan", "Worn bearing"][k], 960, 307, 104, white, 600, align="c")
            wave(k, 960, 563, 1510, 329, lin(u, 2.2), t, [sky, "ffac73"][k])

        else:
            u = t - 34.4
            p = arrive(u)
            txt(
                "What if your phone could hear that?",
                960,
                471 + 40 * (1 - p),
                91,
                white,
                590,
                align="c",
                a=p,
            )
            wave(0, 960, 668, 760, 93, 1, t, sky, p)
            disc(960, 668, 1270 * ease(u - 2.01, 0.59), white)


def meet(t):
    u = t - 37
    studio(t)
    draw(960, 540, 1920, 1080, white, 1 - ease(u - 0.75, 0.6))
    p = ease(u - 0.79, 0.78)
    pic("logo", 960 - 474 * p, 497 - 122 * p, 830 - 280 * p, r=0, a=arrive(u, 0.47), shadow=False)
    if u < 1:
        return
    text = "A mechanic’s ear." if u < 4 else "Works offline."
    txt(text, 214, 595, 76, ink, 606, a=p)
    txt("In your pocket." if u < 4 else "No extra hardware.", 217, 707, 51, blue, 535, a=p)
    n = (
        "home"
        if t < 39.4
        else "install" if t < 41 else "on1" if t < 42.72 else "on2" if t < 44 else "on3"
    )
    x = 1374 + (1 - spring(u - 0.8, 1.03)) * 724
    phone(n, x, 486, 395 + 8 * sin(u * 0.91), u)
    tap(x + 55, 105, t - 39.35)
    for s in [42.72, 44]:
        tap(x, 858, t - s)


def listen(t):
    u = t - 46
    studio(t)
    k = int(t >= 50.4)
    v = t - [46, 50.4][k]
    title(
        v,
        "Healthy" if not k else "Worn",
        "fan." if not k else "bearing.",
        "LISTEN",
        y=357,
        size=115,
    )
    wave(
        k,
        456,
        689,
        640,
        178,
        lin(v - (0.65 if not k else 0.15), 3.8),
        t,
        "0097d5" if not k else "df5737",
        arrive(v),
    )
    floatcard("healthy" if t < 50.4 else "worn", (17, 616, 383, 829), u, x=1320, y=511, w=879)
    tap(1317, 507 + 170 * k, t - [46.6, 50.4][k])


def scan(t):
    if t < 60:
        movie.show(7, t, 0.68, 0.035, 1.04)
        title(t - 55, "One fan.", "Five seconds.", "FIELD TEST", size=105, dark=True)
        return
    studio(t)
    u = t - 60
    if t < 64.65:
        title(u, "Capture", "room noise.", "LISTEN", "Two seconds before the scan.", size=98)
        n = "home" if t < 61.6 else ("room" if t < 62.44 else "room2" if t < 63.58 else "ready")
        height = 429 if n in ["home", "ready"] else 548
        floatcard(n, (33, 331, 367, height), u, y=470 + (height - 429) * 0.69, w=860, r=34)
        tap(1336, 503, t - 61.52)
        p = lin(t - 61.58, 2)
        if p:
            draw(134 + 301 * p, 788, 602 * p, 9, blue, 1, 5)
    else:
        u = t - 64.65
        title(
            u,
            "Scan the tag." if t < 69 else "Hold steady.",
            "Listen in." if t < 69 else "Five seconds.",
            "CAMERA AND SOUND",
            "Fan tag FAN-024",
            size=90,
        )
        if t < 66:
            floatcard("ready", (33, 87, 367, 315), u, w=756)
            tap(1335, 563, t - 65.96)
        elif t < 71:
            _, shot = min([(0, "scan0"), *capture["scans"]], key=lambda x: abs(x[0] - (t - 66)))
            floatcard(shot, (33, 151, 367, 519), u, w=668, fade=False)
        else:
            floatcard("result", (33, 239, 367, 321), t - 71, w=750)


def noise(t):
    if t < 77:
        movie.show(8, t, 0, 0.78)
        p = arrive(t - 72)
        txt("One dropped tool.", 960, 287, 103, white, 615, align="c", a=p)
        wave(2, 960, 569, 1540, 375, lin(t - 72.26, 6), t, sky, p)
        a = ease(t - 74.4, 0.4)
        ring(802, 569, 189, "ffb07a", a, 4)
        txt("IMPACT", 802, 820, 25, "ffbe93", 670, 2, "c", a=a)
    else:
        studio(t)
        u = t - 77
        label("FACTORY NOISE SHIELD", 193, 225, arrive(u))
        txt("Keep the signal.", 179, 362, 123, ink, 628, a=arrive(u))
        p = spring(u - 0.12)
        pic(
            "result",
            960,
            597 + (1 - p) * 120,
            1536,
            (17, 189, 383, 223),
            25,
            arrive(u),
            (0.002, 0.025, 0),
        )
        draw(192 + 768, 756, 1536, 17, "d4e0ea", 1, 9)
        q = arrive(u - 0.42, 1.35) * capture["clean"] / 100
        draw(192 + 768 * q, 756, 1536 * q, 17, green, 1, 9)


def report(t):
    studio(t)
    u = t - 82
    if t < 87.6:
        title(
            u,
            "Stop and",
            "check.",
            "RESULT",
            "Possible bearing wear.",
            size=115,
            tone="ce322d",
        )
        floatcard("result", (17, 153, 383, 512), u, w=764)
        ring(
            1088 + 4 * sin(u),
            618 + 12 * sin(u * 0.88),
            104,
            "e64135",
            ease(u - 1.7) * (1 - ease(u - 3.5)),
            3,
        )
    else:
        u = t - 87.6
        title(
            u,
            "Know where",
            "to look.",
            "INSPECTION",
            "Check the part number first.",
            size=94,
        )
        p = ease(u - 1.6, 0.84)
        floatcard(
            "result",
            (33, 449, 367, 503),
            u,
            x=1342,
            y=481 - 284 * p - 360 * ease(t - 92.04, 0.62),
            w=828,
            r=28,
        )
        floatcard(
            "result",
            (33, 728, 367, 938),
            u - 1.72,
            x=1342,
            y=558 - 146 * ease(t - 92.04, 0.62),
            w=806,
            r=32,
        )
        floatcard("result", (33, 954, 367, 1000), t - 92.14, y=766, w=806, r=26)
        tap(1337, 766, t - 93.59)


def evidence(t):
    studio(t)
    if t < 100:
        u = t - 94
        title(
            u,
            "See the",
            "sound.",
            "SOUND MAP",
            "Brighter bands mean louder sounds.",
            size=114,
        )
        floatcard("map", (17, 70, 383, 385), u, w=870)
        q = lin(u - 1, 4.35)
        draw(1071 + 650 * q, 523, 4, 484, white, 0.79 * ease(u - 1) * (1 - ease(u - 5.3)))
    elif t < 106:
        u = t - 100
        title(
            u,
            "42 knocks",
            "per second.",
            "ENVELOPE SPECTRUM",
            "The red line marks the fault threshold.",
            size=92,
        )
        floatcard("map", (17, 402, 383, 805), u, w=709)
        a = ease(u - 1) * (1 - ease(u - 4.4))
        ring(1153, 365, 40 + 4 * sin(u * 5), "e73331", a, 3)
    else:
        u = t - 106
        title(
            u,
            "Learn the",
            "baseline.",
            "CALIBRATION",
            "Two healthy clips to start.",
            size=103,
        )
        if t < 108.25:
            floatcard("saved", (17, 561, 383, 646), u, w=826)
            tap(1325, 501, t - 108.2)
        else:
            k = int(t >= 110.16) + int(t >= 111.08)
            n = "learn" if t < 109.24 else "cal" + str(k)
            w = 566 - 48 * ease(t - 109.27, 0.76)
            floatcard(n, (0, [306, 250, 202][k], 400, 840), u - 2.25, w=w)
            tap(1512, 640, t - 110.13)
            tap(1512, 612, t - 111.05)


def payoff(t):
    if t < 116.8:
        movie.show(9, t, -0.78, 0.045, 1 + 0.018 * (t - 113))
        title(t - 113, "$320", "New unit.", "REPLACEMENT ESTIMATE", x=1015, size=135, dark=True)
    elif t < 119.5:
        hero(t - 116.8, True)
    elif t < 129.4:
        studio(t)
        u = t - 119.5
        label("FIX VS. REPLACE", 134, 222, arrive(u))
        p = ease(u - 3.96, 0.65)
        for i, (a, s, k) in enumerate(
            [(1 - p, "14.5 kg", "of e-waste avoided."), (p, "46 kg", "of CO₂e avoided.")]
        ):
            z = arrive(u) * a
            txt(s, 121, 424 - 60 * (1 - a), 164, ink, 644, a=z)
            txt(k, 137, 596, 61, green, 610, a=z)
        txt("Estimated savings of $306 before labor.", 138, 733, 34, grey, 490, a=arrive(u - 0.4))
        floatcard("result" if t < 128.34 else "fixed", (17, 1034, 383, 1385), u, w=832)
        tap(1355, 690, t - 128.27, green)
    elif t < 131.9:
        studio(t)
        u = t - 129.4
        title(
            u,
            "One repair",
            "logged.",
            "SAVED",
            "History for FAN-024.",
            size=103,
            tone=green,
        )
        floatcard("saved", (16, 70, 384, 439), u, w=774)
    elif t < 135:
        movie.show(10, t, -0.48, 0.025, 1.04)
        wave(0, 1400, 565, 710, 197, lin(t - 131.9, 2.65), t, white, arrive(t - 131.9))
        disc(480, 485, 1600 * ease(t - 134.45, 0.55), white)
    else:
        u = t - 135
        draw(960, 540, 1920, 1080)
        pic("logo", 960, 307, 741 + 31 * spring(u, 0.88), a=arrive(u, 0.55), shadow=False)
        for start, x, s in [
            (0.93, 498, "Hear it early."),
            (1.81, 973, "Fix it small."),
            (2.75, 1420, "Waste less."),
        ]:
            a = arrive(u - start, 0.54)
            txt(s, x, 569 + 28 * (1 - a), 62, ink, 603, align="c", a=a)
        pic("launch", 960, 806, 222, a=arrive(u - 0.42), shadow=False)
        txt("Scan to try Stetho", 960, 958, 32, blue, 575, align="c", a=arrive(u - 0.52))


def frame(t):
    start()
    if t < 37:
        intro(t)
    elif t < 46:
        meet(t)
    elif t < 55:
        listen(t)
    elif t < 72:
        scan(t)
    elif t < 82:
        noise(t)
    elif t < 94:
        report(t)
    elif t < 113:
        evidence(t)
    else:
        payoff(t)
    for cut, x, y, col in [
        (55, 1317, 667, white),
        (72, 1350, 480, deep),
        (82, 950, 600, white),
        (94, 1337, 766, white),
        (113, 1340, 478, white),
        (119.5, 1330, 490, white),
        (129.4, 1355, 690, white),
    ]:
        v = t - cut
        if -0.34 < v < 0:
            disc(x, y, 1640 * ease(v + 0.34, 0.4), col)
        if 0 <= v < 0.43:
            draw(960, 540, 1920, 1080, col, mode=11, ex=(x - 960, y - 540, 1650 * ease(v, 0.43)))
    caption(t)
    return finish()


cuts = [0, 14, 27, 37, 46, 55, 72, 82, 94, 113, 119.5, 135, 140]


def render(which):
    for j, (s, e) in enumerate(zip(cuts, cuts[1:])):
        if which and str(j) not in which:
            continue
        t0 = time.time()
        enc = sp.Popen(
            [
                ff,
                "-v",
                "error",
                "-y",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgba",
                "-s",
                "1920x1080",
                "-r",
                "30",
                "-i",
                "-",
                "-vf",
                "scale=out_color_matrix=bt709,format=yuv420p",
                "-colorspace",
                "bt709",
                "-color_primaries",
                "bt709",
                "-color_trc",
                "bt709",
                "-c:v",
                "h264_nvenc",
                "-preset",
                "p6",
                "-rc",
                "vbr",
                "-cq",
                "20",
                "-b:v",
                "0",
                "-g",
                "60",
                f"cache/part{j}.mp4",
            ],
            stdin=sp.PIPE,
        )
        for k in range(round(s * 30), round(e * 30)):
            enc.stdin.write(frame(k / 30))
        enc.stdin.close()
        assert enc.wait() == 0
        print(j, e, round(time.time() - t0, 2), flush=True)
    Path("cache/cuts.txt").write_text(
        "".join(f"file 'part{j}.mp4'\n" for j in range(len(cuts) - 1))
    )
    sp.run(
        [
            ff,
            "-v",
            "error",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            "cache/cuts.txt",
            "-i",
            "cache/master.wav",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "256k",
            "-metadata",
            "title=Stetho | Hear it early. Fix it small. Waste less.",
            "-movflags",
            "+faststart",
            "../stetho_demo.mp4",
        ],
        check=True,
    )


if __name__ == "__main__":
    if sys.argv[1:2] == ["look"]:
        for t in map(float, sys.argv[2:]):
            im = Image.frombytes("RGBA", (1920, 1080), frame(t)).convert("RGB")
            im.resize((960, 540)).save(f"cache/look{t}.jpg", quality=95)
    else:
        render(sys.argv[1:])
