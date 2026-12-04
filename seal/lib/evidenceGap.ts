import type { SealResult } from "./seal";

export interface GapChecklistItem {
  id: string;
  priority: "high" | "recommended" | "done";
  satisfied: boolean;
  title: string;
  reason: string;
  howTo: string;
}

export function evaluateEvidenceGaps(
  results: SealResult[],
  moduleName = "guard",
  statement = "",
  claimedWhen = "",
): GapChecklistItem[] {
  const lowerNames = results.map((r) => r.filename.toLowerCase());
  const kinds = new Set(results.map((r) => r.preTriage?.kind || "other"));
  const stmt = statement.toLowerCase();
  const mod = moduleName.toLowerCase();

  const hasImage = kinds.has("image") || lowerNames.some((n) => /\.(png|jpe?g|webp|gif)$/.test(n));
  const hasChatExport =
    kinds.has("chat_or_log") ||
    lowerNames.some((n) => n.endsWith(".txt") || n.endsWith(".json"));
  const hasCsv =
    kinds.has("financial_csv") ||
    lowerNames.some((n) => n.endsWith(".csv"));
  const hasEml =
    kinds.has("email") ||
    lowerNames.some((n) => n.endsWith(".eml"));
  const hasDoc =
    kinds.has("document") ||
    lowerNames.some((n) => /\.(pdf|docx?)$/.test(n));
  const hasAudio =
    kinds.has("audio") ||
    lowerNames.some((n) => /\.(wav|mp3|m4a|ogg|opus|webm|aac|flac)$/.test(n));
  const hasImageMissingExif = results.some(
    (r) => r.preTriage?.kind === "image" && r.preTriage?.hasExifHeader === false,
  );

  const items: GapChecklistItem[] = [];

  // 1. Export the full chat, not screenshots
  if (hasChatExport) {
    items.push({
      id: "full_chat_export",
      priority: "done",
      satisfied: true,
      title: "Full chat export preserved (.txt / .json)",
      reason: "Full exports preserve unbroken message order, sender IDs, and timezone-normalized timestamps.",
      howTo: "WhatsApp .txt / Telegram result.json / Discord .json included.",
    });
  } else {
    items.push({
      id: "full_chat_export",
      priority: hasImage ? "high" : "recommended",
      satisfied: false,
      title: "Export the full chat, not screenshots",
      reason: hasImage
        ? "You sealed image screenshots without a full chat export. Screenshots can miss surrounding context and lack cryptographic sequence continuity."
        : "Full chat exports allow investigators to cross-check message sequence diffs and behavioural escalation.",
      howTo: "WhatsApp: Chat → ⋮ → More → Export Chat (.txt). Telegram Desktop: ⋮ → Export Chat History (JSON).",
    });
  }

  // 2. Unedited original images / EXIF preservation
  if (hasImage) {
    items.push({
      id: "unedited_originals",
      priority: hasImageMissingExif ? "recommended" : "done",
      satisfied: !hasImageMissingExif,
      title: hasImageMissingExif
        ? "Also keep uncropped original device screenshots/photos"
        : "Original image metadata preserved",
      reason: hasImageMissingExif
        ? "At least one image lacks EXIF camera metadata (common after cropping, Canva edits, or messaging compression)."
        : "EXIF metadata detected; Pillow ELA & editor tag checks will verify integrity.",
      howTo: "Avoid forwarding images through WhatsApp/Telegram before sealing; seal the raw file from your Photos/Screenshots folder.",
    });
  }

  // 3. Payment / PayNow / Bank CSV for TRACE or financial disputes
  const mentionsPayment =
    mod === "trace" ||
    mod === "civic" ||
    /(paynow|transfer|bank|deposit|escrow|refund|wise|sgd|gbp|usd|invoice|scam|paid)/.test(stmt);
  if (hasCsv) {
    items.push({
      id: "payment_csv",
      priority: "done",
      satisfied: true,
      title: "Bank / PayNow transaction CSV preserved",
      reason: "Structured CSV ledgers enable automated multi-currency FX verification.",
      howTo: "Transaction CSV included.",
    });
  } else if (mentionsPayment) {
    items.push({
      id: "payment_csv",
      priority: "high",
      satisfied: false,
      title: "Export your bank, PayNow, or Wise statement (.csv)",
      reason: "A CSV transaction ledger is stronger than a screenshot receipt and enables cross-currency contradiction checks.",
      howTo: "Log in to internet banking / Wise → Transactions → Export as CSV (keep original columns).",
    });
  }

  // 4. Raw email (.eml)
  const mentionsEmail = mod === "civic" || mod === "trace" || /(email|gmail|outlook|phish|mail|invoice)/.test(stmt);
  if (hasEml) {
    items.push({
      id: "raw_email",
      priority: "done",
      satisfied: true,
      title: "Raw email with DKIM headers (.eml) preserved",
      reason: "DKIM-Signature headers help corroborate sender domain authenticity.",
      howTo: "Raw .eml file included.",
    });
  } else if (mentionsEmail) {
    items.push({
      id: "raw_email",
      priority: "recommended",
      satisfied: false,
      title: "Download the raw email (.eml) instead of printing/screenshotting",
      reason: "Raw .eml files retain DKIM-Signature and SPF routing headers.",
      howTo: "Gmail: ⋮ → Download message. Outlook: File → Save As (.eml).",
    });
  }

  // 5. Original PDF / Word document
  const mentionsDoc = /(contract|agreement|pdf|word|docx|invoice|offer letter|lease|tenancy)/.test(stmt);
  if (hasDoc) {
    items.push({
      id: "original_doc",
      priority: "done",
      satisfied: true,
      title: "Original PDF / Word document sealed",
      reason: "Preserves document metadata, revision/edit history, and font subset signatures.",
      howTo: "Document artifact included.",
    });
  } else if (mentionsDoc) {
    items.push({
      id: "original_doc",
      priority: "high",
      satisfied: false,
      title: "Seal the original PDF or Word (.docx) file, not a photo of it",
      reason: "Investigators audit PDF incremental updates and Word RSID edit history directly from the original file.",
      howTo: "Attach the original .pdf or .docx downloaded from the sender.",
    });
  }

  // 6. Voice & audio recordings
  const mentionsAudio = /(call|voice|voicemail|audio|recording|phone|spoke|whatsapp voice)/.test(stmt);
  if (hasAudio) {
    items.push({
      id: "voice_audio",
      priority: "done",
      satisfied: true,
      title: "Voice / audio recording hashed & timestamped",
      reason: "Recording SHA-256 is sealed and queued for speech-model transcription.",
      howTo: "Audio file included.",
    });
  } else if (mentionsAudio || results.length > 0) {
    items.push({
      id: "voice_audio",
      priority: mentionsAudio ? "high" : "recommended",
      satisfied: false,
      title: "Preserve any voice notes, calls, or voicemails (.wav / .mp3 / .m4a)",
      reason: "Voice recordings are hashed, timestamped, and transcribed with a free speech model upon ingestion.",
      howTo: "Export WhatsApp/Telegram voice notes or device call recordings and seal them before deleting.",
    });
  }

  // 7. Claimed event timestamp
  if (claimedWhen !== undefined) {
    items.push({
      id: "claimed_timestamp",
      priority: claimedWhen ? "done" : "recommended",
      satisfied: Boolean(claimedWhen),
      title: claimedWhen
        ? "Incident date & source timezone recorded"
        : "Record when the underlying event occurred",
      reason: "Recording the incident timestamp helps investigators detect cross-border timezone offsets accurately.",
      howTo: "Fill in 'When did the event occur?' before finalizing your certificate.",
    });
  }

  return items;
}
