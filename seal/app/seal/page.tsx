"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useRef, Suspense } from "react";
import { sealFile, formatHash, formatSize, type SealResult } from "@/lib/seal";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";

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
  const { jurisdiction, sourceTimezone, setSourceTimezone } = useGlobal();

  const [file, setFile] = useState<File | null>(null);
  const [sealing, setSealing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<SealResult | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const tzOptions = Array.from(new Set([sourceTimezone, ...COMMON_TIMEZONES].filter(Boolean)));

  const handleFile = async (f: File) => {
    setFile(f);
    setSealing(true);
    setProgress(0);

    const interval = setInterval(() => {
      setProgress((p) => Math.min(p + Math.random() * 20, 92));
    }, 75);

    const sealed = await sealFile(f, sourceTimezone);
    clearInterval(interval);
    setProgress(100);

    setTimeout(() => {
      setResult(sealed);
      setSealing(false);
      sessionStorage.setItem("seal_result", JSON.stringify(sealed));
      sessionStorage.setItem("seal_path", path);
      sessionStorage.setItem("seal_module", mod);
    }, 300);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f && !result) handleFile(f);
  };

  const primaryEmergency = jurisdiction.emergency_contacts[0];

  return (
    <GovLayout>
      <div className="step-banner">
        <div className="step-banner-inner">
          <div className="step-tracker">
            <div className="step-item completed">
              <div className="step-circle">✓</div>
              <span>Situation</span>
            </div>
            <div className="step-line completed" />
            <div className="step-item completed">
              <div className="step-circle">✓</div>
              <span>Preserve</span>
            </div>
            <div className="step-line completed" />
            <div className="step-item active">
              <div className="step-circle">3</div>
              <span>Digital Fingerprint</span>
            </div>
            <div className="step-line" />
            <div className="step-item">
              <div className="step-circle">4</div>
              <span>Certificate</span>
            </div>
          </div>
        </div>
      </div>

      <div className="step-page-layout">
        <div className="step-main-col">
          <div className="step-page-header">
            <button className="btn btn-ghost" onClick={() => router.back()}>
              ← Back
            </button>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <span className="badge badge-info">{mod.toUpperCase()}</span>
              <span className="badge badge-gold">Step 3 of 4</span>
            </div>
          </div>

          <div className="step-icon-row">
            <span className="step-icon-large">🔬</span>
            <h1 className="step-main-heading">
              {!file ? "Create Digital Fingerprint" : sealing ? "Computing Fingerprint..." : "Evidence Fingerprinted & Sealed"}
            </h1>
          </div>
          <p className="step-main-desc">
            {!result
              ? "Your browser computes an immutable SHA-256 cryptographic hash and previews local metadata without sending your file to any server."
              : "The digital fingerprint has been generated with your captured IANA source timezone."}
          </p>

          {/* Source Timezone Capture */}
          <div className="form-group" style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "12px 16px", marginBottom: "18px" }}>
            <label className="form-label" style={{ marginBottom: "4px" }}>
              🕒 Captured Source Timezone (IANA — used for cross-border UTC normalization)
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
                Auto-detected from device clock. Ensures chat/CSV timestamps normalize accurately to UTC.
              </span>
            </div>
          </div>

          {!file && !result && (
            <div>
              <div
                id="seal-dropzone"
                onDrop={handleDrop}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onClick={() => inputRef.current?.click()}
                className={`seal-dropzone ${dragOver ? "drag-over" : ""}`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  style={{ display: "none" }}
                  onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                />
                <div className="dropzone-icon">🛡️</div>
                <div className="dropzone-title">Select or drop your evidence file here</div>
                <div className="dropzone-subtitle">
                  Zero-storage local execution — the file never leaves this device
                </div>
                <button className="btn btn-secondary" style={{ marginTop: "16px", pointerEvents: "none" }}>
                  Browse Files
                </button>
              </div>

              {/* Supported Multi-Format Upload Hints */}
              <div className="card" style={{ marginTop: "16px", padding: "14px 16px", background: "var(--gray-50)" }}>
                <div style={{ fontWeight: 700, fontSize: "0.8125rem", color: "var(--primary)", marginBottom: "8px" }}>
                  Supported Evidence Formats &amp; Multi-Platform Exports:
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px", fontSize: "0.75rem", color: "var(--gray-700)" }}>
                  <div><strong>💬 WhatsApp (.txt):</strong> iOS / Android / US chat export</div>
                  <div><strong>✈️ Telegram (result.json):</strong> Desktop JSON chat export</div>
                  <div><strong>🎮 Discord (.json):</strong> Channel / DM JSON export</div>
                  <div><strong>📧 Email (.eml):</strong> Raw email with DKIM/SPF headers</div>
                  <div><strong>💳 PayNow / Bank (.csv):</strong> Payment &amp; transfer ledger</div>
                  <div><strong>🖼️ Screenshots / Photos:</strong> PNG / JPG / WebP (EXIF + ELA)</div>
                </div>
              </div>
            </div>
          )}

          {sealing && file && (
            <div className="sealing-progress-block">
              <div className="sealing-filename">{file.name}</div>
              <div className="sealing-meta">{formatSize(file.size)} · SHA-256 · {sourceTimezone}</div>
              <div className="sealing-bar-track">
                <div className="sealing-bar-fill" style={{ width: `${progress}%` }} />
              </div>
              <div className="mono sealing-percent">Computing local digest: {Math.round(progress)}%</div>
            </div>
          )}

          {result && !sealing && (
            <div>
              <div className="seal-result-success">
                <span className="seal-success-icon">✅</span>
                <div>
                  <div style={{ fontWeight: 700, color: "var(--success)", fontSize: "1rem" }}>Evidence Successfully Fingerprinted</div>
                  <div style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
                    Sealed at {new Date(result.sealedAt).toLocaleString()} ({result.sourceTimezone})
                  </div>
                </div>
              </div>

              <div className="table-container" style={{ marginBottom: "16px" }}>
                <table className="data-table">
                  <tbody>
                    <tr>
                      <th style={{ width: "170px" }}>File Name</th>
                      <td><strong>{result.filename}</strong></td>
                    </tr>
                    <tr>
                      <th>File Size</th>
                      <td>{formatSize(result.sizeBytes)} ({result.sizeBytes} bytes)</td>
                    </tr>
                    <tr>
                      <th>MIME Type</th>
                      <td><code>{result.mimeType}</code></td>
                    </tr>
                    <tr>
                      <th>Source Timezone</th>
                      <td><code>{result.sourceTimezone}</code></td>
                    </tr>
                    <tr>
                      <th>Timestamp (UTC)</th>
                      <td>{new Date(result.sealedAt).toUTCString()}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Client-Side Pre-Triage Preview */}
              {result.preTriage && (
                <div className="alert alert-info" style={{ marginBottom: "16px", fontSize: "0.8125rem" }}>
                  <strong>🔬 Browser Pre-Triage Preview ({result.preTriage.detectedFormat}):</strong>
                  <div style={{ marginTop: "4px" }}>
                    {result.preTriage.dimensions && <span>Dimensions: <code>{result.preTriage.dimensions}</code> ({result.preTriage.aspectRatio}) · </span>}
                    {result.preTriage.hasExifHeader !== undefined && (
                      <span>EXIF Header: <strong>{result.preTriage.hasExifHeader ? "Present" : "Absent"}</strong> · </span>
                    )}
                    {result.preTriage.note}
                  </div>
                </div>
              )}

              <div style={{ marginBottom: "20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <label className="form-label" style={{ margin: 0 }}>SHA-256 Digital Fingerprint</label>
                  <span className="badge badge-success">✓ Local Seal Valid</span>
                </div>
                <div className="hash-container">{formatHash(result.sha256)}</div>
              </div>

              <button
                id="continue-to-certificate"
                className="btn btn-primary btn-block btn-lg"
                onClick={() => router.push(`/certificate?path=${path}&module=${mod}`)}
              >
                Continue to Finalize Certificate (Step 4) →
              </button>
            </div>
          )}
        </div>

        <div className="step-help-col">
          <div className="step-help-card">
            <div className="step-help-header">
              <span>🏛️</span>
              <h4>Legal Validity ({jurisdiction.code})</h4>
            </div>
            <p style={{ fontSize: "0.8125rem", color: "var(--gray-600)", lineHeight: 1.55, margin: 0 }}>
              <strong>{jurisdiction.country_name}:</strong> {jurisdiction.admissibility_clause}
            </p>
          </div>

          {primaryEmergency && (
            <div className="step-help-card step-help-emergency">
              <div className="step-help-header">
                <span>📞</span>
                <h4>Local Emergency ({jurisdiction.code})</h4>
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
