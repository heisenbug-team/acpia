"use client";
import { Shell } from "../components/Shell";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE, MODULE_META, formatDualTimestamp, getModuleBadgeStyle } from "@/lib/global";
import { getAuthHeaders } from "@/lib/auth";
import { useConsole } from "../components/ConsoleProvider";

interface CaseSummary {
  id: string;
  reference: string;
  title: string;
  module?: string;
  case_type?: string;
  jurisdiction_code?: string;
  shared_with?: string[];
  language_tags?: string[];
  evidence_count?: number;
  leads_pending?: number;
}

interface InboundSummary {
  reference: string;
  path_taken?: string;
  jurisdiction_code?: string;
  module?: string;
  sealed_at: string;
}

export default function Dashboard() {
  const router = useRouter();
  const { t, countryCode, isGlobalDesk, profile } = useConsole();
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [inbound, setInbound] = useState<InboundSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState<string>("all");

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const headers = getAuthHeaders();
      const qs = isGlobalDesk && countryCode && countryCode !== "GLOBAL"
        ? `?jurisdiction=${encodeURIComponent(countryCode)}`
        : "";
      const [casesRes, inboundRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/cases${qs}`, { headers }),
        fetch(`${API_BASE}/api/v1/inbound${qs}`, { headers }),
      ]);

      if (casesRes.ok) setCases(await casesRes.json());
      if (inboundRes.ok) setInbound(await inboundRes.json());
    } catch (e) {
      console.error("Dashboard data load error:", e);
    } finally {
      setLoading(false);
    }
  }, [countryCode, isGlobalDesk]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const filteredCases = cases.filter((c) =>
    moduleFilter === "all" ? true : (c.module || c.case_type || "guard").toLowerCase() === moduleFilter
  );

  const totalEv = filteredCases.reduce((sum, c) => sum + (c.evidence_count || 0), 0);
  const totalLeads = filteredCases.reduce((sum, c) => sum + (c.leads_pending || 0), 0);

  return (
    <Shell title={t("dashboard")}>
      <div className="page-header">
        <div>
          <h1>{t("dashboardTitle")}</h1>
          <p>{t("dashboardSub")}</p>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button className="btn btn-secondary btn-sm" onClick={fetchDashboard}>
            {t("refreshData")}
          </button>
          <Link href="/cases" className="btn btn-primary btn-sm">
            {t("viewAllCases")}
          </Link>
        </div>
      </div>

      <div className="page-body">
        {profile && (
          <div className="alert alert-info" style={{ marginBottom: "16px", fontSize: "0.8125rem", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
            <div>
              <strong>🏛️ Active Constituency: {profile.country_name} ({profile.code})</strong>{" "}
              &bull; {profile.legal_framework_short}
              {profile.constituency_level && <div style={{ fontSize: "0.75rem", color: "var(--gray-700)", marginTop: "2px" }}>{profile.constituency_level} — {profile.governing_authority}</div>}
            </div>
            <span className="badge badge-gold">
              {isGlobalDesk ? (countryCode === "GLOBAL" ? "GLOBAL DESK (ALL COUNTRIES)" : `FILTERED: ${countryCode}`) : `TENANT LOCKED: ${profile.code}`}
            </span>
          </div>
        )}

        {/* 4-Module Filter Pills */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "18px", alignItems: "center" }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--gray-600)", textTransform: "uppercase" }}>
            {t("filterModule")}
          </span>
          {(["all", "guard", "fair", "trace", "civic"] as const).map((mod) => {
            const active = moduleFilter === mod;
            const meta = mod !== "all" ? MODULE_META[mod] : null;
            return (
              <button
                key={mod}
                onClick={() => setModuleFilter(mod)}
                className={`btn btn-sm ${active ? "btn-primary" : "btn-secondary"}`}
                style={
                  active && meta
                    ? { background: meta.color, borderColor: meta.color, color: "#fff" }
                    : undefined
                }
              >
                {mod === "all" ? t("allModules") : meta?.label}
              </button>
            );
          })}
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
                          <td className="mono" style={{ fontWeight: 700, color: "var(--primary)" }}>
                            {r.reference}
                            {r.jurisdiction_code && (
                              <div><span className="badge badge-neutral" style={{ fontSize: "0.625rem" }}>{r.jurisdiction_code}</span></div>
                            )}
                          </td>
                          <td><span className="badge badge-neutral">{r.path_taken?.replace(/_/g, " ")}</span></td>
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
                {t("viewAllCases")}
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
                              <div style={{ fontSize: "0.65rem", color: "var(--gray-500)" }}>
                                {c.jurisdiction_code}
                                {(c.shared_with?.length ?? 0) > 0 ? ` → ${c.shared_with?.join(", ")}` : ""}
                              </div>
                            )}
                          </td>
                          <td style={{ fontWeight: 600 }}>{c.title}</td>
                          <td>
                            <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                              <span className="badge" style={getModuleBadgeStyle(mod)}>
                                {mod.toUpperCase()}
                              </span>
                              {langs.slice(0, 3).map((lt) => (
                                <span key={lt} className="badge badge-gold" style={{ fontSize: "0.625rem" }}>{lt}</span>
                              ))}
                            </div>
                          </td>
                          <td>{c.evidence_count} files</td>
                          <td>
                            {(c.leads_pending ?? 0) > 0 ? (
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
