"""Drive the shipping offline app with a fixture camera, QR tag and WAV inputs."""

from voice import ff, sp, Path
from playwright.sync_api import sync_playwright
import json, re, qrcode, numpy as np, wave, base64
from PIL import Image

dist = Path("../../frontend/dist").resolve()
C = Path("cache").resolve()
fan = next(Path("C:/Zaidan/Stockfootage").glob("854118*"))
qrcode.make("FAN-024").save(C / "tag.png")
sp.run(
    [
        ff,
        "-loglevel",
        "error",
        "-y",
        "-i",
        fan,
        "-i",
        C / "tag.png",
        "-filter_complex",
        "[0:v]scale=960:540,crop=800:450:0:40,fps=15[v];[1:v]scale=174:174:flags=neighbor[q];[v][q]overlay=535:135,format=yuv420p",
        "-t",
        "7",
        C / "camera.y4m",
    ],
    check=True,
)


def wav(room):
    with wave.open(str(dist / "samples/worn_bearing_fan.wav")) as w:
        a = np.frombuffer(w.readframes(64000), "<i2") / 32768
    rng = np.random.default_rng(4)
    y = rng.normal(0, 0.001, 96000)
    if not room:
        y += np.resize(a, 96000) * 0.21
        t = np.arange(4000) / 16000
        y[37440:41440] += (
            0.84
            * np.exp(-16 * t)
            * (0.48 * np.sin(2 * np.pi * 1750 * t) + 0.52 * rng.uniform(-1, 1, len(t)))
        )
    path = C / ("room.wav" if room else "input.wav")
    with wave.open(str(path), "wb") as f:
        f.setparams((1, 2, 16000, 0, "NONE", ""))
        f.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())
    return base64.b64encode(path.read_bytes()).decode()


with sync_playwright() as pw:
    b = pw.chromium.launch(
        args=[
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream",
            "--use-file-for-fake-video-capture=" + str(C / "camera.y4m"),
            "--autoplay-policy=no-user-gesture-required",
        ]
    )
    p = b.new_page(
        viewport={"width": 400, "height": 840},
        device_scale_factor=3,
        service_workers="block",
        is_mobile=True,
        has_touch=True,
    )
    p.set_default_timeout(4800)

    def route(r):
        path = dist / (r.request.url.split(".test/")[-1].split("?")[0] or "index.html")
        if path.is_file():
            r.fulfill(path=path)
        else:
            r.fulfill(status=404, body="")

    p.route("**/*", route)
    p.goto("https://stetho.test/")
    p.add_script_tag(path="screen_copy.js")
    p.evaluate(
        """([room,fan])=>{
      const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia=async opt=>{
        let st=opt.video ? await get({video:true}) : new MediaStream();
        const ctx=new AudioContext(),dst=ctx.createMediaStreamDestination(),src=ctx.createBufferSource();
        src.buffer=await ctx.decodeAudioData(Uint8Array.from(atob(opt.video?fan:room),c=>c.charCodeAt(0)).buffer);
        src.connect(dst); src.start(); st.addTrack(dst.stream.getAudioTracks()[0]);return st;
      }
    }""",
        [wav(True), wav(False)],
    )

    scans = []

    def snap(n, long=False):
        p.wait_for_timeout(120 if n.startswith("scan") else 270)
        if long:
            h = p.locator("main").evaluate("m=>m.scrollHeight")
            p.set_viewport_size(dict(width=400, height=h + 160))
            p.locator("main").evaluate("m=>m.scrollTop=0")
            p.wait_for_timeout(260)
        body = p.locator("body").inner_text()
        assert "/" not in body
        if n.startswith("scan"):
            elapsed = re.search(r"REC (\d+\.\d+)s", body)
            if elapsed:
                scans.append((float(elapsed[1]), n))
        if n == "result":
            clean = int(re.search(r"Noise Shield: (\d+)% clean", body)[1])
            assert len(scans) >= 4, scans
            (C / "capture.json").write_text(json.dumps({"clean": clean, "scans": scans}))
        p.screenshot(path=C / (n + ".png"))
        im = Image.open(C / (n + ".png"))
        im.resize((400, im.height // 3)).save(C / (n + "_sm.png"))
        if long:
            p.set_viewport_size(dict(width=400, height=840))

    def click(s):
        p.get_by_text(s, exact=True).last.click()

    p.wait_for_timeout(950)
    snap("on1")
    click("Next")
    snap("on2")
    click("Next")
    snap("on3")
    click("Just show me a sample first")
    click("Listen")
    snap("home")
    snap("listen", True)
    click("Healthy Industrial Fan")
    p.wait_for_timeout(700)
    click("Listen")
    snap("healthy", True)
    click("Worn Bearing Fan (42.5 Hz)")
    p.wait_for_timeout(700)
    click("Listen")
    snap("worn", True)
    if "examples" in __import__("sys").argv:
        b.close()
        raise SystemExit
    logo = p.locator("header svg[aria-label=Stetho]").first.evaluate("s=>s.outerHTML")
    click("Get App")
    snap("install")
    click("Done")
    print(p.locator("body").inner_text()[:540], flush=True)
    click("Capture Room Noise (2s)")
    snap("room")
    snap("room2")
    snap("room3")
    p.wait_for_timeout(1100)
    snap("ready")
    click("Tap to Scan Machine (5s)")
    for i in range(10):
        snap("scan" + str(i))
    p.wait_for_timeout(3000)
    print(p.locator("body").inner_text()[:1900], flush=True)
    snap("result", True)
    click("Sound Map")
    snap("map", True)
    click("Result")
    click("Mark as Repaired")
    snap("fixed", True)
    click("Saved")
    snap("saved", True)
    p.get_by_text("Learn My Machine", exact=False).last.click()
    snap("learn")
    p.set_content("<style>body{margin:0}svg{width:400px;height:auto}</style>" + logo)
    p.locator("svg").screenshot(path=C / "logo.png", omit_background=True)
    b.close()
