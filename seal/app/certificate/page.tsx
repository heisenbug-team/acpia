"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, Suspense } from "react";
import { formatHash } from "@/lib/seal";
import { API_BASE } from "@/lib/global";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";

function CertificateContent() {
  const router = useRouter();
  const params = useSearchParams();
  const path = params.get("path") || "guardian";
  const initialModule = params.get("module") || (path === "trace" || path === "civic" ? path : "guard");

  const { jurisdiction, sourceTimezone } = useGlobal();

  const [sealResult, setSealResult] = useState<any>(null);
  const [moduleName, setModuleName] = useState<string>(initialModule);
  const [statement, setStatement] = useState("");
  const [complainantEmail, setComplainantEmail] = useState("");
  const [accusedEmail, setAccusedEmail] = useState("");
  const [claimedWhen, setClaimedWhen] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [fairCaseRef, setFairCaseRef] = useState<string | null>(null);
  const [respondentCode, setRespondentCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem("seal_result");
    if (stored) setSealResult(JSON.parse(stored));
    const storedMod = sessionStorage.getItem("seal_module");
    if (storedMod && !params.get("module")) setModuleName(storedMod);
  }, [params]);

  const validateEmail = (email: string) => !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const submitAndGetCertificate = async () => {
    if (!sealResult) return;
    if (!validateEmail(complainantEmail)) {
      setError("Please enter a valid email address for your contact.");
      return;
    }
    if (!validateEmail(accusedEmail)) {
      setError("Please enter a valid email address for the opposing party.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const reportRes = await fetch(`${API_BASE}/api/v1/seal/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path_taken: path,
          statement: statement || null,
          complainant_email: complainantEmail || null,
          accused_email: accusedEmail || null,
          sealed_at: sealResult.sealedAt,
          claimed_when: claimedWhen ? new Date(claimedWhen).toISOString() : null,
          source_timezone: sealResult.sourceTimezone || sourceTimezone,
          jurisdiction_code: jurisdiction.code,
          module: moduleName,
          artifacts: [{
            filename: sealResult.filename,
            sha256: sealResult.sha256,
            size_bytes: sealResult.sizeBytes,
            mime_type: sealResult.mimeType,
          }],
        }),
      });

      if (!reportRes.ok) {
        const errData = await reportRes.json().catch(() => ({}));
        throw new Error(errData?.detail || `Server error: ${reportRes.status}`);
      }

      const data = await reportRes.json();
      const ref = data.reference;
      setReference(ref);
      setFairCaseRef(data.fair_case_reference || null);
      setRespondentCode(data.respondent_code || null);
      sessionStorage.setItem("seal_reference", ref);

      window.open(`${API_BASE}/api/v1/seal/reports/${ref}/certificate?country=${encodeURIComponent(jurisdiction.code)}`, "_blank");
    } catch (e: any) {
      setError(e.message || "Failed to submit to server. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GovLayout>
      <div className="step-banner">
        <div className="step-banner-inner">
          <div className="step-tracker">
            <div className="step-item completed"><div className="step-circle">✓</div><span>Situation</span></div>
            <div className="step-line completed" />
            <div className="step-item completed"><div className="step-circle">✓</div><span>Preserve</span></div>
            <div className="step-line completed" />
            <div className="step-item completed"><div className="step-circle">✓</div><span>Digital Fingerprint</span></div>
            <div className="step-line completed" />
            <div className="step-item active"><div className="step-circle">4</div><span>Certificate</span></div>
          </div>
        </div>
      </div>

      <div className="step-page-layout">
        <div className="step-main-col">
          <div className="step-page-header">
            <button className="btn btn-ghost" onClick={() => router.back()}>← Back</button>
            <span className="badge badge-gold">Step 4 of 4 · {jurisdiction.code}</span>
          </div>

          <div className="step-icon-row">
            <span className="step-icon-large">📜</span>
            <h1 className="step-main-heading">Finalize Your Evidence Certificate</h1>
          </div>
          <p className="step-main-desc">
            Seal your SHA-256 fingerprint under <strong>{jurisdiction.country_name} ({jurisdiction.legal_framework_short})</strong> and receive a signed Ed25519 offline proof bundle.
          </p>

          {sealResult && (
            <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "16px 20px", marginBottom: "24px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                <strong style={{ wordBreak: "break-all" }}>{sealResult.filename}</strong>
                <span className="badge badge-success">✓ Fingerprinted ({sealResult.sourceTimezone || sourceTimezone})</span>
              </div>
              <div className="mono" style={{ fontSize: "0.75rem", color: "var(--gray-600)", wordBreak: "break-all" }}>
                SHA-256: {formatHash(sealResult.sha256).slice(0, 48)}...
              </div>
            </div>
          )}

          {!reference ? (
            <div>
              <div className="grid-2col">
                <div className="form-group">
                  <label className="form-label">Case Module</label>
                  <select className="input" value={moduleName} onChange={(e) => setModuleName(e.target.value)}>
                    <option value="guard">GUARD — Child &amp; Vulnerable Safety</option>
                    <option value="fair">FAIR — Harassment / Workplace Dispute</option>
                    <option value="trace">TRACE — Financial Fraud &amp; FX</option>
                    <option value="civic">CIVIC — Marketplace &amp; Rental Escrow</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">When did the event occur? (Optional)</label>
                  <input type="datetime-local" className="input" value={claimedWhen} onChange={(e) => setClaimedWhen(e.target.value)} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  Your Statement / Incident Summary <span className="optional">(Optional)</span>
                </label>
                <textarea
                  className="input"
                  placeholder="Describe dates, amounts/currencies, platform usernames, or context..."
                  value={statement}
                  onChange={(e) => setStatement(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  Your Email Address <span style={{ color: "var(--danger)", fontWeight: 700 }}>*</span>
                </label>
                <input
                  type="email"
                  id="complainant-email"
                  className="input"
                  placeholder="your.email@example.com"
                  value={complainantEmail}
                  onChange={(e) => setComplainantEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  Opposing Party Email Address <span className="optional">(Optional — triggers Blind Dual Submission)</span>
                </label>
                <input
                  type="email"
                  id="accused-email"
                  className="input"
                  placeholder="other.party@example.com"
                  value={accusedEmail}
                  onChange={(e) => setAccusedEmail(e.target.value)}
                />
              </div>

              {error && <div className="alert alert-danger" style={{ marginBottom: "20px" }}>⚠ {error}</div>}

              <button
                id="get-certificate-btn"
                className="btn btn-primary btn-block btn-lg"
                disabled={!sealResult || submitting}
                onClick={submitAndGetCertificate}
              >
                {submitting ? "Generating Vault Certificate..." : "Generate Official Certificate & Reference Code →"}
              </button>
            </div>
          ) : (
            <div>
              <div className="alert alert-success" style={{ marginBottom: "20px" }}>
                <strong>Vault Certificate Created &amp; Evidence Sealed Successfully.</strong>
                <br />
                Jurisdiction: {jurisdiction.country_name} ({jurisdiction.legal_framework_short})
              </div>

              <div className="reference-banner">
                <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--gray-600)", marginBottom: "6px" }}>
                  Your Official Reference Code
                </div>
                <div className="reference-value">{reference}</div>
              </div>

              {fairCaseRef && respondentCode && (
                <div className="alert alert-info" style={{ marginTop: "16px" }}>
                  <strong>📋 Dual-Blind Case Opened: {fairCaseRef}</strong>
                  <br />
                  Respondent Portal Code issued: <code>{respondentCode}</code>
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "20px", flexWrap: "wrap" }}>
                <a
                  href={`${API_BASE}/api/v1/seal/reports/${reference}/certificate?country=${encodeURIComponent(jurisdiction.code)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                >
                  📜 Download PDF Certificate
                </a>
                <a
                  href={`${API_BASE}/api/v1/seal/reports/${reference}/bundle?country=${encodeURIComponent(jurisdiction.code)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                >
                  🔐 Download Ed25519 Offline Proof (.json)
                </a>
                <button
                  className="btn btn-ghost"
                  onClick={() => router.push("/verify")}
                >
                  🔍 Verify Offline →
                </button>
              </div>

              <button
                id="go-to-report-btn"
                className="btn btn-gold btn-block btn-lg"
                style={{ marginTop: "16px" }}
                onClick={() => router.push(`/report?path=${path}`)}
              >
                Proceed to Local Reporting Channels ({jurisdiction.code}) →
              </button>
            </div>
          )}
        </div>

        <div className="step-help-col">
          <div className="step-help-card">
            <div className="step-help-header">
              <span>📄</span>
              <h3>What is in the Bundle?</h3>
            </div>
            <ul className="step-help-list">
              {[
                "Unique VERITAS Reference Code",
                "SHA-256 digital fingerprint",
                "UTC + Captured IANA Source Timezone",
                `Statutory ${jurisdiction.legal_framework_short} attestation`,
                "RFC 3161 FreeTSA timestamp anchor",
                "Ed25519 signature for 100% offline /verify",
              ].map((point, i) => (
                <li key={i}><span className="step-help-check">✓</span><span>{point}</span></li>
              ))}
            </ul>
          </div>

          <div className="step-help-card step-help-emergency">
            <div className="step-help-header">
              <span>📞</span>
              <h4>{jurisdiction.country_name} Helplines</h4>
            </div>
            {jurisdiction.emergency_contacts.slice(0, 3).map((c) => (
              <a key={c.name} href={c.href} className="step-emergency-link">
                <span className="step-emergency-num">{c.number}</span>
                <span>{c.name}</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </GovLayout>
  );
}

export default function CertificatePage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "40px 0" }}>Loading certificate...</div>}>
      <CertificateContent />
    </Suspense>
  );
}
