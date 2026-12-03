"use client";
import React, { createContext, useContext, useEffect, useState } from "react";
import {
  API_BASE,
  DEFAULT_GLOBAL_PROFILE,
  detectBrowserLocale,
  detectBrowserTimezone,
  JurisdictionProfile,
  JurisdictionSummary,
  LangCode,
  TRANSLATIONS,
} from "@/lib/global";

interface GlobalContextValue {
  jurisdiction: JurisdictionProfile;
  jurisdictions: JurisdictionSummary[];
  countryCode: string;
  setCountryCode: (code: string) => void;
  lang: LangCode;
  setLang: (l: LangCode) => void;
  t: (key: string) => string;
  sourceTimezone: string;
  setSourceTimezone: (tz: string) => void;
  backendStatus: "checking" | "ready" | "waking";
}

const GlobalContext = createContext<GlobalContextValue>({
  jurisdiction: DEFAULT_GLOBAL_PROFILE,
  jurisdictions: [],
  countryCode: "AUTO",
  setCountryCode: () => {},
  lang: "en",
  setLang: () => {},
  t: (k) => TRANSLATIONS.en[k] || k,
  sourceTimezone: "UTC",
  setSourceTimezone: () => {},
  backendStatus: "checking",
});

export function GlobalProvider({ children }: { children: React.ReactNode }) {
  const [jurisdiction, setJurisdiction] = useState<JurisdictionProfile>(DEFAULT_GLOBAL_PROFILE);
  const [jurisdictions, setJurisdictions] = useState<JurisdictionSummary[]>([]);
  const [countryCode, setCountryCodeState] = useState<string>("AUTO");
  const [lang, setLangState] = useState<LangCode>("en");
  const [sourceTimezone, setSourceTimezone] = useState<string>("UTC");
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "waking">("checking");

  useEffect(() => {
    const tz = detectBrowserTimezone();
    setSourceTimezone(tz);

    const savedCountry = localStorage.getItem("veritas_country") || "AUTO";
    setCountryCodeState(savedCountry);

    const savedLang = localStorage.getItem("veritas_lang") as LangCode | null;
    if (savedLang && TRANSLATIONS[savedLang]) {
      setLangState(savedLang);
    } else {
      const nav = detectBrowserLocale().toLowerCase();
      if (nav.startsWith("zh")) setLangState("zh");
      else if (nav.startsWith("ms")) setLangState("ms");
      else if (nav.startsWith("ta")) setLangState("ta");
      else if (nav.startsWith("es")) setLangState("es");
      else if (nav.startsWith("hi")) setLangState("hi");
    }

    // Check /health for graceful cold-start UX
    let cancelled = false;
    const wakeTimer = setTimeout(() => {
      if (!cancelled) setBackendStatus((prev) => (prev === "checking" ? "waking" : prev));
    }, 2200);

    fetch(`${API_BASE}/health`)
      .then((r) => {
        if (r.ok && !cancelled) setBackendStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setBackendStatus("waking");
      })
      .finally(() => clearTimeout(wakeTimer));

    // Fetch global country directory
    fetch(`${API_BASE}/api/v1/jurisdictions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.jurisdictions && !cancelled) setJurisdictions(d.jurisdictions);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      clearTimeout(wakeTimer);
    };
  }, []);

  useEffect(() => {
    const tz = detectBrowserTimezone();
    const loc = detectBrowserLocale();
    const params = new URLSearchParams();
    if (countryCode && countryCode !== "AUTO") {
      params.set("country", countryCode);
    } else {
      params.set("country", "AUTO");
      params.set("timezone", tz);
      params.set("locale", loc);
    }
    fetch(`${API_BASE}/api/v1/jurisdictions/resolve?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.code) setJurisdiction(data);
      })
      .catch(() => {});
  }, [countryCode]);

  const setCountryCode = (code: string) => {
    setCountryCodeState(code);
    localStorage.setItem("veritas_country", code);
  };

  const setLang = (l: LangCode) => {
    setLangState(l);
    localStorage.setItem("veritas_lang", l);
  };

  const t = (key: string) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;

  return (
    <GlobalContext.Provider
      value={{
        jurisdiction,
        jurisdictions,
        countryCode,
        setCountryCode,
        lang,
        setLang,
        t,
        sourceTimezone,
        setSourceTimezone,
        backendStatus,
      }}
    >
      {children}
    </GlobalContext.Provider>
  );
}

export function useGlobal() {
  return useContext(GlobalContext);
}
