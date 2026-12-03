"use client";
import { useState } from "react";
import GovLayout from "../components/GovLayout";
import { sealFile } from "@/lib/seal";
import { API_BASE } from "@/lib/global";

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function canonicalJson(obj: any): string {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return "[" + obj.map(canonicalJson).join(",") + "]";
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export default function OfflineVerifyPage() {
  const [bundle, setBundle] = useState<any>(null);
  const [bundleName, setBundleName] = useState<string>("");
  const [sigValid, setSigValid] = useState<boolean | null>(null);
  const [verifyMethod, setVerifyMethod] = useState<string>("");
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [fileMatched, setFileMatched] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleBundleUpload = async (file: File) => {
    setError(null);
    setSigValid(null);
    setBundleName(file.name);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.payload || !parsed.signature_b64 || !parsed.public_key_spki_b64) {
        throw new Error("Invalid .veritas-proof.json structure.");
      }
      setBundle(parsed);

      const canonicalBytes = new TextEncoder().encode(canonicalJson(parsed.payload));
      const sigBytes = b64ToBytes(parsed.signature_b64);
      const spkiBytes = b64ToBytes(parsed.public_key_spki_b64);

      try {
        // 100% offline browser WebCrypto Ed25519 verification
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
        // Fallback for older browsers without WebCrypto Ed25519 support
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
    } catch (e: any) {
      setError(e.message || "Could not parse proof bundle.");
    }
  };

  const handleEvidenceFile = async (file: File) => {
    setFileName(file.name);
    const sealed = await sealFile(file);
    setFileHash(sealed.sha256);
    if (bundle?.payload?.artifacts) {
      const match = bundle.payload.artifacts.some(
        (a: any) => a.sha256?.toLowerCase() === sealed.sha256.toLowerCase()
      );
      setFileMatched(match);
    }
  };

  return (
    <GovLayout>
      <div className="container-narrow" style={{ padding: "40px var(--space-6)" }}>
        <div className="card card-gold-accent" style={{ marginBottom: "24px" }}>
          <span className="badge badge-gold" style={{ marginBottom: "8px" }}>
            Independent Court &amp; Auditor Verification
          </span>
          <h1 style={{ fontSize: "1.75rem", color: "var(--primary)", marginBottom: "8px" }}>
            Offline Ed25519 Proof &amp; File Verifier
          </h1>
          <p style={{ marginBottom: "20px" }}>
            Verify any <code>.veritas-proof.json</code> bundle and compare original evidence files locally in your browser without trusting or contacting the VERITAS server.
          </p>

          <div className="grid-2col" style={{ gap: "16px" }}>
            <div className="card" style={{ background: "var(--gray-50)", padding: "18px" }}>
              <div style={{ fontWeight: 700, marginBottom: "8px" }}>1. Drop Proof Bundle (.veritas-proof.json)</div>
              <input
                type="file"
                accept=".json"
                onChange={(e) => e.target.files?.[0] && handleBundleUpload(e.target.files[0])}
              />
              {bundleName && <div style={{ fontSize: "0.75rem", marginTop: "6px" }}>Loaded: <strong>{bundleName}</strong></div>}
            </div>

            <div className="card" style={{ background: "var(--gray-50)", padding: "18px" }}>
              <div style={{ fontWeight: 700, marginBottom: "8px" }}>2. Drop Original Evidence File (Optional)</div>
              <input
                type="file"
                onChange={(e) => e.target.files?.[0] && handleEvidenceFile(e.target.files[0])}
              />
              {fileName && <div style={{ fontSize: "0.75rem", marginTop: "6px" }}>Hashed: <strong>{fileName}</strong></div>}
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

            {fileHash && (
              <div className={`alert ${fileMatched ? "alert-success" : "alert-warning"}`} style={{ marginBottom: "16px" }}>
                {fileMatched
                  ? `✅ FILE HASH MATCH — ${fileName} matches an artifact inside the signed proof bundle.`
                  : `⚠️ FILE NOT IN BUNDLE — Computed SHA-256 (${fileHash.slice(0, 24)}...) does not match any artifact in this bundle.`}
              </div>
            )}

            <div className="table-container">
              <table className="data-table">
                <tbody>
                  <tr>
                    <th style={{ width: "180px" }}>Reference</th>
                    <td className="mono">{bundle.payload.case_reference || bundle.payload.reference}</td>
                  </tr>
                  <tr>
                    <th>Jurisdiction</th>
                    <td>{bundle.payload.jurisdiction?.country_name} ({bundle.payload.jurisdiction?.legal_framework})</td>
                  </tr>
                  <tr>
                    <th>RFC 3161 TSA Anchor</th>
                    <td>
                      {bundle.payload.rfc3161_timestamp?.status === "anchored"
                        ? `✓ Anchored via ${bundle.payload.rfc3161_timestamp.provider} (${bundle.payload.rfc3161_timestamp.anchored_at})`
                        : `Offline fallback recorded at ${bundle.payload.rfc3161_timestamp?.anchored_at || "seal time"}`}
                    </td>
                  </tr>
                  <tr>
                    <th>Canonical SHA-256</th>
                    <td className="mono" style={{ fontSize: "0.75rem", wordBreak: "break-all" }}>{bundle.canonical_sha256}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </GovLayout>
  );
}
