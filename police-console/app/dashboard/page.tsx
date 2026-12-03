"use client";
import { Shell } from "../components/Shell";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE, MODULE_META, formatDualTimestamp } from "@/lib/global";

export default function Dashboard() {
  const router = useRouter();
  const [cases, setCases] = useState<any[]>([]);
  const [inbound, setInbound] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState<string>("all");

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const token = localStorage.getItem("acpia_token");
        const headers = { Authorization: `Bearer ${token}` };

        const [casesRes, inboundRes] = await Promise.all([
          fetch(`${API_BASE}/api/v1/cases`, { headers }),
          fetch(`${API_BASE}/api/v1/inbound`, { headers }),
        ]);

        if (casesRes.ok) setCases(await casesRes.json());
        if (inboundRes.ok) setInbound(await inboundRes.json());
      } catch (e) {
        console.error("Dashboard data load error:", e);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  const filteredCases = cases.filter((c) =>
    moduleFilter === "all" ? true : (c.module || c.case_type || "guard").toLowerCase() === moduleFilter
  );

  const totalEv = filteredCases.reduce((sum, c) => sum + (c.evidence_count || 0), 0);
  const totalLeads = filteredCases.reduce((sum, c) => sum + (c.leads_pending || 0), 0);

  return (
    <Shell title="Operational Intelligence Dashboard">
      <div className="page-header">
        <div>
          <h1>VERITAS Global Operations &amp; Triage Dashboard</h1>
          <p>Real-time oversight across GUARD, FAIR, TRACE, and CIVIC ledgers with multilingual NLP &amp; dual-timezone normalization.</p>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button className="btn btn-secondary btn-sm" onClick={() => window.location.reload()}>
            ↻ Refresh Data
          </button>
          <Link href="/cases" className="btn btn-primary btn-sm">
            View All Cases →
          </Link>
        </div>
      </div>

      <div className="page-body">
        {/* 4-Module Filter Pills */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "18px", alignItems: "center" }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--gray-600)", textTransform: "uppercase" }}>
            Filter Module:
          </span>
          {(["all", "guard", "fair", "trace", "civic"] as const).map((mod) => (
            <button
              key={mod}
              onClick={() => setModuleFilter(mod)}
              className={`btn btn-sm ${moduleFilter === mod ? "btn-primary" : "btn-secondary"}`}
            >
              {mod === "all" ? "ALL MODULES" : MODULE_META[mod].label}
            </button>
          ))}
        </div>

        <div className="summary-grid">
          <div className="metric-panel">
            <div className="metric-label">Inbound Reports</div>
            <div className="metric-value">{inbound.length}</div>
            <div className="metric-sub">Awaiting forensic triage</div>
          </div>

          <div className="metric-panel highlight">
            <div className="metric-label">Leads Pending Judgment</div>
            <div className="metric-value" style={{ color: "var(--warning)" }}>{totalLeads}</div>
            <div className="metric-sub">Human decision gate required</div>
          </div>

          <div className="metric-panel">
            <div className="metric-label">Active Cases</div>
            <div className="metric-value">{filteredCases.length}</div>
            <div className="metric-sub">GUARD · FAIR · TRACE · CIVIC</div>
          </div>

          <div className="metric-panel">
            <div className="metric-label">Secured Evidence</div>
            <div className="metric-value">{totalEv}</div>
            <div className="metric-sub">SHA-256 verified artifacts</div>
          </div>
        </div>

        <div className="dashboard-grid">
          <div className="card">
            <div className="card-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h2>Recent Inbound Reports</h2>
                <span className="badge badge-info">{inbound.length}</span>
              </div>
              <Link href="/inbound" style={{ fontSize: "0.8125rem", fontWeight: 700 }}>
                View All Inbound →
              </Link>
            </div>

            {loading ? (
              <p style={{ color: "var(--gray-500)", padding: "16px" }}>Loading inbound reports...</p>
            ) : inbound.length === 0 ? (
              <p style={{ color: "var(--gray-500)", padding: "16px" }}>No new inbound reports in queue.</p>
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Locator Ref</th>
                      <th>Intake Path</th>
                      <th>Sealed At (Local / UTC)</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inbound.slice(0, 6).map((r) => {
                      const dt = formatDualTimestamp(r.sealed_at);
                      return (
                        <tr key={r.reference} onClick={() => router.push(`/inbound/${r.reference}`)}>
                          <td className="mono" style={{ fontWeight: 700, color: "var(--primary)" }}>{r.reference}</td>
                          <td><span className="badge badge-neutral">{r.path_taken?.replace("_", " ")}</span></td>
                          <td style={{ fontSize: "0.72rem", color: "var(--gray-600)" }}>
                            {dt.local}<br /><code>{dt.utc}</code>
                          </td>
                          <td><span className="badge badge-warning">Awaiting Review</span></td>
                          <td><span style={{ color: "var(--secondary)", fontWeight: 700, fontSize: "0.75rem" }}>Triage →</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h2>Active Forensic Cases</h2>
                <span className="badge badge-info">{filteredCases.length}</span>
              </div>
              <Link href="/cases" style={{ fontSize: "0.8125rem", fontWeight: 700 }}>
                View All Cases →
              </Link>
            </div>

            {loading ? (
              <p style={{ color: "var(--gray-500)", padding: "16px" }}>Loading cases...</p>
            ) : filteredCases.length === 0 ? (
              <p style={{ color: "var(--gray-500)", padding: "16px" }}>No matching forensic cases.</p>
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Case Ref</th>
                      <th>Title</th>
                      <th>Module &amp; Langs</th>
                      <th>Evidence</th>
                      <th>Leads</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCases.slice(0, 6).map((c) => {
                      const mod = (c.module || c.case_type || "guard").toLowerCase();
                      const langs: string[] = c.language_tags || [];
                      return (
                        <tr key={c.id} onClick={() => router.push(`/cases/${c.id}`)}>
                          <td className="mono" style={{ fontWeight: 700, color: "var(--primary)" }}>
                            {c.reference}
                            {c.jurisdiction_code && (
                              <div style={{ fontSize: "0.65rem", color: "var(--gray-500)" }}>{c.jurisdiction_code}</div>
                            )}
                          </td>
                          <td style={{ fontWeight: 600 }}>{c.title}</td>
                          <td>
                            <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                              <span className={`badge ${mod === "guard" ? "badge-guard" : "badge-fair"}`}>
                                {mod.toUpperCase()}
                              </span>
                              {langs.slice(0, 3).map((lt) => (
                                <span key={lt} className="badge badge-gold" style={{ fontSize: "0.625rem" }}>{lt}</span>
                              ))}
                            </div>
                          </td>
                          <td>{c.evidence_count} files</td>
                          <td>
                            {c.leads_pending > 0 ? (
                              <span className="badge badge-warning">{c.leads_pending} Pending</span>
                            ) : (
                              <span className="badge badge-success">✓ Clear</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}
