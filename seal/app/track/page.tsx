"use client";
import { useState } from "react";
import GovLayout from "../components/GovLayout";
import { API_BASE, formatDualTime } from "@/lib/global";
import { useGlobal } from "../components/GlobalProvider";

export default function TrackPage() {
  const { sourceTimezone } = useGlobal();
  const [refCode, setRefCode] = useState("");
  const [status, setStatus] = useState<any>(null);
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
    } catch (err: any) {
      setError(err.message || "Could not look up reference code.");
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
            <span className="badge badge-gold">Live Ledger Tracker</span>
            <span style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>Zero-Exposure Metadata Lookup</span>
          </div>

          <h1 style={{ fontSize: "1.75rem", color: "var(--primary)", marginBottom: "8px" }}>
            Track Your Sealed Evidence Report
          </h1>
          <p style={{ marginBottom: "24px" }}>
            Enter your reference code (e.g. <code>VER-XXXX-XXXX</code>) to inspect live sealing status, jurisdiction profile, and download your signed proof bundle.
          </p>

          <form onSubmit={handleTrack}>
            <div className="form-group">
              <label htmlFor="track-ref-input" className="form-label">
                Reference Code <span className="required">*</span>
              </label>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <input
                  id="track-ref-input"
                  className="input mono"
                  placeholder="e.g. VER-7K4M-2X9P"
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
                  {searching ? "Searching..." : "Track Status"}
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
                <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", fontWeight: 700, textTransform: "uppercase" }}>Report Reference</div>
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
                    <th style={{ width: "180px" }}>Sealed At (Local / UTC)</th>
                    <td>{dual.local} &bull; <code>{dual.utc}</code></td>
                  </tr>
                  <tr>
                    <th>Captured Source TZ</th>
                    <td><code>{status.source_timezone}</code></td>
                  </tr>
                  <tr>
                    <th>Linked Case</th>
                    <td>{status.claimed_into_case || "Awaiting investigator triage"}</td>
                  </tr>
                  <tr>
                    <th>Sealed Artifacts</th>
                    <td>{status.artifact_count} file(s)</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {status.artifacts?.length > 0 && (
              <div style={{ marginBottom: "18px" }}>
                <div style={{ fontWeight: 700, fontSize: "0.8125rem", marginBottom: "8px" }}>Registered SHA-256 Fingerprints:</div>
                {status.artifacts.map((a: any, i: number) => (
                  <div key={i} style={{ padding: "8px 12px", background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", marginBottom: "6px" }}>
                    <div style={{ fontWeight: 700, fontSize: "0.8125rem" }}>{a.filename}</div>
                    <div className="mono" style={{ fontSize: "0.72rem", color: "var(--gray-600)", wordBreak: "break-all" }}>SHA-256: {a.sha256}</div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <a
                href={`${API_BASE}/api/v1/seal/reports/${status.reference}/certificate`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                📜 Download PDF Certificate
              </a>
              <a
                href={`${API_BASE}/api/v1/seal/reports/${status.reference}/bundle`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
              >
                🔐 Download Ed25519 Offline Proof (.json)
              </a>
            </div>
          </div>
        )}
      </div>
    </GovLayout>
  );
}
