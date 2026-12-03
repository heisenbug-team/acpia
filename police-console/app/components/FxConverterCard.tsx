"use client";
import { useEffect, useState } from "react";
import { API_BASE, getModuleBadgeStyle } from "@/lib/global";

export function FxConverterCard({ defaultTarget = "SGD" }: { defaultTarget?: string }) {
  const [rates, setRates] = useState<Record<string, number>>({});
  const [rateSource, setRateSource] = useState<string>("loading");
  const [amount, setAmount] = useState<string>("1000");
  const [fromCurr, setFromCurr] = useState<string>("USD");
  const [toCurr, setToCurr] = useState<string>(defaultTarget || "SGD");
  const [converted, setConverted] = useState<number | null>(null);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/api/v1/fx/rates?base=USD`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`FX rates unavailable (${r.status})`);
        return r.json();
      })
      .then((d) => {
        if (cancelled) return;
        setRates(d.rates || {});
        setRateSource(d.source || "unknown");
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Could not load FX rates.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const num = parseFloat(amount);
    if (!Number.isFinite(num) || num < 0 || !fromCurr || !toCurr) {
      setConverted(null);
      return;
    }

    let cancelled = false;
    setConverting(true);
    setError(null);

    const timer = setTimeout(() => {
      fetch(
        `${API_BASE}/api/v1/fx/convert?amount=${encodeURIComponent(num)}&from_currency=${encodeURIComponent(fromCurr)}&to_currency=${encodeURIComponent(toCurr)}`
      )
        .then(async (r) => {
          const b = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(b.detail || "Currency conversion failed.");
          return b;
        })
        .then((d) => {
          if (cancelled) return;
          setConverted(typeof d.converted === "number" ? d.converted : null);
          if (d.source) setRateSource(d.source);
        })
        .catch((err) => {
          if (!cancelled) setError(err.message || "FX conversion error.");
        })
        .finally(() => {
          if (!cancelled) setConverting(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [amount, fromCurr, toCurr]);

  const currencies = Object.keys(rates).sort();
  const unitRate =
    rates[fromCurr] && rates[toCurr] ? (rates[toCurr] / rates[fromCurr]).toFixed(6) : null;

  return (
    <div className="card" style={{ borderTop: "3px solid #0f766e" }}>
      <div className="card-header" style={{ marginBottom: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <h3 style={{ margin: 0, fontSize: "0.9375rem" }}>💱 TRACE FX Rate &amp; Converter</h3>
        </div>
        <span className="badge" style={getModuleBadgeStyle("trace")}>
          {rateSource === "frankfurter" ? "ECB Live" : rateSource}
        </span>
      </div>

      <div className="form-group" style={{ marginBottom: "10px" }}>
        <label className="form-label" htmlFor="fx-amount">Amount</label>
        <input
          id="fx-amount"
          type="number"
          min="0"
          step="any"
          className="input mono"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginBottom: "12px" }}>
        <div>
          <label className="form-label" htmlFor="fx-from">From</label>
          <select
            id="fx-from"
            className="input"
            value={fromCurr}
            onChange={(e) => setFromCurr(e.target.value)}
            disabled={currencies.length === 0}
          >
            {currencies.length === 0 ? (
              <option value="USD">USD</option>
            ) : (
              currencies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))
            )}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="fx-to">To</label>
          <select
            id="fx-to"
            className="input"
            value={toCurr}
            onChange={(e) => setToCurr(e.target.value)}
            disabled={currencies.length === 0}
          >
            {currencies.length === 0 ? (
              <option value={defaultTarget}>{defaultTarget}</option>
            ) : (
              currencies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))
            )}
          </select>
        </div>
      </div>

      {error ? (
        <div className="alert alert-danger" style={{ fontSize: "0.75rem", padding: "8px 10px", marginBottom: 0 }}>
          {error}
        </div>
      ) : (
        <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 12px" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--gray-600)", textTransform: "uppercase" }}>
            Normalized Equivalent
          </div>
          <div className="mono" style={{ fontSize: "1.15rem", fontWeight: 700, color: "#0f766e", marginTop: "2px" }}>
            {converting
              ? "Converting..."
              : converted !== null
                ? `${toCurr} ${converted.toLocaleString(undefined, { maximumFractionDigits: 4 })}`
                : "—"}
          </div>
          {unitRate && (
            <div style={{ fontSize: "0.6875rem", color: "var(--gray-500)", marginTop: "4px" }}>
              1 {fromCurr} = {unitRate} {toCurr} · Source: {rateSource}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
