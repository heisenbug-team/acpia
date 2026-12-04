/**
 * Browser-side SHA-256 hashing & Client-Side Pre-Triage Preview.
 * The file never leaves the device during sealing.
 */

export interface PreTriageMeta {
  kind: "image" | "chat_or_log" | "email" | "financial_csv" | "audio" | "document" | "other";
  dimensions?: string;
  aspectRatio?: string;
  detectedFormat?: string;
  hasExifHeader?: boolean;
  lineCount?: number;
  note: string;
}

export interface SealResult {
  sha256: string;
  sizeBytes: number;
  mimeType: string;
  filename: string;
  sealedAt: string;
  sourceTimezone: string;
  preTriage?: PreTriageMeta;
}

export const MAX_SEAL_FILE_BYTES = 500 * 1024 * 1024; // 500 MB, matches backend MAX_UPLOAD_SIZE_MB

async function computePreTriage(file: File, buffer: ArrayBuffer): Promise<PreTriageMeta> {
  const lower = file.name.toLowerCase();
  const mime = file.type || "";

  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
    let dimensions: string | undefined;
    let aspectRatio: string | undefined;
    try {
      const url = URL.createObjectURL(file);
      const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.width, h: img.height });
        img.onerror = reject;
        img.src = url;
      });
      URL.revokeObjectURL(url);
      dimensions = `${dims.w} × ${dims.h}px`;
      aspectRatio = `${(Math.max(dims.w, dims.h) / Math.max(1, Math.min(dims.w, dims.h))).toFixed(2)}:1`;
    } catch {
      // ignore decode error
    }

    // Quick JPEG Exif APP1 marker check (0xFFE1 + "Exif")
    const bytes = new Uint8Array(buffer.slice(0, 4096));
    let hasExif = false;
    for (let i = 0; i < bytes.length - 5; i++) {
      if (bytes[i] === 0x45 && bytes[i + 1] === 0x78 && bytes[i + 2] === 0x69 && bytes[i + 3] === 0x66) {
        hasExif = true;
        break;
      }
    }

    return {
      kind: "image",
      dimensions,
      aspectRatio,
      hasExifHeader: hasExif,
      detectedFormat: mime || "image/*",
      note: hasExif
        ? "EXIF header detected in-browser. Full Pillow ELA & editor tag scan will run on investigator ingestion."
        : "No EXIF camera block detected (common for screenshots & social-media exports). Full ELA will run if ingested.",
    };
  }

  if (lower.endsWith(".eml") || mime === "message/rfc822") {
    const txt = new TextDecoder().decode(buffer.slice(0, 16384));
    const hasDkim = /^dkim-signature:/im.test(txt);
    return {
      kind: "email",
      detectedFormat: "Email (.eml)",
      note: hasDkim
        ? "DKIM-Signature header detected locally."
        : "Email headers detected (no DKIM-Signature header found in preview).",
    };
  }

  if (lower.endsWith(".csv") || mime === "text/csv") {
    const txt = new TextDecoder().decode(buffer.slice(0, 32768));
    const lines = txt.split(/\r?\n/).filter(Boolean).length;
    return {
      kind: "financial_csv",
      detectedFormat: "Payment / Bank / PayNow CSV",
      lineCount: lines,
      note: `Structured CSV ledger (~${lines}+ rows in preview) ready for TRACE FX normalization.`,
    };
  }

  if (lower.endsWith(".json") || mime === "application/json" || lower.endsWith(".txt") || mime.startsWith("text/")) {
    const txt = new TextDecoder().decode(buffer.slice(0, 32768));
    let fmt = "Plaintext / WhatsApp Chat Export";
    if (lower.endsWith(".json") || txt.trim().startsWith("{") || txt.trim().startsWith("[")) {
      fmt = txt.includes('"messages"') && txt.includes('"type"') ? "Telegram JSON Export" : "Discord / Chat JSON Export";
    }
    const lines = txt.split(/\r?\n/).filter(Boolean).length;
    return {
      kind: "chat_or_log",
      detectedFormat: fmt,
      lineCount: lines,
      note: `${fmt} detected locally. Timestamps will be normalized using your captured IANA timezone.`,
    };
  }

  if (mime.startsWith("audio/") || /\.(wav|mp3|m4a|ogg|opus|webm|aac|flac)$/i.test(lower)) {
    let durNote = "";
    try {
      const url = URL.createObjectURL(file);
      const dur = await new Promise<number>((resolve) => {
        const audio = document.createElement("audio");
        audio.preload = "metadata";
        audio.onloadedmetadata = () => resolve(Number.isFinite(audio.duration) ? audio.duration : 0);
        audio.onerror = () => resolve(0);
        audio.src = url;
      });
      URL.revokeObjectURL(url);
      if (dur > 0) durNote = ` (${dur.toFixed(1)}s)`;
    } catch {
      // ignore metadata decode failure
    }
    return {
      kind: "audio",
      detectedFormat: `${mime || "audio/*"}${durNote}`,
      note: "Voice/audio recording hashed & timestamped locally. Free speech-to-text transcription runs upon case ingestion.",
    };
  }

  if (mime === "application/pdf" || lower.endsWith(".pdf") || lower.endsWith(".docx") || lower.endsWith(".doc") || mime.includes("wordprocessingml")) {
    const isPdf = mime === "application/pdf" || lower.endsWith(".pdf");
    return {
      kind: "document",
      detectedFormat: isPdf ? "PDF Document (.pdf)" : "Word Document (.docx/.doc)",
      note: isPdf
        ? "PDF hashed locally. Metadata, incremental %%EOF edit history, and font subset anomalies will be audited."
        : "Word document hashed locally. Core metadata, RSID edit sessions, tracked changes, and font overrides will be audited.",
    };
  }

  return {
    kind: "other",
    detectedFormat: mime || "Binary Artifact",
    note: "Cryptographic SHA-256 fingerprint computed locally.",
  };
}

/** Hashes entirely in-browser. No network call. The file never leaves the device. */
export async function sealFile(file: File, sourceTimezone?: string): Promise<SealResult> {
  if (file.size > MAX_SEAL_FILE_BYTES) {
    throw new Error(
      `This file is ${formatSize(file.size)}, which is larger than this browser can safely fingerprint (500 MB limit). Try a shorter export or a smaller file.`
    );
  }
  let sha256: string;
  const buffer = await file.arrayBuffer();
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    sha256 = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } else {
    const CryptoJS = (await import("crypto-js")).default;
    const wordArray = CryptoJS.lib.WordArray.create(buffer);
    sha256 = CryptoJS.SHA256(wordArray).toString(CryptoJS.enc.Hex);
  }

  const tz =
    sourceTimezone ||
    (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      } catch {
        return "UTC";
      }
    })();

  const preTriage = await computePreTriage(file, buffer);

  return {
    sha256,
    sizeBytes: file.size,
    mimeType: file.type || "application/octet-stream",
    filename: file.name,
    sealedAt: new Date().toISOString(),
    sourceTimezone: tz,
    preTriage,
  };
}

export function formatHash(sha256: string): string {
  return sha256.match(/.{1,16}/g)?.join("  ") ?? sha256;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
