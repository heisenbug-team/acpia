"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clearAuthSession, getAuthToken, getAuthUser, type AuthUser } from "@/lib/auth";
import { CONSOLE_LANGUAGES, type ConsoleLangCode } from "@/lib/i18n";
import { useConsole } from "./ConsoleProvider";

export function Shell({ children, title }: { children: React.ReactNode; title?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const {
    lang,
    setLang,
    t,
    countryCode,
    setCountryCode,
    jurisdictions,
    backendStatus,
    isGlobalDesk,
    officer,
    profile,
  } = useConsole();

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      router.push("/");
      return;
    }
    const u = getAuthUser();
    if (u) setUser(u);
  }, [router]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const logout = () => {
    clearAuthSession();
    router.push("/");
  };

  if (!user) return null;

  const navGroups = [
    {
      group: t("navOperational"),
      items: [
        { href: "/dashboard", label: t("dashboard"), icon: "📊" },
        { href: "/inbound", label: t("inboundReports"), icon: "📥" },
      ],
    },
    {
      group: t("navCasesGroup"),
      items: [
        { href: "/cases", label: t("activeCases"), icon: "📁" },
      ],
    },
    {
      group: t("navAuditGroup"),
      items: [
        { href: "/auditor", label: t("custodyAuditor"), icon: "⚖️" },
      ],
    },
  ];

  return (
    <div className="app-shell">
      {/* Topbar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            className="topbar-menu-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation drawer"
            aria-expanded={menuOpen}
          >
            {menuOpen ? "✕" : "☰"}
          </button>

          <Link href="/dashboard" className="topbar-brand">
            <img
              src="/logo.png"
              alt="VERITAS Logo"
              className="topbar-logo-img"
            />
            <div className="topbar-brand-text">
              <span className="topbar-title">VERITAS CONSOLE</span>
              <span className="topbar-badge">v6.0</span>
            </div>
          </Link>

          {title && (
            <div className="topbar-page-title">
              {title}
            </div>
          )}
        </div>

        <div className="topbar-user">
          {!isGlobalDesk && (
            <span
              className="badge badge-gold"
              title={`${officer?.agency || ""} — ${profile?.legal_framework_short || ""}`}
              style={{ whiteSpace: "nowrap" }}
            >
              🔒 {profile?.country_name || countryCode} ({countryCode})
            </span>
          )}
          {isGlobalDesk && jurisdictions.length > 0 && (
            <select
              aria-label="Console Jurisdiction Constituency"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              style={{
                background: "rgba(255,255,255,0.14)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.28)",
                borderRadius: "4px",
                padding: "3px 6px",
                fontSize: "0.75rem",
                maxWidth: "150px",
              }}
            >
              {jurisdictions.map((j) => (
                <option key={j.code} value={j.code} style={{ color: "#111" }}>
                  🌍 {j.country_name} ({j.code})
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Console Interface Language"
            value={lang}
            onChange={(e) => setLang(e.target.value as ConsoleLangCode)}
            style={{
              background: "rgba(255,255,255,0.14)",
              color: "#fff",
              border: "1px solid rgba(255,255,255,0.28)",
              borderRadius: "4px",
              padding: "3px 6px",
              fontSize: "0.75rem",
            }}
          >
            {CONSOLE_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} style={{ color: "#111" }}>
                {l.native} — {l.label}
              </option>
            ))}
          </select>
          <span className="topbar-unit-label">{t("unitLabel")}</span>
          <strong className="topbar-username">{user.username}</strong>
          <span className="user-badge">{user.role}</span>
          <button onClick={logout} className="btn-signout" title="Sign out of console">
            {t("signOut")}
          </button>
        </div>
      </header>

      {/* Backdrop for mobile drawer */}
      {menuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-label="Close navigation overlay"
        />
      )}

      {/* Responsive Sidebar */}
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="sidebar-mobile-header">
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{ fontWeight: 900, color: "var(--primary)", fontSize: "0.875rem" }}>
              {user.username}
            </span>
            <span className="badge badge-gold" style={{ width: "fit-content", fontSize: "0.625rem" }}>
              {user.role}
            </span>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu drawer"
          >
            ✕ Close
          </button>
        </div>

        {navGroups.map((grp) => (
          <div key={grp.group} style={{ marginBottom: "16px" }}>
            <div className="nav-group-title">{grp.group}</div>
            {grp.items.map((item) => {
              const isActive = item.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-item ${isActive ? "active" : ""}`}
                  onClick={() => setMenuOpen(false)}
                >
                  <span style={{ fontSize: "1rem", width: "20px", textAlign: "center" }}>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}

        <div style={{ padding: "16px 24px", marginTop: "auto", borderTop: "var(--border)" }}>
          <div style={{ fontSize: "0.6875rem", color: "var(--gray-500)", lineHeight: 1.4 }}>
            <strong>VERITAS Global Ledger:</strong>
            <br />
            {profile?.legal_framework_short || "ISO/IEC 27037"} · {countryCode}
            {officer?.agency ? <><br />{officer.agency}</> : null}
          </div>
        </div>
      </aside>

      {/* Main View Area */}
      <main className="main-view">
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
            ⏳ {t("backendWaking")}
          </div>
        )}
        {backendStatus === "unavailable" && (
          <div
            style={{
              background: "#ffebee",
              borderBottom: "1px solid #ef9a9a",
              color: "#b71c1c",
              fontSize: "0.75rem",
              textAlign: "center",
              padding: "6px 12px",
            }}
          >
            ⚠️ {t("backendUnavailable")}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
