"use client";
import { useEffect, useState } from "react";
import { sealFile, formatHash, formatSize, type SealResult } from "@/lib/seal";
import { API_BASE } from "@/lib/global";
import { useGlobal } from "@/app/components/GlobalProvider";

export default function PairPage({ params }: { params: { token: string } }) {
  const { sourceTimezone, t } = useGlobal();
  const [status, setStatus] = useState<"loading" | "ready" | "expired" | "error">("loading");
  const [caseReference, setCaseReference] = useState<string | null>(null);
  const [sealed, setSealed] = useState<SealResult[]>([]);
  const [sealing, setSealing] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/pair/${params.token}`)
      .then((res) => {
        if (res.status === 410) { setStatus("expired"); return null; }
        if (!res.ok) { setStatus("error"); return null; }
        return res.json();
      })
      .then((data) => {
        if (data) { setCaseReference(data.case_reference); setStatus("ready"); }
      })
      .catch(() => setStatus("error"));
  }, [params.token]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setSealing(true);
    setError(null);
    try {
      const batch: SealResult[] = [];
      for (const f of files) {
        batch.push(await sealFile(f, sourceTimezone));
      }
      setSealed((prev) => [...prev, ...batch]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fingerprint file.");
    } finally {
      setSealing(false);
    }
  };

  const send = async () => {
    if (sealed.length === 0) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/pair/${params.token}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          artifacts: sealed.map((s) => ({
            filename: s.filename,
            sha256: s.sha256,
            size_bytes: s.sizeBytes,
            mime_type: s.mimeType,
          })),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Failed to submit hashes.");
      }
      setSentCount((c) => c + sealed.length);
      setSealed([]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Transmission failed.");
    } finally {
      setSending(false);
    }
  };

  if (status === "loading") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-app)", padding: "20px" }}>
        <div className="card" style={{ maxWidth: "420px", textAlign: "center" }}>
          <p>Verifying secure pairing session...</p>
        </div>
      </div>
    );
  }

  if (status === "expired") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-app)", padding: "20px" }}>
        <div className="card" style={{ maxWidth: "420px", textAlign: "center" }}>
          <h2 style={{ color: "var(--danger)", marginBottom: "8px" }}>Pairing Session Expired</h2>
          <p>This QR session has timed out. Please request a new pairing QR code from the investigator.</p>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-app)", padding: "20px" }}>
        <div className="card" style={{ maxWidth: "420px", textAlign: "center" }}>
          <h2 style={{ color: "var(--danger)", marginBottom: "8px" }}>Invalid QR Session</h2>
          <p>Pairing link not found or invalid.</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-app)", display: "flex", flexDirection: "column", alignItems: "center", padding: "32px 16px" }}>
      <div style={{ maxWidth: "480px", width: "100%" }}>
        <div className="card card-gold-accent" style={{ marginBottom: "20px", textAlign: "center" }}>
          <img src="/logo.png" alt="VERITAS Logo" style={{ height: "40px", margin: "0 auto 12px", display: "block" }} />
          <span className="badge badge-gold" style={{ marginBottom: "8px" }}>Direct Device Sealing</span>
          <h1 style={{ fontSize: "1.35rem", color: "var(--primary)", marginBottom: "4px" }}>
            {caseReference}
          </h1>
          <p style={{ fontSize: "0.8125rem", margin: 0 }}>
            {t("zeroStorageNote")}
          </p>
        </div>

        <div className="card" style={{ marginBottom: "20px" }}>
          <div
            onClick={() => document.getElementById("pair-file-input")?.click()}
            style={{
              border: "2px dashed var(--secondary)",
              borderRadius: "var(--radius-sm)",
              padding: "32px 16px",
              textAlign: "center",
              cursor: "pointer",
              background: "var(--secondary-light)",
            }}
          >
            <input
              id="pair-file-input"
              type="file"
              multiple
              style={{ display: "none" }}
              onChange={(e) => e.target.files?.length && handleFiles(e.target.files)}
            />
            <div style={{ fontSize: "2rem", marginBottom: "8px" }}>📱</div>
            <div style={{ fontWeight: 700, color: "var(--primary)", fontSize: "0.9375rem" }}>
              {sealing ? t("sealHeadingBusy") : t("sealDropTitle")}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", marginTop: "4px" }}>
              {t("sealDropSub")}
            </div>
          </div>
          {error && <div className="alert alert-danger" style={{ marginTop: "12px", marginBottom: 0 }}>{error}</div>}
        </div>

        {sealed.length > 0 && (
          <div className="card" style={{ marginBottom: "20px" }}>
            <div style={{ fontWeight: 700, marginBottom: "12px", fontSize: "0.875rem" }}>
              Sealed Files ({sealed.length}):
            </div>
            {sealed.map((s, i) => (
              <div key={`${s.filename}-${s.sha256}-${i}`} style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 12px", marginBottom: "8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                  <div style={{ fontWeight: 700, fontSize: "0.875rem", color: "var(--gray-900)", wordBreak: "break-all" }}>{s.filename}</div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSealed((prev) => prev.filter((_, idx) => idx !== i))}
                    style={{ padding: "1px 6px", fontSize: "0.7rem", color: "var(--danger)" }}
                  >
                    {t("sealRemoveFile")}
                  </button>
                </div>
                <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--gray-600)" }}>
                  {formatHash(s.sha256).slice(0, 32)}... · {formatSize(s.sizeBytes)}
                </div>
                {s.preTriage && (
                  <div style={{ marginTop: "6px", display: "flex", gap: "4px", flexWrap: "wrap", fontSize: "0.6875rem" }}>
                    {s.preTriage.detectedFormat && <span className="badge badge-info">{s.preTriage.detectedFormat}</span>}
                    {s.preTriage.dimensions && <span className="badge badge-neutral">{s.preTriage.dimensions} ({s.preTriage.aspectRatio})</span>}
                    {s.preTriage.hasExifHeader !== undefined && (
                      <span className={`badge ${s.preTriage.hasExifHeader ? "badge-success" : "badge-warning"}`}>
                        EXIF: {s.preTriage.hasExifHeader ? "Present" : "Absent"}
                      </span>
                    )}
                    {s.preTriage.lineCount !== undefined && (
                      <span className="badge badge-neutral">{s.preTriage.lineCount} lines</span>
                    )}
                  </div>
                )}
              </div>
            ))}
            <button
              className="btn btn-primary btn-block btn-lg"
              onClick={send}
              disabled={sending}
            >
              {sending ? "..." : `SHA-256 (${sealed.length}) →`}
            </button>
          </div>
        )}

        {sentCount > 0 && (
          <div className="alert alert-success" style={{ textAlign: "center" }}>
            ✓ <strong>{sentCount}</strong> → {caseReference}
          </div>
        )}
      </div>
    </div>
  );
}
