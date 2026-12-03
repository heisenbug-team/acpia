"use client";
import { useState, Suspense } from "react";
import { sealFile, formatHash, formatSize, type SealResult } from "@/lib/seal";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";
import { API_BASE } from "@/lib/global";

type Step = "code" | "seal" | "statement" | "done";

function DisputeContent() {
  const { jurisdiction, sourceTimezone, setSourceTimezone } = useGlobal();
  const [step, setStep] = useState<Step>("code");
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<{ role: string; scope_summary: string; case_reference: string; already_submitted: boolean } | null>(null);

  const [sealing, setSealing] = useState(false);
  const [results, setResults] = useState<SealResult[]>([]);
  const [statement, setStatement] = useState("");
  const [contact, setContact] = useState("");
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
      if (!res.ok) throw new Error("No registered dispute matches this code. Please verify the code from your official notification.");
      const data = await res.json();
      setScope(data);
      setStep(data.already_submitted ? "done" : "seal");
    } catch (e: any) {
      setError(e.message || "Failed to verify dispute code.");
    } finally {
      setChecking(false);
    }
  };

  const handleFile = async (f: File) => {
    setSealing(true);
    try {
      const sealed = await sealFile(f, sourceTimezone);
      setResults((r) => [...r, sealed]);
    } catch (err: any) {
      alert(err.message || "Failed to fingerprint file.");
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
        throw new Error(body.detail || "Submission could not be locked in. Please retry.");
      }
      const data = await res.json();
      setReference(data.reference);
      setCommitmentLocked(Boolean(data.commitment_locked));
      setStep("done");
    } catch (e: any) {
      setError(e.message || "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GovLayout>
      <div className="container-form" style={{ padding: "40px var(--space-6)" }}>
        <div className="card card-gold-accent">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "8px" }}>
            <span className="badge badge-gold">Blind Dual Submission Portal</span>
            <span style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
              {jurisdiction.code} · {jurisdiction.legal_framework_short}
            </span>
          </div>

          {step === "code" && (
            <div>
              <h1 style={{ fontSize: "1.5rem", color: "var(--primary)", marginBottom: "8px" }}>
                Enter Your Dispute Verification Code
              </h1>
              <p style={{ marginBottom: "20px" }}>
                Enter your assigned Complainant or Respondent code (e.g. <code>VER-XXXX-XXXX-R</code>). Neither side can view the other&apos;s submission.
              </p>

              <div className="form-group">
                <label htmlFor="dispute-code-input" className="form-label">
                  Verification Code <span className="required">*</span>
                </label>
                <input
                  id="dispute-code-input"
                  className="input mono"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. VER-7K4M-2X9P-R"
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
                {checking ? "Verifying Code..." : "Verify Code & View Case Scope →"}
              </button>
            </div>
          )}

          {step === "seal" && scope && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
                <span className="badge badge-info">Role: {scope.role.toUpperCase()}</span>
                <span className="mono" style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
                  Case Ref: {scope.case_reference}
                </span>
                <span className="badge badge-neutral">TZ: {sourceTimezone}</span>
              </div>

              <h2 style={{ fontSize: "1.35rem", color: "var(--primary)", marginBottom: "12px" }}>
                Case Scope &amp; Legal Protections
              </h2>

              <div className="alert alert-info" style={{ marginBottom: "16px" }}>
                <strong>Case Scope Summary:</strong>
                <p style={{ margin: "4px 0 0", color: "var(--primary)", fontWeight: 700 }}>
                  {scope.scope_summary}
                </p>
              </div>

              <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "14px 18px", marginBottom: "16px" }}>
                <strong style={{ display: "block", color: "var(--gray-900)", marginBottom: "6px", fontSize: "0.875rem" }}>
                  Dual-Blind Protections:
                </strong>
                <ul style={{ paddingLeft: "18px", fontSize: "0.8125rem", color: "var(--gray-600)", display: "flex", flexDirection: "column", gap: "4px" }}>
                  <li>You will <strong>not</strong> see the other party&apos;s evidence, and they will not see yours.</li>
                  <li>You are <strong>not required</strong> to submit any files or statements.</li>
                  <li>Declining to submit evidence is <strong>not evidence</strong> of culpability or liability.</li>
                </ul>
              </div>

              <div
                onClick={() => document.getElementById("dispute-file-input")?.click()}
                onDrop={(e) => { e.preventDefault(); e.dataTransfer.files[0] && handleFile(e.dataTransfer.files[0]); }}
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
                  style={{ display: "none" }}
                  onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                />
                <div style={{ fontSize: "2rem", marginBottom: "6px" }}>🛡️</div>
                <div style={{ fontWeight: 700, color: "var(--gray-900)" }}>
                  {sealing ? "Fingerprinting file..." : "Click or drop file to seal into dispute"}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", marginTop: "4px" }}>
                  Supported exports: WhatsApp <code>.txt</code>, Telegram <code>result.json</code>, Discord <code>.json</code>, Email <code>.eml</code>, PayNow/Bank <code>.csv</code>, and Screenshots/Photos
                </div>
              </div>

              {results.length > 0 && (
                <div style={{ marginBottom: "20px" }}>
                  <label className="form-label">Sealed Artifacts ({results.length}):</label>
                  {results.map((r, i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", marginBottom: "6px", flexWrap: "wrap", gap: "8px" }}>
                      <div>
                        <div style={{ fontWeight: 700, color: "var(--gray-900)", fontSize: "0.875rem" }}>{r.filename}</div>
                        <div className="mono" style={{ fontSize: "0.75rem", color: "var(--gray-600)" }}>
                          {formatHash(r.sha256).slice(0, 36)}... &bull; {formatSize(r.sizeBytes)} &bull; {r.sourceTimezone}
                        </div>
                      </div>
                      <span className="badge badge-success">✓ Fingerprinted</span>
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
                Continue with {results.length} Sealed File{results.length !== 1 ? "s" : ""} →
              </button>
              <button
                className="btn btn-ghost btn-block"
                onClick={() => setStep("statement")}
              >
                Submit statement without uploading files →
              </button>
            </div>
          )}

          {step === "statement" && scope && (
            <div>
              <h2 style={{ fontSize: "1.35rem", color: "var(--primary)", marginBottom: "8px" }}>
                Your Narrative &amp; Timezone Context
              </h2>
              <p style={{ marginBottom: "20px" }}>
                Provide your written account, event timestamp, and source timezone so cross-border clocks align accurately.
              </p>

              <div className="form-group">
                <label className="form-label">Written Statement</label>
                <textarea
                  className="input"
                  value={statement}
                  onChange={(e) => setStatement(e.target.value)}
                  placeholder="Provide your account, transfer amounts/currencies (if applicable), and timeline..."
                  style={{ minHeight: "120px" }}
                />
              </div>

              <div className="grid-2col">
                <div className="form-group">
                  <label className="form-label">When did this event occur?</label>
                  <input
                    type="datetime-local"
                    className="input"
                    value={claimedWhen}
                    onChange={(e) => setClaimedWhen(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Source Timezone (IANA)</label>
                  <input
                    className="input"
                    value={sourceTimezone}
                    onChange={(e) => setSourceTimezone(e.target.value)}
                    placeholder="e.g. Asia/Singapore"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Contact Details (Optional)</label>
                <input
                  className="input"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="+65 9123 4567 or email@example.com"
                />
              </div>

              {error && <div className="alert alert-danger">{error}</div>}

              <button
                className="btn btn-primary btn-block btn-lg"
                onClick={submitDispute}
                disabled={submitting}
              >
                {submitting ? "Locking in Evidence..." : "Cryptographically Lock Submission →"}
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
                    Submission Successfully Locked
                  </h2>
                  <p style={{ color: "var(--gray-600)", marginBottom: "16px" }}>
                    Your evidence hashes and statement have been recorded in the append-only custody ledger ({sourceTimezone}).
                  </p>
                  <div className="reference-banner" style={{ marginBottom: "16px" }}>
                    <div className="reference-value">{reference}</div>
                  </div>
                  {commitmentLocked && (
                    <div className="alert alert-success">
                      🔒 <strong>Both parties have now sealed!</strong> The automated cross-analysis pipeline has been triggered.
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <h2 style={{ fontSize: "1.4rem", color: "var(--primary)", marginBottom: "8px" }}>
                    Code Already Submitted
                  </h2>
                  <p style={{ color: "var(--gray-600)" }}>
                    Evidence has already been cryptographically sealed using this dispute code.
                  </p>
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
