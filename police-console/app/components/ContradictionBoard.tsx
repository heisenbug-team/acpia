"use client";
import { API_BASE, formatDualTimestamp } from "@/lib/global";

interface Contradiction {
  id: string;
  kind: string;
  summary: string;
  severity: "high" | "medium" | "low";
  confidence: number;
  caveat: string;
  status: string;
  source_ids: string[];
  signals?: Record<string, any>;
}

export function ContradictionBoard({
  contradictions,
  onJudged,
}: {
  contradictions: Contradiction[];
  onJudged: () => void;
}) {
  const judge = async (id: string, action: "confirm" | "dismiss") => {
    const token = localStorage.getItem("acpia_token");
    await fetch(`${API_BASE}/api/v1/contradictions/${id}/${action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    onJudged();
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
            const sig = c.signals || {};
            const tzCandidate = sig.timezone_mismatch_candidate;
            const dual = sig.dual_timestamps;
            const fx = sig.fx_normalized;
            const diffItems: any[] = sig.diff_items || [];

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
                        🕒 Timezone-Mismatch Candidate ({sig.suggested_offset_hours > 0 ? `+${sig.suggested_offset_hours}` : sig.suggested_offset_hours}h)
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

                {/* 2. Financial Claim FX Normalization (TRACE) */}
                {fx && (
                  <div style={{ background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 12px", marginBottom: "8px", fontSize: "0.75rem" }}>
                    <div style={{ fontWeight: 700, color: "#0f766e", marginBottom: "6px" }}>
                      💱 Multi-Currency FX Normalization (Source: {fx.fx_source})
                    </div>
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
                              <tr key={idx}>
                                <td>
                                  <span className={`badge ${item.status === "edited_or_divergent" ? "badge-danger" : "badge-warning"}`} style={{ fontSize: "0.625rem" }}>
                                    {item.status.replace(/_/g, " ")}
                                  </span>
                                </td>
                                <td>{dt.utc}</td>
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
                    <button className="btn btn-confirm btn-sm" onClick={() => judge(c.id, "confirm")}>
                      ✓ Confirm as Material
                    </button>
                    <button className="btn btn-reject btn-sm" onClick={() => judge(c.id, "dismiss")}>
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
