"use client";
import { useState } from "react";
import GovLayout from "../components/GovLayout";
import { API_BASE, formatDualTime } from "@/lib/global";
import { useGlobal } from "../components/GlobalProvider";

interface TrackArtifact {
  filename: string;
  sha256: string;
}

interface TrackStage {
  stage: string;
  label: string;
  at: string;
  detail?: Record<string, unknown>;
}

interface TrackStatus {
  reference: string;
  module?: string;
  jurisdiction_code: string;
  legal_framework: string;
  case_status?: string;
  sealed_at: string;
  source_timezone: string;
  claimed_into_case?: string | null;
  shared_with?: string[];
  notifications_enabled?: { email?: boolean; sms?: boolean };
  stages?: TrackStage[];
  artifact_count: number;
  artifacts?: TrackArtifact[];
}

export default function TrackPage() {
  const { sourceTimezone, t } = useGlobal();
  const [refCode, setRefCode] = useState("");
  const [status, setStatus] = useState<TrackStatus | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refCode.trim()) return;
    setSearching(true);
    setError(null);
    setStatus(null);

    try {
      const res = await fetch(`${API_BASE}/api/v1/seal/reports/${encodeURIComponent(refCode.trim().toUpperCase())}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "No sealed report found for this reference code.");
      }
      setStatus(await res.json());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not look up reference code.");
    } finally {
      setSearching(false);
    }
  };

  const dual = status ? formatDualTime(status.sealed_at, sourceTimezone) : null;

  return (
    <GovLayout>
      <div className="container-narrow" style={{ padding: "40px var(--space-6)" }}>
        <div className="card card-gold-accent" style={{ marginBottom: "28px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
            <span className="badge badge-gold">{t("trackBadge")}</span>
            <span style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>SHA-256 · Zero-Exposure</span>
          </div>

          <h1 style={{ fontSize: "1.75rem", color: "var(--primary)", marginBottom: "8px" }}>
            {t("trackHeading")}
          </h1>
          <p style={{ marginBottom: "24px" }}>
            {t("trackDesc")}
          </p>

          <form onSubmit={handleTrack}>
            <div className="form-group">
              <label htmlFor="track-ref-input" className="form-label">
                VER-XXXX-XXXX <span className="required">*</span>
              </label>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <input
                  id="track-ref-input"
                  className="input mono"
                  placeholder="VER-7K4M-2X9P"
                  value={refCode}
                  onChange={(e) => setRefCode(e.target.value.toUpperCase())}
                  style={{ fontSize: "1.1rem", fontWeight: 700, letterSpacing: "0.05em", flex: "1 1 200px" }}
                  required
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={searching || !refCode.trim()}
                  style={{ minWidth: "140px", flex: "1 1 auto" }}
                >
                  {searching ? "..." : t("trackBtn")}
                </button>
              </div>
            </div>
          </form>

          {error && <div className="alert alert-danger" style={{ marginTop: "12px" }}>{error}</div>}
        </div>

        {status && dual && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "var(--border)", paddingBottom: "16px", marginBottom: "20px", flexWrap: "wrap", gap: "12px" }}>
              <div>
                <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", fontWeight: 700, textTransform: "uppercase" }}>Reference</div>
                <div className="mono" style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--primary)" }}>{status.reference}</div>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <span className="badge badge-info">{status.module?.toUpperCase()}</span>
                <span className="badge badge-gold">{status.jurisdiction_code} · {status.legal_framework}</span>
                <span className="badge badge-success">{status.case_status?.replace(/_/g, " ").toUpperCase()}</span>
              </div>
            </div>

            <div className="table-container" style={{ marginBottom: "20px" }}>
              <table className="data-table">
                <tbody>
                  <tr>
                    <th style={{ width: "180px" }}>Local / UTC</th>
                    <td>{dual.local} &bull; <code>{dual.utc}</code></td>
                  </tr>
                  <tr>
                    <th>Source TZ</th>
                    <td><code>{status.source_timezone}</code></td>
                  </tr>
                  <tr>
                    <th>Linked Case</th>
                    <td>{status.claimed_into_case || "awaiting_investigator_triage"}</td>
                  </tr>
                  <tr>
                    <th>Artifacts</th>
                    <td>{status.artifact_count}</td>
                  </tr>
                  <tr>
                    <th>Stage Updates</th>
                    <td>
                      <span className={`badge ${status.notifications_enabled?.email ? "badge-success" : "badge-neutral"}`} style={{ marginRight: "6px" }}>
                        Email: {status.notifications_enabled?.email ? "Enabled" : "Not set"}
                      </span>
                      <span className={`badge ${status.notifications_enabled?.sms ? "badge-success" : "badge-neutral"}`}>
                        SMS: {status.notifications_enabled?.sms ? "Enabled" : "Not set"}
                      </span>
                    </td>
                  </tr>
                  {(status.shared_with?.length ?? 0) > 0 && (
                    <tr>
                      <th>Cross-Border Referrals</th>
                      <td>
                        {status.shared_with?.map((c) => (
                          <span key={c} className="badge badge-info" style={{ marginRight: "4px" }}>{c}</span>
                        ))}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {(status.stages?.length ?? 0) > 0 && (
              <div style={{ marginBottom: "18px" }}>
                <div style={{ fontWeight: 700, fontSize: "0.8125rem", marginBottom: "8px" }}>Case Lifecycle &amp; Notification Stages:</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {(status.stages || []).map((st, idx) => {
                    const stDual = formatDualTime(st.at, sourceTimezone);
                    return (
                      <div key={idx} style={{ padding: "8px 12px", background: "var(--gray-50)", borderLeft: "3px solid var(--primary)", borderRadius: "var(--radius-sm)", fontSize: "0.78rem" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                          <strong>{st.label}</strong>
                          <span className="mono" style={{ color: "var(--gray-600)", fontSize: "0.72rem" }}>{stDual.local} ({stDual.utc})</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(status.artifacts?.length ?? 0) > 0 && (
              <div style={{ marginBottom: "18px" }}>
                <div style={{ fontWeight: 700, fontSize: "0.8125rem", marginBottom: "8px" }}>SHA-256 Fingerprints:</div>
                {(status.artifacts || []).map((a, i: number) => (
                  <div key={i} style={{ padding: "8px 12px", background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", marginBottom: "6px" }}>
                    <div style={{ fontWeight: 700, fontSize: "0.8125rem" }}>{a.filename}</div>
                    <div className="mono" style={{ fontSize: "0.72rem", color: "var(--gray-600)", wordBreak: "break-all" }}>SHA-256: {a.sha256}</div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <a
                href={`${API_BASE}/api/v1/seal/reports/${status.reference}/certificate?country=${encodeURIComponent(status.jurisdiction_code || "GLOBAL")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                {t("certDownloadPdf")}
              </a>
              <a
                href={`${API_BASE}/api/v1/seal/reports/${status.reference}/bundle?country=${encodeURIComponent(status.jurisdiction_code || "GLOBAL")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
              >
                {t("certDownloadJson")}
              </a>
            </div>
          </div>
        )}
      </div>
    </GovLayout>
  );
}
