"use client";
import React, { createContext, useContext, useEffect, useState } from "react";
import { API_BASE } from "@/lib/global";
import { getAuthUser, type AuthUser } from "@/lib/auth";
import { CONSOLE_TRANSLATIONS, type ConsoleLangCode } from "@/lib/i18n";

export interface ConsoleJurisdictionSummary {
  code: string;
  country_name: string;
  region: string;
  legal_framework_short: string;
  default_currency: string;
  default_timezone: string;
  emergency_number: string;
  featured?: boolean;
}

export type BackendHealthStatus = "checking" | "ready" | "waking" | "unavailable";

interface ConsoleContextValue {
  lang: ConsoleLangCode;
  setLang: (l: ConsoleLangCode) => void;
  t: (key: string) => string;
  countryCode: string;
  setCountryCode: (code: string) => void;
  jurisdictions: ConsoleJurisdictionSummary[];
  backendStatus: BackendHealthStatus;
  /** Logged-in officer (null before login). */
  officer: AuthUser | null;
  /** True when the officer may switch countries (cross-border desk / admin). */
  isGlobalDesk: boolean;
  /** Full legal/emergency profile of the active jurisdiction. */
  profile: ConsoleJurisdictionProfile | null;
  /** Re-read the session after login/logout. */
  refreshOfficer: () => void;
}

export interface ConsoleJurisdictionProfile extends ConsoleJurisdictionSummary {
  certificate_title?: string;
  admissibility_clause?: string;
  privacy_notice?: string;
  default_language?: string;
  emergency_contacts?: { name: string; number: string; description: string }[];
}

const ConsoleContext = createContext<ConsoleContextValue>({
  lang: "en",
  setLang: () => {},
  t: (k) => CONSOLE_TRANSLATIONS.en[k] || k,
  countryCode: "SG",
  setCountryCode: () => {},
  jurisdictions: [],
  backendStatus: "checking",
  officer: null,
  isGlobalDesk: true,
  profile: null,
  refreshOfficer: () => {},
});

const LANG_KEY = "veritas_console_lang";
const COUNTRY_KEY = "veritas_console_country";

export function ConsoleProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<ConsoleLangCode>("en");
  const [countryCode, setCountryCodeState] = useState<string>("SG");
  const [jurisdictions, setJurisdictions] = useState<ConsoleJurisdictionSummary[]>([]);
  const [backendStatus, setBackendStatus] = useState<BackendHealthStatus>("checking");
  const [officer, setOfficer] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<ConsoleJurisdictionProfile | null>(null);

  const refreshOfficer = () => {
    const u = getAuthUser();
    setOfficer(u);
    const home = (u?.jurisdiction_code || "").toUpperCase();
    // National officers are locked to their accredited country.
    if (u && home && home !== "GLOBAL" && u.role !== "admin") {
      setCountryCodeState(home);
      localStorage.setItem(COUNTRY_KEY, home);
    }
  };

  const isGlobalDesk = !officer || (officer.jurisdiction_code || "GLOBAL").toUpperCase() === "GLOBAL" || officer.role === "admin";

  useEffect(() => {
    const savedLang = localStorage.getItem(LANG_KEY) as ConsoleLangCode | null;
    if (savedLang && CONSOLE_TRANSLATIONS[savedLang]) {
      setLangState(savedLang);
      document.documentElement.lang = savedLang;
    }

    const savedCountry = localStorage.getItem(COUNTRY_KEY);
    if (savedCountry) {
      setCountryCodeState(savedCountry);
    }
    refreshOfficer();

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveFails = 0;

    const checkHealth = async () => {
      const wakeNotice = setTimeout(() => {
        if (!cancelled) {
          setBackendStatus((prev) => (prev === "checking" ? "waking" : prev));
        }
      }, 2200);

      try {
        const res = await fetch(`${API_BASE}/health`, { cache: "no-store" });
        clearTimeout(wakeNotice);
        if (!cancelled && res.ok) {
          consecutiveFails = 0;
          setBackendStatus("ready");
          timer = setTimeout(checkHealth, 60_000);
          return;
        }
        throw new Error(`Status ${res.status}`);
      } catch {
        clearTimeout(wakeNotice);
        if (cancelled) return;
        consecutiveFails += 1;
        setBackendStatus(consecutiveFails >= 2 ? "unavailable" : "waking");
        const delay = Math.min(30_000, 4_000 * consecutiveFails);
        timer = setTimeout(checkHealth, delay);
      }
    };

    checkHealth();

    fetch(`${API_BASE}/api/v1/jurisdictions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.jurisdictions && !cancelled) setJurisdictions(d.jurisdictions);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const setLang = (l: ConsoleLangCode) => {
    setLangState(l);
    localStorage.setItem(LANG_KEY, l);
    if (typeof document !== "undefined") {
      document.documentElement.lang = l;
    }
  };

  // Load the legal/emergency profile for whichever country is active.
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/api/v1/jurisdictions/${encodeURIComponent(countryCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && !cancelled) setProfile(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [countryCode]);

  const setCountryCode = (code: string) => {
    if (!isGlobalDesk) return; // national officers cannot leave their jurisdiction
    const norm = (code || "GLOBAL").toUpperCase();
    setCountryCodeState(norm);
    localStorage.setItem(COUNTRY_KEY, norm);
  };

  const t = (key: string) => CONSOLE_TRANSLATIONS[lang]?.[key] || CONSOLE_TRANSLATIONS.en[key] || key;

  return (
    <ConsoleContext.Provider
      value={{
        lang,
        setLang,
        t,
        countryCode,
        setCountryCode,
        jurisdictions,
        backendStatus,
        officer,
        isGlobalDesk,
        profile,
        refreshOfficer,
      }}
    >
      {children}
    </ConsoleContext.Provider>
  );
}

export function useConsole() {
  return useContext(ConsoleContext);
}
