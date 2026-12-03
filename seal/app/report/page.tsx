"use client";
import { useSearchParams } from "next/navigation";
import { useState, useEffect, Suspense } from "react";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";

function ReportContent() {
  const params = useSearchParams();
  const _path = params.get("path") || "guardian";
  const { jurisdiction } = useGlobal();
  const [reference, setReference] = useState<string>("VER-DEMO-7X4M");
  const [copiedRef, setCopiedRef] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  useEffect(() => {
    const ref = sessionStorage.getItem("seal_reference") || "VER-DEMO-7X4M";
    setReference(ref);
  }, []);

  const copyToClipboard = async (text: string, setFn: (v: boolean) => void) => {
    await navigator.clipboard.writeText(text);
    setFn(true);
    setTimeout(() => setFn(false), 2000);
  };

  const prewrittenText = `DIGITAL EVIDENCE PRESERVATION REFERENCE (${jurisdiction.country_name} · ${jurisdiction.code}):

I am submitting an official report regarding concerning online conduct / financial dispute.
I have preserved and cryptographically sealed the original digital evidence using VERITAS Global SEAL.

VERITAS REFERENCE LOCATOR: ${reference}

Please look up this reference locator in the VERITAS Investigation Console.
It contains the unbroken SHA-256 hash-chained custody ledger (${jurisdiction.legal_framework_short}) and independent RFC 3161 timestamping.`;

  return (
    <GovLayout>
      <div className="container" style={{ padding: "40px var(--space-6)" }}>
        <div style={{ maxWidth: "840px", margin: "0 auto" }}>
          <div className="card" style={{ marginBottom: "28px", borderTop: "4px solid var(--primary)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", marginBottom: "16px" }}>
              <div>
                <span className="badge badge-success" style={{ marginBottom: "8px" }}>
                  ✓ Evidence Cryptographically Sealed ({jurisdiction.code})
                </span>
                <h1 style={{ fontSize: "1.75rem", color: "var(--primary)", margin: 0 }}>
                  Your Official Reference Locator
                </h1>
              </div>
              <button className="btn btn-secondary" onClick={() => copyToClipboard(reference, setCopiedRef)}>
                {copiedRef ? "✓ Copied to Clipboard" : "Copy Code"}
              </button>
            </div>

            <div className="reference-banner" style={{ margin: "16px 0" }}>
              <div className="reference-value">{reference}</div>
            </div>

            <p style={{ margin: 0, fontSize: "0.9375rem", color: "var(--gray-900)" }}>
              Present this code to law enforcement, regulators, or arbitration tribunals in {jurisdiction.country_name}.
            </p>
          </div>

          <div style={{ marginBottom: "28px" }}>
            <h2 style={{ fontSize: "1.35rem", marginBottom: "8px" }}>
              Official Reporting Channels ({jurisdiction.country_name})
            </h2>
            <div style={{ display: "grid", gap: "12px" }}>
              {jurisdiction.emergency_contacts.map((ch) => (
                <div key={ch.name} className="card" style={{ padding: "16px 20px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "2px", flexWrap: "wrap" }}>
                        <strong style={{ color: "var(--primary)", fontSize: "1rem" }}>{ch.name}</strong>
                        <span className="badge badge-neutral">{ch.number}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: "0.8125rem" }}>{ch.description}</p>
                    </div>
                    <a
                      href={ch.href}
                      target={ch.href.startsWith("http") ? "_blank" : undefined}
                      rel={ch.href.startsWith("http") ? "noopener noreferrer" : undefined}
                      className="btn btn-primary"
                    >
                      {ch.href.startsWith("tel") ? `Call ${ch.number}` : "Open Portal ↗"}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <h3 style={{ margin: 0, color: "var(--primary)" }}>Pre-Written Filing Summary</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => copyToClipboard(prewrittenText, setCopiedText)}>
                {copiedText ? "✓ Copied" : "Copy Filing Text"}
              </button>
            </div>
            <pre style={{ whiteSpace: "pre-wrap", fontSize: "0.8125rem", background: "var(--gray-50)", padding: "14px", borderRadius: "var(--radius-sm)", border: "var(--border)" }}>
              {prewrittenText}
            </pre>
          </div>
        </div>
      </div>
    </GovLayout>
  );
}

export default function ReportPage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "40px 0" }}>Loading...</div>}>
      <ReportContent />
    </Suspense>
  );
}
