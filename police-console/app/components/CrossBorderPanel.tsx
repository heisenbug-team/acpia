"use client";
import { useState } from "react";

import { API_BASE } from "@/lib/global";
import { getAuthHeaders } from "@/lib/auth";
import { useConsole } from "./ConsoleProvider";

/**
 * Cross-border referral (mutual legal assistance): a supervisor shares a case with
 * another country's officers. The referral is recorded in the custody ledger.
 */
export function CrossBorderPanel({
  caseId,
  homeCountry,
  sharedWith,
  onReferred,
}: {
  caseId: string;
  homeCountry: string;
  sharedWith: string[];
  onReferred: () => void;
}) {
  const { jurisdictions, officer } = useConsole();
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const canRefer = officer?.role === "supervisor" || officer?.role === "admin";

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/cases/${caseId}/refer`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ to_jurisdiction: target, reason }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(typeof b?.detail === "string" ? b.detail : "Referral failed");
      }
      setMsg({ ok: true, text: `Case referred to ${target}. Recorded in the custody ledger.` });
      setTarget("");
      setReason("");
      onReferred();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Referral failed" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ padding: 16 }}>
      <h3 style={{ marginBottom: 8, fontSize: "0.95rem" }}>🌐 Cross-Border Cooperation</h3>
      <p style={{ fontSize: "0.8125rem", color: "var(--gray-600)", marginBottom: 10 }}>
        Governing jurisdiction: <strong>{homeCountry}</strong>
        {sharedWith.length > 0 && (
          <>
            {" "}· Shared with: {sharedWith.map((c) => (
              <span key={c} className="badge badge-neutral" style={{ marginRight: 4 }}>{c}</span>
            ))}
          </>
        )}
      </p>
      {canRefer ? (
        <>
          <select className="input" value={target} onChange={(e) => setTarget(e.target.value)} style={{ marginBottom: 8 }}>
            <option value="">Refer to country…</option>
            {jurisdictions
              .filter((j) => j.code !== "GLOBAL" && j.code !== homeCountry && !sharedWith.includes(j.code))
              .map((j) => (
                <option key={j.code} value={j.code}>{j.country_name} ({j.code})</option>
              ))}
          </select>
          <textarea
            className="input"
            rows={2}
            placeholder="Reason for referral (required, written to the custody record)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            style={{ marginBottom: 8 }}
          />
          <button className="btn btn-primary" disabled={busy || !target || !reason.trim()} onClick={submit}>
            {busy ? "Referring…" : "Send referral"}
          </button>
        </>
      ) : (
        <p style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>Only supervisors can refer a case to another country.</p>
      )}
      {msg && (
        <div className={`alert ${msg.ok ? "alert-success" : "alert-danger"}`} style={{ marginTop: 8, padding: "8px 12px", fontSize: "0.8125rem" }}>
          {msg.text}
        </div>
      )}
    </div>
  );
}
