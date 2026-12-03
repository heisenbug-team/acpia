"use client";
import { useState } from "react";
import { API_BASE, formatDualTimestamp } from "@/lib/global";

interface Indicator {
  kind: string;
  detail: string;
  caveat: string;
  severity: string;
}

interface Evidence {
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
  exif?: Record<string, any>;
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
}

export function EvidenceTile({ e, onRevealed }: { e: Evidence; onRevealed: () => void }) {
  const [showEla, setShowEla] = useState(false);

  const indicators = e.authenticity_indicators || [];
  const exifKeys = Object.keys(e.exif || {});
  const editorTags = e.editor_tags || [];
  const resProf = e.resolution_profile || {};
  const hasForensics = Boolean(e.ela_heatmap_data_url || editorTags.length > 0 || resProf.width);
  const hasAiResults = e.processed && (e.description || e.ocr_text || e.relevance != null || exifKeys.length > 0 || hasForensics);
  const claimedDual = e.claimed_at ? formatDualTimestamp(e.claimed_at) : null;

  const reveal = async () => {
    await fetch(`${API_BASE}/api/v1/evidence/${e.id}/reveal`, {
      method: "POST",
      headers: { Authorization: `Bearer ${localStorage.getItem("acpia_token")}` },
    });
    onRevealed();
  };

  return (
    <div className="card" style={{ padding: "16px", display: "flex", flexDirection: "column", height: "100%" }}>
      {/* File Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "1.5rem" }}>
            {e.mime_type?.startsWith("image") ? "🖼️" : e.mime_type?.startsWith("video") ? "🎬" : e.mime_type?.startsWith("text") || e.filename.endsWith(".json") || e.filename.endsWith(".eml") || e.filename.endsWith(".csv") ? "💬" : "📄"}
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

      {/* Editor Tags + Resolution Profile Pills */}
      {(editorTags.length > 0 || resProf.width) && (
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
              {exifKeys.slice(0, 4).map((k) => `${k}: ${String((e.exif as Record<string, any>)[k]).slice(0, 20)}`).join(" • ")}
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

      <div style={{ marginTop: "auto", paddingTop: "8px", borderTop: "var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: "0.6875rem", color: "var(--gray-500)" }}>
          {e.revealed_count > 0 ? `👁️ Viewed ${e.revealed_count}×` : "🔒 Unrevealed Payload"}
        </span>

        {e.revealed_count === 0 ? (
          <button className="btn btn-secondary btn-sm" onClick={reveal}>
            Reveal (Logs Access)
          </button>
        ) : (
          <span className="badge badge-neutral">Audited</span>
        )}
      </div>
    </div>
  );
}
