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
  constituency_level?: string;
  governing_authority?: string;
  subnational_note?: string;
  emergency_contacts?: { name: string; number: string; description: string }[];
}

const DEFAULT_CONSOLE_JURISDICTIONS: ConsoleJurisdictionSummary[] = [
  { code: "GLOBAL", country_name: "International / Any Jurisdiction", region: "Global", legal_framework_short: "ISO/IEC 27037:2012 · UNCITRAL", default_currency: "USD", default_timezone: "UTC", emergency_number: "112", featured: true },
  { code: "SG", country_name: "Singapore", region: "ASEAN / Asia-Pacific", legal_framework_short: "Evidence Act §35 & §116A · PDPA", default_currency: "SGD", default_timezone: "Asia/Singapore", emergency_number: "999", featured: true },
  { code: "GB", country_name: "United Kingdom", region: "Europe", legal_framework_short: "Civil Evidence Act 1995 · PACE", default_currency: "GBP", default_timezone: "Europe/London", emergency_number: "999", featured: true },
  { code: "US", country_name: "United States", region: "North America", legal_framework_short: "FRE 901 & 902(13)-(14)", default_currency: "USD", default_timezone: "America/New_York", emergency_number: "911", featured: true },
  { code: "EU", country_name: "European Union (eIDAS / GDPR)", region: "Europe", legal_framework_short: "eIDAS Reg. 910/2014 · GDPR", default_currency: "EUR", default_timezone: "Europe/Berlin", emergency_number: "112", featured: true },
  { code: "IN", country_name: "India", region: "South Asia", legal_framework_short: "BSA 2023 §63(4) · IT Act §65B", default_currency: "INR", default_timezone: "Asia/Kolkata", emergency_number: "112", featured: true },
  { code: "AU", country_name: "Australia", region: "Oceania", legal_framework_short: "Evidence Act 1995 §146 · Privacy Act", default_currency: "AUD", default_timezone: "Australia/Sydney", emergency_number: "000", featured: true },
  { code: "CA", country_name: "Canada", region: "North America", legal_framework_short: "Canada Evidence Act §31.1–31.8", default_currency: "CAD", default_timezone: "America/Toronto", emergency_number: "911", featured: true },
  { code: "MY", country_name: "Malaysia", region: "ASEAN / Asia-Pacific", legal_framework_short: "Evidence Act 1950 §90A · PDPA", default_currency: "MYR", default_timezone: "Asia/Kuala_Lumpur", emergency_number: "999", featured: true },
  { code: "JP", country_name: "Japan", region: "East Asia", legal_framework_short: "Act on Electronic Signatures · APPI", default_currency: "JPY", default_timezone: "Asia/Tokyo", emergency_number: "110", featured: true },
  { code: "AE", country_name: "United Arab Emirates", region: "Middle East", legal_framework_short: "UAE Federal Decree-Law No. 46/2021", default_currency: "AED", default_timezone: "Asia/Dubai", emergency_number: "999", featured: true },
];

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
  const [jurisdictions, setJurisdictions] = useState<ConsoleJurisdictionSummary[]>(DEFAULT_CONSOLE_JURISDICTIONS);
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
