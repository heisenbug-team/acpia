"use client";
import { Shell } from "../../components/Shell";
import { EscalationTimeline } from "../../components/EscalationTimeline";
import { CrossBorderTimeline, type CrossBorderTimelineData } from "../../components/CrossBorderTimeline";
import { KnowledgeGraph } from "../../components/KnowledgeGraph";
import { ContradictionBoard } from "../../components/ContradictionBoard";
import { EvidenceTile, type Evidence } from "../../components/EvidenceTile";
import { PairPanel } from "../../components/PairPanel";
import { CrossBorderPanel } from "../../components/CrossBorderPanel";
import { GovernancePanel, type CoSignRequestItem } from "../../components/GovernancePanel";
import { CustodyLedger, type CustodyEntry } from "../../components/CustodyLedger";
import { FxConverterCard } from "../../components/FxConverterCard";
import { useConsole } from "../../components/ConsoleProvider";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  API_BASE,
  WS_BASE,
  detectViewerTimezone,
  formatDualTimestamp,
  getModuleBadgeStyle,
} from "@/lib/global";
import { getAuthHeaders, getAuthToken } from "@/lib/auth";

const API = API_BASE;
const WS_API = WS_BASE;

async function computeFileSha256Hex(file: File): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Web Crypto API is unavailable in this browser context.");
  }
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface CaseDetail {
  id: string;
  reference: string;
  title: string;
  status: string;
  case_type: string;
  module?: string;
  jurisdiction_code?: string;
  shared_with?: string[];
  language_tags?: string[];
  created_at: string;
}

interface ConversationSummary {
  id: string;
  participants: string[];
}

interface LeadItem {
  id: string;
  kind: string;
  summary: string;
  confidence?: number;
  confidence_ci?: number;
  status: string;
}

interface DisputeCodeItem {
  role: string;
  code: string;
  submitted: boolean;
}

interface ImpactSummary {
  artifacts_processed?: number;
  artifacts_viewed?: number;
  exposure_avoided_pct?: number;
  note?: string;
}

interface ImportedArchiveFile {
  filename: string;
  sha256?: string;
}

type ContradictionListItem = React.ComponentProps<typeof ContradictionBoard>["contradictions"][number];
type GraphPayload = React.ComponentProps<typeof KnowledgeGraph>["graphData"];
type ActiveTimelinePayload = React.ComponentProps<typeof EscalationTimeline>["conversation"];

export default function CaseWorkspace({ params }: { params: { id: string } }) {
  const { countryCode, jurisdictions, t } = useConsole();

  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [graph, setGraph] = useState<GraphPayload>({ nodes: [], edges: [] });
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [contradictions, setContradictions] = useState<ContradictionListItem[]>([]);
  const [disputeCodes, setDisputeCodes] = useState<DisputeCodeItem[]>([]);
  const [impact, setImpact] = useState<ImpactSummary | null>(null);
  const [cosignRequests, setCosignRequests] = useState<CoSignRequestItem[]>([]);
  const [custodyEntries, setCustodyEntries] = useState<CustodyEntry[]>([]);
  const [custodyLoading, setCustodyLoading] = useState(false);
  const [custodyError, setCustodyError] = useState<string | null>(null);
  const [crossBorderTimeline, setCrossBorderTimeline] = useState<CrossBorderTimelineData | null>(null);

  const [activeConvo, setActiveConvo] = useState<ActiveTimelinePayload>(null);
  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [uploadRole, setUploadRole] = useState<string>("");
  const [uploadTimezone, setUploadTimezone] = useState<string>("UTC");
  const [uploadClaimedAt, setUploadClaimedAt] = useState<string>("");
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadingZip, setUploadingZip] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<{ kind: "success" | "danger" | "info"; text: string; files?: ImportedArchiveFile[] } | null>(null);

  const [certCountry, setCertCountry] = useState<string>(countryCode || "SG");
  const [caseJurisSynced, setCaseJurisSynced] = useState(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [wsState, setWsState] = useState<"connecting" | "connected" | "reconnecting" | "offline">("connecting");
  const [activeTab, setActiveTab] = useState<string>("evidence");

  const wsRef = useRef<WebSocket | null>(null);
  const activeConvoIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUploadTimezone(detectViewerTimezone());
  }, []);

  // Synchronize shared console jurisdiction unless case has a specific non-GLOBAL override on initial load
  useEffect(() => {
    if (countryCode && !caseJurisSynced) {
      setCertCountry(countryCode);
    } else if (countryCode && caseData?.jurisdiction_code === "GLOBAL") {
      setCertCountry(countryCode);
    }
  }, [countryCode, caseJurisSynced, caseData?.jurisdiction_code]);

  const fetchCaseData = useCallback(async () => {
    const headers = getAuthHeaders();

    const [cRes, evRes, conRes, grRes, ldRes, imRes, ctRes, csRes, tlRes] = await Promise.all([
      fetch(`${API}/api/v1/cases/${params.id}`, { headers }),
      fetch(`${API}/api/v1/cases/${params.id}/evidence`, { headers }),
      fetch(`${API}/api/v1/cases/${params.id}/conversations`, { headers }),
      fetch(`${API}/api/v1/cases/${params.id}/graph`, { headers }),
      fetch(`${API}/api/v1/cases/${params.id}/leads`, { headers }),
      fetch(`${API}/api/v1/cases/${params.id}/impact`, { headers }),
      fetch(`${API}/api/v1/cases/${params.id}/contradictions`, { headers }),
      fetch(`${API}/api/v1/cases/${params.id}/cosign-requests`, { headers }),
      fetch(`${API}/api/v1/cases/${params.id}/timeline`, { headers }),
    ]);

    let type = "guard";
    if (cRes.ok) {
      const cd = await cRes.json();
      setCaseData(cd);
      type = cd.case_type;
      if (cd.jurisdiction_code && cd.jurisdiction_code !== "GLOBAL") {
        setCertCountry(cd.jurisdiction_code);
        setCaseJurisSynced(true);
      }
    }
    if (evRes.ok) setEvidence(await evRes.json());
    if (conRes.ok) setConversations(await conRes.json());
    if (grRes.ok) setGraph(await grRes.json());
    if (ldRes.ok) setLeads(await ldRes.json());
    if (imRes.ok) setImpact(await imRes.json());
    if (ctRes.ok) setContradictions(await ctRes.json());
    if (csRes.ok) setCosignRequests(await csRes.json());
    if (tlRes.ok) setCrossBorderTimeline(await tlRes.json());

    if (type === "fair") {
      const dcRes = await fetch(`${API}/api/v1/cases/${params.id}/dispute-codes`, { headers });
      if (dcRes.ok) setDisputeCodes(await dcRes.json());
    }
  }, [params.id]);

  const fetchCustody = useCallback(async () => {
    setCustodyLoading(true);
    setCustodyError(null);
    try {
      const res = await fetch(`${API}/api/v1/cases/${params.id}/custody`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.detail || "Could not load custody ledger.");
      }
      setCustodyEntries(await res.json());
    } catch (err: unknown) {
      setCustodyError(err instanceof Error ? err.message : "Failed to fetch custody log.");
    } finally {
      setCustodyLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    if (activeTab === "custody") {
      fetchCustody();
    }
  }, [activeTab, fetchCustody]);

  // WebSocket with exponential backoff auto-reconnection & clean unmount teardown
  useEffect(() => {
    fetchCaseData();

    let unmounted = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempt = 0;

    const cleanupTimers = () => {
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const connect = () => {
      if (unmounted) return;
      if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
        return;
      }

      const wsToken = getAuthToken();
      if (!wsToken) {
        setWsState("offline");
        return;
      }

      setWsState(attempt === 0 ? "connecting" : "reconnecting");
      const socket = new WebSocket(`${WS_API}/api/v1/cases/${params.id}/stream?token=${encodeURIComponent(wsToken)}`);
      wsRef.current = socket;

      socket.onopen = () => {
        if (unmounted) {
          socket.close();
          return;
        }
        const wasReconnect = attempt > 0;
        attempt = 0;
        setWsState("connected");
        if (wasReconnect) {
          fetchCaseData();
        }
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send("ping");
          }
        }, 25_000);
      };

      socket.onmessage = (event) => {
        if (event.data === "pong") return;
        try {
          const data = JSON.parse(event.data);
          switch (data.event) {
            case "pipeline.started":
              setPipelineRunning(true);
              setLiveToast("🔄 Forensic & AI Pipeline started...");
              break;
            case "pipeline.complete":
              setPipelineRunning(false);
              setImpact(data.payload);
              setLiveToast("✅ Pipeline complete — all agents finished.");
              fetchCaseData();
              break;
            case "artifact.processed":
              setLiveToast(`🖼️ Processed artifact: ${data.payload?.filename || "file"}`);
              fetchCaseData();
              break;
            case "authenticity.assessed":
              setLiveToast(`🔬 ELA & authenticity signals assessed (${data.payload?.indicator_count || 0} indicator(s))`);
              fetchCaseData();
              break;
            case "dispute.complainant_sealed":
              setLiveToast("📥 Complainant sealed evidence via Blind Dual Submission.");
              fetchCaseData();
              break;
            case "dispute.respondent_sealed":
              setLiveToast("📥 Respondent sealed evidence via Blind Dual Submission.");
              fetchCaseData();
              break;
            case "dispute.commitment_locked":
              setLiveToast("🔒 Both parties locked! Cross-analysis pipeline triggered automatically.");
              setPipelineRunning(true);
              fetchCaseData();
              break;
            case "narrative.trajectory_computed":
              if (activeConvoIdRef.current && activeConvoIdRef.current === data.payload?.conversation_id) {
                setActiveConvo(data.payload);
              }
              break;
            case "contradiction.found":
              setLiveToast(`⚡ Contradiction detected live: ${data.payload?.kind || "discrepancy"}`);
              fetchCaseData();
              break;
            case "lead.created":
            case "lead.confirmed":
            case "lead.rejected":
            case "evidence.revealed":
            case "contradiction.confirmed":
            case "contradiction.dismissed":
            case "dispute.submitted":
            case "evidence.paired":
              fetchCaseData();
              break;
            default:
              break;
          }
        } catch (err) {
          console.error("WebSocket message parse error:", err);
        }
      };

      socket.onerror = () => {
        // onclose handles reconnection
      };

      socket.onclose = (ev) => {
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        wsRef.current = null;
        if (unmounted) return;
        if (ev.code === 4401 || ev.code === 4403) {
          setWsState("offline");
          return;
        }
        attempt += 1;
        const delayMs = Math.min(30_000, 1000 * Math.pow(2, Math.min(attempt - 1, 5)));
        setWsState("reconnecting");
        reconnectTimer = setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      unmounted = true;
      cleanupTimers();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [params.id, fetchCaseData]);

  const fetchConvoTimeline = async (convoId: string) => {
    const res = await fetch(`${API}/api/v1/conversations/${convoId}/timeline`, {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      activeConvoIdRef.current = data.conversation_id;
      setActiveConvo(data);
    }
  };

  const uploadFile = async (file: File) => {
    setUploadingFile(true);
    setUploadNotice({ kind: "info", text: `Computing browser SHA-256 for ${file.name}...` });
    try {
      const clientSha = await computeFileSha256Hex(file);

      let isoClaimed = "";
      if (uploadClaimedAt) {
        const parsed = new Date(uploadClaimedAt);
        if (Number.isNaN(parsed.getTime())) {
          throw new Error("Invalid claimed timestamp format.");
        }
        isoClaimed = parsed.toISOString();
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("client_sha256", clientSha);
      if (uploadRole) formData.append("submitter_role", uploadRole);
      formData.append("source_timezone", uploadTimezone || "UTC");
      if (isoClaimed) formData.append("claimed_at", isoClaimed);

      const res = await fetch(`${API}/api/v1/cases/${params.id}/evidence`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: formData,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || "Evidence upload failed.");
      }

      const matched = body.matched_hash || body.integrity_ok;
      setUploadNotice({
        kind: matched ? "success" : "danger",
        text: matched
          ? `✓ Uploaded ${file.name} — SHA-256 verified (${(body.sha256 || clientSha).slice(0, 16)}...)`
          : `⚠️ Integrity mismatch detected for ${file.name} (logged in custody ledger).`,
      });
      setUploadClaimedAt("");
      await fetchCaseData();
    } catch (err: unknown) {
      setUploadNotice({ kind: "danger", text: err instanceof Error ? err.message : "Evidence upload failed." });
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const importForensicZip = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".zip") && file.type !== "application/zip" && file.type !== "application/x-zip-compressed") {
      setUploadNotice({ kind: "danger", text: "Please select a valid .zip forensic archive." });
      return;
    }

    setUploadingZip(true);
    setUploadNotice({ kind: "info", text: `Uploading & extracting forensic archive ${file.name} on backend...` });
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`${API}/api/v1/cases/${params.id}/import`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: formData,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || `Forensic ZIP import failed (${res.status}).`);
      }

      setUploadNotice({
        kind: "success",
        text: `✓ Forensic ZIP imported: ${body.imported ?? 0} file(s) ingested into custody ledger.`,
        files: body.files || [],
      });
      await fetchCaseData();
    } catch (err: unknown) {
      setUploadNotice({ kind: "danger", text: err instanceof Error ? err.message : "Forensic ZIP import failed." });
    } finally {
      setUploadingZip(false);
      if (zipInputRef.current) zipInputRef.current.value = "";
    }
  };

  const runPipeline = async () => {
    setPipelineRunning(true);
    await fetch(`${API}/api/v1/cases/${params.id}/analyze`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
  };

  const judgeLead = async (leadId: string, action: "confirm" | "reject") => {
    await fetch(`${API}/api/v1/leads/${leadId}/${action}`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    fetchCaseData();
  };

  const downloadReport = async (type: "report" | "certificate" | "verification-bundle") => {
    const qs = type === "certificate" || type === "verification-bundle" ? `?country=${encodeURIComponent(certCountry)}` : "";
    const res = await fetch(`${API}/api/v1/cases/${params.id}/${type}${qs}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (type === "verification-bundle") {
      const a = document.createElement("a");
      a.href = url;
      a.download = `${caseData?.reference || params.id}.veritas-proof.json`;
      a.click();
    } else {
      window.open(url, "_blank");
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  if (!caseData) {
    return (
      <Shell title="Loading Case Workspace...">
        <div className="page-body">
          <p>Loading case ledger from forensic repository...</p>
        </div>
      </Shell>
    );
  }

  const isFair = caseData.case_type === "fair";
  const modKey = (caseData.module || caseData.case_type || "guard").toLowerCase();
  const caseModule = modKey.toUpperCase();
  const langTags: string[] = caseData.language_tags || [];
  const createdDual = formatDualTimestamp(caseData.created_at);
  const unanalyzedCount = evidence.filter((e) => !e.processed).length;
  const pendingLeadsCount = leads.filter((l) => l.status === "proposed").length;
  const pendingCosignCount = cosignRequests.filter((r) => r.status === "pending").length;

  return (
    <Shell title={`Case: ${caseData.reference}`}>
      {/* Case Header */}
      <div className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px", flexWrap: "wrap" }}>
            <span className="badge" style={getModuleBadgeStyle(modKey)}>
              {caseModule} {isFair ? "Dual-Blind Dispute" : "Investigation"}
            </span>
            <span className="badge badge-neutral">{caseData.jurisdiction_code || "GLOBAL"}</span>
            {(caseData.shared_with?.length ?? 0) > 0 && caseData.shared_with?.map((sc) => (
              <span key={sc} className="badge badge-info" title="Referred cross-border jurisdiction">
                🌐 Referred → {sc}
              </span>
            ))}
            <span
              className={`badge ${
                wsState === "connected"
                  ? "badge-success"
                  : wsState === "reconnecting" || wsState === "connecting"
                    ? "badge-warning"
                    : "badge-danger"
              }`}
              title="Live WebSocket Stream Status"
            >
              {wsState === "connected"
                ? "● Live Stream"
                : wsState === "reconnecting"
                  ? "↻ Reconnecting WS"
                  : wsState === "connecting"
                    ? "◌ Connecting WS"
                    : "○ WS Offline"}
            </span>
            {langTags.map((lt) => (
              <span key={lt} className="badge badge-gold" style={{ fontSize: "0.625rem" }}>{lt}</span>
            ))}
            <span className="mono" style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--primary)" }}>
              {caseData.reference}
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>
              &bull; Secured {createdDual.local} ({createdDual.utc})
            </span>
          </div>
          <h1>{caseData.title}</h1>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <select
            aria-label="Certificate Jurisdiction"
            className="input"
            value={certCountry}
            onChange={(e) => {
              setCertCountry(e.target.value);
              setCaseJurisSynced(true);
            }}
            style={{ width: "165px", fontSize: "0.75rem", padding: "5px 8px" }}
          >
            {jurisdictions.length > 0 ? (
              jurisdictions.map((j) => (
                <option key={j.code} value={j.code}>
                  {j.country_name} ({j.code})
                </option>
              ))
            ) : (
              <>
                <option value="GLOBAL">ISO 27037</option>
                <option value="SG">Singapore (SG)</option>
                <option value="US">United States</option>
                <option value="GB">United Kingdom</option>
                <option value="EU">European Union</option>
                <option value="IN">India (BSA §63)</option>
              </>
            )}
          </select>
          {isFair && (
            <button
              className="btn btn-info btn-sm"
              onClick={() => setActiveTab("compare")}
              style={{ background: "var(--secondary)", color: "#fff", border: "none" }}
            >
              🔍 Compare Evidence
            </button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={() => downloadReport("report")}>
            📄 Report PDF
          </button>
          <button className="btn btn-gold btn-sm" onClick={() => downloadReport("certificate")}>
            📜 {certCountry} Certificate
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => downloadReport("verification-bundle")}>
            🔐 Ed25519 Proof (.json)
          </button>
        </div>
      </div>

      {liveToast && (
        <div
          style={{
            background: "#eff6ff",
            borderBottom: "1px solid #bfdbfe",
            color: "#1e3a8a",
            padding: "8px 24px",
            fontSize: "0.8125rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{liveToast}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => setLiveToast(null)} style={{ padding: "2px 6px" }}>✕</button>
        </div>
      )}

      {/* Tabs Bar */}
      <div className="tabs-bar">
        <button
          className={`tab-btn ${activeTab === "evidence" ? "active" : ""}`}
          onClick={() => setActiveTab("evidence")}
        >
          {t("tabEvidence")} ({evidence.length})
        </button>
        {isFair && (
          <button
            className={`tab-btn ${activeTab === "contradictions" ? "active" : ""}`}
            onClick={() => setActiveTab("contradictions")}
          >
            {t("tabContradictions")} ({contradictions.length})
          </button>
        )}
        <button
          className={`tab-btn ${activeTab === "leads" ? "active" : ""}`}
          onClick={() => setActiveTab("leads")}
        >
          {t("tabLeads")} {pendingLeadsCount > 0 && `(${pendingLeadsCount})`}
        </button>
        <button
          className={`tab-btn ${activeTab === "timeline" ? "active" : ""}`}
          onClick={() => setActiveTab("timeline")}
        >
          {t("tabTimeline")}
        </button>
        {isFair && (
          <button
            className={`tab-btn ${activeTab === "compare" ? "active" : ""}`}
            onClick={() => setActiveTab("compare")}
          >
            🔍 {t("tabCompare")}
          </button>
        )}
        <button
          className={`tab-btn ${activeTab === "ai-analysis" ? "active" : ""}`}
          onClick={() => setActiveTab("ai-analysis")}
        >
          🤖 {t("tabAiAnalysis")} ({evidence.filter((e) => e.processed).length})
        </button>
        <button
          className={`tab-btn ${activeTab === "graph" ? "active" : ""}`}
          onClick={() => setActiveTab("graph")}
        >
          {t("tabGraph")}
        </button>
        <button
          className={`tab-btn ${activeTab === "governance" ? "active" : ""}`}
          onClick={() => setActiveTab("governance")}
        >
          ⚖️ {t("tabGovernance")} {pendingCosignCount > 0 && `(${pendingCosignCount})`}
        </button>
        <button
          className={`tab-btn ${activeTab === "custody" ? "active" : ""}`}
          onClick={() => setActiveTab("custody")}
        >
          🔗 {t("tabCustody")}
        </button>
      </div>

      <div className="page-body">
        <div className="workspace-grid">
          <div>
            {/* Blind Dual Submission Status (if FAIR/TRACE/CIVIC) */}
            {isFair && disputeCodes.length > 0 && (
              <div className="card card-gold-accent" style={{ marginBottom: "20px" }}>
                <div style={{ fontWeight: 700, color: "var(--primary)", fontSize: "0.9375rem", marginBottom: "8px" }}>
                  Blind Dual Submission Status
                </div>
                <div className="detail-meta-grid" style={{ marginBottom: "8px" }}>
                  {disputeCodes.map((dc) => (
                    <div key={dc.role} style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                        <span style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)" }}>
                          {dc.role}
                        </span>
                        <span className={`badge ${dc.submitted ? "badge-success" : "badge-warning"}`}>
                          {dc.submitted ? "✓ SUBMITTED" : "AWAITING CODE SUBMISSION"}
                        </span>
                      </div>
                      <div className="mono" style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--primary)" }}>
                        {dc.code}
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--gray-600)" }}>
                  Neither party can see the opposite party&apos;s submissions. Isolation is enforced at the database query layer.
                </div>
              </div>
            )}

            {/* Intelligence Pipeline & Ingestion Bar */}
            <div className="card" style={{ padding: "16px 20px", marginBottom: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <div>
                  <div style={{ fontWeight: 700, color: "var(--primary)", fontSize: "0.9375rem" }}>
                    AI Intelligence &amp; Evidence Ingestion Pipeline
                  </div>
                  <div style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
                    <strong>{unanalyzedCount}</strong> evidence artifact{unanalyzedCount !== 1 ? "s" : ""} awaiting forensic analysis
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <input
                    className="input"
                    value={uploadTimezone}
                    onChange={(e) => setUploadTimezone(e.target.value)}
                    title="Source IANA Timezone for uploaded file"
                    placeholder="Source TZ (e.g. Asia/Singapore)"
                    style={{ width: "145px", fontSize: "0.75rem", padding: "6px 8px" }}
                  />
                  <input
                    type="datetime-local"
                    className="input"
                    value={uploadClaimedAt}
                    onChange={(e) => setUploadClaimedAt(e.target.value)}
                    title="Optional claimed event timestamp"
                    style={{ width: "175px", fontSize: "0.75rem", padding: "5px 8px" }}
                  />
                  {isFair && (
                    <select
                      className="input"
                      value={uploadRole}
                      onChange={(e) => setUploadRole(e.target.value)}
                      style={{ width: "145px", fontSize: "0.75rem", padding: "6px 8px" }}
                    >
                      <option value="">Unassigned / Officer</option>
                      <option value="complainant">From Complainant</option>
                      <option value="respondent">From Respondent</option>
                    </select>
                  )}
                  <input
                    type="file"
                    ref={fileInputRef}
                    style={{ display: "none" }}
                    onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0])}
                  />
                  <input
                    type="file"
                    accept=".zip,application/zip"
                    ref={zipInputRef}
                    style={{ display: "none" }}
                    onChange={(e) => e.target.files?.[0] && importForensicZip(e.target.files[0])}
                  />
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={uploadingFile || uploadingZip}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingFile ? "Hashing..." : "+ Add File"}
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={uploadingFile || uploadingZip}
                    onClick={() => zipInputRef.current?.click()}
                  >
                    {uploadingZip ? "Importing ZIP..." : "📦 Import Forensic ZIP"}
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={pipelineRunning || unanalyzedCount === 0}
                    onClick={runPipeline}
                  >
                    {pipelineRunning ? "Processing Pipeline..." : "Run Analysis Pipeline →"}
                  </button>
                </div>
              </div>

              {uploadNotice && (
                <div className={`alert alert-${uploadNotice.kind}`} style={{ marginTop: "12px", marginBottom: 0, fontSize: "0.8125rem" }}>
                  <div>{uploadNotice.text}</div>
                  {uploadNotice.files && uploadNotice.files.length > 0 && (
                    <div style={{ marginTop: "8px", maxHeight: "120px", overflowY: "auto" }}>
                      {uploadNotice.files.slice(0, 15).map((f, idx: number) => (
                        <div key={idx} className="mono" style={{ fontSize: "0.7rem" }}>
                          • {f.filename} — {String(f.sha256 || "").slice(0, 24)}...
                        </div>
                      ))}
                      {uploadNotice.files.length > 15 && (
                        <div style={{ fontSize: "0.7rem", marginTop: "4px" }}>
                          +{uploadNotice.files.length - 15} more files ingested.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* TAB: Evidence Grid */}
            {activeTab === "evidence" && (
              <div className="card">
                <div className="card-header">
                  <h2>Secured Evidence Artifacts ({evidence.length})</h2>
                  <span className="badge badge-gold">Two-Score Verification</span>
                </div>
                {evidence.length === 0 ? (
                  <p style={{ color: "var(--gray-500)", padding: "20px" }}>No evidence artifacts attached to this case.</p>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "16px" }}>
                    {evidence.map((e) => (
                      <EvidenceTile key={e.id} e={e} onRevealed={fetchCaseData} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: Contradiction Board */}
            {activeTab === "contradictions" && isFair && (
              <ContradictionBoard contradictions={contradictions} onJudged={fetchCaseData} />
            )}

            {/* TAB: Lead Decision Queue */}
            {activeTab === "leads" && (
              <div className="card">
                <div className="card-header">
                  <h2>Human Decision Gate — Lead Queue ({leads.length})</h2>
                  <span className="badge badge-neutral">Required Human Oversight</span>
                </div>

                <div className="alert alert-info" style={{ fontSize: "0.75rem", padding: "8px 12px", marginBottom: "16px" }}>
                  <strong>Statutory Constraint:</strong> No AI code path may confirm a lead. Confirmation requires explicit authenticated investigator action.
                </div>

                {leads.length === 0 ? (
                  <p style={{ color: "var(--gray-500)", padding: "20px" }}>No leads generated. Run the intelligence pipeline on evidence files.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {leads.map((lead) => (
                      <div
                        key={lead.id}
                        style={{
                          background: "var(--gray-50)",
                          border: "var(--border)",
                          borderRadius: "var(--radius-sm)",
                          padding: "14px 16px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                          <span className="badge badge-neutral">{lead.kind?.replace(/_/g, " ")}</span>
                          <span className="mono" style={{ fontSize: "0.75rem", color: "var(--gray-600)" }}>
                            Confidence: {lead.confidence?.toFixed(2)} &plusmn; {lead.confidence_ci?.toFixed(2)}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, color: "var(--gray-900)", marginBottom: "12px", fontSize: "0.875rem" }}>
                          {lead.summary}
                        </div>

                        {lead.status === "proposed" ? (
                          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                            <button className="btn btn-confirm btn-sm" onClick={() => judgeLead(lead.id, "confirm")}>
                              ✓ Confirm Lead
                            </button>
                            <button className="btn btn-reject btn-sm" onClick={() => judgeLead(lead.id, "reject")}>
                              ✕ Reject Lead
                            </button>
                          </div>
                        ) : (
                          <div style={{ textAlign: "right" }}>
                            <span className={`badge ${lead.status === "confirmed" ? "badge-success" : "badge-danger"}`}>
                              {lead.status?.toUpperCase()} BY INVESTIGATOR
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: Behavioral Trajectory + Cross-Border Local-Time Timeline */}
            {activeTab === "timeline" && (
              <div>
                <CrossBorderTimeline timeline={crossBorderTimeline} />
                {conversations.length > 0 && (
                  <div style={{ display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" }}>
                    {conversations.map((c) => (
                      <button
                        key={c.id}
                        className={`btn ${activeConvo?.conversation_id === c.id ? "btn-primary" : "btn-secondary"} btn-sm`}
                        onClick={() => fetchConvoTimeline(c.id)}
                      >
                        {c.participants.join(" ⇄ ")}
                      </button>
                    ))}
                  </div>
                )}
                {activeConvo ? (
                  <EscalationTimeline conversation={activeConvo} />
                ) : (
                  <div className="card" style={{ textAlign: "center", padding: "28px 20px", color: "var(--gray-500)" }}>
                    Select a conversation thread above (if available) to chart per-message behavioural escalation trajectory.
                  </div>
                )}
              </div>
            )}

            {/* TAB: AI Analysis */}
            {activeTab === "ai-analysis" && (
              <div className="card">
                <div className="card-header">
                  <h2>🤖 AI Analysis Results</h2>
                  <span className="badge badge-info">{evidence.filter((e) => e.processed).length} Analyzed</span>
                </div>

                {evidence.filter((e) => e.processed).length === 0 ? (
                  <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--gray-500)" }}>
                    <div style={{ fontSize: "2rem", marginBottom: "8px" }}>⏳</div>
                    No evidence has been processed by the AI pipeline yet.<br />
                    Upload evidence and click <strong>&quot;Run Analysis Pipeline&quot;</strong> above.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    {evidence.filter((e) => e.processed).map((e) => (
                      <div key={e.id} style={{
                        background: "var(--gray-50)", border: "var(--border)",
                        borderRadius: "var(--radius-sm)", padding: "16px 20px"
                      }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ fontSize: "1.25rem" }}>
                              {e.mime_type?.startsWith("image") ? "🖼️" : e.mime_type?.startsWith("video") ? "🎬" : e.mime_type?.startsWith("text") ? "💬" : "📄"}
                            </span>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: "0.9375rem", color: "var(--gray-900)" }}>{e.filename}</div>
                              <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--gray-500)" }}>SHA-256: {e.sha256?.slice(0, 24)}...</div>
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                            {e.submitter_role && (
                              <span className={`badge ${e.submitter_role === "complainant" ? "badge-info" : "badge-gold"}`}>
                                {e.submitter_role.toUpperCase()}
                              </span>
                            )}
                            {e.relevance != null && (
                              <span style={{
                                fontSize: "0.6875rem", fontWeight: 900,
                                background: e.relevance >= 0.7 ? "var(--success)" : e.relevance >= 0.4 ? "var(--warning)" : "var(--gray-400)",
                                color: "#fff", padding: "3px 8px", borderRadius: "4px"
                              }}>
                                Relevance: {(e.relevance * 100).toFixed(0)}%
                              </span>
                            )}
                          </div>
                        </div>

                        {e.description && (
                          <div style={{ marginBottom: "10px", background: "var(--info-bg)", border: "1px solid var(--info-border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                            <div style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--info)", marginBottom: "4px" }}>AI Description</div>
                            <div style={{ fontSize: "0.8125rem", color: "var(--gray-900)", lineHeight: 1.5 }}>{e.description}</div>
                          </div>
                        )}

                        {e.ocr_text && (
                          <div style={{ marginBottom: "10px", background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                            <div style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)", marginBottom: "4px" }}>OCR Extracted Text</div>
                            <div className="mono" style={{ fontSize: "0.75rem", color: "var(--gray-800)", whiteSpace: "pre-wrap", maxHeight: "120px", overflow: "auto" }}>
                              {e.ocr_text}
                            </div>
                          </div>
                        )}

                        {e.exif && Object.keys(e.exif).length > 0 && (
                          <div style={{ marginBottom: "10px", background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                            <div style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--gray-600)", marginBottom: "6px" }}>Embedded Metadata (EXIF)</div>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "4px 16px" }}>
                              {Object.entries(e.exif).slice(0, 10).map(([key, val]) => (
                                <div key={key} style={{ fontSize: "0.6875rem" }}>
                                  <span style={{ color: "var(--gray-500)" }}>{key}:</span>{" "}
                                  <span style={{ color: "var(--gray-900)", fontWeight: 600 }}>{String(val).slice(0, 40)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {(e.ela_heatmap_data_url || (e.editor_tags || []).length > 0 || e.resolution_profile?.width) && (
                          <div style={{ marginBottom: "10px", background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                            <div style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--primary)", marginBottom: "6px" }}>
                              🔬 Forensic Authenticity Signals (Pillow ELA + Editor EXIF + Resolution)
                            </div>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
                              {(e.editor_tags || []).map((tag: string) => (
                                <span key={tag} className="badge badge-danger">🎨 Editor Signature: {tag}</span>
                              ))}
                              {e.resolution_profile?.width && (
                                <span className={`badge ${e.resolution_profile.resolution_mismatch ? "badge-warning" : "badge-neutral"}`}>
                                  📐 {e.resolution_profile.width}×{e.resolution_profile.height}px ({e.resolution_profile.aspect_ratio}:1)
                                  {e.resolution_profile.resolution_mismatch ? " — Non-Standard Crop/Aspect" : ""}
                                </span>
                              )}
                              {e.source_timezone && (
                                <span className="badge badge-neutral">🕒 Source TZ: {e.source_timezone}</span>
                              )}
                            </div>
                            {e.ela_heatmap_data_url && (
                              <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", flexWrap: "wrap" }}>
                                <img
                                  src={e.ela_heatmap_data_url}
                                  alt={`ELA Heatmap ${e.filename}`}
                                  style={{ maxWidth: "260px", borderRadius: "4px", border: "1px solid var(--gray-300)" }}
                                />
                                <div style={{ flex: 1, minWidth: "200px", fontSize: "0.75rem" }}>
                                  {e.ela_stats && (
                                    <div className="mono" style={{ marginBottom: "6px", color: "var(--gray-700)" }}>
                                      Max Diff: {e.ela_stats.max_diff} | Mean: {e.ela_stats.mean_diff} | P95: {e.ela_stats.p95_diff} | Hotspots: {(e.ela_stats.hotspot_ratio * 100).toFixed(1)}%
                                    </div>
                                  )}
                                  {e.ela_stats?.caveat && (
                                    <div style={{ fontStyle: "italic", color: "var(--gray-600)", lineHeight: 1.4 }}>
                                      <strong>Caveat:</strong> {e.ela_stats.caveat}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {e.forensics?.deepfake_signal && (
                          <div style={{ marginBottom: "10px", background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", flexWrap: "wrap", gap: "6px" }}>
                              <span style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--primary)" }}>
                                🧠 Deepfake &amp; AI-Image Indicator (Signal — Not a Verdict)
                              </span>
                              <span className={`badge ${e.forensics.deepfake_signal.signal_level === "elevated" ? "badge-danger" : e.forensics.deepfake_signal.signal_level === "none" ? "badge-success" : "badge-warning"}`}>
                                Signal Level: {(e.forensics.deepfake_signal.signal_level || "none").toUpperCase()}
                              </span>
                            </div>
                            {(e.forensics.deepfake_signal.signals_observed || []).length > 0 ? (
                              <ul style={{ margin: "0 0 6px", paddingLeft: "18px", fontSize: "0.75rem", color: "var(--gray-800)" }}>
                                {e.forensics.deepfake_signal.signals_observed?.map((s, idx) => (
                                  <li key={idx}>{s}</li>
                                ))}
                              </ul>
                            ) : (
                              <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", marginBottom: "6px" }}>
                                No generative AI metadata or strong spectral grid anomalies detected.
                              </div>
                            )}
                            {e.forensics.deepfake_signal.caveat && (
                              <div style={{ fontSize: "0.7rem", fontStyle: "italic", color: "var(--gray-600)" }}>
                                <strong>Caveat:</strong> {e.forensics.deepfake_signal.caveat}
                              </div>
                            )}
                          </div>
                        )}

                        {e.forensics?.document && (
                          <div style={{ marginBottom: "10px", background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                            <div style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--primary)", marginBottom: "6px" }}>
                              📄 Document Forensics ({(e.forensics.document.format || "doc").toUpperCase()} — Metadata · Edit History · Fonts)
                            </div>
                            {e.forensics.document.metadata && Object.keys(e.forensics.document.metadata).length > 0 && (
                              <div style={{ fontSize: "0.72rem", color: "var(--gray-700)", marginBottom: "6px" }}>
                                <strong>Metadata:</strong>{" "}
                                {Object.entries(e.forensics.document.metadata).slice(0, 6).map(([k, v]) => `${k}=${v}`).join(" · ")}
                              </div>
                            )}
                            {e.forensics.document.edit_history && (
                              <div className="mono" style={{ fontSize: "0.7rem", color: "var(--gray-700)", marginBottom: "6px" }}>
                                Edit History: {JSON.stringify(e.forensics.document.edit_history)}
                              </div>
                            )}
                            {(e.forensics.document.fonts?.anomalies || []).length > 0 ? (
                              <div style={{ fontSize: "0.74rem", color: "var(--danger)", fontWeight: 600 }}>
                                ⚠ Font Anomalies: {e.forensics.document.fonts?.anomalies?.join(" ")}
                              </div>
                            ) : (
                              <div style={{ fontSize: "0.72rem", color: "var(--gray-600)" }}>
                                Fonts observed: {(e.forensics.document.fonts?.distinct_families || e.forensics.document.fonts?.inline_fonts || []).join(", ") || "Standard"}
                              </div>
                            )}
                          </div>
                        )}

                        {e.forensics?.audio && (
                          <div style={{ marginBottom: "10px", background: "var(--white)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px", marginBottom: "6px" }}>
                              <span style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--primary)" }}>
                                🎙️ Voice &amp; Audio Evidence ({(e.forensics.audio.format || "audio").toUpperCase()})
                              </span>
                              <span className="badge badge-info">
                                {e.forensics.audio.transcription_provider || e.forensics.audio.transcription_status || "Hashed"}
                              </span>
                            </div>
                            <div className="mono" style={{ fontSize: "0.7rem", color: "var(--gray-600)", marginBottom: "6px" }}>
                              {e.forensics.audio.duration_sec ? `Duration: ${e.forensics.audio.duration_sec}s` : "Duration: N/A"}
                              {e.forensics.audio.sample_rate_hz ? ` · Sample Rate: ${e.forensics.audio.sample_rate_hz} Hz` : ""}
                              {e.forensics.audio.channels ? ` · Channels: ${e.forensics.audio.channels}` : ""}
                            </div>
                            {e.forensics.audio.transcript && (
                              <div style={{ background: "var(--gray-50)", border: "var(--border)", padding: "8px 10px", borderRadius: "4px", fontSize: "0.78rem", marginBottom: "6px" }}>
                                <strong>Transcript:</strong> {e.forensics.audio.transcript}
                              </div>
                            )}
                            {e.forensics.audio.caveat && (
                              <div style={{ fontSize: "0.7rem", fontStyle: "italic", color: "var(--gray-600)" }}>
                                <strong>Caveat:</strong> {e.forensics.audio.caveat}
                              </div>
                            )}
                          </div>
                        )}

                        {(e.authenticity_indicators || []).length > 0 && (
                          <div style={{ background: "var(--warning-bg)", border: "1px solid var(--warning-border)", borderRadius: "var(--radius-sm)", padding: "10px 14px" }}>
                            <div style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", color: "var(--warning)", marginBottom: "6px" }}>
                              ⚠ Authenticity Indicators ({(e.authenticity_indicators || []).length})
                            </div>
                            {(e.authenticity_indicators || []).map((ind, idx: number) => (
                              <div key={idx} style={{ fontSize: "0.75rem", marginBottom: "4px" }}>
                                <strong style={{ color: "var(--gray-900)" }}>• {ind.detail}</strong>
                                <div style={{ fontStyle: "italic", color: "var(--gray-500)", fontSize: "0.6875rem" }}>
                                  Caveat: {ind.caveat}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: Graph */}
            {activeTab === "graph" && <KnowledgeGraph graphData={graph} />}

            {/* TAB: Governance / Co-Sign */}
            {activeTab === "governance" && (
              <GovernancePanel
                caseId={params.id}
                requests={cosignRequests}
                evidence={evidence}
                onUpdated={fetchCaseData}
                labels={{
                  govTitle: t("govTitle"),
                  govSub: t("govSub"),
                }}
              />
            )}

            {/* TAB: Custody Ledger */}
            {activeTab === "custody" && (
              <CustodyLedger
                entries={custodyEntries}
                loading={custodyLoading}
                error={custodyError}
              />
            )}

            {/* TAB: Evidence Comparison (FAIR/TRACE/CIVIC cases) */}
            {activeTab === "compare" && isFair && (() => {
              const complainantEvidence = evidence.filter((e) => e.submitter_role === "complainant");
              const respondentEvidence = evidence.filter((e) => e.submitter_role === "respondent");
              const complainantHashes = new Set(complainantEvidence.map((e) => e.sha256));
              const respondentHashes = new Set(respondentEvidence.map((e) => e.sha256));

              return (
                <div>
                  <div className="card" style={{ marginBottom: "20px" }}>
                    <div className="card-header">
                      <h3>🔍 Evidence Comparison Report — Complainant vs Respondent</h3>
                    </div>
                    <div style={{ padding: "16px 20px" }}>
                      <div className="detail-meta-grid" style={{ marginBottom: "20px", gap: "20px" }}>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
                            <span className="badge badge-info">COMPLAINANT</span>
                            <span style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>{complainantEvidence.length} file(s)</span>
                          </div>
                          {complainantEvidence.length === 0 ? (
                            <div style={{ padding: "16px", background: "var(--gray-50)", borderRadius: "var(--radius-sm)", color: "var(--gray-500)", fontSize: "0.8125rem", textAlign: "center" }}>
                              No complainant evidence submitted yet
                            </div>
                          ) : complainantEvidence.map((e) => {
                            const matchedByRespondent = respondentHashes.has(e.sha256);
                            return (
                              <div key={e.id} style={{
                                padding: "10px 14px", border: "1px solid",
                                borderColor: matchedByRespondent ? "var(--success-border)" : "var(--gray-200)",
                                background: matchedByRespondent ? "var(--success-bg)" : "var(--white)",
                                borderRadius: "var(--radius-sm)", marginBottom: "8px"
                              }}>
                                <div style={{ fontWeight: 700, fontSize: "0.875rem", color: "var(--gray-900)", marginBottom: "2px" }}>{e.filename}</div>
                                <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--gray-600)" }}>{e.sha256?.slice(0, 32)}...</div>
                                {matchedByRespondent && (
                                  <div style={{ fontSize: "0.6875rem", color: "var(--success)", fontWeight: 700, marginTop: "4px" }}>
                                    ⚠ Same hash as respondent file — possible shared origin
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
                            <span className="badge badge-gold">RESPONDENT</span>
                            <span style={{ fontSize: "0.75rem", color: "var(--gray-500)" }}>{respondentEvidence.length} file(s)</span>
                          </div>
                          {respondentEvidence.length === 0 ? (
                            <div style={{ padding: "16px", background: "var(--gray-50)", borderRadius: "var(--radius-sm)", color: "var(--gray-500)", fontSize: "0.8125rem", textAlign: "center" }}>
                              No respondent evidence submitted yet
                            </div>
                          ) : respondentEvidence.map((e) => {
                            const matchedByComplainant = complainantHashes.has(e.sha256);
                            return (
                              <div key={e.id} style={{
                                padding: "10px 14px", border: "1px solid",
                                borderColor: matchedByComplainant ? "var(--success-border)" : "var(--gray-200)",
                                background: matchedByComplainant ? "var(--success-bg)" : "var(--white)",
                                borderRadius: "var(--radius-sm)", marginBottom: "8px"
                              }}>
                                <div style={{ fontWeight: 700, fontSize: "0.875rem", color: "var(--gray-900)", marginBottom: "2px" }}>{e.filename}</div>
                                <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--gray-600)" }}>{e.sha256?.slice(0, 32)}...</div>
                                {matchedByComplainant && (
                                  <div style={{ fontSize: "0.6875rem", color: "var(--success)", fontWeight: 700, marginTop: "4px" }}>
                                    ⚠ Same hash as complainant file — possible shared origin
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div style={{ background: "var(--info-bg)", border: "1px solid var(--info-border)", borderRadius: "var(--radius-sm)", padding: "12px 16px", fontSize: "0.8125rem" }}>
                        <strong>Comparison Result:</strong>{" "}
                        {complainantEvidence.length === 0 || respondentEvidence.length === 0
                          ? "Waiting for both parties to submit evidence."
                          : (() => {
                              const matches = Array.from(complainantHashes).filter((h) => respondentHashes.has(h as string)).length;
                              return matches > 0
                                ? `${matches} file(s) share the same SHA-256 hash — these files are cryptographically identical and may represent shared evidence or tampered copies.`
                                : "No matching hashes found — both sides submitted unique files. Download the Case Report PDF for the full forensic analysis.";
                            })()}
                      </div>

                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ marginTop: "14px" }}
                        onClick={() => downloadReport("report")}
                      >
                        📄 Download Full Case Report PDF
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Right Column: Pairing, TRACE FX Converter & Impact Ledger */}
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <PairPanel caseId={params.id} />

            <CrossBorderPanel
              caseId={params.id}
              homeCountry={caseData.jurisdiction_code || "GLOBAL"}
              sharedWith={caseData.shared_with || []}
              onReferred={fetchCaseData}
            />

            {(modKey === "trace" || modKey === "civic" || isFair) && (
              <FxConverterCard defaultTarget="SGD" />
            )}

            {/* Impact Ledger Panel */}
            <div className="card">
              <div className="card-header">
                <h3>⚖️ Impact Ledger</h3>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "0.8125rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "var(--border)", paddingBottom: "6px" }}>
                  <span style={{ color: "var(--gray-600)" }}>Artifacts Processed:</span>
                  <strong>{impact?.artifacts_processed || 0}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "var(--border)", paddingBottom: "6px" }}>
                  <span style={{ color: "var(--gray-600)" }}>Human Views:</span>
                  <strong>{impact?.artifacts_viewed || 0} views</strong>
                </div>
                <div style={{ background: "var(--success-bg)", border: "1px solid var(--success-border)", padding: "10px 12px", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ color: "var(--success)", fontWeight: 700, fontSize: "0.75rem" }}>EXPOSURE AVOIDED:</div>
                  <div style={{ fontSize: "1.25rem", fontWeight: 900, color: "var(--success)" }}>
                    {impact?.exposure_avoided_pct || 0}%
                  </div>
                </div>
                {impact?.note && (
                  <div style={{ fontSize: "0.6875rem", color: "var(--gray-500)", fontStyle: "italic" }}>
                    {impact.note}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
