"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";

function GuideContent() {
  const router = useRouter();
  const params = useSearchParams();
  const path = params.get("path") || "guardian";
  const { jurisdiction, t } = useGlobal();

  const pathQuestions: Record<string, { q: string; a: string[]; next: string }> = {
    guardian: {
      q: t("guideQGuardian"),
      a: [t("guideAGuardian0"), t("guideAGuardian1"), t("guideAGuardian2"), t("guideAGuardian3")],
      next: "/preserve",
    },
    self: {
      q: t("guideQSelf"),
      a: [t("guideASelf0"), t("guideASelf1"), t("guideASelf2"), t("guideASelf3")],
      next: "/preserve",
    },
    illegal_material: {
      q: t("guideQIllegal"),
      a: [t("guideAIllegal0"), t("guideAIllegal1")],
      next: "/seal",
    },
  };

  const pathMeta: Record<string, { badge: string; icon: string; helpTitle: string; helpPoints: string[] }> = {
    guardian: {
      badge: t("moduleGuard"),
      icon: "🛡️",
      helpTitle: t("howCanWeHelp"),
      helpPoints: [
        t("zeroStorageNote"),
        "SHA-256",
        jurisdiction.legal_framework_short,
        "RFC 3161 + Ed25519",
      ],
    },
    self: {
      badge: t("moduleFair"),
      icon: "🤝",
      helpTitle: t("howCanWeHelp"),
      helpPoints: [
        t("zeroStorageNote"),
        "SHA-256",
        jurisdiction.legal_framework_short,
        "RFC 3161 + Ed25519",
      ],
    },
    illegal_material: {
      badge: "Zero-Storage Flow",
      icon: "⚠️",
      helpTitle: t("svcIllegalTitle"),
      helpPoints: [
        t("svcIllegalDesc"),
        t("zeroStorageNote"),
        "SHA-256 + RFC 3161",
      ],
    },
  };

  const current = pathQuestions[path] || pathQuestions.guardian;
  const meta = pathMeta[path] || pathMeta.guardian;

  return (
    <GovLayout>
      <div className="step-banner">
        <div className="step-banner-inner">
          <div className="step-tracker">
            <div className="step-item active"><div className="step-circle">1</div><span>{t("step1Label")}</span></div>
            <div className="step-line" />
            <div className="step-item"><div className="step-circle">2</div><span>{t("step2Label")}</span></div>
            <div className="step-line" />
            <div className="step-item"><div className="step-circle">3</div><span>{t("step3Label")}</span></div>
            <div className="step-line" />
            <div className="step-item"><div className="step-circle">4</div><span>{t("step4Label")}</span></div>
          </div>
        </div>
      </div>

      <div className="step-page-layout">
        <div className="step-main-col">
          <div className="step-page-header">
            <button className="btn btn-ghost" onClick={() => router.push("/")}>{t("backHomeBtn")}</button>
            <span className="badge badge-info">{meta.badge} · 1 / 4</span>
          </div>

          <div className="step-icon-row">
            <span className="step-icon-large">{meta.icon}</span>
            <h1 className="step-main-heading">{current.q}</h1>
          </div>
          <p className="step-main-desc">
            {t("guideSub")} {jurisdiction.country_name} ({jurisdiction.legal_framework_short}).
          </p>

          <div className="step-options-list">
            {current.a.map((answer, i) => (
              <button
                key={i}
                id={`answer-${i}`}
                className="step-option-card"
                onClick={() => router.push(`${current.next}?path=${path}`)}
              >
                <div className="step-option-num">{i + 1}</div>
                <div className="step-option-text">{answer}</div>
                <span className="step-option-arrow">→</span>
              </button>
            ))}
          </div>

          <div className="step-footer-action">
            <button className="btn btn-ghost" onClick={() => router.push("/support")}>
              {t("guideSupportLink")} ({jurisdiction.code}) →
            </button>
          </div>
        </div>

        <div className="step-help-col">
          <div className="step-help-card">
            <div className="step-help-header">
              <span className="step-help-icon">💡</span>
              <h3>{meta.helpTitle}</h3>
            </div>
            <ul className="step-help-list">
              {meta.helpPoints.map((point, i) => (
                <li key={i}><span className="step-help-check">✓</span><span>{point}</span></li>
              ))}
            </ul>
          </div>

          <div className="step-help-card step-help-emergency">
            <div className="step-help-header">
              <span>📞</span>
              <h4>{t("supportHelplines")} ({jurisdiction.code})</h4>
            </div>
            {jurisdiction.emergency_contacts.slice(0, 3).map((c) => (
              <a
                key={c.name}
                href={c.href}
                target={c.href.startsWith("http") ? "_blank" : undefined}
                rel={c.href.startsWith("http") ? "noopener noreferrer" : undefined}
                className="step-emergency-link"
              >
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

export default function GuidePage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "40px 0" }}>Loading...</div>}>
      <GuideContent />
    </Suspense>
  );
}
