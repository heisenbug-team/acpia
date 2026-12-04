"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, Suspense } from "react";
import { formatHash, formatSize, type SealResult } from "@/lib/seal";
import { API_BASE } from "@/lib/global";
import { enqueueOfflineSeal } from "@/lib/offlineQueue";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";
import { EvidenceGapChecklist } from "../components/EvidenceGapChecklist";

function CertificateContent() {
  const router = useRouter();
  const params = useSearchParams();
  const path = params.get("path") || "guardian";
  const initialModule = params.get("module") || (path === "trace" || path === "civic" ? path : "guard");

  const { jurisdiction, sourceTimezone, t } = useGlobal();

  const [sealResults, setSealResults] = useState<SealResult[]>([]);
  const [moduleName, setModuleName] = useState<string>(initialModule);
  const [statement, setStatement] = useState("");
  const [complainantEmail, setComplainantEmail] = useState("");
  const [complainantPhone, setComplainantPhone] = useState("");
  const [accusedEmail, setAccusedEmail] = useState("");
  const [accusedPhone, setAccusedPhone] = useState("");
  const [claimedWhen, setClaimedWhen] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [queuedOfflineId, setQueuedOfflineId] = useState<string | null>(null);
  const [fairCaseRef, setFairCaseRef] = useState<string | null>(null);
  const [respondentCode, setRespondentCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const multi = sessionStorage.getItem("seal_results");
      if (multi) {
        const parsed = JSON.parse(multi);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSealResults(parsed);
        }
      } else {
        const single = sessionStorage.getItem("seal_result");
        if (single) setSealResults([JSON.parse(single)]);
      }
    } catch {
      // ignore invalid session storage
    }

    const storedMod = sessionStorage.getItem("seal_module");
    if (storedMod && !params.get("module")) setModuleName(storedMod);
  }, [params]);

  const validateEmail = (email: string) => !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const submitAndGetCertificate = async () => {
    if (sealResults.length === 0) return;
    if (!validateEmail(complainantEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!validateEmail(accusedEmail)) {
      setError("Please enter a valid email address for the opposing party.");
      return;
    }

    setSubmitting(true);
    setError(null);

    const payload = {
      path_taken: path,
      statement: statement || null,
      complainant_email: complainantEmail || null,
      complainant_phone: complainantPhone || null,
      accused_email: accusedEmail || null,
      accused_phone: accusedPhone || null,
      sealed_at: sealResults[0].sealedAt,
      claimed_when: claimedWhen ? new Date(claimedWhen).toISOString() : null,
      source_timezone: sealResults[0].sourceTimezone || sourceTimezone,
      jurisdiction_code: jurisdiction.code,
      module: moduleName,
      artifacts: sealResults.map((r) => ({
        filename: r.filename,
        sha256: r.sha256,
        size_bytes: r.sizeBytes,
        mime_type: r.mimeType,
      })),
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const queued = await enqueueOfflineSeal(payload);
        setQueuedOfflineId(queued.id);
        return;
      }

      const reportRes = await fetch(`${API_BASE}/api/v1/seal/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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
    } catch (e: unknown) {
      // If network failed while offline or unreachable, queue seal locally in IndexedDB
      if (e instanceof TypeError || (typeof navigator !== "undefined" && !navigator.onLine)) {
        try {
          const queued = await enqueueOfflineSeal(payload);
          setQueuedOfflineId(queued.id);
          return;
        } catch {
          // fall through to error
        }
      }
      setError(e instanceof Error ? e.message : "Failed to submit to server.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GovLayout>
      <div className="step-banner">
        <div className="step-banner-inner">
          <div className="step-tracker">
            <div className="step-item completed"><div className="step-circle">✓</div><span>{t("step1Label")}</span></div>
            <div className="step-line completed" />
            <div className="step-item completed"><div className="step-circle">✓</div><span>{t("step2Label")}</span></div>
            <div className="step-line completed" />
            <div className="step-item completed"><div className="step-circle">✓</div><span>{t("step3Label")}</span></div>
            <div className="step-line completed" />
            <div className="step-item active"><div className="step-circle">4</div><span>{t("step4Label")}</span></div>
          </div>
        </div>
      </div>

      <div className="step-page-layout">
        <div className="step-main-col">
          <div className="step-page-header">
            <button className="btn btn-ghost" onClick={() => router.back()}>{t("backBtn")}</button>
            <span className="badge badge-gold">4 / 4 · {jurisdiction.code}</span>
          </div>

          <div className="step-icon-row">
            <span className="step-icon-large">📜</span>
            <h1 className="step-main-heading">{t("certHeading")}</h1>
          </div>
          <p className="step-main-desc">
            {t("certDesc")} — <strong>{jurisdiction.country_name} ({jurisdiction.legal_framework_short})</strong>
          </p>

          {sealResults.length > 0 && (
            <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "14px 18px", marginBottom: "24px" }}>
              <div style={{ fontWeight: 700, fontSize: "0.875rem", color: "var(--primary)", marginBottom: "10px" }}>
                Sealed Artifacts ({sealResults.length})
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {sealResults.map((r, i) => (
                  <div key={`${r.filename}-${r.sha256}-${i}`} style={{ background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 12px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                      <strong style={{ wordBreak: "break-all" }}>{i + 1}. {r.filename}</strong>
                      <span className="badge badge-success">
                        ✓ {formatSize(r.sizeBytes)} · {r.sourceTimezone || sourceTimezone}
                      </span>
                    </div>
                    <div className="mono" style={{ fontSize: "0.72rem", color: "var(--gray-600)", wordBreak: "break-all" }}>
                      SHA-256: {formatHash(r.sha256)}
                    </div>
                    {r.preTriage && (
                      <div style={{ fontSize: "0.72rem", color: "var(--gray-600)", marginTop: "4px" }}>
                        {r.preTriage.detectedFormat}
                        {r.preTriage.dimensions ? ` · ${r.preTriage.dimensions}` : ""}
                        {r.preTriage.hasExifHeader !== undefined ? ` · EXIF: ${r.preTriage.hasExifHeader ? "Yes" : "No"}` : ""}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!reference && !queuedOfflineId ? (
            <div>
              <div className="grid-2col">
                <div className="form-group">
                  <label className="form-label">{t("certModuleLabel")}</label>
                  <select className="input" value={moduleName} onChange={(e) => setModuleName(e.target.value)}>
                    <option value="guard">{t("moduleGuard")}</option>
                    <option value="fair">{t("moduleFair")}</option>
                    <option value="trace">{t("moduleTrace")}</option>
                    <option value="civic">{t("moduleCivic")}</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{t("certWhenLabel")}</label>
                  <input type="datetime-local" className="input" value={claimedWhen} onChange={(e) => setClaimedWhen(e.target.value)} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">{t("certStatementLabel")}</label>
                <textarea
                  className="input"
                  value={statement}
                  onChange={(e) => setStatement(e.target.value)}
                />
              </div>

              <div className="grid-2col">
                <div className="form-group">
                  <label className="form-label">
                    {t("certEmailLabel")} <span style={{ color: "var(--danger)", fontWeight: 700 }}>*</span>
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
                  <label className="form-label">Your Mobile for SMS Stage Updates (Optional)</label>
                  <input
                    type="tel"
                    id="complainant-phone"
                    className="input"
                    placeholder="+65 9123 4567"
                    value={complainantPhone}
                    onChange={(e) => setComplainantPhone(e.target.value)}
                    autoComplete="tel"
                  />
                </div>
              </div>

              <div className="grid-2col">
                <div className="form-group">
                  <label className="form-label">{t("certAccusedEmailLabel")}</label>
                  <input
                    type="email"
                    id="accused-email"
                    className="input"
                    placeholder="other.party@example.com"
                    value={accusedEmail}
                    onChange={(e) => setAccusedEmail(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Opposing Party SMS (Optional)</label>
                  <input
                    type="tel"
                    id="accused-phone"
                    className="input"
                    placeholder="+44 7700 900077"
                    value={accusedPhone}
                    onChange={(e) => setAccusedPhone(e.target.value)}
                  />
                </div>
              </div>

              <EvidenceGapChecklist
                results={sealResults}
                moduleName={moduleName}
                statement={statement}
                claimedWhen={claimedWhen}
              />

              {error && <div className="alert alert-danger" style={{ marginBottom: "20px" }}>⚠ {error}</div>}

              <button
                id="get-certificate-btn"
                className="btn btn-primary btn-block btn-lg"
                disabled={sealResults.length === 0 || submitting}
                onClick={submitAndGetCertificate}
              >
                {submitting ? t("certSubmittingBtn") : t("certSubmitBtn")}
              </button>
            </div>
          ) : queuedOfflineId ? (
            <div>
              <div className="alert alert-warning" style={{ marginBottom: "20px" }}>
                <strong>📡 Sealed &amp; Queued Offline (PWA)</strong>
                <br />
                Your SHA-256 fingerprints and timestamp were locked locally on this device. They will sync automatically to the {jurisdiction.code} desk as soon as connectivity returns.
              </div>
              <div className="reference-banner">
                <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)", marginBottom: "6px" }}>
                  Offline Queue ID
                </div>
                <div className="reference-value">{queuedOfflineId}</div>
              </div>
            </div>
          ) : (
            <div>
              <div className="alert alert-success" style={{ marginBottom: "20px" }}>
                <strong>{t("certSuccessBanner")}</strong>
                <br />
                {jurisdiction.country_name} ({jurisdiction.legal_framework_short})
              </div>

              <div className="reference-banner">
                <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--gray-600)", marginBottom: "6px" }}>
                  {t("certRefHeading")}
                </div>
                <div className="reference-value">{reference}</div>
              </div>

              {fairCaseRef && respondentCode && (
                <div className="alert alert-info" style={{ marginTop: "16px" }}>
                  <strong>📋 {fairCaseRef}</strong> — <code>{respondentCode}</code>
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "20px", flexWrap: "wrap" }}>
                <a
                  href={`${API_BASE}/api/v1/seal/reports/${reference}/certificate?country=${encodeURIComponent(jurisdiction.code)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                >
                  {t("certDownloadPdf")}
                </a>
                <a
                  href={`${API_BASE}/api/v1/seal/reports/${reference}/bundle?country=${encodeURIComponent(jurisdiction.code)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                >
                  {t("certDownloadJson")}
                </a>
                <button
                  className="btn btn-ghost"
                  onClick={() => router.push("/verify")}
                >
                  {t("certVerifyBtn")}
                </button>
              </div>

              <button
                id="go-to-report-btn"
                className="btn btn-gold btn-block btn-lg"
                style={{ marginTop: "16px" }}
                onClick={() => router.push(`/report?path=${path}`)}
              >
                {t("certProceedReport")} ({jurisdiction.code}) →
              </button>
            </div>
          )}
        </div>

        <div className="step-help-col">
          <div className="step-help-card">
            <div className="step-help-header">
              <span>📄</span>
              <h3>{jurisdiction.code} Bundle</h3>
            </div>
            <ul className="step-help-list">
              {[
                "VER-XXXX-XXXX",
                "SHA-256",
                "UTC + IANA TZ",
                jurisdiction.legal_framework_short,
                "RFC 3161",
                "Ed25519",
              ].map((point, i) => (
                <li key={i}><span className="step-help-check">✓</span><span>{point}</span></li>
              ))}
            </ul>
          </div>

          <div className="step-help-card step-help-emergency">
            <div className="step-help-header">
              <span>📞</span>
              <h4>{jurisdiction.country_name}</h4>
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
    <Suspense fallback={<div className="container" style={{ padding: "40px 0" }}>Loading...</div>}>
      <CertificateContent />
    </Suspense>
  );
}
