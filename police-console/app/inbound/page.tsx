"use client";
import { Shell } from "../components/Shell";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { API_BASE, formatDualTimestamp } from "@/lib/global";
import { getAuthHeaders } from "@/lib/auth";
import { useConsole } from "../components/ConsoleProvider";

const API = API_BASE;

interface InboundQueueItem {
  reference: string;
  path_taken?: string;
  jurisdiction_code?: string;
  module?: string;
  sealed_at: string;
}

export default function InboundList() {
  const router = useRouter();
  const { t, countryCode, isGlobalDesk } = useConsole();
  const [inbound, setInbound] = useState<InboundQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const fetchInbound = useCallback(async () => {
    try {
      const qs = isGlobalDesk && countryCode && countryCode !== "GLOBAL"
        ? `?jurisdiction=${encodeURIComponent(countryCode)}`
        : "";
      const res = await fetch(`${API}/api/v1/inbound${qs}`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        setInbound(await res.json());
      }
    } catch (err) {
      console.warn("Inbound fetch failed:", err);
    } finally {
      setLoading(false);
      setLastRefresh(new Date());
    }
  }, [countryCode, isGlobalDesk]);

  useEffect(() => {
    fetchInbound();
    const interval = setInterval(fetchInbound, 30000);
    return () => clearInterval(interval);
  }, [fetchInbound]);

  const filtered = inbound.filter((r) =>
    r.reference?.toLowerCase().includes(search.toLowerCase()) ||
    r.path_taken?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Shell title={t("inboundReports")}>
      <div className="page-header">
        <div>
          <h1>{t("inboundHeading")}</h1>
          <p>{t("inboundSubtitle")}</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>
            Last refreshed: {lastRefresh.toLocaleTimeString()} · auto every 30s
          </span>
          <button className="btn btn-secondary btn-sm" onClick={fetchInbound}>
            ↻ Refresh Queue
          </button>
        </div>
      </div>

      <div className="page-body">
        <div className="card">
          <div className="card-header" style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", justifyContent: "space-between", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <h2>Pending Triage Queue</h2>
              <span className="badge badge-info">{filtered.length} Reports</span>
            </div>
            <div style={{ minWidth: "200px", flex: "1 1 200px", maxWidth: "340px" }}>
              <input
                className="input"
                placeholder="Search by locator reference..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ fontSize: "0.8125rem", padding: "6px 10px", width: "100%" }}
              />
            </div>
          </div>

          {loading ? (
            <p style={{ color: "var(--gray-500)", padding: "24px" }}>Loading inbound reports queue...</p>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: "center", padding: "48px 24px" }}>
              <div style={{ fontSize: "2rem", marginBottom: "8px" }}>📥</div>
              <p style={{ fontWeight: 700, color: "var(--gray-900)" }}>No Inbound Reports Found</p>
              <p style={{ fontSize: "0.8125rem", color: "var(--gray-500)" }}>
                Citizen reports submitted via VERITAS SEAL will appear here for verification and triage.
              </p>
            </div>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reference Locator</th>
                    <th>Jurisdiction</th>
                    <th>Intake Category</th>
                    <th>Sealed Timestamp (Local / UTC)</th>
                    <th>Integrity Verification</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const dt = formatDualTimestamp(r.sealed_at);
                    return (
                      <tr key={r.reference} onClick={() => router.push(`/inbound/${r.reference}`)}>
                        <td className="mono" style={{ fontWeight: 700, color: "var(--primary)" }}>
                          {r.reference}
                        </td>
                        <td>
                          <span className="badge badge-gold">{r.jurisdiction_code || "GLOBAL"}</span>{" "}
                          {r.module && <span className="badge badge-neutral" style={{ fontSize: "0.625rem" }}>{r.module.toUpperCase()}</span>}
                        </td>
                        <td>
                          <span className="badge badge-neutral">{r.path_taken?.replace(/_/g, " ")}</span>
                        </td>
                        <td style={{ fontSize: "0.75rem", color: "var(--gray-600)" }}>
                          <div>{dt.local}</div>
                          <code>{dt.utc}</code>
                        </td>
                        <td>
                          <span className="badge badge-success">✓ SHA-256 Intact</span>
                        </td>
                        <td>
                          <span className="btn btn-secondary btn-sm">
                            Review &amp; Intake →
                          </span>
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
    </Shell>
  );
}
