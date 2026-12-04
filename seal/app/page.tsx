"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import GovLayout from "./components/GovLayout";
import { useGlobal } from "./components/GlobalProvider";

export default function HomePage() {
  const router = useRouter();
  const { jurisdiction, t } = useGlobal();

  const serviceOptions = [
    {
      id: "guardian",
      module: "GUARD",
      icon: "🛡️",
      title: t("svcGuardTitle"),
      desc: t("svcGuardDesc"),
      badge: t("moduleGuard"),
    },
    {
      id: "self",
      module: "FAIR",
      icon: "🤝",
      title: t("svcFairTitle"),
      desc: t("svcFairDesc"),
      badge: t("moduleFair"),
    },
    {
      id: "trace",
      module: "TRACE",
      icon: "💱",
      title: t("svcTraceTitle"),
      desc: `${t("svcTraceDesc")} (${jurisdiction.default_currency})`,
      badge: t("moduleTrace"),
    },
    {
      id: "civic",
      module: "CIVIC",
      icon: "🏠",
      title: t("svcCivicTitle"),
      desc: t("svcCivicDesc"),
      badge: t("moduleCivic"),
    },
    {
      id: "illegal_material",
      module: "GUARD",
      icon: "⚠️",
      title: t("svcIllegalTitle"),
      desc: t("svcIllegalDesc"),
      badge: "Zero-Storage",
    },
  ];

  return (
    <GovLayout>
      <section className="hero-section">
        <div className="hero-content-wrapper">
          <div className="hero-text-col">
            <span className="badge badge-gold" style={{ marginBottom: "14px", display: "inline-flex" }}>
              🌍 {jurisdiction.country_name} ({jurisdiction.code})
            </span>
            <h1 className="hero-heading" style={{ whiteSpace: "pre-line" }}>
              {t("heroTitle")}
            </h1>
            <p className="hero-desc">
              {t("heroDesc")}{" "}
              <strong>{jurisdiction.legal_framework_short}</strong>.
            </p>
            <div className="hero-stats-row">
              <div className="hero-stat">
                <span className="hero-stat-num">0</span>
                <span className="hero-stat-label">Bytes Uploaded on Seal</span>
              </div>
              <div className="hero-stat-divider" />
              <div className="hero-stat">
                <span className="hero-stat-num">SHA-256</span>
                <span className="hero-stat-label">+ RFC 3161 + Ed25519</span>
              </div>
              <div className="hero-stat-divider" />
              <div className="hero-stat">
                <span className="hero-stat-num">{jurisdiction.code}</span>
                <span className="hero-stat-label">{jurisdiction.default_currency}</span>
              </div>
            </div>
            <div className="hero-cta-group">
              <button
                className="btn btn-hero-primary"
                onClick={() => router.push("/guide?path=guardian")}
                id="btn-report-incident"
              >
                🛡️ {t("reportIncident")}
              </button>
              <button
                className="btn btn-hero-secondary"
                onClick={() => router.push("/track")}
                id="btn-track-report"
              >
                {t("trackReport")}
              </button>
              <button
                className="btn btn-hero-secondary"
                onClick={() => router.push("/verify")}
                id="btn-verify-offline"
              >
                🔍 {t("verifyOffline")}
              </button>
              <button
                className="btn btn-hero-secondary"
                onClick={() => router.push("/radar")}
                id="btn-scam-radar"
              >
                📡 Scam Radar
              </button>
            </div>
            <p style={{ fontSize: "0.8125rem", color: "var(--gray-500)", marginTop: "10px" }}>
              {t("zeroStorageNote")}
            </p>
          </div>

          <div className="hero-image-col">
            <div className="hero-image-frame">
              <img src="/hero-bg.jpg" alt="Digital Evidence Security Infrastructure" className="hero-illustration" />
              <div className="hero-image-badge">
                <span>🔒</span>
                <span>Zero-Knowledge Execution</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="trust-bar">
        <div className="container">
          <div className="trust-bar-inner">
            <div className="trust-item">
              <span className="trust-icon">🌍</span>
              <span>{jurisdiction.country_name} ({jurisdiction.code})</span>
            </div>
            <div className="trust-divider" />
            <div className="trust-item">
              <span className="trust-icon">📜</span>
              <span>{jurisdiction.legal_framework_short}</span>
            </div>
            <div className="trust-divider" />
            <div className="trust-item">
              <span className="trust-icon">🔐</span>
              <span>WebCrypto SHA-256</span>
            </div>
            <div className="trust-divider" />
            <div className="trust-item">
              <span className="trust-icon">⏱️</span>
              <span>RFC 3161</span>
            </div>
            <div className="trust-divider" />
            <div className="trust-item">
              <span className="trust-icon">✅</span>
              <span>Ed25519</span>
            </div>
          </div>
        </div>
      </section>

      <section style={{ padding: "56px 0", background: "var(--white)" }}>
        <div className="container">
          <div className="section-header">
            <div>
              <span className="badge badge-info" style={{ marginBottom: "10px" }}>GUARD · FAIR · TRACE · CIVIC</span>
              <h2 style={{ marginBottom: "8px" }}>{t("howCanWeHelp")}</h2>
              <p style={{ maxWidth: "640px" }}>{t("chooseSituation")}</p>
            </div>
            <Link href="/support" className="btn btn-ghost btn-sm" style={{ flexShrink: 0, alignSelf: "flex-start" }}>
              {t("supportHelplines")} →
            </Link>
          </div>

          <div className="service-cards-grid">
            {serviceOptions.map((opt) => (
              <button
                key={opt.id}
                className="service-card service-card-wide"
                onClick={() =>
                  opt.id === "trace" || opt.id === "civic"
                    ? router.push(`/seal?path=${opt.id}&module=${opt.module.toLowerCase()}`)
                    : router.push(`/guide?path=${opt.id}`)
                }
                aria-label={opt.title}
                id={`service-${opt.id}`}
              >
                <div className="service-card-icon">{opt.icon}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", flexWrap: "wrap" }}>
                    <h4 style={{ margin: 0 }}>{opt.title}</h4>
                    <span className="badge badge-info">{opt.badge}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: "0.875rem" }}>{opt.desc}</p>
                </div>
                <span style={{ color: "var(--secondary)", fontWeight: 700, fontSize: "1.25rem", flexShrink: 0 }}>→</span>
              </button>
            ))}

            <button
              className="service-card service-card-wide"
              onClick={() => router.push("/dispute")}
              style={{ borderStyle: "dashed", borderColor: "var(--gold)" }}
              aria-label={t("svcDisputeTitle")}
              id="service-dispute"
            >
              <div className="service-card-icon" style={{ background: "var(--gold-light)", color: "var(--gold)" }}>⚖️</div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", flexWrap: "wrap" }}>
                  <h4 style={{ margin: 0 }}>{t("svcDisputeTitle")}</h4>
                  <span className="badge badge-gold">{t("respondentBadge")}</span>
                </div>
                <p style={{ margin: 0, fontSize: "0.875rem" }}>
                  {t("svcDisputeDesc")}
                </p>
              </div>
              <span style={{ color: "var(--gold)", fontWeight: 700, fontSize: "1.25rem", flexShrink: 0 }}>→</span>
            </button>
          </div>
        </div>
      </section>
    </GovLayout>
  );
}
