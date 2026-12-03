"use client";
import { Shell } from "../components/Shell";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { API_BASE, MODULE_META } from "@/lib/global";

export default function CasesList() {
  const router = useRouter();
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<string>("all");

  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [disputeTitle, setDisputeTitle] = useState("");
  const [disputeScope, setDisputeScope] = useState("");
  const [disputeModule, setDisputeModule] = useState("fair");
  const [disputeJurisdiction, setDisputeJurisdiction] = useState("SG");
  const [disputeResult, setDisputeResult] = useState<any>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCases = async () => {
    try {
      const token = localStorage.getItem("acpia_token");
      const res = await fetch(`${API_BASE}/api/v1/cases`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setCases(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases();
  }, []);

  const openDispute = async () => {
    if (!disputeTitle || !disputeScope) return;
    setCreating(true);
    setError(null);
    try {
      const token = localStorage.getItem("acpia_token");
      const res = await fetch(`${API_BASE}/api/v1/disputes`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: disputeTitle,
          scope_summary: disputeScope,
          module: disputeModule,
          jurisdiction_code: disputeJurisdiction,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Could not initialize dual-blind dispute case");
      }
      setDisputeResult(await res.json());
      fetchCases();
    } catch (e: any) {
      setError(e.message || "Failed to initialize dispute.");
    } finally {
      setCreating(false);
    }
  };

  const resetDisputeForm = () => {
    setShowDisputeForm(false);
    setDisputeTitle("");
    setDisputeScope("");
    setDisputeResult(null);
    setError(null);
  };

  const filtered = cases.filter((c) => {
    const matchesSearch =
      c.reference?.toLowerCase().includes(search.toLowerCase()) ||
      c.title?.toLowerCase().includes(search.toLowerCase());
    const mod = (c.module || c.case_type || "guard").toLowerCase();
    const matchesModule = moduleFilter === "all" || mod === moduleFilter;
    return matchesSearch && matchesModule;
  });

  return (
    <Shell title="Active Forensic Cases">
      <div className="page-header">
        <div>
          <h1>Active Forensic Cases Ledger</h1>
          <p>Complete custody ledger across GUARD, FAIR, TRACE, and CIVIC investigations.</p>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button className="btn btn-gold btn-sm" onClick={() => setShowDisputeForm(true)}>
            ⚖️ Open Dual-Blind Dispute (FAIR / TRACE / CIVIC)
          </button>
        </div>
      </div>

      <div className="page-body">
        {showDisputeForm && (
          <div className="modal-overlay" onClick={resetDisputeForm}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2>⚖️ Initialize Blind Dual Submission Dispute</h2>
                <button className="btn-signout" onClick={resetDisputeForm}>✕</button>
              </div>

              <div className="modal-body">
                {!disputeResult ? (
                  <div>
                    <p style={{ fontSize: "0.8125rem", color: "var(--gray-600)", marginBottom: "16px" }}>
                      Issues two cryptographically isolated access codes — one per party. Each party seals digital evidence independently, completely blind to the other&apos;s submission.
                    </p>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <div className="form-group">
                        <label className="form-label">Module</label>
                        <select className="input" value={disputeModule} onChange={(e) => setDisputeModule(e.target.value)}>
                          <option value="fair">FAIR — Harassment / Workplace</option>
                          <option value="trace">TRACE — Financial Fraud &amp; FX</option>
                          <option value="civic">CIVIC — Marketplace &amp; Rental</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label className="form-label">Primary Jurisdiction</label>
                        <select className="input" value={disputeJurisdiction} onChange={(e) => setDisputeJurisdiction(e.target.value)}>
                          <option value="GLOBAL">Global (ISO/IEC 27037)</option>
                          <option value="SG">Singapore (Evidence Act §35/§116A)</option>
                          <option value="US">United States (FRE 901/902)</option>
                          <option value="GB">United Kingdom (Civil Evidence Act)</option>
                          <option value="EU">European Union (eIDAS / GDPR)</option>
                          <option value="IN">India (BSA §63)</option>
                          <option value="AU">Australia (Evidence Act §146)</option>
                          <option value="MY">Malaysia (Evidence Act §90A)</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label">
                        Dispute Title <span className="required">*</span>
                      </label>
                      <input
                        className="input"
                        value={disputeTitle}
                        onChange={(e) => setDisputeTitle(e.target.value)}
                        placeholder="e.g. Cross-border PayNow escrow scam claim"
                        autoFocus
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">
                        Case Scope (Shown Impartially to Both Parties) <span className="required">*</span>
                      </label>
                      <textarea
                        className="input"
                        value={disputeScope}
                        onChange={(e) => setDisputeScope(e.target.value)}
                        placeholder="e.g. Chats and payment transfers between 1 Dec and 10 Dec 2026."
                      />
                    </div>

                    {error && <div className="alert alert-danger">{error}</div>}
                  </div>
                ) : (
                  <div>
                    <div className="alert alert-success" style={{ marginBottom: "16px" }}>
                      ✓ <strong>Dispute Opened — Case Ref: {disputeResult.case_reference}</strong>
                    </div>
                    <div style={{ display: "grid", gap: "12px", marginBottom: "16px" }}>
                      <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "12px" }}>
                        <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--gray-600)", textTransform: "uppercase" }}>Complainant Access Code:</div>
                        <div className="mono" style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--primary)", marginTop: "4px" }}>{disputeResult.complainant_code}</div>
                      </div>
                      <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "12px" }}>
                        <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--gray-600)", textTransform: "uppercase" }}>Respondent Access Code:</div>
                        <div className="mono" style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--gold)", marginTop: "4px" }}>{disputeResult.respondent_code}</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-footer">
                {!disputeResult ? (
                  <>
                    <button className="btn btn-ghost" onClick={resetDisputeForm}>Cancel</button>
                    <button className="btn btn-primary" disabled={creating || !disputeTitle || !disputeScope} onClick={openDispute}>
                      {creating ? "Generating Codes..." : "Issue Both Codes →"}
                    </button>
                  </>
                ) : (
                  <button className="btn btn-primary" onClick={resetDisputeForm}>Done &amp; View Cases</button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4-Module Filter Pills */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px", alignItems: "center" }}>
          {(["all", "guard", "fair", "trace", "civic"] as const).map((mod) => (
            <button
              key={mod}
              onClick={() => setModuleFilter(mod)}
              className={`btn btn-sm ${moduleFilter === mod ? "btn-primary" : "btn-secondary"}`}
            >
              {mod === "all" ? "ALL MODULES" : `${MODULE_META[mod].label} (${MODULE_META[mod].desc})`}
            </button>
          ))}
        </div>

        <div className="card">
          <div className="card-header" style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", justifyContent: "space-between", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <h2>Registered Case Ledgers</h2>
              <span className="badge badge-info">{filtered.length} Cases</span>
            </div>
            <div style={{ minWidth: "200px", flex: "1 1 200px", maxWidth: "340px" }}>
              <input
                className="input"
                placeholder="Search by case ref or title..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ fontSize: "0.8125rem", padding: "6px 10px", width: "100%" }}
              />
            </div>
          </div>

          {loading ? (
            <p style={{ color: "var(--gray-500)", padding: "24px" }}>Loading active case ledgers...</p>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: "center", padding: "48px 24px" }}>
              <div style={{ fontSize: "2rem", marginBottom: "8px" }}>📁</div>
              <p style={{ fontWeight: 700, color: "var(--gray-900)" }}>No Cases Found</p>
            </div>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Case Ref</th>
                    <th>Investigation Title</th>
                    <th>Module &amp; Langs</th>
                    <th>Jurisdiction</th>
                    <th>Status</th>
                    <th>Artifacts</th>
                    <th>Judgment Queue</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => {
                    const mod = (c.module || c.case_type || "guard").toLowerCase();
                    const langs: string[] = c.language_tags || [];
                    return (
                      <tr key={c.id} onClick={() => router.push(`/cases/${c.id}`)}>
                        <td className="mono" style={{ fontWeight: 700, color: "var(--primary)" }}>{c.reference}</td>
                        <td style={{ fontWeight: 600 }}>{c.title}</td>
                        <td>
                          <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                            <span className={`badge ${mod === "guard" ? "badge-guard" : "badge-fair"}`}>{mod.toUpperCase()}</span>
                            {langs.map((lt) => (
                              <span key={lt} className="badge badge-gold" style={{ fontSize: "0.625rem" }}>{lt}</span>
                            ))}
                          </div>
                        </td>
                        <td><span className="badge badge-neutral">{c.jurisdiction_code || "GLOBAL"}</span></td>
                        <td>
                          {c.status === "awaiting_submissions" ? (
                            <span className="badge badge-warning">Awaiting Submissions</span>
                          ) : (
                            <span className="badge badge-success">Active Workspace</span>
                          )}
                        </td>
                        <td><strong>{c.evidence_count} artifacts</strong></td>
                        <td>
                          {c.leads_pending > 0 ? (
                            <span className="badge badge-danger">{c.leads_pending} Pending</span>
                          ) : (
                            <span className="badge badge-success">✓ Clear</span>
                          )}
                        </td>
                        <td><span className="btn btn-secondary btn-sm">Open Case →</span></td>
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
