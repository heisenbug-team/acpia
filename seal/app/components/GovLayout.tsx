"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGlobal } from "./GlobalProvider";
import { SUPPORTED_LANGUAGES, type LangCode } from "@/lib/global";

function UtilityBar() {
  const { jurisdiction, jurisdictions, countryCode, setCountryCode, lang, setLang, backendStatus } = useGlobal();

  const setFontSize = (size: string) => {
    document.documentElement.classList.remove("font-small", "font-large");
    if (size === "small") document.documentElement.classList.add("font-small");
    if (size === "large") document.documentElement.classList.add("font-large");
  };

  const primaryEmergency = jurisdiction.emergency_contacts[0];
  const secondaryContact = jurisdiction.emergency_contacts[1];

  return (
    <>
      <div className="utility-bar">
        <div className="utility-inner" style={{ flexWrap: "wrap", gap: "8px" }}>
          <div className="utility-left" style={{ flexWrap: "wrap", gap: "10px" }}>
            <div className="font-size-ctrls">
              <span style={{ marginRight: "4px" }}>Font:</span>
              <button onClick={() => setFontSize("small")} aria-label="Decrease font size">A−</button>
              <button onClick={() => setFontSize("normal")} aria-label="Default font size" className="active">A</button>
              <button onClick={() => setFontSize("large")} aria-label="Increase font size">A+</button>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.75rem" }}>
              <span>🌍</span>
              <select
                aria-label="Jurisdiction Country"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                style={{
                  background: "rgba(255,255,255,0.12)",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,0.25)",
                  borderRadius: "4px",
                  padding: "2px 6px",
                  fontSize: "0.75rem",
                  maxWidth: "190px",
                }}
              >
                <option value="AUTO" style={{ color: "#111" }}>
                  Auto-Detect ({jurisdiction.country_name})
                </option>
                {jurisdictions.map((j) => (
                  <option key={j.code} value={j.code} style={{ color: "#111" }}>
                    {j.country_name} ({j.code})
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.75rem" }}>
              <span>🗣️</span>
              <select
                aria-label="Interface Language"
                value={lang}
                onChange={(e) => setLang(e.target.value as LangCode)}
                style={{
                  background: "rgba(255,255,255,0.12)",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,0.25)",
                  borderRadius: "4px",
                  padding: "2px 6px",
                  fontSize: "0.75rem",
                }}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} style={{ color: "#111" }}>
                    {l.native} — {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="utility-right">
            {primaryEmergency && (
              <span className="emergency-item">
                <span>{jurisdiction.code} Emergency:</span>{" "}
                <a href={primaryEmergency.href} className="gold-phone">{primaryEmergency.number}</a>
              </span>
            )}
            {secondaryContact && (
              <>
                <span className="emergency-divider">&bull;</span>
                <span className="emergency-item">
                  <span>{secondaryContact.name.split(" ")[0]}:</span>{" "}
                  <a href={secondaryContact.href} className="gold-phone">{secondaryContact.number}</a>
                </span>
              </>
            )}
          </div>
        </div>
      </div>
      {backendStatus === "waking" && (
        <div
          style={{
            background: "#fff8e1",
            borderBottom: "1px solid #f59e0b",
            color: "#78350f",
            fontSize: "0.75rem",
            textAlign: "center",
            padding: "6px 12px",
          }}
        >
          ⏳ Connecting to VERITAS Forensic Engine — cold start may take ~25s on free-tier cloud. Local SHA-256 sealing still runs offline immediately.
        </div>
      )}
    </>
  );
}

function MainHeader() {
  const { jurisdiction, t } = useGlobal();
  const primary = jurisdiction.emergency_contacts[0];

  return (
    <header className="main-header">
      <div className="header-inner">
        <Link href="/" className="header-brand">
          <img src="/logo.png" alt="VERITAS Official Brand Logo" className="brand-logo-img" />
          <div className="brand-text-block">
            <span className="brand-title">VERITAS GLOBAL SEAL</span>
            <p className="brand-subtext">{t("brandSub")}</p>
          </div>
        </Link>
        <div className="header-actions" style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <span className="badge badge-gold" style={{ fontSize: "0.75rem" }}>
            {jurisdiction.code} · {jurisdiction.legal_framework_short}
          </span>
          {primary && (
            <a href={primary.href} className="emergency-btn">
              ☎ {jurisdiction.country_name} {primary.number}
            </a>
          )}
        </div>
      </div>
    </header>
  );
}

function PrimaryNav() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { t } = useGlobal();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const links = [
    { href: "/", label: t("home") },
    { href: "/guide?path=guardian", label: "Report / Seal" },
    { href: "/track", label: t("trackReport") },
    { href: "/verify", label: t("verifyOffline") },
    { href: "/support", label: t("supportHelplines") },
    { href: "/dispute", label: t("respondentPortal") },
  ];

  return (
    <nav className="primary-nav" aria-label="Main Navigation">
      <div className="nav-inner">
        <div className="nav-mobile-bar">
          <span className="nav-mobile-title">Menu Navigation</span>
          <button
            className="nav-hamburger"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? "✕ Close" : "☰ Menu"}
          </button>
        </div>

        <div className={`nav-links ${menuOpen ? "open" : ""}`}>
          {links.map((link) => {
            const isActive = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href.split("?")[0]);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`nav-link ${isActive ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

function MainFooter() {
  const { jurisdiction } = useGlobal();
  const primary = jurisdiction.emergency_contacts[0];

  return (
    <footer className="gov-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand-col">
            <div className="footer-logo-row">
              <img src="/logo.png" alt="VERITAS SEAL" style={{ height: "40px", objectFit: "contain" }} />
              <div>
                <div style={{ fontWeight: 900, fontSize: "1rem", color: "var(--white)", letterSpacing: "0.06em" }}>
                  VERITAS GLOBAL SEAL
                </div>
                <div style={{ fontSize: "0.75rem", color: "rgba(255,255,255,0.65)" }}>
                  Cross-Border Digital Evidence Preservation
                </div>
              </div>
            </div>
            <p style={{ fontSize: "0.8125rem", color: "rgba(255,255,255,0.7)", lineHeight: 1.6, marginBottom: "16px" }}>
              Jurisdiction-aware browser evidence sealing for {jurisdiction.country_name} ({jurisdiction.code}) and
              all global territories. Zero server-side payload storage during sealing.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <span className="footer-badge">{jurisdiction.legal_framework_short}</span>
              <span className="footer-badge">ISO/IEC 27037</span>
              <span className="footer-badge">RFC 3161</span>
              <span className="footer-badge">Ed25519</span>
            </div>
          </div>

          <div className="footer-links-area">
            <div className="footer-col">
              <h4>Platform Modules</h4>
              <ul>
                <li><Link href="/guide?path=guardian">GUARD — Child &amp; Vulnerable Safety</Link></li>
                <li><Link href="/dispute">FAIR — Blind Dual Dispute</Link></li>
                <li><Link href="/seal?path=trace">TRACE — Financial Fraud &amp; FX</Link></li>
                <li><Link href="/seal?path=civic">CIVIC — Marketplace &amp; Rental</Link></li>
                <li><Link href="/verify">Offline Proof Verification (/verify)</Link></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Official Portals ({jurisdiction.code})</h4>
              <ul>
                {jurisdiction.official_portals.map((p) => (
                  <li key={p.url}>
                    <a href={p.url} target="_blank" rel="noopener noreferrer">
                      {p.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="footer-col">
              <h4>Support &amp; Helplines ({jurisdiction.country_name})</h4>
              <ul>
                {jurisdiction.emergency_contacts.map((c) => (
                  <li key={c.name}>
                    <strong style={{ color: "var(--white)" }}>{c.name}:</strong>{" "}
                    <a href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
                      {c.number}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="footer-emergency-box">
          <strong>⚠️ VERITAS GLOBAL SEAL is an evidence preservation system, not a 24/7 emergency dispatcher.</strong>
          <br />
          If anyone is in immediate physical danger in {jurisdiction.country_name}, call{" "}
          <a href={primary?.href || "tel:112"}>{primary?.number || "112"}</a> immediately.
        </div>

        <div className="footer-bottom">
          <div style={{ marginBottom: "6px" }}>
            © {new Date().getFullYear()} VERITAS Global (Team Heisenbug · heisenbugteam@gmail.com).
            Active Profile: {jurisdiction.country_name} ({jurisdiction.legal_framework_short}).
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function GovLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <UtilityBar />
      <MainHeader />
      <PrimaryNav />
      <main id="main-content" style={{ flex: 1 }}>
        {children}
      </main>
      <MainFooter />
    </>
  );
}
