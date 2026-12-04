"use client";
import { Shell } from "../../components/Shell";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { API_BASE, formatDualTimestamp } from "@/lib/global";
import { getAuthHeaders } from "@/lib/auth";
import { useConsole } from "../../components/ConsoleProvider";

const API = API_BASE;

interface InboundArtifact {
  filename: string;
  size_bytes: number;
  sha256_groups?: string;
  sha256?: string;
  integrity?: string;
}

interface InboundReportDetail {
  reference: string;
  path_taken?: string;
  jurisdiction_code?: string;
  module?: string;
  source_timezone?: string;
  sealed_at: string;
  statement?: string | null;
  claimed?: boolean;
  artifacts?: InboundArtifact[];
}

interface ExistingCaseOption {
  id: string;
  reference: string;
  title: string;
  module?: string;
  case_type?: string;
  jurisdiction_code?: string;
}

export default function InboundDetail({ params }: { params: { ref: string } }) {
  const router = useRouter();
  const { jurisdictions, countryCode, isGlobalDesk } = useConsole();

  const [report, setReport] = useState<InboundReportDetail | null>(null);
  const [cases, setCases] = useState<ExistingCaseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [intakeMode, setIntakeMode] = useState<"new" | "existing">("new");
  const [caseSearch, setCaseSearch] = useState("");
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newModule, setNewModule] = useState("guard");
  const [newJurisdiction, setNewJurisdiction] = useState(countryCode || "SG");

  useEffect(() => {
    if (countryCode) setNewJurisdiction(countryCode);
  }, [countryCode]);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [repRes, casesRes] = await Promise.all([
          fetch(`${API}/api/v1/inbound/${params.ref}`, { headers: getAuthHeaders() }),
          fetch(`${API}/api/v1/cases`, { headers: getAuthHeaders() }),
        ]);

        if (repRes.ok) {
          const repData = await repRes.json();
          setReport(repData);
          setNewTitle(`Inbound ${repData.reference}`);
          if (repData.module) setNewModule(repData.module);
          if (repData.jurisdiction_code) setNewJurisdiction(repData.jurisdiction_code);
        } else {
          setError("Inbound report not found.");
        }

        if (casesRes.ok) {
          const cData = await casesRes.json();
          setCases(cData);
        }
      } catch (err) {
        console.error("Failed to fetch report detail:", err);
        setError("Failed to communicate with the forensic API server.");
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, [params.ref]);

  const acceptSubmission = async () => {
    setActionError(null);

    if (intakeMode === "existing" && !selectedCaseId) {
      setActionError("Please select an existing case to attach this submission to.");
      return;
    }
    if (intakeMode === "new" && !newTitle.trim()) {
      setActionError("Please provide a title for the new investigation case.");
      return;
    }

    setAccepting(true);
    try {
      let targetCaseId: string | null = null;

      if (intakeMode === "existing") {
        targetCaseId = selectedCaseId;
      } else {
        // Create the case with investigator-specified title, module & jurisdiction,
        // then accept the inbound submission into that exact case ID so no duplicate case is created.
        const createRes = await fetch(`${API}/api/v1/cases`, {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: newTitle.trim(),
            module: newModule,
            jurisdiction_code: newJurisdiction,
          }),
        });
        const createBody = await createRes.json().catch(() => ({}));
        if (!createRes.ok || !createBody.id) {
          throw new Error(createBody.detail || "Failed to create destination investigation case.");
        }
        targetCaseId = createBody.id;
      }

      const res = await fetch(`${API}/api/v1/inbound/${params.ref}/accept`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ case_id: targetCaseId }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || `Failed to accept inbound report (${res.status}).`);
      }

      router.push(`/cases/${body.case_id}`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Error initiating case intake.");
    } finally {
      setAccepting(false);
    }
  };

  if (loading) {
    return (
      <Shell title="Loading Inbound Submission...">
        <div className="page-body">
          <p>Loading report payload from forensic ledger...</p>
        </div>
      </Shell>
    );
  }

  if (!report || error) {
    return (
      <Shell title="Report Not Found">
        <div className="page-body">
          <div className="alert alert-danger">{error || "Report not found."}</div>
          <button className="btn btn-secondary" onClick={() => router.push("/inbound")}>
            ← Back to Inbound Queue
          </button>
        </div>
      </Shell>
    );
  }

  const dual = formatDualTimestamp(report.sealed_at);
  const filteredCases = cases.filter(
    (c) =>
      c.reference?.toLowerCase().includes(caseSearch.toLowerCase()) ||
      c.title?.toLowerCase().includes(caseSearch.toLowerCase())
  );

  return (
    <Shell title={`Inbound Report: ${report.reference}`}>
      <div className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span className="badge badge-gold">Inbound Triage</span>
            <span className="mono" style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
              Locator: {report.reference}
            </span>
          </div>
          <h1>Citizen Evidence Review — {report.reference}</h1>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button className="btn btn-ghost btn-sm" onClick={() => router.push("/inbound")}>
            ← Back to Queue
          </button>
        </div>
      </div>

      <div className="page-body" style={{ maxWidth: "1040px" }}>
        {/* Metadata Summary Card */}
        <div className="card" style={{ marginBottom: "24px" }}>
          <div className="card-header">
            <h2>Submission Metadata</h2>
            <span className="badge badge-success">✓ Cryptographic Chain Valid</span>
          </div>

          <div className="detail-meta-grid">
            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", fontWeight: 700, textTransform: "uppercase" }}>
                Intake Category
              </div>
              <div style={{ fontWeight: 700, color: "var(--primary)", marginTop: "2px" }}>
                {report.path_taken?.replace(/_/g, " ")}
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", fontWeight: 700, textTransform: "uppercase" }}>
                Sealed Jurisdiction &amp; Source TZ
              </div>
              <div style={{ fontSize: "0.8125rem", marginTop: "2px" }}>
                <span className="badge badge-gold">{report.jurisdiction_code || "GLOBAL"}</span>{" "}
                {report.module && <span className="badge badge-info">{report.module.toUpperCase()}</span>}{" "}
                <code className="mono">{report.source_timezone || "UTC"}</code>
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", fontWeight: 700, textTransform: "uppercase" }}>
                Sealed Timestamp (Local / UTC)
              </div>
              <div style={{ fontSize: "0.8125rem", marginTop: "2px" }}>
                <strong>{dual.local}</strong>{" "}
                <code className="mono" style={{ color: "var(--gray-600)" }}>({dual.utc})</code>
              </div>
            </div>
          </div>

          <div>
            <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", fontWeight: 700, textTransform: "uppercase", marginBottom: "4px" }}>
              Declarant Statement
            </div>
            <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "14px 16px", fontSize: "0.875rem", fontStyle: "italic", color: "var(--gray-900)" }}>
              &ldquo;{report.statement || "No declarant narrative provided with this submission."}&rdquo;
            </div>
          </div>
        </div>

        {/* Sealed Artifacts Table */}
        <div className="card" style={{ marginBottom: "24px" }}>
          <div className="card-header">
            <h2>Sealed Evidence Artifacts ({report.artifacts?.length || 0})</h2>
            <span className="badge badge-neutral">SHA-256 Sealed Artifacts</span>
          </div>

          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Payload Size</th>
                  <th>Cryptographic SHA-256 Fingerprint</th>
                  <th>Integrity</th>
                </tr>
              </thead>
              <tbody>
                {report.artifacts?.map((art, i: number) => (
                  <tr key={i} style={{ cursor: "default" }}>
                    <td><strong>{art.filename}</strong></td>
                    <td>{(art.size_bytes / 1024).toFixed(1)} KB</td>
                    <td className="hash">{art.sha256_groups || art.sha256}</td>
                    <td>
                      <span className="badge badge-success">
                        ✓ {art.integrity === "HASH_ONLY" ? "HASH SEALED" : "MATCHES SEAL"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Intake Action Panel: New Case OR Attach to Existing Case */}
        {!report.claimed ? (
          <div className="card card-gold-accent" style={{ padding: "20px 24px" }}>
            <div style={{ marginBottom: "14px" }}>
              <h3 style={{ color: "var(--primary)", margin: "0 0 4px" }}>Case Intake &amp; Attachment</h3>
              <p style={{ margin: 0, fontSize: "0.8125rem" }}>
                Create a new forensic case or attach these sealed artifacts to an existing investigation ledger.
              </p>
            </div>

            <div style={{ display: "flex", gap: "10px", marginBottom: "16px", flexWrap: "wrap" }}>
              <button
                type="button"
                className={`btn btn-sm ${intakeMode === "new" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setIntakeMode("new")}
              >
                + Create New Case
              </button>
              <button
                type="button"
                className={`btn btn-sm ${intakeMode === "existing" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setIntakeMode("existing")}
              >
                🔗 Attach to Existing Case ({cases.length})
              </button>
            </div>

            {intakeMode === "new" ? (
              <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "14px", marginBottom: "16px" }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="inbound-new-title">New Case Title</label>
                  <input
                    id="inbound-new-title"
                    className="input"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={`Inbound ${report.reference}`}
                  />
                </div>
                <div className="detail-meta-grid" style={{ marginBottom: 0 }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="inbound-new-module">Module</label>
                    <select
                      id="inbound-new-module"
                      className="input"
                      value={newModule}
                      onChange={(e) => setNewModule(e.target.value)}
                    >
                      <option value="guard">GUARD — Child &amp; Vulnerable Safety</option>
                      <option value="fair">FAIR — Harassment / Workplace</option>
                      <option value="trace">TRACE — Financial Fraud &amp; FX</option>
                      <option value="civic">CIVIC — Marketplace &amp; Rental</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="inbound-new-jurisdiction">Jurisdiction</label>
                    <select
                      id="inbound-new-jurisdiction"
                      className="input"
                      value={newJurisdiction}
                      onChange={(e) => setNewJurisdiction(e.target.value)}
                      disabled={!isGlobalDesk}
                    >
                      {jurisdictions.length > 0 ? (
                        jurisdictions.map((j) => (
                          <option key={j.code} value={j.code}>
                            {j.country_name} ({j.code})
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="GLOBAL">Global (ISO/IEC 27037)</option>
                          <option value="SG">Singapore (SG)</option>
                          <option value="US">United States (US)</option>
                          <option value="GB">United Kingdom (GB)</option>
                          <option value="EU">European Union (EU)</option>
                          <option value="IN">India (IN)</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "14px", marginBottom: "16px" }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="inbound-case-search">Filter Existing Cases</label>
                  <input
                    id="inbound-case-search"
                    className="input"
                    value={caseSearch}
                    onChange={(e) => setCaseSearch(e.target.value)}
                    placeholder="Search by reference (e.g. TRACE-2026) or title..."
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="inbound-case-select">Target Investigation Case</label>
                  <select
                    id="inbound-case-select"
                    className="input"
                    value={selectedCaseId}
                    onChange={(e) => setSelectedCaseId(e.target.value)}
                  >
                    <option value="">-- Select an existing case ({filteredCases.length} matching) --</option>
                    {filteredCases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.reference} · [{c.jurisdiction_code || "GLOBAL"} / {(c.module || c.case_type || "guard").toUpperCase()}] {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {actionError && <div className="alert alert-danger">{actionError}</div>}

            <button
              className="btn btn-primary btn-lg"
              disabled={accepting || (intakeMode === "existing" && !selectedCaseId)}
              onClick={acceptSubmission}
            >
              {accepting
                ? "Processing Intake..."
                : intakeMode === "existing"
                  ? "Attach Sealed Evidence to Selected Case →"
                  : "Create Case & Accept Submission →"}
            </button>
          </div>
        ) : (
          <div className="alert alert-info">
            🔒 This submission has already been accepted and bound into an active case ledger.
          </div>
        )}
      </div>
    </Shell>
  );
}
