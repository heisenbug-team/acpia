"use client";
import { useEffect, useMemo, useState } from "react";
import { API_BASE, formatDualTimestamp } from "@/lib/global";
import { getAuthHeaders } from "@/lib/auth";

interface FinancialRecord {
  amount?: number;
  currency?: string;
  usd_equivalent?: number;
  source?: string;
  raw?: string;
}

interface ContradictionSignals {
  timezone_mismatch_candidate?: boolean;
  suggested_offset_hours?: number;
  dual_timestamps?: {
    claimed?: { source_tz?: string; source_display?: string; utc_display?: string };
    respondent_windows?: Array<{ start?: { utc_display?: string }; end?: { utc_display?: string } }>;
  };
  fx_normalized?: {
    fx_source?: string;
    complainant_max_usd?: number;
    complainant_max_target?: number;
    respondent_max_usd?: number;
    respondent_max_target?: number;
    target_currency?: string;
  };
  claimed_amounts?: FinancialRecord[];
  recorded_transactions?: FinancialRecord[];
  complainant_file?: string;
  respondent_file?: string;
  complainant_claim?: string;
  respondent_claim?: string;
  diff_items?: Array<{
    status: string;
    sender?: string;
    timestamp_utc?: string;
    complainant_preview?: string | null;
    respondent_preview?: string | null;
  }>;
}

interface Contradiction {
  id: string;
  kind: string;
  summary: string;
  severity: "high" | "medium" | "low";
  confidence: number;
  caveat: string;
  status: string;
  source_ids: string[];
  signals?: ContradictionSignals;
}

interface FinancialRow {
  amount: number;
  currency: string;
  usd_equivalent?: number;
  source?: string;
  raw?: string;
  recordType: "Claimed Amount" | "Recorded Transaction";
  side: "Complainant" | "Respondent";
}

function FinancialComparisonTable({
  claimedAmounts,
  recordedTransactions,
}: {
  claimedAmounts: FinancialRecord[];
  recordedTransactions: FinancialRecord[];
}) {
  const [usdFallbackMap, setUsdFallbackMap] = useState<Record<string, number>>({});

  const rows: FinancialRow[] = useMemo(
    () => [
      ...claimedAmounts.map((item) => ({
        amount: Number(item.amount ?? 0),
        currency: String(item.currency || "USD").toUpperCase(),
        usd_equivalent: item.usd_equivalent !== undefined ? Number(item.usd_equivalent) : undefined,
        source: item.source || item.raw || "statement",
        raw: item.raw,
        recordType: "Claimed Amount" as const,
        side: (String(item.source || "").includes("respondent") ? "Respondent" : "Complainant") as "Complainant" | "Respondent",
      })),
      ...recordedTransactions.map((item) => ({
        amount: Number(item.amount ?? 0),
        currency: String(item.currency || "USD").toUpperCase(),
        usd_equivalent: item.usd_equivalent !== undefined ? Number(item.usd_equivalent) : undefined,
        source: item.source || item.raw || "ledger",
        raw: item.raw,
        recordType: "Recorded Transaction" as const,
        side: (String(item.source || "").includes("complainant") ? "Complainant" : "Respondent") as "Complainant" | "Respondent",
      })),
    ],
    [claimedAmounts, recordedTransactions]
  );

  // Fetch USD equivalent via FX API only for items missing backend-provided usd_equivalent
  useEffect(() => {
    const missing = rows.filter((r) => r.usd_equivalent === undefined && r.amount > 0);
    if (missing.length === 0) return;

    let cancelled = false;
    Promise.all(
      missing.map(async (r) => {
        const key = `${r.amount}_${r.currency}`;
        try {
          const res = await fetch(
            `${API_BASE}/api/v1/fx/convert?amount=${encodeURIComponent(r.amount)}&from_currency=${encodeURIComponent(r.currency)}&to_currency=USD`
          );
          if (!res.ok) return null;
          const data = await res.json();
          return typeof data.converted === "number" ? ([key, data.converted] as const) : null;
        } catch {
          return null;
        }
      })
    ).then((pairs) => {
      if (cancelled) return;
      const next: Record<string, number> = {};
      for (const p of pairs) {
        if (p) next[p[0]] = p[1];
      }
      if (Object.keys(next).length > 0) {
        setUsdFallbackMap((prev) => ({ ...prev, ...next }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [rows]);

  if (rows.length === 0) return null;

  return (
    <div style={{ marginTop: "10px" }}>
      <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--gray-700)", marginBottom: "6px" }}>
        Itemized Claimed Amounts vs Recorded Transactions ({rows.length} record{rows.length !== 1 ? "s" : ""}):
      </div>
      <div className="table-container">
        <table className="data-table" style={{ fontSize: "0.72rem" }}>
          <thead>
            <tr>
              <th>Side</th>
              <th>Record Type</th>
              <th>Amount</th>
              <th>Currency</th>
              <th>USD Equivalent</th>
              <th>Source File</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const usdVal = r.usd_equivalent ?? usdFallbackMap[`${r.amount}_${r.currency}`];
              return (
                <tr key={idx} style={{ cursor: "default" }}>
                  <td>
                    <span className={`badge ${r.side === "Complainant" ? "badge-info" : "badge-gold"}`} style={{ fontSize: "0.625rem" }}>
                      {r.side}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${r.recordType === "Recorded Transaction" ? "badge-success" : "badge-neutral"}`} style={{ fontSize: "0.625rem" }}>
                      {r.recordType}
                    </span>
                  </td>
                  <td className="mono" style={{ fontWeight: 700 }}>
                    {r.amount.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                  </td>
                  <td><code>{r.currency}</code></td>
                  <td className="mono">
                    {usdVal !== undefined
                      ? `$${usdVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : "—"}
                  </td>
                  <td style={{ wordBreak: "break-word" }}>{r.source}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ContradictionBoard({
  contradictions,
  onJudged,
}: {
  contradictions: Contradiction[];
  onJudged: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const judge = async (id: string, action: "confirm" | "dismiss") => {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/contradictions/${id}/${action}`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.detail || `Failed to ${action} contradiction.`);
      }
      onJudged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to judge contradiction.");
    } finally {
      setBusyId(null);
    }
  };

  const highCount = contradictions.filter((c) => c.severity === "high").length;

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <h2>⚖️ Contradiction Board — 5 Impartial Cross-Party Detectors</h2>
            <span className="badge badge-gold">{contradictions.length} Surfaced</span>
          </div>
          <p style={{ fontSize: "0.75rem", color: "var(--gray-600)", margin: "4px 0 0" }}>
            Timezone-aware window conflicts, chat sequence diffs, multi-currency FX mismatches, hash collisions, and semantic claim conflicts.
          </p>
        </div>
        {highCount > 0 && (
          <span className="badge badge-danger">⚠️ {highCount} High Severity Conflict(s)</span>
        )}
      </div>

      <div className="alert alert-info" style={{ marginBottom: "16px", padding: "10px 14px", fontSize: "0.8125rem" }}>
        <strong>Impartiality Notice:</strong> Contradictions are surfaced mathematically across all sealed submissions.
        VERITAS does not determine which party is truthful. Materiality judgments rest strictly with human investigators.
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {contradictions.length === 0 ? (
        <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--gray-500)" }}>
          <div style={{ fontSize: "1.75rem", marginBottom: "6px" }}>🔍</div>
          <p style={{ fontWeight: 700, margin: 0 }}>No Material Contradictions Surfaced</p>
          <p style={{ fontSize: "0.75rem", marginTop: "4px" }}>
            Requires both parties&apos; submissions to execute automated cross-analysis.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {contradictions.map((c) => {
            const sig: ContradictionSignals = c.signals || {};
            const tzCandidate = sig.timezone_mismatch_candidate;
            const dual = sig.dual_timestamps;
            const fx = sig.fx_normalized;
            const claimedAmounts: FinancialRecord[] = sig.claimed_amounts || [];
            const recordedTxns: FinancialRecord[] = sig.recorded_transactions || [];
            const diffItems = sig.diff_items || [];

            return (
              <div
                key={c.id}
                style={{
                  background: "var(--gray-50)",
                  border: "var(--border)",
                  borderLeft: `4px solid ${
                    c.severity === "high" ? "var(--danger)" : c.severity === "medium" ? "var(--warning)" : "var(--info)"
                  }`,
                  borderRadius: "var(--radius-sm)",
                  padding: "14px 16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span className={`badge ${c.severity === "high" ? "badge-danger" : c.severity === "medium" ? "badge-warning" : "badge-info"}`}>
                      {c.severity.toUpperCase()} &bull; {c.kind?.replace(/_/g, " ")}
                    </span>
                    {tzCandidate && (
                      <span className="badge badge-gold">
                        🕒 Timezone-Mismatch Candidate ({(sig.suggested_offset_hours ?? 0) > 0 ? `+${sig.suggested_offset_hours}` : sig.suggested_offset_hours ?? 0}h)
                      </span>
                    )}
                    <span className="mono" style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>
                      Confidence: {c.confidence?.toFixed(2)}
                    </span>
                  </div>

                  <div>
                    {c.status !== "proposed" && (
                      <span className={`badge ${c.status === "confirmed_material" ? "badge-success" : "badge-neutral"}`}>
                        {c.status?.replace(/_/g, " ").toUpperCase()}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ fontWeight: 700, color: "var(--gray-900)", fontSize: "0.9375rem", marginBottom: "8px", lineHeight: 1.4 }}>
                  {c.summary}
                </div>

                {/* 1. Dual Timestamps Breakdown */}
                {dual?.claimed && (
                  <div style={{ background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "8px 12px", marginBottom: "8px", fontSize: "0.75rem" }}>
                    <div style={{ fontWeight: 700, color: "var(--primary)", marginBottom: "4px" }}>🕒 Dual Timezone Comparison:</div>
                    <div>
                      <strong>Claimed ({dual.claimed.source_tz}):</strong> {dual.claimed.source_display} / <code>{dual.claimed.utc_display}</code>
                    </div>
                    {dual.respondent_windows?.[0] && (
                      <div style={{ marginTop: "2px", color: "var(--gray-700)" }}>
                        <strong>Respondent Window:</strong> {dual.respondent_windows[0].start?.utc_display} → {dual.respondent_windows[0].end?.utc_display}
                      </div>
                    )}
                  </div>
                )}

                {/* 2. Financial Claim FX Normalization + Itemized Breakdown (TRACE) */}
                {(fx || claimedAmounts.length > 0 || recordedTxns.length > 0) && (
                  <div style={{ background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 12px", marginBottom: "8px", fontSize: "0.75rem" }}>
                    <div style={{ fontWeight: 700, color: "#0f766e", marginBottom: "6px" }}>
                      💱 Multi-Currency FX Normalization {fx?.fx_source ? `(Source: ${fx.fx_source})` : ""}
                    </div>
                    {fx && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                        <div style={{ padding: "6px 8px", background: "var(--gray-50)", borderRadius: "4px" }}>
                          <strong>Complainant Max:</strong><br />
                          USD {Number(fx.complainant_max_usd || 0).toLocaleString()} ({fx.target_currency} {Number(fx.complainant_max_target || 0).toLocaleString()})
                        </div>
                        <div style={{ padding: "6px 8px", background: "var(--gray-50)", borderRadius: "4px" }}>
                          <strong>Respondent Max:</strong><br />
                          USD {Number(fx.respondent_max_usd || 0).toLocaleString()} ({fx.target_currency} {Number(fx.respondent_max_target || 0).toLocaleString()})
                        </div>
                      </div>
                    )}
                    <FinancialComparisonTable
                      claimedAmounts={claimedAmounts}
                      recordedTransactions={recordedTxns}
                    />
                  </div>
                )}

                {/* 3. Cross-Party Sequence Diff Side-by-Side */}
                {diffItems.length > 0 && (
                  <div style={{ background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 12px", marginBottom: "8px", fontSize: "0.75rem" }}>
                    <div style={{ fontWeight: 700, color: "var(--primary)", marginBottom: "6px" }}>
                      🔀 Cross-Party Message Sequence Diff ({sig.complainant_file} vs {sig.respondent_file})
                    </div>
                    <div className="table-container">
                      <table className="data-table" style={{ fontSize: "0.7rem" }}>
                        <thead>
                          <tr>
                            <th>Status</th>
                            <th>Time (Local / UTC)</th>
                            <th>Complainant Export</th>
                            <th>Respondent Export</th>
                          </tr>
                        </thead>
                        <tbody>
                          {diffItems.slice(0, 8).map((item, idx) => {
                            const dt = formatDualTimestamp(item.timestamp_utc);
                            return (
                              <tr key={idx} style={{ cursor: "default" }}>
                                <td>
                                  <span className={`badge ${item.status === "edited_or_divergent" ? "badge-danger" : "badge-warning"}`} style={{ fontSize: "0.625rem" }}>
                                    {item.status.replace(/_/g, " ")}
                                  </span>
                                </td>
                                <td>
                                  <div>{dt.local}</div>
                                  <code>{dt.utc}</code>
                                </td>
                                <td style={{ color: item.complainant_preview ? "var(--gray-900)" : "var(--gray-400)" }}>
                                  {item.complainant_preview ? `[${item.sender}] ${item.complainant_preview}` : "— absent —"}
                                </td>
                                <td style={{ color: item.respondent_preview ? "var(--gray-900)" : "var(--gray-400)" }}>
                                  {item.respondent_preview ? `[${item.sender}] ${item.respondent_preview}` : "— absent —"}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 4. AI Semantic Contradiction Side-by-Side */}
                {c.kind === "ai_semantic_contradiction" && (sig.complainant_claim || sig.respondent_claim) && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginBottom: "8px", fontSize: "0.75rem" }}>
                    <div style={{ background: "var(--white)", border: "var(--border)", padding: "8px 10px", borderRadius: "4px" }}>
                      <strong style={{ color: "var(--info)" }}>Complainant Account:</strong>
                      <div style={{ marginTop: "2px" }}>{sig.complainant_claim}</div>
                    </div>
                    <div style={{ background: "var(--white)", border: "var(--border)", padding: "8px 10px", borderRadius: "4px" }}>
                      <strong style={{ color: "var(--gold)" }}>Respondent Account:</strong>
                      <div style={{ marginTop: "2px" }}>{sig.respondent_claim}</div>
                    </div>
                  </div>
                )}

                <div style={{ background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "8px 12px", fontSize: "0.75rem", color: "var(--gray-600)", fontStyle: "italic", marginBottom: "12px" }}>
                  <strong>Caveat:</strong> {c.caveat}
                </div>

                {c.status === "proposed" && (
                  <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                    <button
                      className="btn btn-confirm btn-sm"
                      disabled={busyId === c.id}
                      onClick={() => judge(c.id, "confirm")}
                    >
                      ✓ Confirm as Material
                    </button>
                    <button
                      className="btn btn-reject btn-sm"
                      disabled={busyId === c.id}
                      onClick={() => judge(c.id, "dismiss")}
                    >
                      ✕ Dismiss Conflict
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
