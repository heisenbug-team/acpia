"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, Suspense } from "react";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";

const PLATFORM_TIPS = [
  {
    name: "WhatsApp",
    icon: "💬",
    steps: [
      "Open the relevant conversation in WhatsApp",
      "Tap ⋮ (More Options) → More → Export Chat",
      "Choose 'Without Media' or 'Include Media'",
      "Save the generated .txt file and select it in the next step",
    ],
  },
  {
    name: "Telegram / Discord",
    icon: "✈️",
    steps: [
      "Telegram Desktop → Export Chat History → JSON (result.json)",
      "Discord → export channel or DM history as .json",
      "Keep timestamps intact — VERITAS normalizes IANA timezone to UTC automatically",
      "Select the exported .json file in the next step",
    ],
  },
  {
    name: "Email (.eml) / CSV",
    icon: "💳",
    steps: [
      "Email: 'Download message' / 'Show original' → save as .eml (preserves DKIM-Signature)",
      "PayNow / Bank / Wise / UPI: export transaction statement as .csv",
      "VERITAS extracts multi-currency amounts and normalizes via live FX rates",
      "Select the .eml or .csv file in the next step",
    ],
  },
  {
    name: "Screenshot",
    icon: "📱",
    steps: [
      "Capture clear full-screen screenshots showing timestamps and usernames",
      "Do not crop or edit with filter apps (maintains EXIF & ELA integrity)",
      "Do not forward via compression platforms before preservation",
      "Upload the original raw image file below",
    ],
  },
];

function PreserveContent() {
  const router = useRouter();
  const params = useSearchParams();
  const path = params.get("path") || "guardian";
  const { jurisdiction, t } = useGlobal();
  const [selectedPlatform, setSelectedPlatform] = useState<string>("WhatsApp");
  const platform = PLATFORM_TIPS.find((p) => p.name === selectedPlatform) || PLATFORM_TIPS[0];

  const handleContinue = () => {
    sessionStorage.setItem("seal_path", path);
    router.push(`/seal?path=${path}`);
  };

  return (
    <GovLayout>
      <div className="step-banner">
        <div className="step-banner-inner">
          <div className="step-tracker">
            <div className="step-item completed">
              <div className="step-circle">✓</div>
              <span>{t("step1Label")}</span>
            </div>
            <div className="step-line completed" />
            <div className="step-item active">
              <div className="step-circle">2</div>
              <span>{t("step2Label")}</span>
            </div>
            <div className="step-line" />
            <div className="step-item">
              <div className="step-circle">3</div>
              <span>{t("step3Label")}</span>
            </div>
            <div className="step-line" />
            <div className="step-item">
              <div className="step-circle">4</div>
              <span>{t("step4Label")}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="step-page-layout">
        <div className="step-main-col">
          <div className="step-page-header">
            <button className="btn btn-ghost" onClick={() => router.back()}>
              {t("backBtn")}
            </button>
            <span className="badge badge-gold">2 / 4</span>
          </div>

          <div className="step-icon-row">
            <span className="step-icon-large">📁</span>
            <h1 className="step-main-heading">{t("preserveHeading")}</h1>
          </div>
          <p className="step-main-desc">{t("preserveDesc")}</p>

          <div style={{ marginBottom: "24px" }}>
            <label style={{ display: "block", fontWeight: 700, color: "var(--gray-900)", marginBottom: "12px", fontSize: "0.9375rem" }}>
              {t("preserveWhere")}
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "10px" }}>
              {PLATFORM_TIPS.map((p) => (
                <button
                  key={p.name}
                  id={`platform-${p.name.toLowerCase()}`}
                  className="platform-tab-btn"
                  onClick={() => setSelectedPlatform(p.name)}
                  data-active={selectedPlatform === p.name ? "true" : "false"}
                >
                  <span style={{ fontSize: "1.5rem" }}>{p.icon}</span>
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="platform-instructions-box">
            <div className="platform-instructions-title">
              {t("preserveHowToExport")} {platform.name}:
            </div>
            <ol className="platform-instructions-list">
              {platform.steps.map((step, i) => (
                <li key={i}>
                  <span className="platform-step-num">{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="alert alert-info" style={{ marginBottom: "24px" }}>
            <strong>📋 {t("preserveQualityTitle")}</strong><br />
            {t("preserveQualityBody")}
          </div>

          <button
            id="continue-btn"
            className="btn btn-primary btn-block btn-lg"
            onClick={handleContinue}
          >
            {t("preserveContinue")}
          </button>
        </div>

        <div className="step-help-col">
          <div className="step-help-card">
            <div className="step-help-header">
              <span>🔬</span>
              <h3>SHA-256 · {jurisdiction.code}</h3>
            </div>
            <ul className="step-help-list">
              {[
                t("zeroStorageNote"),
                "SHA-256 (WebCrypto)",
                "RFC 3161 + Ed25519",
                jurisdiction.legal_framework_short,
              ].map((point, i) => (
                <li key={i}>
                  <span className="step-help-check">✓</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="step-help-card">
            <div className="step-help-header">
              <span>📦</span>
              <h4>PNG · JPG · TXT · JSON · EML · CSV</h4>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {["PNG", "JPG", "TXT", "JSON", "EML", "CSV", "MP4", "ZIP", "PDF"].map((ext) => (
                <span key={ext} className="badge badge-neutral">{ext}</span>
              ))}
            </div>
          </div>

          <div className="step-help-card step-help-emergency">
            <div className="step-help-header">
              <span>📞</span>
              <h4>{t("supportHelplines")} ({jurisdiction.code})</h4>
            </div>
            {jurisdiction.emergency_contacts.slice(0, 2).map((c) => (
              <a key={c.name} href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel={c.href.startsWith("http") ? "noopener noreferrer" : undefined} className="step-emergency-link" style={{ textDecoration: "none" }}>
                <span className="step-emergency-num" style={{ fontSize: c.number.length > 6 ? "0.75rem" : undefined }}>{c.number}</span>
                <span>{c.name}</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </GovLayout>
  );
}

export default function PreservePage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "40px 0" }}>Loading...</div>}>
      <PreserveContent />
    </Suspense>
  );
}
