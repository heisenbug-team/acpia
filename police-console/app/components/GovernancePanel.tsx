"use client";
import { useState } from "react";
import { API_BASE, formatDualTimestamp } from "@/lib/global";
import { getAuthHeaders, getAuthUser } from "@/lib/auth";

export interface CoSignRequestItem {
  id: string;
  action: "delete_case" | "override_integrity_failure" | string;
  detail: Record<string, unknown> & {
    evidence_id?: string;
    filename?: string;
    reason?: string;
  };
  status: "pending" | "approved" | "executed" | "rejected" | string;
  requested_by: string;
  requested_at: string;
  approved_by?: string | null;
}

interface EvidenceSummary {
  id: string;
  filename: string;
  integrity_ok: boolean;
  sha256: string;
}

export function GovernancePanel({
  caseId,
  requests,
  evidence,
  onUpdated,
  labels,
}: {
  caseId: string;
  requests: CoSignRequestItem[];
  evidence: EvidenceSummary[];
  onUpdated: () => void;
  labels?: Record<string, string>;
}) {
  const user = getAuthUser();
  const isSupervisor = user?.role === "supervisor" || user?.role === "admin";
  const canRequest = user?.role === "investigator" || isSupervisor;

  const [action, setAction] = useState<"override_integrity_failure" | "delete_case">(
    "override_integrity_failure"
  );
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "success" | "danger"; text: string } | null>(null);

  const failingEvidence = evidence.filter((e) => !e.integrity_ok);
  const candidateEvidence = failingEvidence.length > 0 ? failingEvidence : evidence;

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (action === "override_integrity_failure" && !selectedEvidenceId) {
      setFeedback({ kind: "danger", text: "Select the evidence artifact for integrity override." });
      return;
    }

    setSubmitting(true);
    try {
      const detail: Record<string, string> = {};
      if (action === "override_integrity_failure") {
        detail.evidence_id = selectedEvidenceId;
        const ev = evidence.find((x) => x.id === selectedEvidenceId);
        if (ev) detail.filename = ev.filename;
      }
      if (reason.trim()) detail.reason = reason.trim();

      const res = await fetch(`${API_BASE}/api/v1/cases/${caseId}/cosign-requests`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action, detail }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || `Request failed (${res.status})`);
      }
      setFeedback({
        kind: "success",
        text: `Co-signature request submitted (${body.status || "pending"}). A different supervisor/admin must approve.`,
      });
      setReason("");
      setSelectedEvidenceId("");
      onUpdated();
    } catch (err: unknown) {
      setFeedback({ kind: "danger", text: err instanceof Error ? err.message : "Failed to submit co-sign request." });
    } finally {
      setSubmitting(false);
    }
  };

  const resolveRequest = async (requestId: string, decision: "approve" | "reject") => {
    setBusyId(requestId);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/cosign-requests/${requestId}/${decision}`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || `Failed to ${decision} request (${res.status})`);
      }
      setFeedback({
        kind: "success",
        text: `Co-sign request ${decision === "approve" ? body.status || "approved" : "rejected"}.`,
      });
      onUpdated();
    } catch (err: unknown) {
      setFeedback({ kind: "danger", text: err instanceof Error ? err.message : `Could not ${decision} request.` });
    } finally {
      setBusyId(null);
    }
  };

  const statusBadge = (status: string) => {
    if (status === "executed" || status === "approved") return "badge-success";
    if (status === "rejected") return "badge-danger";
    return "badge-warning";
  };

  const L = (k: string, fallback: string) => labels?.[k] || fallback;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="card card-gold-accent">
        <div className="card-header">
          <div>
            <h2>{L("govTitle", "Dual-Control Governance & Supervisor Co-Signature")}</h2>
            <p style={{ fontSize: "0.75rem", margin: "4px 0 0" }}>
              {L(
                "govSub",
                "High-risk operations (soft case deletion and integrity failure overrides) require two distinct officers."
              )}
            </p>
          </div>
          <span className="badge badge-gold">VERITAS Dual Control</span>
        </div>

        <div className="alert alert-info" style={{ fontSize: "0.8125rem", marginBottom: "16px" }}>
          <strong>Dual-Actor Enforcement:</strong> Any investigator, supervisor, or admin may initiate a request,
          but approval requires a <strong>different</strong> supervisor or admin. Self-approval is blocked at both UI and API layers.
        </div>

        {feedback && (
          <div className={`alert alert-${feedback.kind}`} style={{ marginBottom: "16px" }}>
            {feedback.text}
          </div>
        )}

        {canRequest ? (
          <form onSubmit={submitRequest} style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "16px" }}>
            <div style={{ fontWeight: 700, fontSize: "0.875rem", color: "var(--primary)", marginBottom: "12px" }}>
              Request Dual-Control Action
            </div>

            <div className="detail-meta-grid" style={{ marginBottom: "12px" }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="cosign-action">Action Type</label>
                <select
                  id="cosign-action"
                  className="input"
                  value={action}
                  onChange={(e) => setAction(e.target.value as "override_integrity_failure" | "delete_case")}
                >
                  <option value="override_integrity_failure">Override Integrity Failure (override_integrity_failure)</option>
                  <option value="delete_case">Soft-Delete Case (delete_case)</option>
                </select>
              </div>

              {action === "override_integrity_failure" && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="cosign-evidence">
                    Target Evidence Artifact {failingEvidence.length > 0 ? `(${failingEvidence.length} failing)` : ""}
                  </label>
                  <select
                    id="cosign-evidence"
                    className="input"
                    value={selectedEvidenceId}
                    onChange={(e) => setSelectedEvidenceId(e.target.value)}
                    required
                  >
                    <option value="">-- Select evidence artifact --</option>
                    {candidateEvidence.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.filename} ({ev.integrity_ok ? "integrity ok" : "FAILED SEAL"} · {ev.sha256.slice(0, 10)}...)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: "12px" }}>
              <label className="form-label" htmlFor="cosign-reason">Justification / Audit Note (Optional)</label>
              <input
                id="cosign-reason"
                className="input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Document statutory or forensic basis for this request..."
              />
            </div>

            <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
              {submitting ? "Submitting Request..." : "Submit Co-Sign Request →"}
            </button>
          </form>
        ) : (
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            Your current role ({user?.role || "unknown"}) has read-only access to governance requests.
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Co-Signature Request Log ({requests.length})</h3>
          <span className="badge badge-neutral">
            {requests.filter((r) => r.status === "pending").length} Pending
          </span>
        </div>

        {requests.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 16px", color: "var(--gray-500)" }}>
            No dual-control co-signature requests have been filed for this case.
          </div>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Details</th>
                  <th>Status</th>
                  <th>Requested By</th>
                  <th>Requested At (Local / UTC)</th>
                  <th>Resolved By</th>
                  <th>Controls</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((req) => {
                  const dt = formatDualTimestamp(req.requested_at);
                  const isSameActor = Boolean(user?.id && req.requested_by === user.id);
                  const isPending = req.status === "pending";

                  return (
                    <tr key={req.id} style={{ cursor: "default" }}>
                      <td>
                        <span className={`badge ${req.action === "delete_case" ? "badge-danger" : "badge-gold"}`}>
                          {req.action}
                        </span>
                      </td>
                      <td style={{ fontSize: "0.75rem" }}>
                        {req.detail?.filename && (
                          <div><strong>File:</strong> {req.detail.filename}</div>
                        )}
                        {req.detail?.evidence_id && (
                          <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--gray-600)" }}>
                            Ev: {String(req.detail.evidence_id).slice(0, 12)}...
                          </div>
                        )}
                        {req.detail?.reason && (
                          <div style={{ color: "var(--gray-700)", marginTop: "2px" }}>
                            Note: {req.detail.reason}
                          </div>
                        )}
                        {!req.detail?.filename && !req.detail?.evidence_id && !req.detail?.reason && (
                          <span style={{ color: "var(--gray-500)" }}>—</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${statusBadge(req.status)}`}>
                          {req.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="mono" style={{ fontSize: "0.75rem" }}>
                        {req.requested_by.slice(0, 8)}...
                        {isSameActor && (
                          <div style={{ fontSize: "0.65rem", color: "var(--warning)", fontWeight: 700 }}>
                            (You)
                          </div>
                        )}
                      </td>
                      <td style={{ fontSize: "0.72rem" }}>
                        <div>{dt.local}</div>
                        <code style={{ color: "var(--gray-500)" }}>{dt.utc}</code>
                      </td>
                      <td className="mono" style={{ fontSize: "0.75rem" }}>
                        {req.approved_by ? `${req.approved_by.slice(0, 8)}...` : "—"}
                      </td>
                      <td>
                        {isPending && isSupervisor ? (
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            <button
                              className="btn btn-confirm btn-sm"
                              disabled={isSameActor || busyId === req.id}
                              title={
                                isSameActor
                                  ? "Dual-control violation: approver must differ from requester."
                                  : "Approve and execute co-sign request"
                              }
                              onClick={() => resolveRequest(req.id, "approve")}
                            >
                              {busyId === req.id ? "..." : "✓ Approve"}
                            </button>
                            <button
                              className="btn btn-reject btn-sm"
                              disabled={busyId === req.id}
                              onClick={() => resolveRequest(req.id, "reject")}
                            >
                              ✕ Reject
                            </button>
                          </div>
                        ) : isPending ? (
                          <span style={{ fontSize: "0.72rem", color: "var(--gray-500)" }}>
                            Awaiting Supervisor/Admin
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "var(--gray-600)" }}>
                            {req.status === "executed" ? "Executed in ledger" : "Closed"}
                          </span>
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
  );
}
