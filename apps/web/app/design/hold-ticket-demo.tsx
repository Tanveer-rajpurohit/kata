"use client";

import { useEffect, useState } from "react";

const HOLD_SECONDS = 5 * 60;
type Stage = "held" | "confirmed" | "released";

/** The one memorable element (DESIGN.md §7). In the app, expiresAt comes from the server. */
export function HoldTicketDemo() {
  const [stage, setStage] = useState<Stage>("held");
  const [secondsLeft, setSecondsLeft] = useState(HOLD_SECONDS);
  const [runKey, setRunKey] = useState(0);

  useEffect(() => {
    if (stage !== "held") return;
    const timer = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [stage, runKey]);

  const restart = () => {
    setStage("held");
    setSecondsLeft(HOLD_SECONDS);
    setRunKey((k) => k + 1);
  };
  const mm = String(Math.floor(secondsLeft / 60)).padStart(1, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="flex flex-col gap-6">
      <div key={runKey} className="ticket animate-ticket-in flex min-h-48 overflow-hidden rounded-md bg-surface shadow-ticket">
        <div className="flex flex-1 flex-col justify-between gap-4 p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">Concert · Arena 4</p>
            <h3 className="mt-2 font-display text-2xl font-bold leading-tight">Night frequencies</h3>
          </div>
          <dl className="grid grid-cols-3 gap-4 text-sm">
            <div><dt className="text-text-muted">Date</dt><dd className="font-medium">Sat 20 Dec</dd></div>
            <div><dt className="text-text-muted">Doors</dt><dd className="font-medium tabular-nums">19:30</dd></div>
            <div><dt className="text-text-muted">Tickets</dt><dd className="font-medium tabular-nums">2</dd></div>
          </dl>
        </div>

        <div className="relative w-[30%] border-l-2 border-dashed border-sage">
          <div className={`flex h-full flex-col items-center justify-center gap-2 p-4 ${stage === "released" ? "animate-tear" : ""}`}>
            <span className="font-numeral text-4xl tabular-nums">₹1,800</span>
            {stage === "held" && (
              <span className="rounded-sm bg-highlight px-2 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-jet">
                Held
              </span>
            )}
            {stage === "confirmed" && (
              <span className="animate-stamp rounded-sm border-2 border-jet px-2 py-1 text-xs font-bold uppercase tracking-[0.12em] text-jet">
                Confirmed
              </span>
            )}
          </div>
          {stage === "held" && (
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-2 origin-left bg-highlight transition-transform duration-1000 ease-linear"
              style={{ transform: `scaleX(${secondsLeft / HOLD_SECONDS})` }}
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-sm text-text-muted" aria-live="polite">
          {stage === "held" && <>Seats held for <span className="font-semibold tabular-nums text-text">{mm}:{ss}</span></>}
          {stage === "confirmed" && "Booking confirmed. Seats are yours."}
          {stage === "released" && "Hold released. Seats went back to the event."}
        </p>
        {stage === "held" ? (
          <>
            <button type="button" onClick={() => setStage("released")} className="btn btn-secondary">Release</button>
            <button type="button" onClick={() => setStage("confirmed")} className="btn btn-primary">Confirm 2 tickets</button>
          </>
        ) : (
          <button type="button" onClick={restart} className="btn btn-secondary">Run again</button>
        )}
      </div>
    </div>
  );
}
