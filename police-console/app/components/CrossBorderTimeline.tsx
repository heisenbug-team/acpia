"use client";
import { useState } from "react";

export interface CrossBorderTimelineEvent {
  id: string;
  utc_iso: string;
  utc_display: string;
  local_display: string;
  source_timezone: string;
  party: string;
  kind: string;
  title: string;
  detail: string;
  stage?: string | null;
  language_tags?: string[];
}

export interface CrossBorderTimelineData {
  case_id: string;
  case_reference: string;
  jurisdiction_code: string;
  shared_with: string[];
  parties: Array<{ party: string; timezones: string[] }>;
  event_count: number;
  events: CrossBorderTimelineEvent[];
}

const PARTY_STYLES: Record<string, { label: string; badgeClass: string; border: string }> = {
  complainant: { label: "Complainant", badgeClass: "badge-info", border: "#2563eb" },
  respondent: { label: "Respondent", badgeClass: "badge-gold", border: "#d97706" },
  system: { label: "Custody / Referral", badgeClass: "badge-neutral", border: "#1a3a6b" },
  officer: { label: "Officer", badgeClass: "badge-success", border: "#059669" },
  party: { label: "Party", badgeClass: "badge-neutral", border: "#64748b" },
};

export function CrossBorderTimeline({ timeline }: { timeline: CrossBorderTimelineData | null }) {
  const [partyFilter, setPartyFilter] = useState<string>("all");

  if (!timeline) {
    return null;
  }

  const filtered = timeline.events.filter((ev) =>
    partyFilter === "all" ? true : ev.party === partyFilter,
  );

  return (
    <div className="card" style={{ marginBottom: "20px" }}>
      <div className="card-header" style={{ flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h2>🌐 Cross-Border Case Timeline ({filtered.length})</h2>
          <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", marginTop: "2px" }}>
            Both parties&apos; events merged chronologically in UTC, with each event displayed in its own party&apos;s local time.
          </div>
        </div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {timeline.parties.map((p) => {
            const st = PARTY_STYLES[p.party] || PARTY_STYLES.party;
            return (
              <span key={p.party} className={`badge ${st.badgeClass}`}>
                {st.label}: {p.timezones.join(", ")}
              </span>
            );
          })}
          {timeline.shared_with.length > 0 && (
            <span className="badge badge-neutral">
              Referred: {timeline.shared_with.join(", ")}
            </span>
          )}
        </div>
      </div>

      {/* Party Filter */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
        {[
          { id: "all", label: "All Parties" },
          { id: "complainant", label: "Complainant" },
          { id: "respondent", label: "Respondent" },
          { id: "system", label: "Custody & Referrals" },
        ].map((f) => (
          <button
            key={f.id}
            className={`btn btn-sm ${partyFilter === f.id ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setPartyFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p style={{ color: "var(--gray-500)", fontSize: "0.875rem", padding: "12px 0" }}>
          No cross-border events recorded for this filter yet.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {filtered.map((ev) => {
            const st = PARTY_STYLES[ev.party] || PARTY_STYLES.party;
            return (
              <div
                key={ev.id}
                style={{
                  background: "var(--gray-50)",
                  border: "var(--border)",
                  borderLeft: `4px solid ${st.border}`,
                  borderRadius: "var(--radius-sm)",
                  padding: "10px 14px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "4px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <span className={`badge ${st.badgeClass}`}>{st.label}</span>
                    <strong style={{ fontSize: "0.875rem", color: "var(--gray-900)" }}>{ev.title}</strong>
                    {ev.stage && ev.stage !== "none" && (
                      <span className="badge badge-warning" style={{ fontSize: "0.65rem" }}>{ev.stage}</span>
                    )}
                    {(ev.language_tags || []).map((lt) => (
                      <span key={lt} className="badge badge-neutral" style={{ fontSize: "0.625rem" }}>{lt}</span>
                    ))}
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="mono" style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--primary)" }}>
                      🕒 {ev.local_display} ({ev.source_timezone})
                    </div>
                    <div className="mono" style={{ fontSize: "0.68rem", color: "var(--gray-500)" }}>
                      Canonical: {ev.utc_display}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--gray-700)" }}>
                  {ev.detail}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
