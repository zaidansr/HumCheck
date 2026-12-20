import React, { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { Camera, QrCode, Radio, ShieldCheck, Square, Video } from "lucide-react";
import { downsampleBuffer, encodeWav } from "../lib/wavEncoder";

interface VideoAudioRecorderProps {
  durationSec?: number;
  disabled?: boolean;
  onCaptured: (payload: {
    audioBlob: Blob;
    filename: string;
    audioUrl: string;
    thumbnailUrl: string | null;
    barcode: string | null;
    visualWobble: number;
  }) => void;
  onFallbackToAudioOnly?: () => void;
}

export const VideoAudioRecorder: React.FC<VideoAudioRecorderProps> = ({
  durationSec = 5,
  disabled = false,
  onCaptured,
  onFallbackToAudioOnly,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null);
  const [liveShieldHint, setLiveShieldHint] = useState<"clean" | "clipping">("clean");
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const scanIntervalRef = useRef<number | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(44100);
  const barcodeRef = useRef<string | null>(null);
  const thumbnailBlobRef = useRef<Blob | null>(null);
  const prevLumaRef = useRef<Uint8Array | null>(null);
  const wobbleSamplesRef = useRef<number[]>([]);
  const zxingReaderRef = useRef<BrowserMultiFormatReader | null>(null);

  const cleanup = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (stopTimeoutRef.current) window.clearTimeout(stopTimeoutRef.current);
    if (scanIntervalRef.current) window.clearInterval(scanIntervalRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    rafRef.current = null;
    timerRef.current = null;
    stopTimeoutRef.current = null;
    scanIntervalRef.current = null;
    streamRef.current = null;
    audioCtxRef.current = null;
    setCameraReady(false);
  };

  useEffect(() => {
    return () => cleanup();
  }, []);

  /** Sample current video frame for thumbnail, visual wobble delta, and live Barcode/QR decode. */
  const inspectVideoFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    // 1. Grab one crisp JPEG thumbnail
    if (!thumbnailBlobRef.current) {
      const tw = Math.min(640, video.videoWidth);
      const th = Math.round((video.videoHeight / video.videoWidth) * tw);
      const c = document.createElement("canvas");
      c.width = tw;
      c.height = th;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, tw, th);
        c.toBlob((b) => {
          if (b && !thumbnailBlobRef.current) thumbnailBlobRef.current = b;
        }, "image/jpeg", 0.78);
      }
    }

    // 2. Measure lightweight frame-to-frame visual wobble (64x36 grayscale diff)
    const w = 64;
    const h = 36;
    const wc = document.createElement("canvas");
    wc.width = w;
    wc.height = h;
    const wctx = wc.getContext("2d");
    if (wctx) {
      wctx.drawImage(video, 0, 0, w, h);
      const imgData = wctx.getImageData(0, 0, w, h).data;
      const luma = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        luma[i] = (imgData[i * 4] * 77 + imgData[i * 4 + 1] * 150 + imgData[i * 4 + 2] * 29) >> 8;
      }
      if (prevLumaRef.current) {
        let diff = 0;
        for (let i = 0; i < luma.length; i++) {
          diff += Math.abs(luma[i] - prevLumaRef.current[i]);
        }
        const meanDiff = diff / luma.length;
        wobbleSamplesRef.current.push(meanDiff);
      }
      prevLumaRef.current = luma;
    }

    // 3. Live Barcode / QR code scan (native BarcodeDetector first, ZXing fallback)
    if (!barcodeRef.current) {
      try {
        const NativeDetector = (
          window as unknown as {
            BarcodeDetector?: new () => { detect: (src: CanvasImageSource) => Promise<Array<{ rawValue?: string }>> };
          }
        ).BarcodeDetector;
        if (NativeDetector) {
          const detector = new NativeDetector();
          const codes = await detector.detect(video);
          const found = codes.find((c) => c.rawValue)?.rawValue?.trim();
          if (found) {
            barcodeRef.current = found;
            setScannedBarcode(found);
            return;
          }
        }
      } catch {
        // fall through to ZXing
      }

      try {
        if (!zxingReaderRef.current) {
          zxingReaderRef.current = new BrowserMultiFormatReader();
        }
        const scanCanvas = document.createElement("canvas");
        const sw = Math.min(640, video.videoWidth);
        const sh = Math.round((video.videoHeight / video.videoWidth) * sw);
        scanCanvas.width = sw;
        scanCanvas.height = sh;
        const sctx = scanCanvas.getContext("2d");
        if (sctx) {
          sctx.drawImage(video, 0, 0, sw, sh);
          const decoded = zxingReaderRef.current.decodeFromCanvas(scanCanvas);
          const text = decoded.getText()?.trim();
          if (text) {
            barcodeRef.current = text;
            setScannedBarcode(text);
          }
        }
      } catch {
        // NotFoundException is normal when no barcode is in frame
      }
    }
  };

  const finishCapture = () => {
    const chunks = chunksRef.current;
    const inputRate = sampleRateRef.current;
    const foundCode = barcodeRef.current;
    const thumbBlob = thumbnailBlobRef.current;
    const wobbles = wobbleSamplesRef.current;

    cleanup();
    setIsRecording(false);
    setElapsed(0);

    if (!chunks.length) return;
    const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    const downsampled = downsampleBuffer(merged, inputRate, 16000);
    const wavBlob = encodeWav(downsampled, 16000);
    const audioUrl = URL.createObjectURL(wavBlob);
    const thumbnailUrl = thumbBlob ? URL.createObjectURL(thumbBlob) : null;

    // Normalize visual wobble to 0..100
    const avgWobble =
      wobbles.length > 0 ? wobbles.reduce((a, b) => a + b, 0) / wobbles.length : 0;
    const visualWobble = Math.min(100, Math.round(avgWobble * 3.5));

    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(11, 19);
    onCaptured({
      audioBlob: wavBlob,
      filename: foundCode ? `asset-${foundCode.slice(-8)}.wav` : `field-scan-${ts}.wav`,
      audioUrl,
      thumbnailUrl,
      barcode: foundCode,
      visualWobble,
    });
  };

  const startCapture = async () => {
    setError(null);
    setScannedBarcode(null);
    setLiveShieldHint("clean");
    chunksRef.current = [];
    barcodeRef.current = null;
    thumbnailBlobRef.current = null;
    prevLumaRef.current = null;
    wobbleSamplesRef.current = [];

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera + mic require HTTPS or localhost.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
        setCameraReady(true);
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      sampleRateRef.current = ctx.sampleRate;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      const processor = ctx.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (e) => {
        const data = e.inputBuffer.getChannelData(0);
        chunksRef.current.push(new Float32Array(data));
        let maxAbs = 0;
        for (let i = 0; i < data.length; i += 8) {
          const a = Math.abs(data[i]);
          if (a > maxAbs) maxAbs = a;
        }
        setLiveShieldHint(maxAbs >= 0.97 ? "clipping" : "clean");
      };

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(ctx.destination);

      setIsRecording(true);
      setElapsed(0);

      // Inspect video every 450 ms for barcode/QR + wobble
      scanIntervalRef.current = window.setInterval(() => {
        void inspectVideoFrame();
      }, 450);

      const startedAt = performance.now();
      timerRef.current = window.setInterval(() => {
        setElapsed(Math.min(durationSec, (performance.now() - startedAt) / 1000));
      }, 80);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        const canvas = waveCanvasRef.current;
        if (!canvas) return;
        const c2d = canvas.getContext("2d");
        if (!c2d) return;

        analyser.getByteTimeDomainData(dataArray);
        const w = canvas.width;
        const h = canvas.height;
        c2d.fillStyle = "#F8FAFC";
        c2d.fillRect(0, 0, w, h);

        c2d.strokeStyle = "#CBD5E1";
        c2d.lineWidth = 1;
        c2d.beginPath();
        c2d.moveTo(0, h / 2);
        c2d.lineTo(w, h / 2);
        c2d.stroke();

        c2d.strokeStyle = "#0284C7";
        c2d.lineWidth = 2.4;
        c2d.beginPath();
        const sliceWidth = w / dataArray.length;
        let x = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = dataArray[i] / 128.0;
          const y = (v * h) / 2;
          if (i === 0) c2d.moveTo(x, y);
          else c2d.lineTo(x, y);
          x += sliceWidth;
        }
        c2d.stroke();
        rafRef.current = requestAnimationFrame(draw);
      };
      rafRef.current = requestAnimationFrame(draw);

      stopTimeoutRef.current = window.setTimeout(() => {
        finishCapture();
      }, durationSec * 1000);
    } catch (err) {
      cleanup();
      setIsRecording(false);
      setError(
        err instanceof Error
          ? `Camera/mic unavailable: ${err.message}`
          : "Could not access camera and microphone."
      );
    }
  };

  const progressPct = Math.min(100, (elapsed / durationSec) * 100);

  return (
    <div className="space-y-3">
      {/* Live Camera Viewfinder with Barcode/QR overlay */}
      <div
        className={`relative rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-900 transition-all ${
          isRecording || cameraReady ? "h-48 block" : "hidden"
        }`}
      >
        <video ref={videoRef} muted playsInline autoPlay className="w-full h-full object-cover" />
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-xs font-bold shadow">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            REC {elapsed.toFixed(1)}s
          </span>
          {scannedBarcode ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-mono font-bold shadow truncate max-w-[180px]">
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              {scannedBarcode}
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold">
              Aim at machine or barcode
            </span>
          )}
        </div>

        {/* Live Noise Shield status pill at bottom of viewfinder */}
        <div className="absolute bottom-2.5 left-2.5">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shadow ${
              liveShieldHint === "clipping"
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-900/80 text-emerald-300"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {liveShieldHint === "clipping"
              ? "Too close — move back 6 in"
              : "Factory Noise Shield active"}
          </span>
        </div>
      </div>

      {/* Main Glove-Friendly Capture Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={isRecording ? finishCapture : startCapture}
        className={`w-full rounded-2xl py-5 px-4 flex flex-col items-center justify-center gap-2.5 border-2 transition-all active:scale-[0.98] shadow-sm ${
          isRecording
            ? "bg-red-600 border-red-700 text-white"
            : "bg-sky-600 hover:bg-sky-700 border-sky-700 text-white"
        } disabled:opacity-45`}
      >
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center border-2 transition-all ${
            isRecording
              ? "bg-white/20 border-white animate-pulse"
              : "bg-white/15 border-white/70"
          }`}
        >
          {isRecording ? (
            <Square className="w-6 h-6 fill-white text-white" />
          ) : (
            <Video className="w-8 h-8 text-white" />
          )}
        </div>
        <div className="text-center">
          <div className="text-lg font-extrabold tracking-tight">
            {isRecording
              ? `Scanning… ${elapsed.toFixed(1)}s / ${durationSec}s`
              : `Tap to Scan Machine (${durationSec}s)`}
          </div>
          <div className="text-xs font-medium text-white/90 mt-0.5">
            {isRecording
              ? "Filtering out talking & random bangs automatically"
              : "Listens + scans barcode/QR tag + measures wobble"}
          </div>
        </div>
      </button>

      {isRecording && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-1.5">
          <canvas
            ref={waveCanvasRef}
            width={360}
            height={48}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 block"
          />
          <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-600 transition-all duration-75"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-2">
          <p className="text-xs font-semibold text-red-800 flex items-center gap-1.5">
            <Camera className="w-4 h-4 shrink-0" />
            {error}
          </p>
          {onFallbackToAudioOnly && (
            <button
              type="button"
              onClick={onFallbackToAudioOnly}
              className="text-xs font-bold text-sky-700 underline"
            >
              Switch to Sound Only mode →
            </button>
          )}
        </div>
      )}
    </div>
  );
};
