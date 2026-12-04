"use client";
import { useState, Suspense } from "react";
import { sealFile, formatHash, formatSize, type SealResult } from "@/lib/seal";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";
import { API_BASE } from "@/lib/global";
import { EvidenceGapChecklist } from "../components/EvidenceGapChecklist";

type Step = "code" | "seal" | "statement" | "done";

function DisputeContent() {
  const { jurisdiction, sourceTimezone, setSourceTimezone, t } = useGlobal();
  const [step, setStep] = useState<Step>("code");
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<{
    role: string;
    scope_summary: string;
    case_reference: string;
    jurisdiction_code?: string;
    country_name?: string;
    legal_framework?: string;
    already_submitted: boolean;
  } | null>(null);

  const [sealing, setSealing] = useState(false);
  const [results, setResults] = useState<SealResult[]>([]);
  const [statement, setStatement] = useState("");
  const [contact, setContact] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [claimedWhen, setClaimedWhen] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [commitmentLocked, setCommitmentLocked] = useState(false);

  const checkCode = async () => {
    if (!code.trim()) return;
    setChecking(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/disputes/${code.trim().toUpperCase()}`);
      if (!res.ok) throw new Error("No registered dispute matches this code.");
      const data = await res.json();
      setScope(data);
      setStep(data.already_submitted ? "done" : "seal");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to verify dispute code.");
    } finally {
      setChecking(false);
    }
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setSealing(true);
    setError(null);
    try {
      const batch: SealResult[] = [];
      for (const f of files) {
        const sealed = await sealFile(f, sourceTimezone);
        batch.push(sealed);
      }
      setResults((prev) => [...prev, ...batch]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fingerprint file.");
    } finally {
      setSealing(false);
    }
  };

  const submitDispute = async () => {
    if (!scope) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/disputes/${code.trim().toUpperCase()}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          statement: statement || null,
          contact: contact || null,
          contact_phone: contactPhone || null,
          sealed_at: new Date().toISOString(),
          claimed_when: claimedWhen ? new Date(claimedWhen).toISOString() : null,
          source_timezone: sourceTimezone,
          artifacts: results.map((r) => ({
            filename: r.filename,
            sha256: r.sha256,
            size_bytes: r.sizeBytes,
            mime_type: r.mimeType,
          })),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Submission could not be locked in.");
      }
      const data = await res.json();
      setReference(data.reference);
      setCommitmentLocked(Boolean(data.commitment_locked));
      setStep("done");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GovLayout>
      <div className="container-form" style={{ padding: "40px var(--space-6)" }}>
        <div className="card card-gold-accent">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "8px" }}>
            <span className="badge badge-gold">{t("disputeBadge")}</span>
            <span style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
              {jurisdiction.code} · {jurisdiction.legal_framework_short}
            </span>
          </div>

          {step === "code" && (
            <div>
              <h1 style={{ fontSize: "1.5rem", color: "var(--primary)", marginBottom: "8px" }}>
                {t("disputeCodeHeading")}
              </h1>
              <p style={{ marginBottom: "20px" }}>
                {t("disputeCodeDesc")}
              </p>

              <div className="form-group">
                <label htmlFor="dispute-code-input" className="form-label">
                  {t("disputeCodeLabel")} <span className="required">*</span>
                </label>
                <input
                  id="dispute-code-input"
                  className="input mono"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="VER-7K4M-2X9P-R"
                  style={{ fontSize: "1.125rem", fontWeight: 700, letterSpacing: "0.08em" }}
                  onKeyDown={(e) => e.key === "Enter" && checkCode()}
                  autoFocus
                />
              </div>

              {error && <div className="alert alert-danger">{error}</div>}

              <button
                className="btn btn-primary btn-block btn-lg"
                onClick={checkCode}
                disabled={checking || !code.trim()}
              >
                {checking ? "..." : t("disputeVerifyCodeBtn")}
              </button>
            </div>
          )}

          {step === "seal" && scope && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
                <span className="badge badge-info">Role: {scope.role.toUpperCase()}</span>
                <span className="mono" style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
                  {scope.case_reference}
                </span>
                {scope.jurisdiction_code && (
                  <span className="badge badge-gold">
                    Governing Case: {scope.country_name || scope.jurisdiction_code} ({scope.jurisdiction_code})
                  </span>
                )}
                <span className="badge badge-neutral">Your TZ: {sourceTimezone}</span>
              </div>

              <h2 style={{ fontSize: "1.35rem", color: "var(--primary)", marginBottom: "12px" }}>
                {t("disputeScopeHeading")}
              </h2>

              <div className="alert alert-info" style={{ marginBottom: "16px" }}>
                <strong>Scope:</strong>
                <p style={{ margin: "4px 0 0", color: "var(--primary)", fontWeight: 700 }}>
                  {scope.scope_summary}
                </p>
              </div>

              <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "14px 18px", marginBottom: "16px" }}>
                <ul style={{ paddingLeft: "18px", fontSize: "0.8125rem", color: "var(--gray-600)", display: "flex", flexDirection: "column", gap: "4px", margin: 0 }}>
                  <li>{t("disputeCodeDesc")}</li>
                  <li>{t("zeroStorageNote")}</li>
                </ul>
              </div>

              <div
                onClick={() => document.getElementById("dispute-file-input")?.click()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
                }}
                onDragOver={(e) => e.preventDefault()}
                style={{
                  border: "2px dashed var(--gray-300)",
                  borderRadius: "var(--radius-md)",
                  padding: "28px 20px",
                  textAlign: "center",
                  cursor: "pointer",
                  background: "var(--white)",
                  marginBottom: "12px",
                }}
              >
                <input
                  id="dispute-file-input"
                  type="file"
                  multiple
                  style={{ display: "none" }}
                  onChange={(e) => e.target.files?.length && handleFiles(e.target.files)}
                />
                <div style={{ fontSize: "2rem", marginBottom: "6px" }}>🛡️</div>
                <div style={{ fontWeight: 700, color: "var(--gray-900)" }}>
                  {sealing ? t("sealHeadingBusy") : t("disputeDropPrompt")}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", marginTop: "4px" }}>
                  WhatsApp <code>.txt</code> · Telegram <code>result.json</code> · Discord <code>.json</code> · Email <code>.eml</code> · CSV · Voice/Audio · PDF/DOCX · PNG/JPG
                </div>
              </div>

              <EvidenceGapChecklist results={results} moduleName="fair" statement={statement} />

              {error && <div className="alert alert-danger">{error}</div>}

              {results.length > 0 && (
                <div style={{ marginBottom: "20px" }}>
                  <label className="form-label">Sealed Artifacts ({results.length}):</label>
                  {results.map((r, i) => (
                    <div key={`${r.filename}-${r.sha256}-${i}`} style={{ padding: "10px 14px", background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", marginBottom: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <div>
                          <div style={{ fontWeight: 700, color: "var(--gray-900)", fontSize: "0.875rem" }}>{r.filename}</div>
                          <div className="mono" style={{ fontSize: "0.75rem", color: "var(--gray-600)" }}>
                            {formatHash(r.sha256).slice(0, 36)}... &bull; {formatSize(r.sizeBytes)} &bull; {r.sourceTimezone}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                          <span className="badge badge-success">✓ SHA-256</span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setResults((prev) => prev.filter((_, idx) => idx !== i))}
                            style={{ padding: "2px 6px", fontSize: "0.72rem", color: "var(--danger)" }}
                          >
                            {t("sealRemoveFile")}
                          </button>
                        </div>
                      </div>
                      {r.preTriage && (
                        <div style={{ marginTop: "6px", display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center", fontSize: "0.72rem" }}>
                          {r.preTriage.detectedFormat && <span className="badge badge-info">{r.preTriage.detectedFormat}</span>}
                          {r.preTriage.dimensions && <span className="badge badge-neutral">{r.preTriage.dimensions} ({r.preTriage.aspectRatio})</span>}
                          {r.preTriage.hasExifHeader !== undefined && (
                            <span className={`badge ${r.preTriage.hasExifHeader ? "badge-success" : "badge-warning"}`}>
                              EXIF: {r.preTriage.hasExifHeader ? "Present" : "Absent"}
                            </span>
                          )}
                          {r.preTriage.lineCount !== undefined && (
                            <span className="badge badge-neutral">{r.preTriage.lineCount} lines</span>
                          )}
                          <span style={{ color: "var(--gray-600)" }}>{r.preTriage.note}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <button
                className="btn btn-primary btn-block btn-lg"
                onClick={() => setStep("statement")}
                disabled={results.length === 0}
                style={{ marginBottom: "10px" }}
              >
                {t("disputeContinueWithFiles")} ({results.length})
              </button>
              <button
                className="btn btn-ghost btn-block"
                onClick={() => setStep("statement")}
              >
                {t("disputeSkipFiles")}
              </button>
            </div>
          )}

          {step === "statement" && scope && (
            <div>
              <h2 style={{ fontSize: "1.35rem", color: "var(--primary)", marginBottom: "8px" }}>
                {t("disputeNarrativeHeading")}
              </h2>

              <div className="form-group">
                <label className="form-label">{t("certStatementLabel")}</label>
                <textarea
                  className="input"
                  value={statement}
                  onChange={(e) => setStatement(e.target.value)}
                  style={{ minHeight: "120px" }}
                />
              </div>

              <div className="grid-2col">
                <div className="form-group">
                  <label className="form-label">{t("certWhenLabel")}</label>
                  <input
                    type="datetime-local"
                    className="input"
                    value={claimedWhen}
                    onChange={(e) => setClaimedWhen(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Your Local IANA Timezone</label>
                  <select
                    className="input"
                    value={sourceTimezone}
                    onChange={(e) => setSourceTimezone(e.target.value)}
                  >
                    {Array.from(
                      new Set([
                        sourceTimezone,
                        jurisdiction.default_timezone,
                        "Europe/London",
                        "Asia/Singapore",
                        "Asia/Kolkata",
                        "America/New_York",
                        "Europe/Berlin",
                        "Australia/Sydney",
                        "Asia/Tokyo",
                        "UTC",
                      ].filter(Boolean))
                    ).map((tz) => (
                      <option key={tz} value={tz}>{tz}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid-2col">
                <div className="form-group">
                  <label className="form-label">{t("certEmailLabel")}</label>
                  <input
                    type="email"
                    className="input"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="email@example.com"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Mobile for SMS Stage Updates (Optional)</label>
                  <input
                    type="tel"
                    className="input"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+44 7700 900077"
                  />
                </div>
              </div>

              {error && <div className="alert alert-danger">{error}</div>}

              <button
                className="btn btn-primary btn-block btn-lg"
                onClick={submitDispute}
                disabled={submitting}
              >
                {submitting ? "..." : t("disputeLockBtn")}
              </button>
            </div>
          )}

          {step === "done" && (
            <div style={{ textAlign: "center", padding: "20px 0" }}>
              <div style={{
                width: "56px", height: "56px", borderRadius: "50%",
                background: "var(--success)", color: "var(--white)",
                display: "flex", alignItems: "center", justifyContent: "center",
                margin: "0 auto 16px", fontSize: "1.75rem", fontWeight: 700
              }}>
                ✓
              </div>

              {reference ? (
                <div>
                  <h2 style={{ fontSize: "1.5rem", color: "var(--primary)", marginBottom: "8px" }}>
                    {t("disputeDoneHeading")}
                  </h2>
                  <p style={{ color: "var(--gray-600)", marginBottom: "16px" }}>
                    {sourceTimezone} · SHA-256 · RFC 3161
                  </p>
                  <div className="reference-banner" style={{ marginBottom: "16px" }}>
                    <div className="reference-value">{reference}</div>
                  </div>
                  {commitmentLocked && (
                    <div className="alert alert-success">
                      🔒 <strong>Commitment Locked — Pipeline Triggered</strong>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <h2 style={{ fontSize: "1.4rem", color: "var(--primary)", marginBottom: "8px" }}>
                    {t("disputeAlreadyHeading")}
                  </h2>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </GovLayout>
  );
}

export default function DisputePage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "40px 0" }}>Loading...</div>}>
      <DisputeContent />
    </Suspense>
  );
}
