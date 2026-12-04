"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";
import { API_BASE } from "@/lib/global";

interface CountryStat {
  code: string;
  country_name: string;
  count: number;
  modules: { guard: number; fair: number; trace: number; civic: number };
}

interface PatternStat {
  pattern: string;
  count: number;
  share_pct: number;
}

interface ModalityStat {
  modality: string;
  count: number;
}

interface DailyPoint {
  date: string;
  total: number;
  guard: number;
  fair: number;
  trace: number;
  civic: number;
}

interface RadarSummary {
  window_days: number;
  country_filter: string;
  total_sealed_reports: number;
  total_sealed_artifacts: number;
  active_countries: number;
  by_country: CountryStat[];
  by_scam_pattern: PatternStat[];
  by_artifact_modality: ModalityStat[];
  daily_trend: DailyPoint[];
  privacy_notice: string;
}

export default function ScamRadarPage() {
  const { jurisdictions, countryCode } = useGlobal();
  const [selectedCountry, setSelectedCountry] = useState<string>("ALL");
  const [days, setDays] = useState<number>(90);
  const [data, setData] = useState<RadarSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRadar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ days: String(days) });
      if (selectedCountry && selectedCountry !== "ALL") {
        qs.set("country", selectedCountry);
      }
      const res = await fetch(`${API_BASE}/api/v1/radar/summary?${qs.toString()}`);
      if (!res.ok) throw new Error(`Radar API returned ${res.status}`);
      setData(await res.json());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load scam-pattern radar.");
    } finally {
      setLoading(false);
    }
  }, [selectedCountry, days]);

  useEffect(() => {
    loadRadar();
  }, [loadRadar]);

  const maxCountryCount = Math.max(1, ...(data?.by_country.map((c) => c.count) || [1]));
  const maxDailyCount = Math.max(1, ...(data?.daily_trend.map((d) => d.total) || [1]));

  return (
    <GovLayout>
      <div className="container" style={{ padding: "36px var(--space-6)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "16px", marginBottom: "22px" }}>
          <div>
            <span className="badge badge-gold" style={{ marginBottom: "8px" }}>
              📡 Public Anonymised Telemetry
            </span>
            <h1 style={{ fontSize: "1.85rem", color: "var(--primary)", margin: 0 }}>
              Global Scam-Pattern Radar
            </h1>
            <p style={{ margin: "6px 0 0", color: "var(--gray-600)", maxWidth: "680px" }}>
              Country-level trends of scam typologies and evidence modalities aggregated strictly from cryptographically sealed reports.
            </p>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
            <select
              aria-label="Filter Radar by Country"
              className="input"
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              style={{ width: "210px" }}
            >
              <option value="ALL">🌍 All Countries (Global)</option>
              {countryCode && countryCode !== "AUTO" && countryCode !== "GLOBAL" && (
                <option value={countryCode}>My Selected Country ({countryCode})</option>
              )}
              {jurisdictions
                .filter((j) => j.code !== "GLOBAL")
                .map((j) => (
                  <option key={j.code} value={j.code}>
                    {j.country_name} ({j.code})
                  </option>
                ))}
            </select>

            <select
              aria-label="Radar Time Window"
              className="input"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              style={{ width: "145px" }}
            >
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
              <option value={365}>Last 365 days</option>
            </select>

            <button className="btn btn-secondary" onClick={loadRadar} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        <div className="alert alert-info" style={{ marginBottom: "22px", fontSize: "0.8125rem" }}>
          <strong>Zero-PII Privacy Guarantee:</strong>{" "}
          {data?.privacy_notice || "Built exclusively from anonymised sealed-report counts — zero file bodies, zero emails/phones, zero case reference IDs."}
        </div>

        {error && <div className="alert alert-danger" style={{ marginBottom: "20px" }}>{error}</div>}

        {/* KPI Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "16px", marginBottom: "24px" }}>
          <div className="card" style={{ padding: "18px 20px", borderTop: "3px solid var(--primary)" }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)" }}>
              Sealed Reports ({days}d)
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 900, color: "var(--primary)", marginTop: "4px" }}>
              {data ? data.total_sealed_reports : "—"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>
              Filter: {selectedCountry === "ALL" ? "Global" : selectedCountry}
            </div>
          </div>

          <div className="card" style={{ padding: "18px 20px", borderTop: "3px solid var(--gold, #d97706)" }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)" }}>
              Fingerprinted Artifacts
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 900, color: "var(--primary)", marginTop: "4px" }}>
              {data ? data.total_sealed_artifacts : "—"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>
              SHA-256 sealed on citizen devices
            </div>
          </div>

          <div className="card" style={{ padding: "18px 20px", borderTop: "3px solid var(--success)" }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)" }}>
              Active Jurisdictions
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 900, color: "var(--primary)", marginTop: "4px" }}>
              {data ? data.active_countries : "—"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>
              Countries with sealed activity
            </div>
          </div>

          <div className="card" style={{ padding: "18px 20px", borderTop: "3px solid #7c3aed" }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)" }}>
              Top Scam Pattern
            </div>
            <div style={{ fontSize: "1rem", fontWeight: 800, color: "var(--primary)", marginTop: "8px" }}>
              {data?.by_scam_pattern[0]?.pattern || "No reports yet"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--gray-500)", marginTop: "4px" }}>
              {data?.by_scam_pattern[0] ? `${data.by_scam_pattern[0].share_pct}% of sealed reports` : "Seal a report to populate"}
            </div>
          </div>
        </div>

        {/* Country Breakdown & Scam Patterns */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "20px", marginBottom: "24px" }}>
          <div className="card" style={{ padding: "20px" }}>
            <h2 style={{ fontSize: "1.1rem", color: "var(--primary)", marginBottom: "12px" }}>
              🌍 Country-Level Volume &amp; Module Mix
            </h2>
            {!data || data.by_country.length === 0 ? (
              <p style={{ color: "var(--gray-500)", fontSize: "0.875rem" }}>
                No sealed reports recorded in this window yet.{" "}
                <Link href="/seal" style={{ color: "var(--primary)", fontWeight: 700 }}>Seal an incident →</Link>
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {data.by_country.map((c) => (
                  <div key={c.code}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem", marginBottom: "4px" }}>
                      <strong>{c.country_name} ({c.code})</strong>
                      <span className="mono">{c.count} report{c.count === 1 ? "" : "s"}</span>
                    </div>
                    <div style={{ height: "10px", background: "var(--gray-100)", borderRadius: "999px", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${Math.max(6, Math.round((c.count / maxCountryCount) * 100))}%`,
                          height: "100%",
                          background: "var(--primary)",
                        }}
                      />
                    </div>
                    <div style={{ display: "flex", gap: "8px", marginTop: "4px", fontSize: "0.68rem", color: "var(--gray-600)", flexWrap: "wrap" }}>
                      <span>GUARD: {c.modules.guard}</span>
                      <span>FAIR: {c.modules.fair}</span>
                      <span>TRACE: {c.modules.trace}</span>
                      <span>CIVIC: {c.modules.civic}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card" style={{ padding: "20px" }}>
            <h2 style={{ fontSize: "1.1rem", color: "var(--primary)", marginBottom: "12px" }}>
              🎯 Scam Types &amp; Evidence Modalities
            </h2>
            {!data || data.by_scam_pattern.length === 0 ? (
              <p style={{ color: "var(--gray-500)", fontSize: "0.875rem" }}>
                No scam-pattern telemetry available for this filter.
              </p>
            ) : (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "18px" }}>
                  {data.by_scam_pattern.map((p) => (
                    <div key={p.pattern} style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 12px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 700 }}>
                        <span>{p.pattern}</span>
                        <span className="badge badge-info">{p.count} ({p.share_pct}%)</span>
                      </div>
                    </div>
                  ))}
                </div>

                {data.by_artifact_modality.length > 0 && (
                  <div>
                    <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)", marginBottom: "8px" }}>
                      Preserved Evidence Modalities
                    </div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {data.by_artifact_modality.map((m) => (
                        <span key={m.modality} className="badge badge-neutral">
                          {m.modality}: {m.count}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Daily Trend */}
        <div className="card" style={{ padding: "20px" }}>
          <h2 style={{ fontSize: "1.1rem", color: "var(--primary)", marginBottom: "12px" }}>
            📈 Daily Sealed Report Trend
          </h2>
          {!data || data.daily_trend.length === 0 ? (
            <p style={{ color: "var(--gray-500)", fontSize: "0.875rem" }}>No daily trend points in this window.</p>
          ) : (
            <div style={{ display: "flex", alignItems: "flex-end", gap: "8px", height: "160px", overflowX: "auto", paddingBottom: "8px", borderBottom: "1px solid var(--gray-200)" }}>
              {data.daily_trend.map((pt) => {
                const hPct = Math.max(10, Math.round((pt.total / maxDailyCount) * 100));
                return (
                  <div key={pt.date} style={{ minWidth: "56px", flex: "1 0 56px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                    <span className="mono" style={{ fontSize: "0.7rem", fontWeight: 700, marginBottom: "4px", color: "var(--primary)" }}>
                      {pt.total}
                    </span>
                    <div
                      title={`${pt.date}: ${pt.total} sealed (GUARD ${pt.guard}, FAIR ${pt.fair}, TRACE ${pt.trace}, CIVIC ${pt.civic})`}
                      style={{
                        width: "65%",
                        height: `${hPct}%`,
                        background: "linear-gradient(180deg, #1a3a6b 0%, #2563eb 100%)",
                        borderRadius: "4px 4px 0 0",
                      }}
                    />
                    <span style={{ fontSize: "0.65rem", color: "var(--gray-600)", marginTop: "6px" }}>
                      {pt.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </GovLayout>
  );
}
