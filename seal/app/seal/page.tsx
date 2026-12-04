"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useRef, Suspense } from "react";
import { sealFile, formatHash, formatSize, type SealResult } from "@/lib/seal";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";
import { EvidenceGapChecklist } from "../components/EvidenceGapChecklist";

const COMMON_TIMEZONES = [
  "Asia/Singapore",
  "Asia/Kolkata",
  "Asia/Kuala_Lumpur",
  "Asia/Tokyo",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
];

function SealContent() {
  const router = useRouter();
  const params = useSearchParams();
  const path = params.get("path") || "guardian";
  const mod = params.get("module") || (path === "trace" || path === "civic" ? path : "guard");
  const { jurisdiction, sourceTimezone, setSourceTimezone, t } = useGlobal();

  const [results, setResults] = useState<SealResult[]>([]);
  const [sealing, setSealing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentFilename, setCurrentFilename] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [recording, setRecording] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  const startOrStopVoiceRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("In-browser microphone recording is unavailable here. Drop a .wav/.mp3/.m4a recording file instead.");
      return;
    }
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
        const ext = (mr.mimeType || "").includes("ogg") ? "ogg" : "webm";
        const file = new File([blob], `voice_statement_${Date.now()}.${ext}`, { type: blob.type });
        await handleFiles([file]);
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setError("Microphone permission denied or unavailable. You can still upload any .wav/.mp3/.m4a/.ogg recording.");
    }
  };

  const tzOptions = Array.from(new Set([sourceTimezone, ...COMMON_TIMEZONES].filter(Boolean)));

  const persistResults = (items: SealResult[]) => {
    sessionStorage.setItem("seal_results", JSON.stringify(items));
    if (items[0]) {
      sessionStorage.setItem("seal_result", JSON.stringify(items[0]));
    } else {
      sessionStorage.removeItem("seal_result");
    }
    sessionStorage.setItem("seal_path", path);
    sessionStorage.setItem("seal_module", mod);
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setError(null);
    setSealing(true);
    setProgress(0);

    const newlySealed: SealResult[] = [];
    try {
      for (let idx = 0; idx < files.length; idx++) {
        const f = files[idx];
        setCurrentFilename(f.name);
        setProgress(Math.round(((idx + 0.3) / files.length) * 100));
        const sealed = await sealFile(f, sourceTimezone);
        newlySealed.push(sealed);
        setProgress(Math.round(((idx + 1) / files.length) * 100));
      }

      setResults((prev) => {
        const seen = new Set(prev.map((x) => `${x.filename}:${x.sha256}`));
        const merged = [...prev];
        for (const item of newlySealed) {
          const key = `${item.filename}:${item.sha256}`;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
          }
        }
        persistResults(merged);
        return merged;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to compute digital fingerprint.");
    } finally {
      setSealing(false);
      setCurrentFilename("");
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const removeResult = (idx: number) => {
    setResults((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      persistResults(next);
      return next;
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const primaryEmergency = jurisdiction.emergency_contacts[0];

  return (
    <GovLayout>
      <div className="step-banner">
        <div className="step-banner-inner">
          <div className="step-tracker">
            <div className="step-item completed">
              <div className="step-circle">✓</div>
              <span>{t("step1Label")}</span>
            </div>
            <div className="step-line completed" />
            <div className="step-item completed">
              <div className="step-circle">✓</div>
              <span>{t("step2Label")}</span>
            </div>
            <div className="step-line completed" />
            <div className="step-item active">
              <div className="step-circle">3</div>
              <span>{t("step3Label")}</span>
            </div>
            <div className="step-line" />
            <div className="step-item">
              <div className="step-circle">4</div>
              <span>{t("step4Label")}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="step-page-layout">
        <div className="step-main-col">
          <div className="step-page-header">
            <button className="btn btn-ghost" onClick={() => router.back()}>
              {t("backBtn")}
            </button>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <span className="badge badge-info">{mod.toUpperCase()}</span>
              <span className="badge badge-gold">3 / 4</span>
            </div>
          </div>

          <div className="step-icon-row">
            <span className="step-icon-large">🔬</span>
            <h1 className="step-main-heading">
              {sealing
                ? t("sealHeadingBusy")
                : results.length > 0
                  ? t("sealHeadingDone")
                  : t("sealHeadingEmpty")}
            </h1>
          </div>
          <p className="step-main-desc">
            {results.length === 0 ? t("sealDescEmpty") : t("sealDescDone")}
          </p>

          {/* Source Timezone Capture */}
          <div className="form-group" style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "12px 16px", marginBottom: "18px" }}>
            <label className="form-label" style={{ marginBottom: "4px" }}>
              🕒 {t("sealTzLabel")}
            </label>
            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              <select
                className="input"
                value={sourceTimezone}
                onChange={(e) => setSourceTimezone(e.target.value)}
                style={{ maxWidth: "280px", fontSize: "0.85rem" }}
              >
                {tzOptions.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
              <span style={{ fontSize: "0.75rem", color: "var(--gray-600)" }}>
                {t("sealTzHint")}
              </span>
            </div>
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            style={{ display: "none" }}
            onChange={(e) => e.target.files?.length && handleFiles(e.target.files)}
          />

          {error && <div className="alert alert-danger">{error}</div>}

          {results.length === 0 && !sealing && (
            <div>
              <div
                id="seal-dropzone"
                onDrop={handleDrop}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onClick={() => inputRef.current?.click()}
                className={`seal-dropzone ${dragOver ? "drag-over" : ""}`}
              >
                <div className="dropzone-icon">🛡️</div>
                <div className="dropzone-title">{t("sealDropTitle")}</div>
                <div className="dropzone-subtitle">{t("sealDropSub")}</div>
                <button type="button" className="btn btn-secondary" style={{ marginTop: "16px", pointerEvents: "none" }}>
                  {t("sealBrowseBtn")}
                </button>
              </div>

              <div className="card" style={{ marginTop: "16px", padding: "14px 16px", background: "var(--gray-50)" }}>
                <div style={{ fontWeight: 700, fontSize: "0.8125rem", color: "var(--primary)", marginBottom: "8px" }}>
                  {t("sealFormatsTitle")}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px", fontSize: "0.75rem", color: "var(--gray-700)" }}>
                  <div><strong>💬 WhatsApp (.txt):</strong> iOS / Android / US</div>
                  <div><strong>✈️ Telegram (result.json):</strong> Desktop JSON</div>
                  <div><strong>🎮 Discord (.json):</strong> Channel / DM JSON</div>
                  <div><strong>📧 Email (.eml):</strong> DKIM / SPF headers</div>
                  <div><strong>💳 PayNow / Bank (.csv):</strong> FX &amp; Ledger</div>
                  <div><strong>🖼️ PNG / JPG / WebP:</strong> EXIF + ELA + AI Signal</div>
                  <div><strong>🎙️ Voice / Audio (.wav/.mp3/.m4a):</strong> Hash + Speech Transcript</div>
                  <div><strong>📄 PDF / Word (.pdf/.docx):</strong> Metadata, Edits &amp; Fonts</div>
                </div>
              </div>

              <div style={{ marginTop: "12px", display: "flex", justifyContent: "center" }}>
                <button
                  type="button"
                  className={`btn ${recording ? "btn-danger" : "btn-secondary"}`}
                  onClick={startOrStopVoiceRecording}
                >
                  {recording ? "⏹ Stop & Seal Voice Recording" : "🎙️ Record Voice Evidence Memo"}
                </button>
              </div>
            </div>
          )}

          {sealing && (
            <div className="sealing-progress-block" style={{ marginBottom: "16px" }}>
              <div className="sealing-filename">{currentFilename}</div>
              <div className="sealing-meta">SHA-256 · {sourceTimezone}</div>
              <div className="sealing-bar-track">
                <div className="sealing-bar-fill" style={{ width: `${progress}%` }} />
              </div>
              <div className="mono sealing-percent">{Math.round(progress)}%</div>
            </div>
          )}

          {results.length > 0 && !sealing && (
            <div>
              <div className="seal-result-success" style={{ marginBottom: "16px" }}>
                <span className="seal-success-icon">✅</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, color: "var(--success)", fontSize: "1rem" }}>
                    {results.length} Artifact{results.length !== 1 ? "s" : ""} Fingerprinted
                  </div>
                  <div style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
                    {sourceTimezone} · SHA-256
                  </div>
                </div>
                <button
                  type="button"
                  className={`btn ${recording ? "btn-danger" : "btn-secondary"} btn-sm`}
                  onClick={startOrStopVoiceRecording}
                >
                  {recording ? "⏹ Stop Voice" : "🎙️ Record Voice"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => inputRef.current?.click()}
                >
                  {t("sealAddMoreBtn")}
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
                {results.map((r, idx) => (
                  <div
                    key={`${r.filename}-${r.sha256}-${idx}`}
                    className="card"
                    style={{ padding: "14px 16px", background: "var(--gray-50)" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px", marginBottom: "8px", flexWrap: "wrap" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "0.9375rem", color: "var(--primary)", wordBreak: "break-all" }}>
                          {idx + 1}. {r.filename}
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "var(--gray-600)" }}>
                          {formatSize(r.sizeBytes)} · <code>{r.mimeType}</code> · <code>{r.sourceTimezone}</code>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <span className="badge badge-success">✓ SHA-256</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => removeResult(idx)}
                          style={{ padding: "2px 8px", fontSize: "0.72rem", color: "var(--danger)" }}
                        >
                          {t("sealRemoveFile")}
                        </button>
                      </div>
                    </div>

                    {r.preTriage && (
                      <div className="alert alert-info" style={{ marginBottom: "8px", padding: "8px 12px", fontSize: "0.75rem" }}>
                        <strong>🔬 Pre-Triage ({r.preTriage.detectedFormat}):</strong>{" "}
                        {r.preTriage.dimensions && <span><code>{r.preTriage.dimensions}</code> ({r.preTriage.aspectRatio}) · </span>}
                        {r.preTriage.hasExifHeader !== undefined && (
                          <span>EXIF: <strong>{r.preTriage.hasExifHeader ? "Present" : "Absent"}</strong> · </span>
                        )}
                        {r.preTriage.lineCount !== undefined && (
                          <span>Rows/Lines: <strong>{r.preTriage.lineCount}</strong> · </span>
                        )}
                        {r.preTriage.note}
                      </div>
                    )}

                    <div className="hash-container" style={{ fontSize: "0.72rem" }}>
                      {formatHash(r.sha256)}
                    </div>
                  </div>
                ))}
              </div>

              <EvidenceGapChecklist results={results} moduleName={mod} />

              <button
                id="continue-to-certificate"
                className="btn btn-primary btn-block btn-lg"
                onClick={() => {
                  persistResults(results);
                  router.push(`/certificate?path=${path}&module=${mod}`);
                }}
              >
                {t("sealContinueCert")} ({results.length})
              </button>
            </div>
          )}
        </div>

        <div className="step-help-col">
          <div className="step-help-card">
            <div className="step-help-header">
              <span>🏛️</span>
              <h4>{jurisdiction.code} · {jurisdiction.country_name}</h4>
            </div>
            <p style={{ fontSize: "0.8125rem", color: "var(--gray-600)", lineHeight: 1.55, margin: 0 }}>
              {jurisdiction.admissibility_clause}
            </p>
          </div>

          {primaryEmergency && (
            <div className="step-help-card step-help-emergency">
              <div className="step-help-header">
                <span>📞</span>
                <h4>{t("supportHelplines")} ({jurisdiction.code})</h4>
              </div>
              {jurisdiction.emergency_contacts.slice(0, 3).map((c) => (
                <a key={c.name} href={c.href} className="step-emergency-link">
                  <span className="step-emergency-num">{c.number}</span>
                  <span>{c.name}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </GovLayout>
  );
}

export default function SealPage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "40px 0" }}>Loading...</div>}>
      <SealContent />
    </Suspense>
  );
}
