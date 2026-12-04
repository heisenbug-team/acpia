"use client";
import { useEffect, useState } from "react";
import { API_BASE, formatDualTimestamp } from "@/lib/global";
import { getAuthHeaders } from "@/lib/auth";

interface Indicator {
  kind: string;
  detail: string;
  caveat: string;
  severity: string;
}

export interface Evidence {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  integrity_ok: boolean;
  relevance?: number | null;
  revealed_count: number;
  processed?: boolean;
  description?: string | null;
  ocr_text?: string | null;
  exif?: Record<string, unknown>;
  submitter_role?: string | null;
  source_timezone?: string | null;
  claimed_at?: string | null;
  authenticity_indicators?: Indicator[];
  ela_heatmap_data_url?: string | null;
  ela_stats?: {
    max_diff: number;
    mean_diff: number;
    p95_diff: number;
    hotspot_ratio: number;
    caveat: string;
  } | null;
  editor_tags?: string[];
  resolution_profile?: {
    width?: number | null;
    height?: number | null;
    aspect_ratio?: number | null;
    closest_standard?: string | null;
    resolution_mismatch?: boolean;
    reason?: string | null;
  };
  forensics?: {
    deepfake_signal?: {
      signal_level?: string;
      signals_observed?: string[];
      ai_metadata_markers?: string[];
      spectral_metrics?: Record<string, number>;
      is_verdict?: boolean;
      caveat?: string;
    };
    document?: {
      format?: string;
      pages?: number;
      metadata?: Record<string, string>;
      suspicious_tools?: string[];
      edit_history?: Record<string, unknown>;
      fonts?: {
        distinct_families?: string[];
        declared_fonts?: string[];
        inline_fonts?: string[];
        duplicate_subset_fonts?: Array<{ family: string; subsets: string[] }>;
        hidden_text_runs?: number;
        anomalies?: string[];
      };
    };
    audio?: {
      format?: string;
      duration_sec?: number | null;
      sample_rate_hz?: number | null;
      channels?: number | null;
      editor_or_synth_tags?: string[];
      transcription_status?: string;
      transcription_provider?: string | null;
      transcript?: string;
      caveat?: string;
    };
  };
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v.length > 0)) rows.push(row);
  }
  return rows;
}

export function EvidenceTile({ e, onRevealed }: { e: Evidence; onRevealed: () => void }) {
  const [showEla, setShowEla] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [storagePath, setStoragePath] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return sessionStorage.getItem(`veritas_revealed_${e.id}`);
  });
  const [viewerOpen, setViewerOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);

  const indicators = e.authenticity_indicators || [];
  const exifKeys = Object.keys(e.exif || {});
  const editorTags = e.editor_tags || [];
  const resProf = e.resolution_profile || {};
  const hasForensics = Boolean(e.ela_heatmap_data_url || editorTags.length > 0 || resProf.width);
  const hasAiResults =
    e.processed && (e.description || e.ocr_text || e.relevance != null || exifKeys.length > 0 || hasForensics);
  const claimedDual = e.claimed_at ? formatDualTimestamp(e.claimed_at) : null;

  const lowerName = (e.filename || "").toLowerCase();
  const isImage = (e.mime_type || "").startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(lowerName);
  const isAudio = (e.mime_type || "").startsWith("audio/") || /\.(wav|mp3|m4a|ogg|opus|webm|aac|flac)$/i.test(lowerName);
  const isJson = e.mime_type === "application/json" || lowerName.endsWith(".json");
  const isCsv = e.mime_type === "text/csv" || e.mime_type === "application/csv" || lowerName.endsWith(".csv");
  const isText =
    (e.mime_type || "").startsWith("text/") ||
    e.mime_type === "message/rfc822" ||
    lowerName.endsWith(".txt") ||
    lowerName.endsWith(".eml") ||
    lowerName.endsWith(".log");

  const isHttpUrl = Boolean(storagePath && /^https?:\/\//i.test(storagePath));
  const isLocalScheme = Boolean(storagePath && storagePath.startsWith("local://"));

  const loadTextPreview = async (url: string) => {
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`Failed to fetch artifact preview (${resp.status})`);
      const txt = await resp.text();
      setPreviewText(txt.slice(0, 150_000));
    } catch (err: unknown) {
      setPreviewError(err instanceof Error ? err.message : "Could not load artifact text preview.");
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    if (viewerOpen && isHttpUrl && storagePath && (isText || isCsv || isJson) && previewText === null && !previewLoading) {
      loadTextPreview(storagePath);
    }
  }, [viewerOpen, isHttpUrl, storagePath, isText, isCsv, isJson, previewText, previewLoading]);

  const reveal = async (openModalAfter = true) => {
    setRevealing(true);
    setRevealError(null);
    setPreviewError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/evidence/${e.id}/reveal`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || `Access denied or failed (${res.status})`);
      }
      const returnedPath = typeof body.storage_path === "string" ? body.storage_path : "";
      setStoragePath(returnedPath);
      try {
        sessionStorage.setItem(`veritas_revealed_${e.id}`, returnedPath);
      } catch {
        // ignore quota errors
      }
      setPreviewText(null);
      if (openModalAfter) {
        setViewerOpen(true);
      }
      onRevealed();
    } catch (err: unknown) {
      setRevealError(err instanceof Error ? err.message : "Failed to reveal evidence artifact.");
    } finally {
      setRevealing(false);
    }
  };

  const openViewer = () => {
    if (storagePath !== null) {
      setViewerOpen(true);
    } else {
      reveal(true);
    }
  };

  const renderModalPreview = () => {
    if (previewLoading) {
      return <p style={{ color: "var(--gray-500)", padding: "20px 0" }}>Loading artifact payload...</p>;
    }
    if (previewError) {
      return <div className="alert alert-danger">{previewError}</div>;
    }
    if (storagePath === "") {
      return (
        <div className="alert alert-info" style={{ marginBottom: 0 }}>
          <strong>Hash-Only Zero-Storage Artifact</strong>
          <div style={{ marginTop: "4px", fontSize: "0.8125rem" }}>
            This artifact was sealed via browser SHA-256 without uploading its raw payload to cloud storage.
            Upload the physical file via <strong>+ Add File</strong> (matching SHA-256{" "}
            <code>{e.sha256.slice(0, 16)}...</code>) to enable payload preview.
          </div>
        </div>
      );
    }
    if (isLocalScheme) {
      return (
        <div className="alert alert-warning" style={{ marginBottom: 0 }}>
          <strong>Private Development Storage Artifact</strong>
          <div style={{ marginTop: "4px", fontSize: "0.8125rem" }}>
            This artifact was stored in the backend&apos;s private fallback store and is not directly exposed over a public URL.
          </div>
        </div>
      );
    }
    if (!isHttpUrl || !storagePath) {
      return (
        <div className="alert alert-warning" style={{ marginBottom: 0 }}>
          Artifact storage location is unavailable. Click <strong>Re-log Reveal &amp; Refresh</strong> below to re-fetch from the server.
        </div>
      );
    }

    if (isImage) {
      return (
        <div style={{ textAlign: "center", background: "var(--gray-50)", padding: "12px", borderRadius: "var(--radius-sm)", border: "var(--border)" }}>
          <img
            src={storagePath}
            alt={e.filename}
            style={{ maxWidth: "100%", maxHeight: "60vh", objectFit: "contain", borderRadius: "4px" }}
          />
        </div>
      );
    }

    if (isAudio) {
      return (
        <div style={{ background: "var(--gray-50)", padding: "16px", borderRadius: "var(--radius-sm)", border: "var(--border)" }}>
          <audio controls src={storagePath} style={{ width: "100%", marginBottom: "10px" }} />
          {e.forensics?.audio?.transcript && (
            <div style={{ fontSize: "0.78rem", color: "var(--gray-800)", background: "var(--white)", padding: "10px", borderRadius: "4px", border: "var(--border)" }}>
              <strong>Transcript ({e.forensics.audio.transcription_provider || "Speech Model"}):</strong>
              <div style={{ marginTop: "4px", whiteSpace: "pre-wrap" }}>{e.forensics.audio.transcript}</div>
            </div>
          )}
        </div>
      );
    }

    if (isJson && previewText !== null) {
      let formatted = previewText;
      try {
        formatted = JSON.stringify(JSON.parse(previewText), null, 2);
      } catch {
        // leave raw if truncated or invalid JSON
      }
      return (
        <pre
          className="mono"
          style={{
            background: "var(--gray-50)",
            border: "var(--border)",
            borderRadius: "var(--radius-sm)",
            padding: "12px",
            fontSize: "0.75rem",
            maxHeight: "55vh",
            overflow: "auto",
            whiteSpace: "pre-wrap",
          }}
        >
          {formatted}
        </pre>
      );
    }

    if (isCsv && previewText !== null) {
      const rows = parseCsvRows(previewText);
      const headers = rows[0] || [];
      const dataRows = rows.slice(1, 101);
      return (
        <div className="table-container" style={{ maxHeight: "55vh", overflow: "auto" }}>
          <table className="data-table" style={{ fontSize: "0.75rem" }}>
            <thead>
              <tr>
                {headers.map((h, i) => (
                  <th key={i}>{h || `Col ${i + 1}`}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dataRows.map((r, rIdx) => (
                <tr key={rIdx} style={{ cursor: "default" }}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx}>{r[cIdx] ?? ""}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 101 && (
            <div style={{ padding: "8px 12px", fontSize: "0.72rem", color: "var(--gray-500)" }}>
              Showing first 100 of {rows.length - 1} rows.
            </div>
          )}
        </div>
      );
    }

    if (isText && previewText !== null) {
      return (
        <pre
          className="mono"
          style={{
            background: "var(--gray-50)",
            border: "var(--border)",
            borderRadius: "var(--radius-sm)",
            padding: "12px",
            fontSize: "0.75rem",
            maxHeight: "55vh",
            overflow: "auto",
            whiteSpace: "pre-wrap",
          }}
        >
          {previewText}
        </pre>
      );
    }

    return (
      <div className="alert alert-info" style={{ marginBottom: 0 }}>
        Binary / document format (<code>{e.mime_type}</code>). Use the secure link below to open or download the artifact.
      </div>
    );
  };

  return (
    <div className="card" style={{ padding: "16px", display: "flex", flexDirection: "column", height: "100%" }}>
      {/* File Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "1.5rem" }}>
            {isImage ? "🖼️" : e.mime_type?.startsWith("video") ? "🎬" : isText || isJson || isCsv ? "💬" : "📄"}
          </span>
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.875rem", color: "var(--gray-900)", wordBreak: "break-all" }}>
              {e.filename}
            </div>
            <div style={{ fontSize: "0.6875rem", color: "var(--gray-500)" }}>
              {e.mime_type || "application/octet-stream"} • {(e.size_bytes / 1024).toFixed(1)} KB
              {e.source_timezone ? ` • TZ: ${e.source_timezone}` : ""}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "4px", flexShrink: 0, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {e.submitter_role && (
            <span className={`badge ${e.submitter_role === "complainant" ? "badge-info" : "badge-gold"}`}>
              {e.submitter_role.toUpperCase()}
            </span>
          )}
          {e.processed && (
            <span className="badge badge-success" style={{ fontSize: "0.5625rem" }}>AI ✓</span>
          )}
        </div>
      </div>

      {/* SHA-256 Digest */}
      <div className="hash" style={{ background: "var(--gray-50)", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "var(--border)", marginBottom: "10px", fontSize: "0.6875rem" }}>
        SHA-256: {e.sha256?.substring(0, 24)}...
        {claimedDual && (
          <div style={{ marginTop: "2px", color: "var(--gray-600)" }}>
            Claimed: {claimedDual.local} ({claimedDual.utc})
          </div>
        )}
      </div>

      {/* Two-Score Model */}
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: e.integrity_ok ? "var(--success-bg)" : "var(--danger-bg)", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: `1px solid ${e.integrity_ok ? "var(--success-border)" : "var(--danger-border)"}` }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--gray-900)" }}>INTEGRITY</span>
          <span style={{ fontSize: "0.6875rem", fontWeight: 900, color: e.integrity_ok ? "var(--success)" : "var(--danger)" }}>
            {e.integrity_ok ? "✓ VERIFIED (UNTOUCHED)" : "✕ FAILED SEAL"}
          </span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: indicators.length > 0 ? "var(--warning-bg)" : "var(--gray-100)", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: `1px solid ${indicators.length > 0 ? "var(--warning-border)" : "var(--gray-200)"}` }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--gray-900)" }}>AUTHENTICITY</span>
          <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: indicators.length > 0 ? "var(--warning)" : "var(--gray-600)" }}>
            {indicators.length > 0 ? `⚠️ ${indicators.length} Indicator(s)` : "None Flagged"}
          </span>
        </div>
      </div>

      {/* Editor Tags + Resolution Profile + Doc/Audio/Deepfake Pills */}
      {(editorTags.length > 0 || resProf.width || e.forensics?.deepfake_signal?.signal_level || e.forensics?.document?.format || e.forensics?.audio?.format) && (
        <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", marginBottom: "10px" }}>
          {editorTags.map((tag) => (
            <span key={tag} className="badge badge-danger" style={{ fontSize: "0.625rem" }}>
              🎨 Editor: {tag}
            </span>
          ))}
          {resProf.width && resProf.height && (
            <span
              className={`badge ${resProf.resolution_mismatch ? "badge-warning" : "badge-neutral"}`}
              style={{ fontSize: "0.625rem" }}
              title={resProf.reason || `Closest standard: ${resProf.closest_standard || "standard"}`}
            >
              📐 {resProf.width}×{resProf.height} ({resProf.aspect_ratio}:1)
              {resProf.resolution_mismatch ? " ⚠ Crop/Non-Std" : ""}
            </span>
          )}
          {e.forensics?.deepfake_signal && e.forensics.deepfake_signal.signal_level && e.forensics.deepfake_signal.signal_level !== "none" && (
            <span
              className={`badge ${e.forensics.deepfake_signal.signal_level === "elevated" ? "badge-danger" : "badge-warning"}`}
              style={{ fontSize: "0.625rem" }}
              title={e.forensics.deepfake_signal.caveat}
            >
              🧠 AI-Image Signal: {e.forensics.deepfake_signal.signal_level.toUpperCase()} (not a verdict)
            </span>
          )}
          {e.forensics?.document?.format && (
            <span className="badge badge-info" style={{ fontSize: "0.625rem" }}>
              📄 {e.forensics.document.format.toUpperCase()} Forensics
              {((e.forensics.document.fonts?.anomalies?.length || 0) > 0) ? " ⚠ Font" : ""}
            </span>
          )}
          {e.forensics?.audio?.format && (
            <span className="badge badge-info" style={{ fontSize: "0.625rem" }}>
              🎙️ Audio ({e.forensics.audio.format.toUpperCase()})
              {e.forensics.audio.duration_sec ? ` · ${e.forensics.audio.duration_sec}s` : ""}
              {e.forensics.audio.transcript ? " · Transcribed" : ""}
            </span>
          )}
        </div>
      )}

      {/* Real Pillow ELA Heatmap Toggle & Preview */}
      {e.ela_heatmap_data_url && (
        <div style={{ marginBottom: "10px", background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "8px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--primary)" }}>
              🔬 Error Level Analysis (ELA)
            </span>
            <button className="btn btn-ghost btn-sm" style={{ padding: "2px 6px", fontSize: "0.6875rem" }} onClick={() => setShowEla(!showEla)}>
              {showEla ? "Hide Heatmap" : "View ELA Heatmap"}
            </button>
          </div>
          {e.ela_stats && (
            <div className="mono" style={{ fontSize: "0.625rem", color: "var(--gray-600)", marginTop: "4px" }}>
              max={e.ela_stats.max_diff} | mean={e.ela_stats.mean_diff} | p95={e.ela_stats.p95_diff} | hotspots={(e.ela_stats.hotspot_ratio * 100).toFixed(1)}%
            </div>
          )}
          {showEla && (
            <div style={{ marginTop: "8px" }}>
              <img
                src={e.ela_heatmap_data_url}
                alt={`ELA heatmap for ${e.filename}`}
                style={{ width: "100%", borderRadius: "4px", border: "1px solid var(--gray-300)" }}
              />
              {e.ela_stats?.caveat && (
                <div style={{ fontSize: "0.625rem", color: "var(--gray-500)", fontStyle: "italic", marginTop: "4px", lineHeight: 1.35 }}>
                  Caveat: {e.ela_stats.caveat}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Authenticity Indicators Breakdown (with Caveat) */}
      {indicators.length > 0 && (
        <div style={{ marginBottom: "10px", display: "flex", flexDirection: "column", gap: "4px" }}>
          {indicators.map((ind, idx) => (
            <div
              key={idx}
              style={{
                background: "var(--gray-50)",
                border: "var(--border)",
                borderLeft: `3px solid ${ind.severity === "high" ? "var(--danger)" : ind.severity === "medium" ? "var(--warning)" : "var(--info)"}`,
                padding: "6px 8px",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.6875rem",
              }}
            >
              <strong style={{ color: "var(--gray-900)" }}>&bull; {ind.detail}</strong>
              <div style={{ fontStyle: "italic", color: "var(--gray-500)", marginTop: "2px" }}>
                Caveat: {ind.caveat}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI Analysis Results */}
      {hasAiResults && (
        <div style={{ marginBottom: "12px", background: "var(--info-bg)", border: "1px solid var(--info-border)", borderRadius: "var(--radius-sm)", padding: "10px 12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
            <span style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--info)" }}>
              🤖 AI Analysis
            </span>
            {e.relevance != null && (
              <span style={{
                fontSize: "0.625rem", fontWeight: 900,
                background: (e.relevance ?? 0) >= 0.7 ? "var(--success)" : (e.relevance ?? 0) >= 0.4 ? "var(--warning)" : "var(--gray-400)",
                color: "#fff", padding: "2px 6px", borderRadius: "3px"
              }}>
                Relevance: {((e.relevance ?? 0) * 100).toFixed(0)}%
              </span>
            )}
          </div>

          {e.description && (
            <div style={{ fontSize: "0.75rem", color: "var(--gray-900)", lineHeight: 1.5, marginBottom: "6px" }}>
              <strong>Description:</strong> {e.description.length > 200 ? e.description.slice(0, 200) + "..." : e.description}
            </div>
          )}

          {e.ocr_text && (
            <div style={{ fontSize: "0.6875rem", color: "var(--gray-700)", background: "var(--white)", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "var(--border)", marginBottom: "6px" }}>
              <strong>Extracted / OCR Text:</strong>
              <div className="mono" style={{ marginTop: "2px", whiteSpace: "pre-wrap", maxHeight: "60px", overflow: "hidden" }}>
                {e.ocr_text.slice(0, 200)}{e.ocr_text.length > 200 ? "..." : ""}
              </div>
            </div>
          )}

          {exifKeys.length > 0 && (
            <div style={{ fontSize: "0.6875rem", color: "var(--gray-600)" }}>
              <strong>Metadata:</strong>{" "}
              {exifKeys.slice(0, 4).map((k) => `${k}: ${String((e.exif as Record<string, unknown>)[k]).slice(0, 20)}`).join(" • ")}
              {exifKeys.length > 4 && ` (+${exifKeys.length - 4} more)`}
            </div>
          )}
        </div>
      )}

      {!e.processed && (
        <div style={{ marginBottom: "12px", background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "8px 10px", fontSize: "0.6875rem", color: "var(--gray-500)", textAlign: "center" }}>
          ⏳ Awaiting AI &amp; forensic analysis pipeline
        </div>
      )}

      {revealError && (
        <div className="alert alert-danger" style={{ fontSize: "0.75rem", padding: "6px 10px", marginBottom: "8px" }}>
          {revealError}
        </div>
      )}

      <div style={{ marginTop: "auto", paddingTop: "8px", borderTop: "var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <span style={{ fontSize: "0.6875rem", color: "var(--gray-500)" }}>
          {e.revealed_count > 0 ? `👁️ Viewed ${e.revealed_count}×` : "🔒 Unrevealed Payload"}
        </span>

        {e.revealed_count === 0 ? (
          <button className="btn btn-secondary btn-sm" onClick={() => reveal(true)} disabled={revealing}>
            {revealing ? "Revealing..." : "Reveal (Logs Access)"}
          </button>
        ) : (
          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <span className="badge badge-neutral">Audited</span>
            <button className="btn btn-primary btn-sm" onClick={openViewer} disabled={revealing}>
              {revealing ? "Loading..." : "View Artifact"}
            </button>
          </div>
        )}
      </div>

      {/* Revealed Artifact Viewer Modal */}
      {viewerOpen && (
        <div className="modal-overlay" onClick={() => setViewerOpen(false)}>
          <div className="modal-content" style={{ width: "820px", maxWidth: "95vw" }} onClick={(ev) => ev.stopPropagation()}>
            <div className="modal-header">
              <div style={{ minWidth: 0 }}>
                <h2 style={{ wordBreak: "break-all" }}>🔍 {e.filename}</h2>
                <div style={{ fontSize: "0.75rem", opacity: 0.85 }}>
                  {e.mime_type} &bull; {(e.size_bytes / 1024).toFixed(1)} KB &bull; Revealed {e.revealed_count}×
                </div>
              </div>
              <button className="btn-signout" onClick={() => setViewerOpen(false)}>✕ Close</button>
            </div>

            <div className="modal-body">
              <div className="hash" style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "8px 12px", marginBottom: "14px", fontSize: "0.72rem" }}>
                <strong>SHA-256:</strong> {e.sha256}
              </div>
              {renderModalPreview()}
            </div>

            <div className="modal-footer">
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => reveal(false)}
                disabled={revealing}
                title="Re-log reveal access and refresh storage reference"
              >
                {revealing ? "Refreshing..." : "↻ Refresh Access (Logs View)"}
              </button>
              {isHttpUrl && storagePath && (
                <a
                  href={storagePath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm"
                >
                  Open Artifact ↗
                </a>
              )}
              <button className="btn btn-secondary btn-sm" onClick={() => setViewerOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
