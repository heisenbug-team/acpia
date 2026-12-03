"use client";
import { useState } from "react";
import GovLayout from "../components/GovLayout";
import { sealFile, formatSize } from "@/lib/seal";
import { API_BASE, formatDualTime } from "@/lib/global";
import { useGlobal } from "../components/GlobalProvider";

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function canonicalJson(obj: unknown): string {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return "[" + obj.map(canonicalJson).join(",") + "]";
  const record = obj as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(record[k])).join(",") + "}";
}

interface ProofArtifact {
  filename: string;
  sha256: string;
  size_bytes?: number;
  mime_type?: string;
}

interface ProofBundle {
  payload: {
    case_reference?: string;
    reference?: string;
    issued_at_utc?: string;
    sealed_at_utc?: string;
    custody_head_hash?: string;
    custody_entries?: number;
    jurisdiction?: {
      country_name?: string;
      legal_framework?: string;
    };
    rfc3161_timestamp?: {
      status?: string;
      provider?: string;
      anchored_at?: string;
      tsr_base64?: string | null;
    };
    artifacts?: ProofArtifact[];
  };
  signature_b64: string;
  public_key_spki_b64?: string;
  public_key_hex?: string;
  canonical_sha256?: string;
}

function downloadTsrFile(tsrBase64: string, filename: string) {
  const bytes = b64ToBytes(tsrBase64);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/timestamp-reply" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

interface CheckedFile {
  filename: string;
  sizeBytes: number;
  sha256: string;
  matchedArtifact: ProofArtifact | null;
}

export default function OfflineVerifyPage() {
  const { sourceTimezone, t } = useGlobal();
  const [bundle, setBundle] = useState<ProofBundle | null>(null);
  const [bundleName, setBundleName] = useState<string>("");
  const [sigValid, setSigValid] = useState<boolean | null>(null);
  const [verifyMethod, setVerifyMethod] = useState<string>("");
  const [checkedFiles, setCheckedFiles] = useState<CheckedFile[]>([]);
  const [showCanonical, setShowCanonical] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBundleUpload = async (file: File) => {
    setError(null);
    setSigValid(null);
    setBundleName(file.name);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ProofBundle;
      if (!parsed.payload || !parsed.signature_b64 || (!parsed.public_key_spki_b64 && !parsed.public_key_hex)) {
        throw new Error("Invalid .veritas-proof.json structure.");
      }
      setBundle(parsed);

      // Re-match any already-dropped files against the new bundle
      const initialArtifacts: ProofArtifact[] = parsed.payload.artifacts || [];
      setCheckedFiles((prev) =>
        prev.map((cf) => ({
          ...cf,
          matchedArtifact:
            initialArtifacts.find((a) => a.sha256?.toLowerCase() === cf.sha256.toLowerCase()) || null,
        }))
      );

      const canonicalBytes = new TextEncoder().encode(canonicalJson(parsed.payload));
      const sigBytes = b64ToBytes(parsed.signature_b64);
      const spkiBytes = b64ToBytes(parsed.public_key_spki_b64 || "");

      try {
        const key = await crypto.subtle.importKey(
          "spki",
          spkiBytes.buffer as ArrayBuffer,
          { name: "Ed25519" },
          false,
          ["verify"]
        );
        const ok = await crypto.subtle.verify(
          "Ed25519",
          key,
          sigBytes.buffer as ArrayBuffer,
          canonicalBytes.buffer as ArrayBuffer
        );
        setSigValid(ok);
        setVerifyMethod("100% Offline Browser WebCrypto Ed25519");
      } catch {
        const res = await fetch(`${API_BASE}/api/v1/crypto/verify-bundle`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bundle: parsed }),
        });
        if (res.ok) {
          const data = await res.json();
          setSigValid(Boolean(data.valid));
          setVerifyMethod("API Ed25519 Verification Fallback");
        } else {
          throw new Error("Browser lacks WebCrypto Ed25519 and backend is unreachable.");
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not parse proof bundle.");
    }
  };

  const handleEvidenceFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setError(null);
    const currentArtifacts: ProofArtifact[] = bundle?.payload?.artifacts || [];

    const newlyChecked: CheckedFile[] = [];
    for (const f of files) {
      const sealed = await sealFile(f, sourceTimezone);
      const matched =
        currentArtifacts.find((a) => a.sha256?.toLowerCase() === sealed.sha256.toLowerCase()) || null;
      newlyChecked.push({
        filename: f.name,
        sizeBytes: f.size,
        sha256: sealed.sha256,
        matchedArtifact: matched,
      });
    }
    setCheckedFiles((prev) => [...prev, ...newlyChecked]);
  };

  const bundleArtifacts: ProofArtifact[] = bundle?.payload?.artifacts || [];
  const droppedHashes = new Set(checkedFiles.map((f) => f.sha256.toLowerCase()));
  const matchedBundleCount = bundleArtifacts.filter((a) => droppedHashes.has(a.sha256?.toLowerCase())).length;
  const mismatchedDropped = checkedFiles.filter((f) => !f.matchedArtifact);

  const issuedDual = bundle?.payload?.issued_at_utc
    ? formatDualTime(bundle.payload.issued_at_utc, sourceTimezone)
    : null;
  const sealedDual = bundle?.payload?.sealed_at_utc
    ? formatDualTime(bundle.payload.sealed_at_utc, sourceTimezone)
    : null;
  const tsa = bundle?.payload?.rfc3161_timestamp;
  const refLabel = bundle?.payload?.case_reference || bundle?.payload?.reference || "veritas-proof";

  return (
    <GovLayout>
      <div className="container-narrow" style={{ padding: "40px var(--space-6)" }}>
        <div className="card card-gold-accent" style={{ marginBottom: "24px" }}>
          <span className="badge badge-gold" style={{ marginBottom: "8px" }}>
            {t("verifyBadge")}
          </span>
          <h1 style={{ fontSize: "1.75rem", color: "var(--primary)", marginBottom: "8px" }}>
            {t("verifyHeading")}
          </h1>
          <p style={{ marginBottom: "20px" }}>
            {t("verifyDesc")}
          </p>

          <div className="grid-2col" style={{ gap: "16px" }}>
            <div className="card" style={{ background: "var(--gray-50)", padding: "18px" }}>
              <div style={{ fontWeight: 700, marginBottom: "8px" }}>{t("verifyStep1")}</div>
              <input
                type="file"
                accept=".json"
                onChange={(e) => e.target.files?.[0] && handleBundleUpload(e.target.files[0])}
              />
              {bundleName && <div style={{ fontSize: "0.75rem", marginTop: "6px" }}>Loaded: <strong>{bundleName}</strong></div>}
            </div>

            <div className="card" style={{ background: "var(--gray-50)", padding: "18px" }}>
              <div style={{ fontWeight: 700, marginBottom: "8px" }}>{t("verifyStep2")}</div>
              <input
                type="file"
                multiple
                onChange={(e) => e.target.files?.length && handleEvidenceFiles(e.target.files)}
              />
              {checkedFiles.length > 0 && (
                <div style={{ fontSize: "0.75rem", marginTop: "6px" }}>
                  Checked: <strong>{checkedFiles.length} file(s)</strong>{" "}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: "1px 6px", fontSize: "0.7rem" }}
                    onClick={() => setCheckedFiles([])}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          </div>

          {error && <div className="alert alert-danger" style={{ marginTop: "16px" }}>{error}</div>}
        </div>

        {sigValid !== null && bundle && (
          <div className="card">
            <div className={`alert ${sigValid ? "alert-success" : "alert-danger"}`} style={{ marginBottom: "16px" }}>
              {sigValid
                ? `✅ Ed25519 SIGNATURE VALID — Verified via ${verifyMethod}`
                : "❌ SIGNATURE INVALID — This proof bundle has been altered or corrupted."}
            </div>

            {checkedFiles.length > 0 && (
              <div
                className={`alert ${
                  mismatchedDropped.length === 0 && matchedBundleCount === bundleArtifacts.length
                    ? "alert-success"
                    : mismatchedDropped.length > 0
                      ? "alert-danger"
                      : "alert-warning"
                }`}
                style={{ marginBottom: "16px" }}
              >
                <strong>Verification Summary:</strong> {matchedBundleCount} of {bundleArtifacts.length} bundle artifact(s) matched.
                {mismatchedDropped.length > 0 && (
                  <span> · {mismatchedDropped.length} dropped file(s) did NOT match any artifact in this bundle.</span>
                )}
                {bundleArtifacts.length - matchedBundleCount > 0 && (
                  <span> · {bundleArtifacts.length - matchedBundleCount} bundle artifact(s) have not yet been provided for comparison.</span>
                )}
              </div>
            )}

            <div className="table-container" style={{ marginBottom: "18px" }}>
              <table className="data-table">
                <tbody>
                  <tr>
                    <th style={{ width: "190px" }}>Reference</th>
                    <td className="mono">{refLabel}</td>
                  </tr>
                  <tr>
                    <th>Jurisdiction</th>
                    <td>{bundle.payload.jurisdiction?.country_name} ({bundle.payload.jurisdiction?.legal_framework})</td>
                  </tr>
                  {issuedDual && (
                    <tr>
                      <th>Issued At (Local / UTC)</th>
                      <td>{issuedDual.local} &bull; <code>{issuedDual.utc}</code></td>
                    </tr>
                  )}
                  {sealedDual && (
                    <tr>
                      <th>Sealed At (Local / UTC)</th>
                      <td>{sealedDual.local} &bull; <code>{sealedDual.utc}</code></td>
                    </tr>
                  )}
                  {bundle.payload.custody_head_hash !== undefined && (
                    <tr>
                      <th>Custody Head Hash</th>
                      <td className="mono" style={{ fontSize: "0.75rem", wordBreak: "break-all" }}>
                        {bundle.payload.custody_head_hash}
                      </td>
                    </tr>
                  )}
                  {bundle.payload.custody_entries !== undefined && (
                    <tr>
                      <th>Custody Entries</th>
                      <td><strong>{bundle.payload.custody_entries}</strong></td>
                    </tr>
                  )}
                  <tr>
                    <th>RFC 3161 TSA Anchor</th>
                    <td>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                        <span>
                          {tsa?.status === "anchored"
                            ? `✓ Anchored via ${tsa.provider} (${formatDualTime(tsa.anchored_at || "", sourceTimezone).utc})`
                            : `⚠️ Offline fallback recorded (${formatDualTime(tsa?.anchored_at || "", sourceTimezone).utc})`}
                        </span>
                        {tsa?.tsr_base64 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => downloadTsrFile(tsa.tsr_base64 || "", `${refLabel}.tsr`)}
                          >
                            {t("verifyDownloadTsr")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <th>Canonical SHA-256</th>
                    <td className="mono" style={{ fontSize: "0.75rem", wordBreak: "break-all" }}>{bundle.canonical_sha256}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Embedded Bundle Artifacts Table */}
            <h3 style={{ fontSize: "1rem", color: "var(--primary)", marginBottom: "8px" }}>
              Embedded Proof Artifacts ({bundleArtifacts.length})
            </h3>
            <div className="table-container" style={{ marginBottom: "18px" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Filename</th>
                    <th>Size</th>
                    <th>SHA-256</th>
                    <th>Comparison Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bundleArtifacts.map((a, idx: number) => {
                    const matched = droppedHashes.has(a.sha256?.toLowerCase());
                    return (
                      <tr key={`${a.sha256}-${idx}`}>
                        <td><strong>{a.filename}</strong></td>
                        <td>{a.size_bytes ? formatSize(a.size_bytes) : "—"}</td>
                        <td className="mono" style={{ fontSize: "0.72rem", wordBreak: "break-all" }}>{a.sha256}</td>
                        <td>
                          {checkedFiles.length === 0 ? (
                            <span className="badge badge-neutral">Pending File Drop</span>
                          ) : matched ? (
                            <span className="badge badge-success">✓ Matched</span>
                          ) : (
                            <span className="badge badge-warning">Missing / Not Dropped</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Dropped Files Check Results (especially Mismatched / Additional files) */}
            {checkedFiles.length > 0 && (
              <div style={{ marginBottom: "18px" }}>
                <h3 style={{ fontSize: "1rem", color: "var(--primary)", marginBottom: "8px" }}>
                  Dropped Local Files ({checkedFiles.length})
                </h3>
                {checkedFiles.map((cf, idx) => (
                  <div
                    key={`${cf.filename}-${cf.sha256}-${idx}`}
                    className={`alert ${cf.matchedArtifact ? "alert-success" : "alert-danger"}`}
                    style={{ marginBottom: "8px", fontSize: "0.8125rem" }}
                  >
                    <strong>{cf.matchedArtifact ? "✅ MATCHED:" : "❌ MISMATCH / NOT IN BUNDLE:"}</strong>{" "}
                    {cf.filename} ({formatSize(cf.sizeBytes)})
                    <div className="mono" style={{ fontSize: "0.72rem", marginTop: "2px", wordBreak: "break-all" }}>
                      SHA-256: {cf.sha256}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Canonical JSON Payload Inspector */}
            <div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowCanonical(!showCanonical)}
              >
                {showCanonical ? "Hide Canonical JSON Payload ▲" : "Inspect Canonical JSON Payload ▼"}
              </button>
              {showCanonical && (
                <pre
                  className="mono"
                  style={{
                    marginTop: "10px",
                    background: "var(--gray-50)",
                    border: "var(--border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "12px",
                    fontSize: "0.72rem",
                    maxHeight: "320px",
                    overflow: "auto",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {JSON.stringify(bundle.payload, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </GovLayout>
  );
}
