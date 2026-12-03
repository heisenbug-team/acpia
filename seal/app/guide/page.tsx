"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";

const PATH_QUESTIONS: Record<string, Array<{ q: string; a: string[]; next: string }>> = {
  guardian: [
    {
      q: "How did you find out about these messages?",
      a: [
        "I saw concerning messages on their mobile device or tablet",
        "The child or student showed me the conversation directly",
        "A teacher, school counselor, or classmate brought this to my attention",
        "I received an alert or discovered suspicious online account activity",
      ],
      next: "/preserve",
    },
  ],
  self: [
    {
      q: "Where is this concerning interaction taking place?",
      a: [
        "WhatsApp, Telegram, or Signal messaging app",
        "Instagram, Snapchat, Discord, or TikTok direct messages",
        "Online multiplayer gaming platform or voice chat",
        "Email (.eml), SMS, or anonymous messaging service",
      ],
      next: "/preserve",
    },
  ],
  illegal_material: [
    {
      q: "What action would you like to take regarding this material?",
      a: [
        "Create a zero-storage cryptographic hash record to submit to law enforcement",
        "Generate a jurisdiction-compliant digital fingerprint certificate for legal preservation",
      ],
      next: "/seal",
    },
  ],
};

const PATH_META: Record<string, { badge: string; icon: string; helpTitle: string; helpPoints: string[] }> = {
  guardian: {
    badge: "Guardian Flow",
    icon: "🛡️",
    helpTitle: "What happens after I select?",
    helpPoints: [
      "We'll guide you to securely preserve the digital evidence",
      "A SHA-256 cryptographic fingerprint will be created in your browser",
      "No files are uploaded to any server",
      "You'll receive a jurisdiction-compliant integrity certificate + Ed25519 proof",
      "The certificate can be presented to local police or child protection authorities",
    ],
  },
  self: {
    badge: "Direct Report",
    icon: "🤝",
    helpTitle: "Your report stays confidential",
    helpPoints: [
      "This report is fingerprinted locally in your browser",
      "No files leave your device during sealing",
      "Your identity is only shared with authorized investigators upon registration",
      "You may initiate Blind Dual Submission if a dispute involves another party",
      "PII is scrubbed prior to assistive AI triage",
    ],
  },
  illegal_material: {
    badge: "Zero-Storage Flow",
    icon: "⚠️",
    helpTitle: "Why zero-storage?",
    helpPoints: [
      "Viewing, downloading, or forwarding unlawful material is prohibited",
      "We create only a mathematical SHA-256 hash — never a copy of the file",
      "The hash record anchors existence via RFC 3161 without storing media",
      "Your device is protected — no unlawful content is ever uploaded",
      "The hash record can be submitted to your national cybercrime or ICMEC/INHOPE hotline",
    ],
  },
};

function GuideContent() {
  const router = useRouter();
  const params = useSearchParams();
  const path = params.get("path") || "guardian";
  const { jurisdiction } = useGlobal();
  const questions = PATH_QUESTIONS[path] || PATH_QUESTIONS.guardian;
  const current = questions[0];
  const meta = PATH_META[path] || PATH_META.guardian;

  return (
    <GovLayout>
      <div className="step-banner">
        <div className="step-banner-inner">
          <div className="step-tracker">
            <div className="step-item active"><div className="step-circle">1</div><span>Situation</span></div>
            <div className="step-line" />
            <div className="step-item"><div className="step-circle">2</div><span>Preserve</span></div>
            <div className="step-line" />
            <div className="step-item"><div className="step-circle">3</div><span>Digital Fingerprint</span></div>
            <div className="step-line" />
            <div className="step-item"><div className="step-circle">4</div><span>Certificate</span></div>
          </div>
        </div>
      </div>

      <div className="step-page-layout">
        <div className="step-main-col">
          <div className="step-page-header">
            <button className="btn btn-ghost" onClick={() => router.push("/")}>← Back to Home</button>
            <span className="badge badge-info">{meta.badge} · Step 1 of 4</span>
          </div>

          <div className="step-icon-row">
            <span className="step-icon-large">{meta.icon}</span>
            <h1 className="step-main-heading">{current.q}</h1>
          </div>
          <p className="step-main-desc">
            Select the most accurate option below. Your answer structures the submission for {jurisdiction.country_name} ({jurisdiction.legal_framework_short}).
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
              Not sure which to pick? View local support &amp; helplines ({jurisdiction.code}) →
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
              <h4>Emergency Contacts ({jurisdiction.code})</h4>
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
    <Suspense fallback={<div className="container" style={{ padding: "40px 0" }}>Loading intake step...</div>}>
      <GuideContent />
    </Suspense>
  );
}
