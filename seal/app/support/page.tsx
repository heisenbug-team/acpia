"use client";
import { useRouter } from "next/navigation";
import GovLayout from "../components/GovLayout";
import { useGlobal } from "../components/GlobalProvider";

export default function SupportPage() {
  const router = useRouter();
  const { jurisdiction } = useGlobal();

  return (
    <GovLayout>
      <div className="container" style={{ padding: "40px var(--space-6)" }}>
        <div style={{ marginBottom: "28px" }}>
          <span className="badge badge-gold" style={{ marginBottom: "8px" }}>
            🌍 Country-Aware Helplines &amp; Resources · {jurisdiction.country_name} ({jurisdiction.code})
          </span>
          <h1 style={{ fontSize: "1.875rem", color: "var(--primary)", marginBottom: "8px" }}>
            Official Support &amp; Emergency Contacts ({jurisdiction.country_name})
          </h1>
          <p style={{ marginBottom: "8px" }}>
            Automatically matched to your selected location ({jurisdiction.region}). Change your country in the top bar anytime.
          </p>
          {jurisdiction.constituency_level && (
            <div className="alert alert-info" style={{ fontSize: "0.8125rem", padding: "10px 14px" }}>
              <strong>Constituency &amp; Authority:</strong> {jurisdiction.constituency_level} &bull; {jurisdiction.governing_authority}
              {jurisdiction.subnational_note && <div style={{ marginTop: "2px", color: "var(--gray-700)" }}>{jurisdiction.subnational_note}</div>}
            </div>
          )}
        </div>

        <div style={{ display: "grid", gap: "16px", marginBottom: "36px" }}>
          {jurisdiction.emergency_contacts.map((item) => (
            <div key={item.name} className="card" style={{ padding: "20px" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "16px" }}>
                <span style={{ fontSize: "1.75rem" }}>
                  {item.category === "emergency" ? "🚨" : item.category === "cyber" ? "🚔" : item.category === "child" ? "🛡️" : "📞"}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px", flexWrap: "wrap", gap: "8px" }}>
                    <h3 style={{ margin: 0, fontSize: "1.05rem", color: "var(--primary)" }}>
                      {item.name} {item.number && <span>&bull; {item.number}</span>}
                    </h3>
                    <a
                      href={item.href}
                      target={item.href.startsWith("http") ? "_blank" : undefined}
                      rel={item.href.startsWith("http") ? "noopener noreferrer" : undefined}
                      className="btn btn-secondary btn-sm"
                    >
                      {item.href.startsWith("tel") ? `Call ${item.number}` : "Open Portal ↗"}
                    </a>
                  </div>
                  <p style={{ margin: "0 0 10px", fontSize: "0.875rem" }}>{item.description}</p>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {item.tags.map((t) => (
                      <span key={t} className="badge badge-neutral">{t}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {jurisdiction.official_portals.length > 0 && (
          <div className="card" style={{ marginBottom: "28px", padding: "20px" }}>
            <h2 style={{ fontSize: "1.2rem", color: "var(--primary)", marginBottom: "12px" }}>
              Official Cybercrime &amp; Legal Portals ({jurisdiction.code})
            </h2>
            <div style={{ display: "grid", gap: "10px" }}>
              {jurisdiction.official_portals.map((p) => (
                <div key={p.url} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: "var(--gray-50)", borderRadius: "var(--radius-sm)", flexWrap: "wrap", gap: "8px" }}>
                  <div>
                    <strong>{p.name}</strong>
                    <div style={{ fontSize: "0.8125rem", color: "var(--gray-600)" }}>{p.desc}</div>
                  </div>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                    Visit Portal ↗
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="card card-gold-accent" style={{ textAlign: "center", padding: "28px" }}>
          <h3 style={{ color: "var(--primary)", marginBottom: "8px" }}>Ready to preserve evidence?</h3>
          <p style={{ marginBottom: "20px", fontSize: "0.9375rem" }}>
            Start an unbroken cryptographic chain of custody compliant with {jurisdiction.legal_framework_short}.
          </p>
          <button className="btn btn-primary btn-lg" onClick={() => router.push("/guide?path=guardian")}>
            Start Evidence Sealing →
          </button>
        </div>
      </div>
    </GovLayout>
  );
}
