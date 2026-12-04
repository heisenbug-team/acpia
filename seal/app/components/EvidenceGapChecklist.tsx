"use client";
import type { SealResult } from "@/lib/seal";
import { evaluateEvidenceGaps } from "@/lib/evidenceGap";

export function EvidenceGapChecklist({
  results,
  moduleName = "guard",
  statement = "",
  claimedWhen,
}: {
  results: SealResult[];
  moduleName?: string;
  statement?: string;
  claimedWhen?: string;
}) {
  const items = evaluateEvidenceGaps(results, moduleName, statement, claimedWhen);
  const doneCount = items.filter((i) => i.satisfied).length;

  return (
    <div
      className="card"
      style={{
        marginTop: "18px",
        marginBottom: "18px",
        padding: "16px 18px",
        borderLeft: "4px solid var(--gold, #d97706)",
        background: "var(--gray-50)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "var(--primary)" }}>
            📋 Evidence-Gap Checklist — What to Preserve Next
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--gray-600)" }}>
            Live recommendations based on your sealed artifacts to strengthen court admissibility.
          </div>
        </div>
        <span className="badge badge-gold">
          {doneCount} / {items.length} Preserved
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {items.map((item) => (
          <div
            key={item.id}
            style={{
              background: "var(--white)",
              border: "var(--border)",
              borderRadius: "var(--radius-sm)",
              padding: "10px 12px",
              display: "flex",
              gap: "10px",
              alignItems: "flex-start",
            }}
          >
            <span
              style={{
                fontSize: "1rem",
                lineHeight: 1.2,
                color: item.satisfied ? "var(--success)" : item.priority === "high" ? "var(--danger)" : "var(--warning)",
                fontWeight: 800,
              }}
            >
              {item.satisfied ? "✓" : "○"}
            </span>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ fontSize: "0.84rem", color: "var(--gray-900)" }}>{item.title}</strong>
                {!item.satisfied && (
                  <span className={`badge ${item.priority === "high" ? "badge-danger" : "badge-warning"}`} style={{ fontSize: "0.65rem" }}>
                    {item.priority === "high" ? "Preserve Next (High)" : "Recommended"}
                  </span>
                )}
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", marginTop: "2px" }}>
                {item.reason}
              </div>
              {!item.satisfied && (
                <div style={{ fontSize: "0.72rem", color: "var(--primary)", marginTop: "4px", fontWeight: 600 }}>
                  How: {item.howTo}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
