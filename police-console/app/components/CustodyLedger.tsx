"use client";
import { useState } from "react";
import { formatDualTimestamp } from "@/lib/global";

export interface Rfc3161Info {
  status?: string;
  provider?: string;
  standard?: string;
  anchored_at?: string;
  target_sha256?: string;
  error?: string;
  tsr_base64?: string | null;
}

export interface CustodyEntry {
  id: number;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: Record<string, unknown> & { rfc3161?: Rfc3161Info };
  at: string;
  prev_hash: string;
  entry_hash: string;
}

export function downloadTsrBinary(tsrBase64: string, filename: string) {
  const bin = atob(tsrBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: "application/timestamp-reply" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function CustodyLedger({
  entries,
  loading = false,
  error = null,
}: {
  entries: CustodyEntry[];
  loading?: boolean;
  error?: string | null;
}) {
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const copyText = async (text: string, idKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedHash(idKey);
      setTimeout(() => setCopiedHash(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const formatHashShort = (h?: string) => (h ? `${h.slice(0, 14)}...${h.slice(-8)}` : "—");

  const anchoredCount = entries.filter((e) => e.detail?.rfc3161?.status === "anchored").length;
  const fallbackCount = entries.filter((e) => e.detail?.rfc3161?.status === "offline_fallback").length;

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2>🔗 Append-Only Hash-Chained Custody Ledger ({entries.length})</h2>
          <p style={{ fontSize: "0.75rem", margin: "4px 0 0" }}>
            Cryptographic chain from Genesis (<code>0000...0000</code>) to Head with RFC 3161 Trusted Timestamping metadata.
          </p>
        </div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {anchoredCount > 0 && (
            <span className="badge badge-success">⏱️ {anchoredCount} RFC 3161 Anchored</span>
          )}
          {fallbackCount > 0 && (
            <span className="badge badge-warning">⚠️ {fallbackCount} Offline Fallback</span>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <p style={{ color: "var(--gray-500)", padding: "24px" }}>Loading custody ledger entries...</p>
      ) : entries.length === 0 ? (
        <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--gray-500)" }}>
          No custody log entries recorded for this case yet.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {entries.map((entry, idx) => {
            const dt = formatDualTimestamp(entry.at);
            const rfc = entry.detail?.rfc3161;
            const isAnchored = rfc?.status === "anchored";
            const isFallback = rfc?.status === "offline_fallback";
            const isGenesis = /^0+$/.test(entry.prev_hash);
            const isExpanded = expandedId === entry.id;

            return (
              <div
                key={entry.id}
                style={{
                  background: "var(--gray-50)",
                  border: "var(--border)",
                  borderLeft: `4px solid ${isAnchored ? "var(--success)" : isFallback ? "var(--warning)" : "var(--primary)"}`,
                  borderRadius: "var(--radius-sm)",
                  padding: "14px 16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap", marginBottom: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span className="badge badge-neutral">#{idx + 1} · ID {entry.id}</span>
                    <span className="badge badge-info">{entry.action}</span>
                    <span className="badge badge-neutral">
                      {entry.target_type}
                      {entry.target_id ? `:${entry.target_id.slice(0, 8)}` : ""}
                    </span>
                    {isAnchored && rfc && (
                      <span className="badge badge-success">
                        ✓ RFC 3161 Anchored ({rfc.provider || "freetsa.org"})
                      </span>
                    )}
                    {isFallback && (
                      <span className="badge badge-warning">
                        ⚠ Offline TSA Fallback (Not Externally Anchored)
                      </span>
                    )}
                  </div>

                  <div style={{ textAlign: "right", fontSize: "0.72rem" }}>
                    <div><strong>Local:</strong> {dt.local}</div>
                    <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--gray-600)" }}>
                      UTC: {dt.utc}
                    </div>
                  </div>
                </div>

                {/* Actor & Target Row */}
                <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", fontSize: "0.75rem", color: "var(--gray-700)", marginBottom: "8px" }}>
                  <div>
                    <strong>Actor ID:</strong>{" "}
                    <code className="mono">{entry.actor_id || "system (citizen/auto)"}</code>
                  </div>
                  <div>
                    <strong>Target ID:</strong>{" "}
                    <code className="mono">{entry.target_id || "—"}</code>
                  </div>
                </div>

                {/* Visual Hash Chain: prev_hash -> entry_hash */}
                <div
                  style={{
                    background: "var(--white)",
                    border: "var(--border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "8px 12px",
                    marginBottom: "8px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                    fontSize: "0.72rem",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span style={{ fontWeight: 700, color: "var(--gray-600)" }}>
                      {isGenesis ? "GENESIS prev_hash:" : "prev_hash:"}
                    </span>
                    <code className="mono" title={entry.prev_hash}>{formatHashShort(entry.prev_hash)}</code>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: "1px 6px", fontSize: "0.65rem" }}
                      onClick={() => copyText(entry.prev_hash, `prev-${entry.id}`)}
                    >
                      {copiedHash === `prev-${entry.id}` ? "✓" : "Copy"}
                    </button>
                  </div>

                  <span style={{ fontWeight: 900, color: "var(--gold)" }}>→</span>

                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span style={{ fontWeight: 700, color: "var(--primary)" }}>entry_hash:</span>
                    <code className="mono" title={entry.entry_hash}>{formatHashShort(entry.entry_hash)}</code>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: "1px 6px", fontSize: "0.65rem" }}
                      onClick={() => copyText(entry.entry_hash, `entry-${entry.id}`)}
                    >
                      {copiedHash === `entry-${entry.id}` ? "✓" : "Copy"}
                    </button>
                  </div>
                </div>

                {/* RFC 3161 Details & Receipt Download */}
                {rfc && (
                  <div
                    style={{
                      background: isAnchored ? "var(--success-bg)" : "var(--warning-bg)",
                      border: `1px solid ${isAnchored ? "var(--success-border)" : "var(--warning-border)"}`,
                      borderRadius: "var(--radius-sm)",
                      padding: "8px 12px",
                      marginBottom: "8px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "8px",
                      fontSize: "0.75rem",
                    }}
                  >
                    <div>
                      <strong>{rfc.standard || "RFC 3161"} TSA:</strong>{" "}
                      {isAnchored
                        ? `Anchored at ${rfc.provider || "freetsa.org"}`
                        : `Offline fallback recorded (${rfc.provider || "freetsa.org"} unreachable)`}
                      {rfc.anchored_at && (
                        <span style={{ marginLeft: "8px", color: "var(--gray-700)" }}>
                          · {formatDualTimestamp(rfc.anchored_at).utc}
                        </span>
                      )}
                      {rfc.target_sha256 && (
                        <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--gray-700)" }}>
                          Digest: {rfc.target_sha256}
                        </div>
                      )}
                      {rfc.error && (
                        <div style={{ color: "var(--danger)", marginTop: "2px" }}>
                          Fallback Reason: {rfc.error}
                        </div>
                      )}
                    </div>

                    {rfc.tsr_base64 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => downloadTsrBinary(rfc.tsr_base64 || "", `custody_${entry.id}_${entry.entry_hash.slice(0, 8)}.tsr`)}
                      >
                        ⬇ Download TSA Receipt (.tsr)
                      </button>
                    )}
                  </div>
                )}

                {/* Detail JSON toggle */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: "2px 8px", fontSize: "0.6875rem" }}
                    onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                  >
                    {isExpanded ? "Hide Entry Detail JSON ▲" : "Inspect Entry Detail JSON ▼"}
                  </button>
                </div>

                {isExpanded && (
                  <pre
                    className="mono"
                    style={{
                      marginTop: "8px",
                      background: "var(--white)",
                      border: "var(--border)",
                      borderRadius: "var(--radius-sm)",
                      padding: "10px",
                      fontSize: "0.72rem",
                      overflowX: "auto",
                      maxHeight: "220px",
                    }}
                  >
                    {JSON.stringify(entry.detail, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
