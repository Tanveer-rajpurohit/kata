"use client";

import { useState } from "react";
import { encodeQr } from "../../lib/qr";

export interface TicketImageData {
  code: string;
  eventName: string;
  category: string;
  when: string;
  venue: string;
  holder: string;
  admits: number;
  reference: string;
  photo: string;
}

const W = 1080;
const H = 1920;
const PAD = 80;
const INK = "#111111";
const MUTED = "#666666";
const SUN = "#f8efae";

/** Resolve a next/font CSS variable to the hashed family name the canvas can use. */
const fontVar = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // Uploaded photos come from object storage on another origin; without CORS
    // mode the canvas is tainted and toBlob() throws. MinIO and S3 send the header.
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

/**
 * Draws a phone-wallpaper sized ticket (1080x1920) on a canvas and saves it as
 * PNG. Canvas text uses the page's already-loaded fonts, so the download matches
 * the screen without shipping font files or a server renderer.
 */
async function renderTicket(t: TicketImageData): Promise<Blob> {
  await document.fonts.ready;
  const sans = fontVar("--font-figtree", "sans-serif");
  const display = fontVar("--font-funnel", "sans-serif");
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Photo band, cropped to fill.
  const photo = await loadImage(t.photo);
  const bandH = 560;
  const scale = Math.max(W / photo.width, bandH / photo.height);
  const sw = W / scale;
  const sh = bandH / scale;
  ctx.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) / 2, sw, sh, 0, 0, W, bandH);

  ctx.font = `80px Relieve, ${display}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText("Kata", PAD, 140);

  let y = bandH + 96;
  ctx.fillStyle = MUTED;
  ctx.font = `600 28px ${sans}`;
  ctx.fillText(t.category.toUpperCase(), PAD, y);
  y += 80;
  ctx.fillStyle = INK;
  ctx.font = `700 72px ${display}`;
  ctx.fillText(t.eventName, PAD, y, W - PAD * 2);

  const facts: [string, string][] = [
    ["When", t.when],
    ["Where", t.venue],
    ["Name", t.holder],
    ["Admits", `${t.admits} ${t.admits === 1 ? "person" : "people"}`],
  ];
  y += 80;
  for (const [label, value] of facts) {
    ctx.fillStyle = MUTED;
    ctx.font = `600 26px ${sans}`;
    ctx.fillText(label.toUpperCase(), PAD, y);
    ctx.fillStyle = INK;
    ctx.font = `500 38px ${sans}`;
    ctx.fillText(value, PAD, y + 50, W - PAD * 2);
    y += 116;
  }

  // Perforation and the yellow stub with the QR.
  const stubTop = H - 680;
  ctx.fillStyle = SUN;
  ctx.fillRect(0, stubTop, W, H - stubTop);
  ctx.strokeStyle = INK;
  ctx.setLineDash([16, 14]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, stubTop);
  ctx.lineTo(W, stubTop);
  ctx.stroke();
  ctx.setLineDash([]);

  const modules = encodeQr(t.code);
  const qrBox = 440;
  const quiet = 4;
  const cell = qrBox / (modules.length + quiet * 2);
  const qx = (W - qrBox) / 2;
  const qy = stubTop + 72;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(qx, qy, qrBox, qrBox);
  ctx.fillStyle = INK;
  modules.forEach((row, my) =>
    row.forEach((dark, mx) => {
      if (dark) ctx.fillRect(qx + (mx + quiet) * cell, qy + (my + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
    }),
  );
  ctx.textAlign = "center";
  ctx.font = `600 32px ${sans}`;
  ctx.fillText("Show this at the door", W / 2, qy + qrBox + 64);
  ctx.fillStyle = MUTED;
  ctx.font = `500 26px ${sans}`;
  ctx.fillText(`Ref ${t.reference}`, W / 2, qy + qrBox + 108);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not create the image"))), "image/png"),
  );
}

export function DownloadTicketButton({ ticket, fileName }: { ticket: TicketImageData; fileName: string }) {
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");

  const download = async () => {
    setState("working");
    try {
      const url = URL.createObjectURL(await renderTicket(ticket));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={download} disabled={state === "working"} aria-busy={state === "working"} className="btn btn-primary">
        {state === "working" ? "Preparing" : "Download ticket"}
      </button>
      {state === "failed" && <p role="alert" className="text-sm text-danger">Couldn&apos;t save the image. Try again, or take a screenshot.</p>}
    </div>
  );
}
