import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Radio } from "lucide-react";
import { downsampleBuffer, encodeWav } from "../lib/wavEncoder";

interface LiveRecorderProps {
  durationSec?: number;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  hero?: boolean;
  onRecorded: (wavBlob: Blob, filename: string, objectUrl: string) => void;
}

export const LiveRecorder: React.FC<LiveRecorderProps> = ({
  durationSec = 5,
  disabled = false,
  label,
  compact = false,
  hero = false,
  onRecorded,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(44100);
  const stopTimeoutRef = useRef<number | null>(null);

  const cleanup = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (stopTimeoutRef.current) window.clearTimeout(stopTimeoutRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
    }
    rafRef.current = null;
    timerRef.current = null;
    stopTimeoutRef.current = null;
    streamRef.current = null;
    audioCtxRef.current = null;
  };

  useEffect(() => {
    return () => cleanup();
  }, []);

  const finishRecording = () => {
    const chunks = chunksRef.current;
    const inputRate = sampleRateRef.current;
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
    const url = URL.createObjectURL(wavBlob);
    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(11, 19);
    onRecorded(wavBlob, `live-mic-${ts}.wav`, url);
  };

  const startRecording = async () => {
    setError(null);
    chunksRef.current = [];

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Microphone API requires HTTPS or localhost.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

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
      };

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(ctx.destination);

      setIsRecording(true);
      setElapsed(0);

      const startedAt = performance.now();
      timerRef.current = window.setInterval(() => {
        setElapsed(Math.min(durationSec, (performance.now() - startedAt) / 1000));
      }, 80);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const c2d = canvas.getContext("2d");
        if (!c2d) return;

        analyser.getByteTimeDomainData(dataArray);
        const w = canvas.width;
        const h = canvas.height;
        c2d.fillStyle = "#0B0F14";
        c2d.fillRect(0, 0, w, h);

        c2d.strokeStyle = "rgba(56, 189, 248, 0.14)";
        c2d.lineWidth = 1;
        c2d.beginPath();
        c2d.moveTo(0, h / 2);
        c2d.lineTo(w, h / 2);
        c2d.stroke();

        c2d.strokeStyle = "#38BDF8";
        c2d.lineWidth = 2.2;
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
        finishRecording();
      }, durationSec * 1000);
    } catch (err) {
      cleanup();
      setIsRecording(false);
      setError(
        err instanceof Error
          ? `Mic access denied or unavailable: ${err.message}`
          : "Could not access microphone."
      );
    }
  };

  const progressPct = Math.min(100, (elapsed / durationSec) * 100);

  return (
    <div className="space-y-3">
      {hero ? (
        <button
          type="button"
          disabled={disabled}
          onClick={isRecording ? finishRecording : startRecording}
          className={`w-full rounded-2xl py-5 px-4 flex flex-col items-center justify-center gap-2.5 border transition-all active:scale-[0.98] ${
            isRecording
              ? "bg-red-500/15 border-red-500/60 text-red-200"
              : "bg-sky-500/15 border-sky-400/60 text-slate-100 hover:bg-sky-500/20"
          } disabled:opacity-40`}
        >
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center border-2 transition-all ${
              isRecording
                ? "bg-red-500/25 border-red-400 animate-pulse"
                : "bg-sky-500/20 border-sky-400"
            }`}
          >
            {isRecording ? (
              <Square className="w-6 h-6 fill-red-400 text-red-400" />
            ) : (
              <Mic className="w-7 h-7 text-sky-300" />
            )}
          </div>
          <div className="text-center">
            <div className="text-base font-semibold">
              {isRecording
                ? `Listening… ${elapsed.toFixed(1)}s / ${durationSec}s`
                : label ?? `Tap to Listen (${durationSec}s)`}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              {isRecording
                ? "Tap again to analyze early"
                : "Hold phone near motor, fan, or pump housing"}
            </div>
          </div>
        </button>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={isRecording ? finishRecording : startRecording}
          className={`w-full flex items-center justify-center gap-2.5 rounded-xl font-semibold transition-all border min-h-[44px] active:scale-[0.99] ${
            compact ? "px-3 py-2.5 text-xs" : "px-4 py-3 text-sm"
          } ${
            isRecording
              ? "bg-red-500/15 border-red-500/60 text-red-200"
              : "bg-sky-500/15 border-sky-400/50 text-sky-100 hover:bg-sky-500/25"
          } disabled:opacity-40`}
        >
          {isRecording ? (
            <>
              <Square className="w-4 h-4 fill-red-400 text-red-400" />
              <span className="font-mono">
                {elapsed.toFixed(1)}s / {durationSec}s — Stop
              </span>
            </>
          ) : (
            <>
              <Mic className="w-4 h-4 text-sky-400" />
              <span>{label ?? `Record Live (${durationSec}s)`}</span>
            </>
          )}
        </button>
      )}

      {isRecording && (
        <div className="rounded-xl border border-sky-500/30 bg-obsidian p-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-sky-300">
            <span className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 animate-pulse text-red-400" />
              Live 16 kHz capture
            </span>
            <span>{Math.round(progressPct)}%</span>
          </div>
          <canvas
            ref={canvasRef}
            width={380}
            height={compact ? 56 : 72}
            className="w-full rounded-lg bg-obsidian block"
          />
          <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-75"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
    </div>
  );
};
