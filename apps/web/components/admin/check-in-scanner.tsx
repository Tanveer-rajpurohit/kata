"use client";

import { useEffect, useRef, useState } from "react";
import { useCheckIn } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import type { ApiErrorCode, CheckIn, Event } from "../../lib/api/types";
import { formatTime } from "../../lib/format";

// Same QR seen again within this window is the camera re-reading it, not a new scan.
const SAME_CODE_COOLDOWN_MS = 3000;
const SCAN_INTERVAL_MS = 300;
const RECENT_LIMIT = 8;

type ScanError = Extract<ApiErrorCode, "TICKET_NOT_FOUND" | "TICKET_WRONG_EVENT" | "TICKET_NOT_VALID">;
const SCAN_ERRORS: readonly ApiErrorCode[] = ["TICKET_NOT_FOUND", "TICKET_WRONG_EVENT", "TICKET_NOT_VALID"];
type Result =
  | { kind: "admitted"; checkIn: CheckIn }
  | { kind: "error"; code: ScanError }
  /** Not an answer about the ticket (offline, session ended): scan again, don't turn them away. */
  | { kind: "failed"; message: string };
interface RecentScan {
  id: number;
  at: number;
  result: Result;
}

// Minimal typing for the Shape Detection API (Chromium, Android, Safari 17+); not in lib.dom yet.
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;
const barcodeDetector = () => (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;

// jsQR runs on the main thread: a 480px frame keeps each pass short enough not to stutter the video.
const FALLBACK_FRAME_WIDTH = 480;

type QrReader = (video: HTMLVideoElement) => Promise<string | undefined>;

/**
 * Native BarcodeDetector where it works (Android Chrome, recent Safari); jsQR
 * everywhere else (Chrome on Windows, older iPhones). jsQR loads only here, on demand.
 */
async function createQrReader(): Promise<QrReader> {
  const Native = barcodeDetector();
  if (Native) {
    try {
      const detector = new Native({ formats: ["qr_code"] });
      return async (video) => (await detector.detect(video))[0]?.rawValue;
    } catch {
      // Some desktop builds expose the class but support no formats: fall through to jsQR.
    }
  }
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    if (!context || !video.videoWidth) return undefined;
    const scale = Math.min(1, FALLBACK_FRAME_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" })?.data;
  };
}

const MESSAGES: Record<ScanError, { title: string; body: string }> = {
  TICKET_WRONG_EVENT: { title: "Wrong event", body: "This ticket is for a different event." },
  TICKET_NOT_VALID: { title: "Not valid", body: "This booking was cancelled, so the ticket no longer works." },
  TICKET_NOT_FOUND: { title: "Not a Kata ticket", body: "The code doesn't match any ticket. Ask to see it in the app." },
};

export function CheckInScanner({ event, admittedBefore }: { event: Event; admittedBefore: number }) {
  const checkIn = useCheckIn(event.id);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastCode = useRef<{ code: string; at: number } | null>(null);
  const [camera, setCamera] = useState<"off" | "starting" | "on" | "unsupported" | "denied" | "missing">("off");
  const [manual, setManual] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [recent, setRecent] = useState<RecentScan[]>([]);
  const [admitted, setAdmitted] = useState(admittedBefore);
  const sold = event.capacity - event.seatsAvailable;

  const verify = async (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    const now = Date.now();
    if (lastCode.current && lastCode.current.code === code && now - lastCode.current.at < SAME_CODE_COOLDOWN_MS) return;
    lastCode.current = { code, at: now };
    const res = await checkIn.mutate(code);
    const next: Result = res.ok
      ? { kind: "admitted", checkIn: res.data.checkIn }
      : SCAN_ERRORS.includes(res.error.code)
        ? { kind: "error", code: res.error.code as ScanError }
        : { kind: "failed", message: errorMessage(res.error, "Couldn't check that code. Scan it again.") };
    setResult(next);
    setRecent((list) => [{ id: now, at: now, result: next }, ...list].slice(0, RECENT_LIMIT));
    if (next.kind === "admitted" && next.checkIn.isFirstScan) setAdmitted((n) => n + next.checkIn.tickets);
    navigator.vibrate?.(next.kind === "admitted" && next.checkIn.isFirstScan ? 60 : [80, 60, 80]);
  };
  const verifyRef = useRef(verify);
  useEffect(() => {
    verifyRef.current = verify;
  });

  // One stream for the whole starting -> on stretch. Keyed on this boolean, not on `camera`:
  // re-running on "starting" -> "on" would run the cleanup and stop the stream it just opened.
  const isCameraWanted = camera === "starting" || camera === "on";
  useEffect(() => {
    if (!isCameraWanted) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let isCancelled = false;
    // getUserMedia first: this is what makes the browser show its camera permission prompt.
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (s) => {
        if (isCancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = s;
        await video.play();
        const read = await createQrReader();
        if (isCancelled) return;
        setCamera("on");
        let isReading = false;
        timer = setInterval(async () => {
          if (video.readyState < 2 || isReading) return;
          isReading = true;
          const code = await read(video).catch(() => undefined);
          isReading = false;
          if (code) void verifyRef.current(code);
        }, SCAN_INTERVAL_MS);
      })
      // NotAllowedError: the person or the site settings refused. Anything else: no usable camera.
      .catch((err: unknown) => setCamera(err instanceof DOMException && err.name === "NotAllowedError" ? "denied" : "missing"));
    return () => {
      isCancelled = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [isCameraWanted]);

  // Only a missing camera API (old browser, or a page not served over https) is unsupported:
  // QR reading itself always works, natively or through jsQR.
  const startCamera = () => setCamera("mediaDevices" in navigator ? "starting" : "unsupported");

  const stopCamera = () => {
    const video = videoRef.current;
    (video?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    if (video) video.srcObject = null;
    setCamera("off");
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      <div className="flex flex-col gap-6">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-jet">
          <video ref={videoRef} muted playsInline className={`size-full object-cover ${camera === "on" ? "" : "invisible"}`} />
          {camera === "on" ? (
            <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-md border-2 border-sun" />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center text-paper">
              <p className="type-heading">
                {camera === "unsupported"
                  ? "This browser can't scan"
                  : camera === "denied"
                    ? "Camera access is blocked"
                    : camera === "missing"
                      ? "No camera found"
                      : "Scan tickets with the camera"}
              </p>
              <p className="max-w-[36ch] text-sm text-paper/80">
                {camera === "unsupported"
                  ? "This browser can't open the camera. Use a recent Chrome or Safari, or type the Ref printed under the QR."
                  : camera === "denied"
                    ? "Tap the lock or settings icon next to the address, set Camera to Allow, then tap Try again. You can also type the Ref from the ticket below."
                    : camera === "missing"
                      ? "Another app may be using it. Close it and try again, or type the Ref from the ticket below."
                      : "Tap Start camera and allow access when the browser asks. Then point it at the QR on the guest's phone or printout."}
              </p>
              {(camera === "off" || camera === "denied" || camera === "missing") && (
                <button type="button" onClick={startCamera} className="btn bg-sun text-jet hover:bg-highlight">
                  {camera === "off" ? "Start camera" : "Try again"}
                </button>
              )}
              {camera === "starting" && <p className="text-sm">Starting camera</p>}
            </div>
          )}
        </div>
        {camera === "on" && (
          <button type="button" onClick={stopCamera} className="btn btn-secondary self-start">Stop camera</button>
        )}

        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            lastCode.current = null;
            void verify(manual);
            setManual("");
          }}
        >
          <label htmlFor="ticket-code" className="text-sm font-semibold">Or type the Ref from the ticket</label>
          <div className="flex gap-2">
            <input
              id="ticket-code"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="e.g. 7F3A9C21"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="field min-w-0 flex-1 font-mono uppercase tracking-[0.12em]"
            />
            <button type="submit" disabled={checkIn.isPending} aria-busy={checkIn.isPending} className="btn btn-primary">
              {checkIn.isPending ? "Checking" : "Check"}
            </button>
          </div>
        </form>
      </div>

      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line">
          <div className="bg-ground p-4">
            <p className="type-eyebrow">Admitted</p>
            <p className="mt-1 font-numeral text-4xl tabular-nums">{admitted}</p>
          </div>
          <div className="bg-ground p-4">
            <p className="type-eyebrow">Tickets sold</p>
            <p className="mt-1 font-numeral text-4xl tabular-nums">{sold}</p>
          </div>
        </div>

        <ResultPanel result={result} />

        {recent.length > 0 && (
          <section aria-labelledby="recent" className="flex flex-col gap-3">
            <h2 id="recent" className="type-eyebrow">Recent scans</h2>
            <ul className="divide-y divide-line border-y border-line">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="flex items-center gap-3">
                    <span aria-hidden className={`size-2.5 rounded-full ${r.result.kind !== "admitted" ? "bg-danger" : r.result.checkIn.isFirstScan ? "bg-jet" : "bg-sun ring-1 ring-jet"}`} />
                    {r.result.kind === "admitted"
                      ? `${r.result.checkIn.holderName}, ${r.result.checkIn.isFirstScan ? `${r.result.checkIn.tickets} in` : `back in (scan ${r.result.checkIn.scanCount})`}`
                      : r.result.kind === "error"
                        ? MESSAGES[r.result.code].title
                        : "Not checked"}
                  </span>
                  <span className="tabular-nums text-text-muted">{formatTime(new Date(r.at).toISOString())}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function ResultPanel({ result }: { result: Result | null }) {
  if (!result) {
    return (
      <div role="status" aria-live="polite" className="flex min-h-48 flex-col justify-center rounded-lg bg-surface p-8">
        <p className="type-heading">Ready</p>
        <p className="mt-2 type-meta">Each ticket shows who it&apos;s for and how many people it admits.</p>
      </div>
    );
  }
  if (result.kind === "admitted" && !result.checkIn.isFirstScan) {
    const { holderName, tickets, checkedInAt, scanCount } = result.checkIn;
    return (
      <div role="status" aria-live="assertive" className="animate-stamp flex min-h-48 flex-col justify-center rounded-lg border-2 border-jet bg-highlight p-8 text-jet">
        <p className="type-eyebrow text-jet/70">Scanned before · scan {scanCount}</p>
        <p className="mt-2 type-title">Re-entry</p>
        <p className="mt-2 text-lg">
          {holderName} · admits <span className="font-semibold tabular-nums">{tickets}</span>
        </p>
        <p className="mt-4 text-sm font-semibold tabular-nums">First scanned at {formatTime(checkedInAt)}. Let them back in if it&apos;s the same group.</p>
      </div>
    );
  }
  if (result.kind === "admitted") {
    const { holderName, tickets, checkedInAt } = result.checkIn;
    return (
      <div role="status" aria-live="assertive" className="animate-stamp flex min-h-48 flex-col justify-center rounded-lg bg-highlight p-8 text-jet">
        <p className="type-eyebrow text-jet/70">Valid ticket · {formatTime(checkedInAt)}</p>
        <p className="mt-2 type-title">Let them in</p>
        <p className="mt-2 text-lg">
          {holderName} · admits <span className="font-semibold tabular-nums">{tickets}</span>
        </p>
      </div>
    );
  }
  const message = result.kind === "error" ? MESSAGES[result.code] : { title: "Not checked", body: result.message };
  return (
    <div role="alert" className="animate-stamp flex min-h-48 flex-col justify-center rounded-lg bg-danger p-8 text-paper">
      <p className="type-title">{message.title}</p>
      <p className="mt-2 text-paper/90">{message.body}</p>
    </div>
  );
}
