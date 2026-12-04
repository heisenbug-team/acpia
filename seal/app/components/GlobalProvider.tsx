"use client";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  API_BASE,
  DEFAULT_FEATURED_JURISDICTIONS,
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

function resolveInitialLang(): LangCode {
  if (typeof window === "undefined") return "en";
  try {
    const saved = localStorage.getItem("veritas_lang") as LangCode | null;
    if (saved && TRANSLATIONS[saved]) return saved;
    const nav = detectBrowserLocale().toLowerCase();
    if (nav.startsWith("zh")) return "zh";
    if (nav.startsWith("ms")) return "ms";
    if (nav.startsWith("ta")) return "ta";
    if (nav.startsWith("es")) return "es";
    if (nav.startsWith("hi")) return "hi";
  } catch {
    // ignore
  }
  return "en";
}

export function GlobalProvider({ children }: { children: React.ReactNode }) {
  const [jurisdiction, setJurisdiction] = useState<JurisdictionProfile>(DEFAULT_GLOBAL_PROFILE);
  const [jurisdictions, setJurisdictions] = useState<JurisdictionSummary[]>(DEFAULT_FEATURED_JURISDICTIONS);
  const [countryCode, setCountryCodeState] = useState<string>("AUTO");
  const [lang, setLangState] = useState<LangCode>("en");
  const [sourceTimezone, setSourceTimezoneState] = useState<string>("UTC");
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "waking">("checking");
  const tzManualRef = useRef<boolean>(false);

  useEffect(() => {
    const tz = detectBrowserTimezone();
    setSourceTimezoneState(tz);

    const savedCountry = localStorage.getItem("veritas_country") || "AUTO";
    setCountryCodeState(savedCountry);

    const initialLang = resolveInitialLang();
    setLangState(initialLang);
    document.documentElement.lang = initialLang;

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === "veritas_lang" && ev.newValue && TRANSLATIONS[ev.newValue as LangCode]) {
        const nextLang = ev.newValue as LangCode;
        setLangState(nextLang);
        document.documentElement.lang = nextLang;
      }
      if (ev.key === "veritas_country" && ev.newValue) {
        setCountryCodeState(ev.newValue);
      }
    };
    window.addEventListener("storage", onStorage);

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

    fetch(`${API_BASE}/api/v1/jurisdictions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.jurisdictions && !cancelled) setJurisdictions(d.jurisdictions);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      clearTimeout(wakeTimer);
      window.removeEventListener("storage", onStorage);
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
        if (data?.code) {
          setJurisdiction(data);
          if (!tzManualRef.current) {
            if (countryCode && countryCode !== "AUTO" && data.default_timezone && data.default_timezone !== "UTC") {
              setSourceTimezoneState(data.default_timezone);
            } else {
              setSourceTimezoneState(tz);
            }
          }
        }
      })
      .catch(() => {});
  }, [countryCode]);

  const setSourceTimezone = useCallback((tz: string) => {
    tzManualRef.current = true;
    setSourceTimezoneState(tz);
  }, []);

  const setCountryCode = useCallback((code: string) => {
    tzManualRef.current = false;
    setCountryCodeState(code);
    try {
      localStorage.setItem("veritas_country", code);
    } catch {
      // ignore
    }
  }, []);

  const setLang = useCallback((l: LangCode) => {
    setLangState(l);
    try {
      localStorage.setItem("veritas_lang", l);
    } catch {
      // ignore
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = l;
    }
  }, []);

  const t = useCallback(
    (key: string) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key,
    [lang]
  );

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
