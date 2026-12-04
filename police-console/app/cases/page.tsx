"use client";
import { Shell } from "../components/Shell";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { API_BASE, MODULE_META, getModuleBadgeStyle } from "@/lib/global";
import { getAuthHeaders } from "@/lib/auth";
import { useConsole } from "../components/ConsoleProvider";

interface CaseListItem {
  id: string;
  reference: string;
  title: string;
  status: string;
  module?: string;
  case_type?: string;
  jurisdiction_code?: string;
  shared_with?: string[];
  language_tags?: string[];
  evidence_count?: number;
  leads_pending?: number;
}

interface DisputeCreateResult {
  case_reference: string;
  complainant_code: string;
  respondent_code: string;
}

export default function CasesList() {
  const router = useRouter();
  const { jurisdictions, countryCode, isGlobalDesk, t } = useConsole();
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<string>("all");

  // Standard Case Creation Modal (POST /api/v1/cases)
  const [showNewCaseForm, setShowNewCaseForm] = useState(false);
  const [newCaseTitle, setNewCaseTitle] = useState("");
  const [newCaseModule, setNewCaseModule] = useState("guard");
  const [newCaseJurisdiction, setNewCaseJurisdiction] = useState(countryCode || "SG");
  const [creatingCase, setCreatingCase] = useState(false);
  const [newCaseError, setNewCaseError] = useState<string | null>(null);

  // Dual-Blind Dispute Modal (POST /api/v1/disputes)
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [disputeTitle, setDisputeTitle] = useState("");
  const [disputeScope, setDisputeScope] = useState("");
  const [disputeModule, setDisputeModule] = useState("fair");
  const [disputeJurisdiction, setDisputeJurisdiction] = useState(countryCode || "SG");
  const [disputeResult, setDisputeResult] = useState<DisputeCreateResult | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (countryCode) {
      setNewCaseJurisdiction(countryCode);
      setDisputeJurisdiction(countryCode);
    }
  }, [countryCode]);

  const fetchCases = useCallback(async () => {
    try {
      const qs = isGlobalDesk && countryCode && countryCode !== "GLOBAL"
        ? `?jurisdiction=${encodeURIComponent(countryCode)}`
        : "";
      const res = await fetch(`${API_BASE}/api/v1/cases${qs}`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) setCases(await res.json());
    } finally {
      setLoading(false);
    }
  }, [countryCode, isGlobalDesk]);

  useEffect(() => {
    fetchCases();
  }, [fetchCases]);

  const createStandardCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCaseTitle.trim()) {
      setNewCaseError("Investigation case title is required.");
      return;
    }
    setCreatingCase(true);
    setNewCaseError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/cases`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: newCaseTitle.trim(),
          module: newCaseModule,
          jurisdiction_code: newCaseJurisdiction,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || `Failed to create case (${res.status})`);
      }
      await fetchCases();
      setShowNewCaseForm(false);
      setNewCaseTitle("");
      router.push(`/cases/${body.id}`);
    } catch (err: unknown) {
      setNewCaseError(err instanceof Error ? err.message : "Could not create investigation case.");
    } finally {
      setCreatingCase(false);
    }
  };

  const openDispute = async () => {
    if (!disputeTitle || !disputeScope) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/disputes`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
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
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to initialize dispute.");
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

  const renderJurisdictionOptions = () => {
    if (jurisdictions.length > 0) {
      return jurisdictions.map((j) => (
        <option key={j.code} value={j.code}>
          {j.country_name} ({j.code})
        </option>
      ));
    }
    return (
      <>
        <option value="GLOBAL">Global (ISO/IEC 27037)</option>
        <option value="SG">Singapore (Evidence Act §35/§116A)</option>
        <option value="US">United States (FRE 901/902)</option>
        <option value="GB">United Kingdom (Civil Evidence Act)</option>
        <option value="EU">European Union (eIDAS / GDPR)</option>
        <option value="IN">India (BSA §63)</option>
        <option value="AU">Australia (Evidence Act §146)</option>
        <option value="MY">Malaysia (Evidence Act §90A)</option>
      </>
    );
  };

  return (
    <Shell title={t("activeCases")}>
      <div className="page-header">
        <div>
          <h1>{t("casesHeading")}</h1>
          <p>{t("casesSubtitle")}</p>
        </div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              setNewCaseError(null);
              setShowNewCaseForm(true);
            }}
          >
            + {t("newCaseBtn")}
          </button>
          <button className="btn btn-gold btn-sm" onClick={() => setShowDisputeForm(true)}>
            ⚖️ {t("openDisputeBtn")}
          </button>
        </div>
      </div>

      <div className="page-body">
        {/* New Investigation Case Modal */}
        {showNewCaseForm && (
          <div className="modal-overlay" onClick={() => setShowNewCaseForm(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2>📁 {t("newCaseBtn")}</h2>
                <button className="btn-signout" onClick={() => setShowNewCaseForm(false)}>✕</button>
              </div>
              <form onSubmit={createStandardCase}>
                <div className="modal-body">
                  <p style={{ fontSize: "0.8125rem", color: "var(--gray-600)", marginBottom: "16px" }}>
                    Create a forensic investigation workspace across GUARD, FAIR, TRACE, or CIVIC under your target statutory jurisdiction.
                  </p>

                  <div className="form-group">
                    <label className="form-label" htmlFor="new-case-title">
                      Case Title <span style={{ color: "var(--danger)" }}>*</span>
                    </label>
                    <input
                      id="new-case-title"
                      className="input"
                      value={newCaseTitle}
                      onChange={(e) => setNewCaseTitle(e.target.value)}
                      placeholder="e.g. Suspect WhatsApp grooming escalation — SG"
                      autoFocus
                      required
                    />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    <div className="form-group">
                      <label className="form-label" htmlFor="new-case-module">Investigation Module</label>
                      <select
                        id="new-case-module"
                        className="input"
                        value={newCaseModule}
                        onChange={(e) => setNewCaseModule(e.target.value)}
                      >
                        <option value="guard">GUARD — Child &amp; Vulnerable Safety</option>
                        <option value="fair">FAIR — Harassment / Workplace</option>
                        <option value="trace">TRACE — Financial Fraud &amp; FX</option>
                        <option value="civic">CIVIC — Marketplace &amp; Rental</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="new-case-jurisdiction">Primary Jurisdiction</label>
                      <select
                        id="new-case-jurisdiction"
                        className="input"
                        value={newCaseJurisdiction}
                        onChange={(e) => setNewCaseJurisdiction(e.target.value)}
                        disabled={!isGlobalDesk}
                        title={isGlobalDesk ? undefined : "Cases are filed under your accredited country"}
                      >
                        {renderJurisdictionOptions()}
                      </select>
                    </div>
                  </div>

                  {newCaseError && <div className="alert alert-danger" style={{ marginBottom: 0 }}>{newCaseError}</div>}
                </div>

                <div className="modal-footer">
                  <button type="button" className="btn btn-ghost" onClick={() => setShowNewCaseForm(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={creatingCase || !newCaseTitle.trim()}>
                    {creatingCase ? "Creating Case..." : "Create & Open Case →"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Dual-Blind Dispute Modal */}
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
                        <select className="input" value={disputeJurisdiction} onChange={(e) => setDisputeJurisdiction(e.target.value)} disabled={!isGlobalDesk}>
                          {renderJurisdictionOptions()}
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
          {(["all", "guard", "fair", "trace", "civic"] as const).map((mod) => {
            const active = moduleFilter === mod;
            const meta = mod !== "all" ? MODULE_META[mod] : null;
            return (
              <button
                key={mod}
                onClick={() => setModuleFilter(mod)}
                className={`btn btn-sm ${active ? "btn-primary" : "btn-secondary"}`}
                style={
                  active && meta
                    ? { background: meta.color, borderColor: meta.color, color: "#fff" }
                    : undefined
                }
              >
                {mod === "all" ? t("allModules") : `${meta?.label} (${meta?.desc})`}
              </button>
            );
          })}
        </div>

        <div className="card">
          <div className="card-header" style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", justifyContent: "space-between", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <h2>{t("registeredLedgers")}</h2>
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
                            <span className="badge" style={getModuleBadgeStyle(mod)}>
                              {mod.toUpperCase()}
                            </span>
                            {langs.map((lt) => (
                              <span key={lt} className="badge badge-gold" style={{ fontSize: "0.625rem" }}>{lt}</span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-neutral">{c.jurisdiction_code || "GLOBAL"}</span>
                          {(c.shared_with?.length ?? 0) > 0 && (
                            <div style={{ marginTop: "3px", display: "flex", gap: "3px", flexWrap: "wrap" }}>
                              {c.shared_with?.map((sc) => (
                                <span key={sc} className="badge badge-info" style={{ fontSize: "0.6rem" }}>→ {sc}</span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          {c.status === "awaiting_submissions" ? (
                            <span className="badge badge-warning">Awaiting Submissions</span>
                          ) : (
                            <span className="badge badge-success">Active Workspace</span>
                          )}
                        </td>
                        <td><strong>{c.evidence_count} artifacts</strong></td>
                        <td>
                          {(c.leads_pending ?? 0) > 0 ? (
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
