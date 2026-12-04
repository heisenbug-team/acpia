"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { API_BASE } from "@/lib/global";
import { saveAuthSession } from "@/lib/auth";
import { useConsole } from "./components/ConsoleProvider";

const API = API_BASE;

export default function LoginPage() {
  const router = useRouter();
  const { jurisdictions, refreshOfficer, setCountryCode } = useConsole();
  const [country, setCountry] = useState("AUTO");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, country }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.detail === "string" ? body.detail : "Invalid username or password");
      }
      const data = await res.json();
      saveAuthSession(data.token || data.access_token, {
        username: data.username,
        role: data.role,
        jurisdiction_code: data.jurisdiction_code,
        agency: data.agency,
        is_global_desk: data.is_global_desk,
      });
      refreshOfficer();
      if (data.jurisdiction_code && data.jurisdiction_code !== "GLOBAL") {
        setCountryCode(data.jurisdiction_code);
      }
      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof Error && err.message && err.message !== "Failed to fetch"
          ? err.message
          : "Authentication failed. Please verify your officer credentials.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-app)", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
      <div style={{ width: "100%", maxWidth: "420px" }}>
        {/* Brand Header */}
        <div style={{ textAlign: "center", marginBottom: "28px" }}>
          <img
            src="/logo.png"
            alt="VERITAS Official Logo"
            style={{ height: "64px", margin: "0 auto 16px", display: "block" }}
          />
          <span className="badge badge-gold" style={{ marginBottom: "8px" }}>
            Law Enforcement Forensic Console
          </span>
          <h1 style={{ fontSize: "1.5rem", color: "var(--primary)", marginBottom: "4px" }}>
            VERITAS Forensic Workstation
          </h1>
          <p style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>
            Evidence you can trust. Investigation you can defend.
          </p>
        </div>

        {/* Login Card */}
        <div className="card card-gold-accent" style={{ padding: "28px" }}>
          <form onSubmit={login}>
            <div className="form-group" style={{ marginBottom: "16px" }}>
              <label htmlFor="login-country" className="form-label">
                Country / Jurisdiction <span className="required">*</span>
              </label>
              <select
                id="login-country"
                className="input"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              >
                <option value="AUTO">Use my accredited country</option>
                <option value="GLOBAL">International / Cross-border desk</option>
                {jurisdictions
                  .filter((j) => j.code !== "GLOBAL")
                  .map((j) => (
                    <option key={j.code} value={j.code}>
                      {j.country_name} ({j.code})
                    </option>
                  ))}
              </select>
              <small style={{ color: "var(--gray-500)", fontSize: "0.75rem" }}>
                Each officer works under one country&apos;s legal framework and sees only that country&apos;s cases.
              </small>
            </div>

            <div className="form-group" style={{ marginBottom: "16px" }}>
              <label htmlFor="login-username" className="form-label">
                Officer Username <span className="required">*</span>
              </label>
              <input
                id="login-username"
                className="input"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. investigator1"
                autoFocus
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: "20px" }}>
              <label htmlFor="login-password" className="form-label">
                Password <span className="required">*</span>
              </label>
              <input
                id="login-password"
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            {error && (
              <div className="alert alert-danger" style={{ marginBottom: "16px", padding: "10px 14px", fontSize: "0.8125rem" }}>
                {error}
              </div>
            )}

            <button
              id="login-submit"
              className="btn btn-primary btn-block btn-lg"
              type="submit"
              disabled={loading}
            >
              {loading ? "Authenticating Session..." : "Sign In to Forensic Workstation →"}
            </button>
          </form>
        </div>

        {process.env.NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS === "true" && (
          <div className="card" style={{ marginTop: "16px", padding: "16px 20px", background: "var(--white)" }}>
            <div style={{ fontWeight: 700, color: "var(--primary)", fontSize: "0.8125rem", marginBottom: "8px" }}>
              🔑 Pre-Configured Demo Credentials:
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", fontSize: "0.75rem", color: "var(--gray-900)" }}>
              <div>&bull; Investigator: <code>investigator1</code></div>
              <div>&bull; Supervisor: <code>supervisor1</code></div>
              <div>&bull; Auditor: <code>auditor1</code></div>
              <div>&bull; Admin: <code>admin</code></div>
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--gray-600)", marginTop: "6px", borderTop: "var(--border)", paddingTop: "6px" }}>
              Password for all accounts: <code>password123</code>
            </div>
          </div>
        )}

        <div style={{ textAlign: "center", marginTop: "16px" }}>
          <p style={{ fontSize: "0.6875rem", color: "var(--gray-500)", margin: 0 }}>
            Authorised Law Enforcement &amp; Forensic Personnel Only. All session actions are logged into the immutable chain of custody.
          </p>
        </div>
      </div>
    </div>
  );
}
